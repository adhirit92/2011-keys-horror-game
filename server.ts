import 'dotenv/config';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import { buildZipArchive, collectProjectFiles } from './server/zipBuilder.ts';

let cachedAudioAi: GoogleGenAI | null = null;
function getTtsAi(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!cachedAudioAi) {
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAudioAi;
}

type TtsTone = 'commander' | 'tape' | 'urgent';

const ttsCache = new Map<string, Buffer>();
const inFlightTts = new Map<string, Promise<Buffer>>();
const MAX_TTS_CACHE = 160;

function getVoiceActorConfig(tone: TtsTone): { voice: string; style: string } {
  if (tone === 'urgent') {
    return {
      voice: 'Fenrir',
      style:
        'Gritty veteran starship commander Marcus Vance speaking with focused tactical urgency into a clear crew headset, natural human breath and gravity, crisp articulation.',
    };
  }
  if (tone === 'tape') {
    return {
      voice: 'Kore',
      style:
        'Composed starship science officer recording an eerie archival black-box cassette log, realistic human cadence, subtle breath pauses and clarity.',
    };
  }
  return {
    voice: 'Charon',
    style:
      'Warm, grounded, authoritative veteran human spaceship captain Marcus Vance on clean crew comms, deep reassuring baritone, natural conversational pacing and breath.',
  };
}

async function synthesizeHumanVoiceWav(text: string, tone: TtsTone): Promise<Buffer> {
  const cacheKey = `${tone}|${text}`;
  const hit = ttsCache.get(cacheKey);
  if (hit) return hit;

  const existingPromise = inFlightTts.get(cacheKey);
  if (existingPromise) return existingPromise;

  const audioAi = getTtsAi();
  if (!audioAi) {
    throw Object.assign(new Error('Voice acting requires GEMINI_API_KEY in Settings > Secrets.'), {
      statusCode: 503,
    });
  }

  const job = (async () => {
    const { voice, style } = getVoiceActorConfig(tone);
    const tryModels = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'] as const;
    let lastErr: unknown = null;

    for (const model of tryModels) {
      try {
        const interaction = await audioAi.interactions.create({
          model,
          input: [
            {
              type: 'text',
              text,
              annotations: [
                {
                  type: 'speech_metadata',
                  style,
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: 'en-US',
                voice,
              },
            ],
          },
          store: false,
        });

        const base64Audio = interaction.output_audio?.data;
        if (!base64Audio) {
          throw new Error('TTS model returned no audio payload.');
        }
        const wavBuffer = Buffer.from(base64Audio, 'base64');
        if (ttsCache.size >= MAX_TTS_CACHE) {
          const oldest = ttsCache.keys().next().value;
          if (oldest) ttsCache.delete(oldest);
        }
        ttsCache.set(cacheKey, wavBuffer);
        return wavBuffer;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('Human voice synthesis failed.');
  })();

  inFlightTts.set(cacheKey, job);
  try {
    return await job;
  } finally {
    inFlightTts.delete(cacheKey);
  }
}

interface PeerState {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  flashlightOn: boolean;
  alive: boolean;
  speaking: boolean;
  isKeyHunter: boolean;
  weapon: string;
}

interface RoomMeta {
  gameMode: 'story' | 'online';
  matchVariant: 'coop' | 'become_key';
  difficulty: 'standard' | 'hardcore' | 'nightmare';
  targetPlayers: number;
  keyPeerId: string | null;
  hostPeerId: string | null;
}

interface RoomRecord {
  clients: Map<string, { ws: WebSocket; peer: PeerState }>;
  worldState: Record<string, unknown> | null;
  meta: RoomMeta;
}

const PORT = Number(process.env.PORT) || 3000;
const MAX_ROOM_CLIENTS = 10;
const rooms = new Map<string, RoomRecord>();

function getLanIpv4Urls(): string[] {
  const urls: string[] = [];
  const ifaces = os.networkInterfaces();
  for (const entries of Object.values(ifaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal && info.address) {
        urls.push(`http://${info.address}:${PORT}`);
      }
    }
  }
  return Array.from(new Set(urls));
}

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeRoomCode(raw: unknown): string {
  const str = typeof raw === 'string' ? raw.toUpperCase().replace(/[^A-Z0-9_-]/g, '') : '';
  return str.length >= 2 ? str.slice(0, 16) : 'AEGIS-09';
}

function sanitizeCallsign(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001f<>]/g, '').trim();
  return cleaned.length > 0 ? cleaned.slice(0, 18) : fallback;
}

function safeSend(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Ignore closed socket writes
    }
  }
}

function broadcastRoom(roomCode: string, payload: unknown, exceptId?: string): void {
  const room = rooms.get(roomCode);
  if (!room) return;
  for (const [id, entry] of room.clients.entries()) {
    if (exceptId && id === exceptId) continue;
    safeSend(entry.ws, payload);
  }
}

function sendRoomPeers(roomCode: string): void {
  const room = rooms.get(roomCode);
  if (!room) return;
  const list = Array.from(room.clients.values()).map((c) => c.peer);
  for (const [, entry] of room.clients.entries()) {
    safeSend(entry.ws, { type: 'peers', peers: list, meta: room.meta });
  }
}

function assignKeyHolderIfNeeded(room: RoomRecord): void {
  if (room.meta.matchVariant !== 'become_key') {
    room.meta.keyPeerId = null;
    for (const entry of room.clients.values()) {
      entry.peer.isKeyHunter = false;
    }
    return;
  }
  const hasExplicit = room.meta.keyPeerId && room.clients.has(room.meta.keyPeerId);
  if (!hasExplicit && room.clients.size > 0) {
    const firstId = room.clients.keys().next().value ?? null;
    room.meta.keyPeerId = firstId;
  }
  for (const [id, entry] of room.clients.entries()) {
    entry.peer.isKeyHunter = id === room.meta.keyPeerId;
  }
}

async function bootstrapServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    let totalPlayers = 0;
    for (const room of rooms.values()) {
      totalPlayers += room.clients.size;
    }
    res.json({
      ok: true,
      service: 'uscss-aegis-09-online',
      rooms: rooms.size,
      players: totalPlayers,
      maxPlayers: MAX_ROOM_CLIENTS,
      ttsAvailable: Boolean(getTtsAi()),
      timestamp: Date.now(),
    });
  });

  app.get('/api/lan-info', (_req, res) => {
    res.json({
      port: PORT,
      lanUrls: getLanIpv4Urls(),
      maxPlayers: MAX_ROOM_CLIENTS,
    });
  });

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.entries()).map(([code, room]) => ({
      roomCode: code,
      players: room.clients.size,
      maxPlayers: MAX_ROOM_CLIENTS,
      targetPlayers: room.meta.targetPlayers,
      gameMode: room.meta.gameMode,
      matchVariant: room.meta.matchVariant,
      difficulty: room.meta.difficulty,
    }));
    res.json({ rooms: list });
  });

  app.get('/api/download-zip', (_req, res) => {
    try {
      const files = collectProjectFiles(process.cwd());
      const zipBuffer = buildZipArchive(files);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="uscss-aegis-09-project-keymaker.zip"',
      );
      res.setHeader('Content-Length', String(zipBuffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.send(zipBuffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to build ZIP archive.';
      console.error('[/api/download-zip] error:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/tts', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const rawTone = req.body?.tone;
    const tone: TtsTone =
      rawTone === 'urgent' || rawTone === 'tape' ? rawTone : 'commander';

    if (!rawText || rawText.length > 480) {
      res.status(400).json({ error: 'Dialog text must be 1 to 480 characters.' });
      return;
    }

    try {
      const wavBuffer = await synthesizeHumanVoiceWav(rawText, tone);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(wavBuffer);
    } catch (err) {
      const status =
        typeof (err as { statusCode?: unknown })?.statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : typeof (err as { status?: unknown })?.status === 'number'
            ? (err as { status: number }).status
            : 500;
      const message = err instanceof Error ? err.message : 'Unable to generate voice audio.';
      console.error('[/api/tts] synthesis error:', message);
      res.status(status).json({ error: message });
    }
  });

  const server = http.createServer(app);

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 32768,
  });

  server.on('upgrade', (req, socket, head) => {
    const pathname = (req.url ?? '/').split('?')[0];
    if (pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } else {
      socket.on('error', () => {
        // Ignore socket errors on upgrades handled by Vite middleware
      });
    }
  });

  let nextClientSeq = 1;

  wss.on('connection', (ws) => {
    const clientId = `crew-${nextClientSeq++}-${Math.random().toString(36).slice(2, 6)}`;
    let joinedRoom: string | null = null;

    safeSend(ws, { type: 'welcome', id: clientId, serverTime: Date.now() });

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawData.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'join') {
        const roomCode = sanitizeRoomCode(msg.roomCode);
        if (joinedRoom && joinedRoom !== roomCode) {
          const prev = rooms.get(joinedRoom);
          prev?.clients.delete(clientId);
          if (prev) {
            assignKeyHolderIfNeeded(prev);
            sendRoomPeers(joinedRoom);
          }
        }

        let room = rooms.get(roomCode);
        if (!room) {
          room = {
            clients: new Map(),
            worldState: null,
            meta: {
              gameMode: msg.gameMode === 'story' ? 'story' : 'online',
              matchVariant: msg.matchVariant === 'become_key' ? 'become_key' : 'coop',
              difficulty:
                msg.difficulty === 'standard' || msg.difficulty === 'nightmare'
                  ? msg.difficulty
                  : 'hardcore',
              targetPlayers: clampNum(msg.targetPlayers, 1, MAX_ROOM_CLIENTS, 10),
              keyPeerId: null,
              hostPeerId: clientId,
            },
          };
          rooms.set(roomCode, room);
        }

        if (!room.clients.has(clientId) && room.clients.size >= MAX_ROOM_CLIENTS) {
          safeSend(ws, { type: 'error', message: `Room full (max ${MAX_ROOM_CLIENTS} players).` });
          return;
        }

        joinedRoom = roomCode;
        const callsign = sanitizeCallsign(msg.name, `Crew-${clientId.slice(-4)}`);
        const wantsKey = Boolean(msg.wantsKey);
        if (wantsKey && room.meta.matchVariant === 'become_key') {
          room.meta.keyPeerId = clientId;
        }

        const peer: PeerState = {
          id: clientId,
          name: callsign,
          x: -4,
          y: 1.62,
          z: 2,
          yaw: 1.57,
          flashlightOn: true,
          alive: true,
          speaking: false,
          isKeyHunter: false,
          weapon: 'sidearm',
        };
        room.clients.set(clientId, { ws, peer });
        if (!room.meta.hostPeerId || !room.clients.has(room.meta.hostPeerId)) {
          room.meta.hostPeerId = clientId;
        }
        assignKeyHolderIfNeeded(room);

        safeSend(ws, {
          type: 'joined',
          id: clientId,
          roomCode,
          worldState: room.worldState,
          meta: room.meta,
        });
        sendRoomPeers(roomCode);
        return;
      }

      if (!joinedRoom) return;
      const room = rooms.get(joinedRoom);
      if (!room) return;
      const entry = room.clients.get(clientId);
      if (!entry) return;

      if (msg.type === 'room_config') {
        if (msg.gameMode === 'story' || msg.gameMode === 'online') {
          room.meta.gameMode = msg.gameMode;
        }
        if (msg.matchVariant === 'coop' || msg.matchVariant === 'become_key') {
          room.meta.matchVariant = msg.matchVariant;
        }
        if (msg.difficulty === 'standard' || msg.difficulty === 'hardcore' || msg.difficulty === 'nightmare') {
          room.meta.difficulty = msg.difficulty;
        }
        if (typeof msg.targetPlayers === 'number') {
          room.meta.targetPlayers = clampNum(msg.targetPlayers, 1, MAX_ROOM_CLIENTS, room.meta.targetPlayers);
        }
        if (msg.claimKey === true && room.meta.matchVariant === 'become_key') {
          room.meta.keyPeerId = clientId;
        } else if (msg.randomKey === true && room.meta.matchVariant === 'become_key') {
          const ids = Array.from(room.clients.keys());
          room.meta.keyPeerId = ids[Math.floor(Math.random() * ids.length)] ?? clientId;
        }
        assignKeyHolderIfNeeded(room);
        sendRoomPeers(joinedRoom);
        return;
      }

      if (msg.type === 'state') {
        entry.peer.x = clampNum(msg.x, -185, 185, entry.peer.x);
        entry.peer.y = clampNum(msg.y, 0, 12, entry.peer.y);
        entry.peer.z = clampNum(msg.z, -145, 145, entry.peer.z);
        entry.peer.yaw = clampNum(msg.yaw, -100, 100, entry.peer.yaw);
        entry.peer.flashlightOn = Boolean(msg.flashlightOn);
        entry.peer.alive = msg.alive !== false;
        entry.peer.speaking = Boolean(msg.speaking);
        if (typeof msg.isKeyHunter === 'boolean') {
          entry.peer.isKeyHunter = msg.isKeyHunter;
        }
        if (typeof msg.weapon === 'string') {
          entry.peer.weapon = msg.weapon.slice(0, 16);
        }
        if (typeof msg.name === 'string') {
          entry.peer.name = sanitizeCallsign(msg.name, entry.peer.name);
        }

        broadcastRoom(
          joinedRoom,
          { type: 'peer_state', peer: entry.peer },
          clientId,
        );
        return;
      }

      if (msg.type === 'catch_player' && typeof msg.targetId === 'string') {
        const victim = room.clients.get(msg.targetId);
        if (victim) {
          victim.peer.alive = false;
          broadcastRoom(joinedRoom, {
            type: 'player_caught',
            targetId: msg.targetId,
            byId: clientId,
            byName: entry.peer.name,
          });
          sendRoomPeers(joinedRoom);
        }
        return;
      }

      if (msg.type === 'world_patch' && msg.patch && typeof msg.patch === 'object') {
        const patchObj = msg.patch as Record<string, unknown>;
        room.worldState = { ...(room.worldState ?? {}), ...patchObj };
        broadcastRoom(joinedRoom, { type: 'world_patch', patch: patchObj, from: clientId }, clientId);
        return;
      }

      if (
        (msg.type === 'rtc_offer' || msg.type === 'rtc_answer' || msg.type === 'rtc_ice') &&
        typeof msg.to === 'string'
      ) {
        const target = room.clients.get(msg.to);
        if (target) {
          safeSend(target.ws, {
            type: msg.type,
            from: clientId,
            sdp: msg.sdp,
            candidate: msg.candidate,
          });
        }
      }
    });

    ws.on('close', () => {
      if (!joinedRoom) return;
      const room = rooms.get(joinedRoom);
      if (!room) return;
      room.clients.delete(clientId);
      if (room.clients.size === 0) {
        rooms.delete(joinedRoom);
      } else {
        if (room.meta.hostPeerId === clientId) {
          room.meta.hostPeerId = room.clients.keys().next().value ?? null;
        }
        if (room.meta.keyPeerId === clientId) {
          room.meta.keyPeerId = room.clients.keys().next().value ?? null;
        }
        assignKeyHolderIfNeeded(room);
        broadcastRoom(joinedRoom, { type: 'peer_left', id: clientId });
        sendRoomPeers(joinedRoom);
      }
    });
  });

  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: {
          server,
          path: '/__vite_hmr',
        },
        ...(process.env.DISABLE_HMR === 'true' ? { hmr: false } : {}),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`USCSS Aegis-09 Online Server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrapServer().catch((err) => {
  console.error('Failed to start multiplayer server:', err);
  process.exit(1);
});
