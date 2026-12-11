import type { RemotePeerView, WorldSyncPayload } from '../game/GameEngine';
import type { DifficultyTier, GameMode, MatchVariant, NetworkMode } from '../game/types';

export interface DiscoveredRoomInfo {
  roomCode: string;
  players: number;
  maxPlayers: number;
  targetPlayers: number;
  gameMode: GameMode;
  matchVariant: MatchVariant;
  difficulty: DifficultyTier;
}

export interface OnlineStatus {
  isOnline: boolean;
  networkMode: NetworkMode;
  lanHost: string;
  lanUrls: string[];
  discoveredRooms: DiscoveredRoomInfo[];
  serverConnected: boolean;
  checkedServer: boolean;
  roomCode: string;
  callsign: string;
  selfId: string | null;
  micEnabled: boolean;
  micError: string | null;
  isSpeaking: boolean;
  keyPeerId: string | null;
  peers: RemotePeerView[];
}

export class OnlineClient {
  private ws: WebSocket | null = null;
  private lanChannel: BroadcastChannel | null = null;
  private reconnectTimer: number | null = null;
  private discoveryTimer: number | null = null;
  private status: OnlineStatus = {
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    networkMode: 'online',
    lanHost: '',
    lanUrls: [],
    discoveredRooms: [],
    serverConnected: false,
    checkedServer: false,
    roomCode: 'AEGIS-09',
    callsign: `Crew-${Math.floor(100 + Math.random() * 899)}`,
    selfId: null,
    micEnabled: false,
    micError: null,
    isSpeaking: false,
    keyPeerId: null,
    peers: [],
  };

  private peerMap = new Map<string, RemotePeerView>();
  private rtcPeers = new Map<string, RTCPeerConnection>();
  private remoteAudios = new Map<string, HTMLAudioElement>();
  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private micMonitorTimer: number | null = null;
  private voiceOutputVolume = 0.85;
  private disposed = false;

  private onStatusChange: (status: OnlineStatus) => void;
  private onWorldPatch: (patch: Partial<WorldSyncPayload>) => void;

  constructor(
    onStatusChange: (status: OnlineStatus) => void,
    onWorldPatch: (patch: Partial<WorldSyncPayload>) => void,
  ) {
    this.onStatusChange = onStatusChange;
    this.onWorldPatch = onWorldPatch;

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlRoom = params.get('room');
      if (urlRoom) {
        this.status.roomCode = urlRoom.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'AEGIS-09';
      }
      if (params.get('lan') === '1') {
        this.status.networkMode = 'lan';
      }
      window.addEventListener('online', this.handleNetworkChange);
      window.addEventListener('offline', this.handleNetworkChange);
      this.setupLanBroadcastChannel();
      this.connect();
      this.refreshDiscovery();
      this.discoveryTimer = window.setInterval(() => this.refreshDiscovery(), 5000);
    }
  }

  private setupLanBroadcastChannel(): void {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      this.lanChannel = new BroadcastChannel('aegis09-lan-sync');
      this.lanChannel.onmessage = (ev) => {
        if (this.status.networkMode !== 'lan' || this.status.serverConnected) return;
        const msg = ev.data as Record<string, unknown>;
        if (!msg || msg.roomCode !== this.status.roomCode || msg.from === this.status.selfId) return;
        if (msg.type === 'peer_state' && msg.peer) {
          const p = msg.peer as RemotePeerView;
          this.peerMap.set(p.id, p);
          this.emitStatus();
        } else if (msg.type === 'world_patch' && msg.patch) {
          this.onWorldPatch(msg.patch as Partial<WorldSyncPayload>);
        }
      };
    } catch {
      this.lanChannel = null;
    }
  }

  private handleNetworkChange = (): void => {
    this.status.isOnline = navigator.onLine;
    if (!this.status.isOnline && this.status.networkMode === 'online') {
      this.status.serverConnected = false;
      this.status.checkedServer = true;
      this.emitStatus();
    } else {
      this.connect();
    }
  };

  public getStatus(): OnlineStatus {
    return {
      ...this.status,
      lanUrls: [...this.status.lanUrls],
      discoveredRooms: [...this.status.discoveredRooms],
      peers: Array.from(this.peerMap.values()),
    };
  }

  private emitStatus(): void {
    this.onStatusChange(this.getStatus());
  }

  public async refreshDiscovery(): Promise<void> {
    if (this.disposed || typeof fetch === 'undefined') return;
    try {
      const [lanRes, roomsRes] = await Promise.all([
        fetch('/api/lan-info').catch(() => null),
        fetch('/api/rooms').catch(() => null),
      ]);
      if (lanRes?.ok) {
        const data = (await lanRes.json()) as { lanUrls?: string[] };
        if (Array.isArray(data.lanUrls)) {
          this.status.lanUrls = data.lanUrls;
        }
      }
      if (roomsRes?.ok) {
        const data = (await roomsRes.json()) as { rooms?: DiscoveredRoomInfo[] };
        if (Array.isArray(data.rooms)) {
          this.status.discoveredRooms = data.rooms;
        }
      }
      this.emitStatus();
    } catch {
      // Ignore transient discovery errors
    }
  }

  public setNetworkMode(mode: NetworkMode, customLanHost?: string): void {
    const cleanHost = (customLanHost ?? this.status.lanHost).trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    const changed = mode !== this.status.networkMode || cleanHost !== this.status.lanHost;
    this.status.networkMode = mode;
    this.status.lanHost = cleanHost;
    if (changed && this.ws) {
      this.ws.close();
      this.ws = null;
      this.peerMap.clear();
      this.closeAllRtc();
    }
    this.connect();
    this.emitStatus();
  }

  public setRoomAndName(roomCode: string, callsign: string): void {
    const cleanRoom = roomCode.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'AEGIS-09';
    const cleanName = callsign.trim().slice(0, 18) || this.status.callsign;
    const roomChanged = cleanRoom !== this.status.roomCode;
    this.status.roomCode = cleanRoom;
    this.status.callsign = cleanName;
    if (roomChanged) {
      this.peerMap.clear();
      this.closeAllRtc();
    }
    this.sendJoin();
    this.emitStatus();
  }

  public sendRoomConfig(config: {
    gameMode?: GameMode;
    matchVariant?: MatchVariant;
    difficulty?: DifficultyTier;
    targetPlayers?: number;
    claimKey?: boolean;
    randomKey?: boolean;
  }): void {
    this.sendWs({ type: 'room_config', ...config });
  }

  public setVoiceVolume(effectiveVolume: number): void {
    this.voiceOutputVolume = Math.max(0, Math.min(1, effectiveVolume));
    this.remoteAudios.forEach((audioEl) => {
      audioEl.volume = this.voiceOutputVolume;
    });
  }

  public async toggleMic(): Promise<void> {
    if (this.status.micEnabled) {
      this.stopMic();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.status.micError = 'Microphone API unavailable in this browser.';
      this.emitStatus();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.localStream = stream;
      this.status.micEnabled = true;
      this.status.micError = null;
      this.startSpeakingDetector(stream);

      this.rtcPeers.forEach((pc, peerId) => {
        for (const track of stream.getAudioTracks()) {
          pc.addTrack(track, stream);
        }
        this.createAndSendOffer(peerId, pc).catch(() => {});
      });

      this.emitStatus();
    } catch {
      this.status.micError = 'Mic permission denied — allow microphone to speak.';
      this.status.micEnabled = false;
      this.emitStatus();
    }
  }

  private stopMic(): void {
    if (this.micMonitorTimer !== null) {
      clearInterval(this.micMonitorTimer);
      this.micMonitorTimer = null;
    }
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
      this.analyser = null;
    }
    this.status.micEnabled = false;
    this.status.isSpeaking = false;
    this.emitStatus();
  }

  private startSpeakingDetector(stream: MediaStream): void {
    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      this.audioCtx = ctx;
      this.analyser = analyser;

      const data = new Uint8Array(analyser.frequencyBinCount);
      this.micMonitorTimer = window.setInterval(() => {
        if (!this.analyser || !this.status.micEnabled) return;
        this.analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        const speakingNow = avg > 12;
        if (speakingNow !== this.status.isSpeaking) {
          this.status.isSpeaking = speakingNow;
          this.emitStatus();
        }
      }, 110);
    } catch {
      // Ignore analyser errors
    }
  }

  public connect(): void {
    if (this.disposed || typeof window === 'undefined') return;
    this.status.isOnline = navigator.onLine;
    if (!this.status.isOnline && this.status.networkMode === 'online') {
      this.status.serverConnected = false;
      this.status.checkedServer = true;
      this.emitStatus();
      return;
    }

    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const useCustomLan = this.status.networkMode === 'lan' && this.status.lanHost.length > 0;
    const proto = useCustomLan ? 'ws:' : window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = useCustomLan ? this.status.lanHost : window.location.host;
    const url = `${proto}//${host}/ws`;
    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.status.serverConnected = true;
        this.status.checkedServer = true;
        this.sendJoin();
        this.emitStatus();
      };

      ws.onmessage = (ev) => {
        this.handleWsMessage(ev.data);
      };

      ws.onclose = () => {
        this.status.serverConnected = false;
        this.status.checkedServer = true;
        this.emitStatus();
        this.scheduleReconnect();
      };

      ws.onerror = () => {
        this.status.serverConnected = false;
        this.status.checkedServer = true;
        this.emitStatus();
      };
    } catch {
      this.status.serverConnected = false;
      this.status.checkedServer = true;
      this.emitStatus();
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 3000);
  }

  private sendWs(payload: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
      } catch {
        // Ignore send errors
      }
    }
  }

  private sendJoin(): void {
    this.sendWs({
      type: 'join',
      roomCode: this.status.roomCode,
      name: this.status.callsign,
    });
  }

  public sendPlayerState(
    x: number,
    y: number,
    z: number,
    yaw: number,
    flashlightOn: boolean,
    alive: boolean,
    isKeyHunter = false,
    weapon = 'sidearm',
  ): void {
    const payload = {
      type: 'state',
      name: this.status.callsign,
      x,
      y,
      z,
      yaw,
      flashlightOn,
      alive,
      isKeyHunter,
      weapon,
      speaking: this.status.micEnabled && this.status.isSpeaking,
    };
    if (this.status.serverConnected) {
      this.sendWs(payload);
    } else if (this.status.networkMode === 'lan' && this.lanChannel) {
      this.lanChannel.postMessage({
        type: 'peer_state',
        roomCode: this.status.roomCode,
        from: this.status.selfId ?? this.status.callsign,
        peer: {
          id: this.status.selfId ?? this.status.callsign,
          ...payload,
        },
      });
    }
  }

  public sendWorldPatch(patch: Partial<WorldSyncPayload>): void {
    if (this.status.serverConnected) {
      this.sendWs({ type: 'world_patch', patch });
    } else if (this.status.networkMode === 'lan' && this.lanChannel) {
      this.lanChannel.postMessage({
        type: 'world_patch',
        roomCode: this.status.roomCode,
        from: this.status.selfId ?? this.status.callsign,
        patch,
      });
    }
  }

  private handleWsMessage(raw: unknown): void {
    if (typeof raw !== 'string') return;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    if (msg.type === 'welcome' && typeof msg.id === 'string') {
      this.status.selfId = msg.id;
      this.emitStatus();
      return;
    }

    if (msg.type === 'joined') {
      if (typeof msg.id === 'string') this.status.selfId = msg.id;
      if (msg.meta && typeof msg.meta === 'object') {
        const meta = msg.meta as { keyPeerId?: string | null };
        this.status.keyPeerId = meta.keyPeerId ?? null;
      }
      if (msg.worldState && typeof msg.worldState === 'object') {
        this.onWorldPatch(msg.worldState as Partial<WorldSyncPayload>);
      }
      this.emitStatus();
      return;
    }

    if (msg.type === 'peers' && Array.isArray(msg.peers)) {
      if (msg.meta && typeof msg.meta === 'object') {
        const meta = msg.meta as { keyPeerId?: string | null };
        this.status.keyPeerId = meta.keyPeerId ?? null;
      }
      const nextMap = new Map<string, RemotePeerView>();
      for (const item of msg.peers) {
        const p = item as RemotePeerView;
        if (!p || typeof p.id !== 'string' || p.id === this.status.selfId) continue;
        nextMap.set(p.id, p);
        if (!this.rtcPeers.has(p.id) && this.status.selfId && this.status.selfId < p.id) {
          const pc = this.ensureRtcPeer(p.id);
          this.createAndSendOffer(p.id, pc).catch(() => {});
        }
      }
      this.peerMap = nextMap;
      this.emitStatus();
      return;
    }

    if (msg.type === 'peer_state' && msg.peer && typeof msg.peer === 'object') {
      const p = msg.peer as RemotePeerView;
      if (p.id && p.id !== this.status.selfId) {
        this.peerMap.set(p.id, p);
        this.emitStatus();
      }
      return;
    }

    if (msg.type === 'peer_left' && typeof msg.id === 'string') {
      this.peerMap.delete(msg.id);
      this.closeRtcPeer(msg.id);
      this.emitStatus();
      return;
    }

    if (msg.type === 'world_patch' && msg.patch && typeof msg.patch === 'object') {
      this.onWorldPatch(msg.patch as Partial<WorldSyncPayload>);
      return;
    }

    if (msg.type === 'rtc_offer' && typeof msg.from === 'string' && msg.sdp) {
      const pc = this.ensureRtcPeer(msg.from);
      pc.setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit))
        .then(() => pc.createAnswer())
        .then((answer) => pc.setLocalDescription(answer).then(() => answer))
        .then((answer) => {
          this.sendWs({ type: 'rtc_answer', to: msg.from, sdp: answer });
        })
        .catch(() => {});
      return;
    }

    if (msg.type === 'rtc_answer' && typeof msg.from === 'string' && msg.sdp) {
      const pc = this.rtcPeers.get(msg.from);
      if (pc) {
        pc.setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit)).catch(() => {});
      }
      return;
    }

    if (msg.type === 'rtc_ice' && typeof msg.from === 'string' && msg.candidate) {
      const pc = this.rtcPeers.get(msg.from);
      if (pc) {
        pc.addIceCandidate(new RTCIceCandidate(msg.candidate as RTCIceCandidateInit)).catch(() => {});
      }
    }
  }

  private ensureRtcPeer(peerId: string): RTCPeerConnection {
    const existing = this.rtcPeers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });

    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendWs({ type: 'rtc_ice', to: peerId, candidate: ev.candidate });
      }
    };

    pc.ontrack = (ev) => {
      const [stream] = ev.streams;
      if (!stream) return;
      let audioEl = this.remoteAudios.get(peerId);
      if (!audioEl) {
        audioEl = document.createElement('audio');
        audioEl.autoplay = true;
        audioEl.style.display = 'none';
        document.body.appendChild(audioEl);
        this.remoteAudios.set(peerId, audioEl);
      }
      audioEl.srcObject = stream;
      audioEl.volume = this.voiceOutputVolume;
      audioEl.play().catch(() => {});
    };

    this.rtcPeers.set(peerId, pc);
    return pc;
  }

  private async createAndSendOffer(peerId: string, pc: RTCPeerConnection): Promise<void> {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.sendWs({ type: 'rtc_offer', to: peerId, sdp: offer });
  }

  private closeRtcPeer(peerId: string): void {
    const pc = this.rtcPeers.get(peerId);
    if (pc) {
      pc.close();
      this.rtcPeers.delete(peerId);
    }
    const audioEl = this.remoteAudios.get(peerId);
    if (audioEl) {
      audioEl.srcObject = null;
      audioEl.remove();
      this.remoteAudios.delete(peerId);
    }
  }

  private closeAllRtc(): void {
    Array.from(this.rtcPeers.keys()).forEach((id) => this.closeRtcPeer(id));
  }

  public dispose(): void {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.discoveryTimer !== null) {
      clearInterval(this.discoveryTimer);
      this.discoveryTimer = null;
    }
    if (this.lanChannel) {
      this.lanChannel.close();
      this.lanChannel = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleNetworkChange);
      window.removeEventListener('offline', this.handleNetworkChange);
    }
    this.stopMic();
    this.closeAllRtc();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
