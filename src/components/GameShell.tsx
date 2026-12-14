import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Archive,
  BookOpen,
  Compass,
  Cpu,
  Crosshair,
  Download,
  EyeOff,
  Flame,
  Gamepad2,
  Glasses,
  Globe,
  HardDrive,
  HeartPulse,
  Laptop,
  Mic,
  MicOff,
  Monitor,
  Moon,
  Package,
  Pause,
  Play,
  Radio,
  Rocket,
  RotateCcw,
  Settings,
  ShieldAlert,
  SkipForward,
  Skull,
  SlidersHorizontal,
  Smartphone,
  Tv,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { GameEngine } from '../game/GameEngine';
import type { VolumeSettings } from '../game/audio';
import { CHAPTER_DEFS, PLAYER_SPAWNS, ROOM_HALF_D, ROOM_HALF_W, SHIP_ROOMS } from '../game/levelData';
import { WEAPON_DEFS } from '../game/simulation';
import type {
  ChapterId,
  DifficultyTier,
  FpsLimit,
  GameMode,
  GamePhase,
  GameSettings,
  GraphicsQuality,
  HudSnapshot,
  MatchVariant,
  NetworkMode,
  PlatformMode,
  PlayerCount,
  PlayerHudSnapshot,
  ResolutionScale,
  SimulationOptions,
  WeaponKind,
} from '../game/types';
import { OnlineClient, type OnlineStatus } from '../net/OnlineClient';
import { PLATFORM_CONTROL_TABLE } from '../game/mobileControls';
import { AmongUsTaskModal } from './AmongUsTasks';
import { MobileTouchControls } from './MobileTouchControls';
import {
  BatteryIcon,
  BulbIcon,
  CarbineIcon,
  FlashlightIcon,
  FuseIcon,
  HandsIcon,
  KeyFaceJumpscareSvg,
  KeyHunterCrownIcon,
  RailgunIcon,
  ShotgunIcon,
  SidearmIcon,
  TaskSocketIcon,
  TitleLockupSvg,
} from './HudIcons';
import { OfflineIndicator, PWAInstallButton } from './usePWAInstall';

const PLAYER_KEY_HINTS: Record<number, { interactKey: string; controls: string }> = {
  0: {
    interactKey: 'E',
    controls: 'WASD Move · Shift Sprint · C Sneak · Click/G Hands · E Act · T Medkit · F Torch',
  },
  1: { interactKey: 'H', controls: 'IJKL Move · U/O Turn · H Act · Y Shoot · N Torch' },
  2: { interactKey: ' / ', controls: 'Arrows Move · ,/. Turn · / Act · \' Shoot · RShift Torch' },
  3: { interactKey: 'Num0', controls: 'Num8456 Move · 7/9 Turn · 0 Act · + Shoot · 1 Torch' },
};

const ALL_PLAYER_COUNTS: PlayerCount[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const ARSENAL_ORDER: WeaponKind[] = ['sidearm', 'shotgun', 'carbine', 'railgun'];

function renderWeaponIcon(kind: WeaponKind, active: boolean) {
  if (kind === 'shotgun') return <ShotgunIcon active={active} />;
  if (kind === 'carbine') return <CarbineIcon active={active} />;
  if (kind === 'railgun') return <RailgunIcon active={active} />;
  return <SidearmIcon active={active} />;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function getInitialParams(): {
  autostart: boolean;
  cutscene: boolean;
  players: PlayerCount;
  chapter: ChapterId;
  gameMode: GameMode;
  matchVariant: MatchVariant;
  networkMode: NetworkMode;
  difficulty: DifficultyTier;
  playAsKey: boolean;
} {
  if (typeof window === 'undefined') {
    return {
      autostart: false,
      cutscene: false,
      players: 1,
      chapter: 1,
      gameMode: 'story',
      matchVariant: 'coop',
      networkMode: 'online',
      difficulty: 'standard',
      playAsKey: true,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const autostart = params.get('autostart') === '1';
  const cutscene = params.get('cutscene') === '1';
  const rawP = Number(params.get('players'));
  const players: PlayerCount =
    rawP >= 1 && rawP <= 10 && Number.isInteger(rawP) ? (rawP as PlayerCount) : 1;
  const rawCh = Number(params.get('chapter'));
  const chapter: ChapterId =
    rawCh === 2 || rawCh === 3 || rawCh === 4 || rawCh === 5 || rawCh === 6 ? rawCh : 1;
  const gameMode: GameMode = params.get('mode') === 'online' ? 'online' : 'story';
  const matchVariant: MatchVariant = params.get('variant') === 'become_key' ? 'become_key' : 'coop';
  const networkMode: NetworkMode = params.get('lan') === '1' ? 'lan' : 'online';
  const rawDiff = params.get('difficulty');
  const difficulty: DifficultyTier =
    rawDiff === 'hardcore' || rawDiff === 'nightmare' ? rawDiff : 'standard';
  const playAsKey = params.get('playkey') !== '0';
  return {
    autostart,
    cutscene,
    players,
    chapter,
    gameMode,
    matchVariant,
    networkMode,
    difficulty,
    playAsKey,
  };
}

function makeDefaultPlayerHud(index: number): PlayerHudSnapshot {
  const spawn = PLAYER_SPAWNS[index] ?? PLAYER_SPAWNS[0];
  return {
    id: index,
    name: spawn.name,
    color: spawn.color,
    isBot: index >= 4,
    isKeyHunter: false,
    keySenseCooldown: 0,
    keySenseActiveTimer: 0,
    keyLungeTimer: 0,
    catchesCount: 0,
    hp: 100,
    maxHp: 100,
    stamina: 100,
    isSprinting: false,
    isSneaking: false,
    isHiding: false,
    isClimbing: false,
    climbProgress: 0,
    fuses: 0,
    alive: true,
    flashlightOn: true,
    battery: 100,
    batteries: 1,
    medkits: 0,
    medkitShieldSeconds: 0,
    hasHands: true,
    grabbedPropLabel: null,
    hasGun: false,
    weaponsUnlocked: [],
    activeWeapon: 'sidearm',
    activeSlot: 1,
    ammo: 0,
    maxAmmo: 48,
    hoverTarget: null,
    statusBanner: '',
    hurtFlash: 0,
    nearestChaserDist: 99,
    playerX: spawn.x,
    playerZ: spawn.z,
    playerYaw: spawn.yaw,
  };
}

function StarshipTopMap({
  hud,
  onlineStatus,
  compact = false,
}: {
  hud: HudSnapshot;
  onlineStatus: OnlineStatus;
  compact?: boolean;
}) {
  return (
    <div
      data-testid="top-starship-map"
      className={`rounded-md bg-[#060b16]/94 border border-sky-500/45 shadow-xl px-2 py-1 ${
        compact ? 'w-[186px]' : 'w-[252px]'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-[10px] font-mono-tabular uppercase tracking-wider text-sky-300 font-bold truncate">
          {hud.currentRoomName}
        </span>
        <span className="text-[10px] font-mono-tabular text-amber-300 shrink-0 font-bold">
          {hud.matchVariant === 'become_key'
            ? `HUNT ${hud.survivorsRemaining}/${hud.survivorsTotal}`
            : hud.exitUnlocked
              ? 'POD OPEN'
              : `CH ${hud.chapter}/${hud.totalChapters}`}
        </span>
      </div>

      <div className="w-full aspect-[360/280] rounded-xs bg-[#030712] border border-slate-700/80 overflow-hidden">
        <svg
          viewBox={`${-ROOM_HALF_W} ${-ROOM_HALF_D} ${ROOM_HALF_W * 2} ${ROOM_HALF_D * 2}`}
          className="w-full h-full block"
          aria-label="Starship Top Deck Map"
        >
          {/* Ship Hull Outline */}
          <rect
            x={-ROOM_HALF_W}
            y={-ROOM_HALF_D}
            width={ROOM_HALF_W * 2}
            height={ROOM_HALF_D * 2}
            fill="#040814"
            stroke="#38bdf8"
            strokeOpacity="0.45"
            strokeWidth="1.8"
          />

          {/* Named Spaceship Rooms */}
          {hud.rooms.map((room) => (
            <g key={room.id}>
              <rect
                x={room.minX + 1.5}
                y={room.minZ + 1.5}
                width={room.maxX - room.minX - 3}
                height={room.maxZ - room.minZ - 3}
                fill={room.isDark ? '#02040a' : room.accentColor}
                fillOpacity={room.isDark ? '0.85' : '0.1'}
                stroke={room.accentColor}
                strokeOpacity={room.isDark ? '0.65' : '0.45'}
                strokeWidth="1.2"
              />
              <text
                x={(room.minX + room.maxX) * 0.5}
                y={room.minZ + 9.8}
                textAnchor="middle"
                fill={room.accentColor}
                fillOpacity="0.95"
                fontSize="5.3"
                fontFamily="JetBrains Mono, monospace"
                fontWeight="700"
              >
                {room.shortName}
              </text>
            </g>
          ))}

          {/* Sector Blast Doors (Red Locked / Emerald Open) */}
          {hud.doors.map((door) => {
            const w = door.orientation === 'x' ? 9 : 2.6;
            const h = door.orientation === 'z' ? 9 : 2.6;
            return (
              <rect
                key={door.id}
                x={door.x - w * 0.5}
                y={door.z - h * 0.5}
                width={w}
                height={h}
                fill={door.locked ? '#ef4444' : '#10b981'}
                stroke="#030712"
                strokeWidth="0.9"
              />
            );
          })}

          {/* Weight Pressure Plates (Amber Pending / Emerald Locked) */}
          {hud.pressurePlates.map((plate) => (
            <rect
              key={plate.id}
              x={plate.x - 2.6}
              y={plate.z - 2.6}
              width={5.2}
              height={5.2}
              fill={plate.activated ? '#10b981' : '#f59e0b'}
              stroke="#ffffff"
              strokeWidth="0.7"
            />
          ))}

          {/* Movable Cargo & Interactive Props */}
          {hud.movableProps.map((prop) => (
            <rect
              key={prop.id}
              x={prop.x - 1.5}
              y={prop.z - 1.5}
              width={3.0}
              height={3.0}
              fill={`#${prop.colorHex.toString(16).padStart(6, '0')}`}
              stroke="#030712"
              strokeWidth="0.5"
            />
          ))}

          {/* Hiding Lockers & Cryo-Pods */}
          {hud.hidingSpots.map((spot) => (
            <circle
              key={spot.id}
              cx={spot.x}
              cy={spot.z}
              r={2.0}
              fill={spot.kind === 'cryopod' ? '#22d3ee' : '#64748b'}
              stroke="#030712"
              strokeWidth="0.7"
            />
          ))}

          {/* Climbable Scaffolding Towers */}
          {hud.climbRigs.map((rig) => (
            <polygon
              key={rig.id}
              points={`${rig.x},${rig.z - 3.8} ${rig.x + 3.8},${rig.z} ${rig.x},${rig.z + 3.8} ${rig.x - 3.8},${rig.z}`}
              fill={rig.fuseCollected ? '#475569' : '#facc15'}
              stroke="#030712"
              strokeWidth="0.9"
            />
          ))}

          {/* Ship Task Consoles */}
          {hud.tasks.map((task) => (
            <g key={task.id} transform={`translate(${task.x}, ${task.z})`}>
              <rect
                x={-3.4}
                y={-3.4}
                width={6.8}
                height={6.8}
                rx={1.5}
                fill={task.completed ? '#10b981' : '#f59e0b'}
                stroke="#030712"
                strokeWidth="1.0"
              />
            </g>
          ))}

          {/* Power Room Flashlight Charger */}
          <g transform={`translate(${hud.charger.x}, ${hud.charger.z})`}>
            <circle r={4.2} fill="#10b981" stroke="#030712" strokeWidth="1.1" />
            <path d="M-1 -2.4 L1.4 -2.4 L0.2 -0.2 L2 -0.2 L-1.2 2.8 L-0.2 0.4 L-1.8 0.4 Z" fill="#030712" />
          </g>

          {/* Escape Guide Vance + Objective Waypoint Halo */}
          <circle
            cx={hud.guide.x}
            cy={hud.guide.z}
            r={3.0}
            fill="#38bdf8"
            stroke="#ffffff"
            strokeWidth="0.9"
          />
          <circle
            cx={hud.guide.waypointX}
            cy={hud.guide.waypointZ}
            r={6.2}
            fill="none"
            stroke="#facc15"
            strokeWidth="1.4"
            strokeDasharray="2.5 2"
          />

          {/* Escape Pod Airlock */}
          <rect
            x={hud.exitDoor.x - 3.6}
            y={hud.exitDoor.z - 3.6}
            width={7.2}
            height={4.0}
            fill={hud.exitUnlocked ? '#10b981' : '#38bdf8'}
          />

          {/* Online & LAN Remote Crew Dots */}
          {onlineStatus.peers.map((peer) => (
            <circle
              key={peer.id}
              cx={peer.x}
              cy={peer.z}
              r={peer.isKeyHunter ? 4.8 : 3.4}
              fill={peer.isKeyHunter ? '#ef4444' : peer.speaking ? '#34d399' : '#22d3ee'}
              stroke={peer.isKeyHunter ? '#facc15' : '#ffffff'}
              strokeWidth="1.2"
            />
          ))}

          {/* Live 1-10 Player Dots + Key Hunter Crown/Heat-Sense Ping */}
          {hud.playersHud.map((p) => {
            const deg = (-p.playerYaw * 180) / Math.PI;
            const showSurvivorPing = hud.keySenseActive && !p.isKeyHunter && p.alive;
            return (
              <g key={p.id} transform={`translate(${p.playerX}, ${p.playerZ}) rotate(${deg})`}>
                {showSurvivorPing && (
                  <circle r={9.5} fill="none" stroke="#facc15" strokeWidth="1.4" strokeOpacity="0.85" />
                )}
                {p.isKeyHunter ? (
                  <>
                    <polygon points="0,-10 5.5,3 -5.5,3" fill="#ef4444" stroke="#facc15" strokeWidth="1.2" />
                    <circle r={5.2} fill="#ef4444" stroke="#facc15" strokeWidth="1.4" />
                  </>
                ) : (
                  <>
                    <polygon points="0,-7.5 3.6,2.5 -3.6,2.5" fill={p.alive ? p.color : '#f43f5e'} />
                    <circle
                      r={3.5}
                      fill={p.alive ? p.color : '#f43f5e'}
                      stroke="#030712"
                      strokeWidth="1.1"
                    />
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {hud.currentRoomDark && (
        <div
          data-testid="dark-sector-badge"
          className="mt-1 flex items-center justify-center gap-1 text-[9.5px] font-mono-tabular uppercase tracking-wider text-rose-300 font-bold"
        >
          <Moon className="w-2.5 h-2.5" />
          <span>Dark Sector · Torch Required</span>
        </div>
      )}
    </div>
  );
}

export function GameShell() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const onlineRef = useRef<OnlineClient | null>(null);
  const initialRef = useRef(getInitialParams());
  const applyingPatchRef = useRef(false);

  const initialPhase: GamePhase = initialRef.current.cutscene
    ? 'cutscene'
    : initialRef.current.autostart
      ? 'playing'
      : 'title';

  const [gameMode, setGameMode] = useState<GameMode>(initialRef.current.gameMode);
  const [matchVariant, setMatchVariant] = useState<MatchVariant>(initialRef.current.matchVariant);
  const [networkMode, setNetworkMode] = useState<NetworkMode>(initialRef.current.networkMode);
  const [difficulty, setDifficulty] = useState<DifficultyTier>(initialRef.current.difficulty);
  const [playAsKey, setPlayAsKey] = useState<boolean>(initialRef.current.playAsKey);
  const [selectedPlayers, setSelectedPlayers] = useState<PlayerCount>(initialRef.current.players);
  const [selectedChapter, setSelectedChapter] = useState<ChapterId>(initialRef.current.chapter);
  const [phase, setPhase] = useState<GamePhase>(initialPhase);
  const [muted, setMuted] = useState(false);
  const [showMixer, setShowMixer] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'graphics' | 'platform' | 'audio' | 'builds'>('graphics');
  const [showStoryArchive, setShowStoryArchive] = useState(false);
  const [vrSupported, setVrSupported] = useState(false);
  const [vrFreeHand, setVrFreeHand] = useState(false);
  const [vrMessage, setVrMessage] = useState<string | null>(null);
  const [gamepadCount, setGamepadCount] = useState(0);
  const [settings, setSettings] = useState<GameSettings>({
    graphicsQuality: 'high',
    rayTracing: false,
    fpsLimit: 60,
    resolutionScale: 1.0,
    platformMode: 'pc',
    touchControls: false,
    fov: 72,
    masterVolume: 0.85,
    sfxVolume: 0.9,
    voiceVolume: 0.9,
    muted: false,
  });
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [volumes, setVolumes] = useState<VolumeSettings>({
    master: 0.85,
    sfx: 0.9,
    voice: 0.9,
  });

  const [onlineStatus, setOnlineStatus] = useState<OnlineStatus>({
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    networkMode: initialRef.current.networkMode,
    lanHost: '',
    lanUrls: [],
    discoveredRooms: [],
    serverConnected: false,
    checkedServer: false,
    roomCode: 'AEGIS-09',
    callsign: 'Survivor-1',
    selfId: null,
    micEnabled: false,
    micError: null,
    isSpeaking: false,
    keyPeerId: null,
    peers: [],
  });
  const [roomCodeInput, setRoomCodeInput] = useState('AEGIS-09');
  const [callsignInput, setCallsignInput] = useState('Survivor-1');
  const [lanHostInput, setLanHostInput] = useState('');

  const [hud, setHud] = useState<HudSnapshot>(() => {
    const count = initialRef.current.players;
    const ch = initialRef.current.chapter;
    const chDef = CHAPTER_DEFS[ch - 1] ?? CHAPTER_DEFS[0];
    const playersHud = Array.from({ length: count }, (_, i) => makeDefaultPlayerHud(i));
    return {
      phase: initialPhase,
      gameMode: initialRef.current.gameMode,
      matchVariant: initialRef.current.matchVariant,
      difficulty: initialRef.current.difficulty,
      playerCount: count,
      localSplitCount: Math.min(4, count) as 1 | 2 | 3 | 4,
      chapter: ch,
      totalChapters: CHAPTER_DEFS.length,
      chapterTitle: chDef.title,
      chapterSubtitle: chDef.subtitle,
      chapterObjective: chDef.objectiveSummary,
      introTime: 0,
      outcome: initialPhase === 'cutscene' ? 'victory' : null,
      keyOutcomeReason: null,
      isPlayerKey: initialRef.current.matchVariant === 'become_key' && initialRef.current.playAsKey,
      keySenseActive: false,
      keySenseCooldown: 0,
      catchesCount: 0,
      survivorsRemaining: count > 1 ? count - 1 : 0,
      survivorsTotal: count > 1 ? count - 1 : 0,
      hp: 100,
      maxHp: 100,
      stamina: 100,
      isSprinting: false,
      isSneaking: false,
      isHiding: false,
      isClimbing: false,
      climbProgress: 0,
      fuses: 0,
      hasHands: true,
      grabbedPropLabel: null,
      powerSupply: 100,
      battery: 100,
      batteries: 1,
      medkits: 0,
      medkitShieldSeconds: 0,
      roomLightsOn: false,
      flashlightOn: true,
      hasGun: ch > 1,
      weaponsUnlocked: ch > 1 ? ['sidearm'] : [],
      activeWeapon: 'sidearm',
      activeSlot: 1,
      ammo: ch > 1 ? 8 : 0,
      maxAmmo: 48,
      tasksCompleted: 0,
      totalTasks: 6,
      tasks: [],
      doors: [],
      climbRigs: [],
      hidingSpots: [],
      movableProps: [],
      pressurePlates: [],
      storyLogs: [],
      activeTask: null,
      charger: {
        id: 'charger-power',
        name: 'Flashlight Charging Dock',
        roomId: 'power',
        x: 138,
        z: -20,
        rotationY: -Math.PI * 0.5,
      },
      guide: {
        id: 'guide-vance',
        name: 'Cmdr. Marcus Vance',
        role: 'Ship Escape Officer',
        x: -14,
        z: -10,
        rotationY: 0.75,
        activeTip: 'Grab crates by hand for Weight Pads and raid Security Armory for weapons.',
        waypointX: 6,
        waypointZ: 12,
        waypointLabel: 'Bridge Pressure Plate',
      },
      rooms: SHIP_ROOMS,
      currentRoomName: 'Command Bridge',
      currentRoomDark: false,
      drawersOpenedCount: 0,
      totalDrawers: 60,
      chasersNeutralized: 0,
      isChased: false,
      nearRedAlert: false,
      keyHuntingAlert: false,
      jumpscareActive: false,
      jumpscareTimer: 0,
      jumpscareChaserName: null,
      cutsceneTime: 0,
      cutsceneAct: 'launch',
      elapsedTime: 0,
      hoverTarget: null,
      statusBanner: '',
      activeStoryCaption: '',
      activeDialog: null,
      dialogQueueCount: 0,
      nearestChaserDist: 99,
      playerX: playersHud[0].playerX,
      playerZ: playersHud[0].playerZ,
      playerYaw: playersHud[0].playerYaw,
      exitDoor: { x: 132, z: 139.85, unlocked: false },
      exitUnlocked: false,
      hurtFlash: 0,
      playersHud,
    };
  });

  const latestHudRef = useRef<HudSnapshot>(hud);
  latestHudRef.current = hud;

  const currentOptions = useCallback(
    (overrides: Partial<SimulationOptions> = {}): SimulationOptions => {
      const nextMode = overrides.gameMode ?? gameMode;
      const nextLocalSplit: 1 | 2 | 3 | 4 =
        overrides.localSplitCount ??
        (nextMode === 'online' || selectedPlayers > 4 ? 1 : (selectedPlayers as 1 | 2 | 3 | 4));
      return {
        gameMode: nextMode,
        matchVariant: overrides.matchVariant ?? matchVariant,
        difficulty: overrides.difficulty ?? difficulty,
        playAsKey: overrides.playAsKey ?? playAsKey,
        localSplitCount: nextLocalSplit,
      };
    },
    [gameMode, matchVariant, difficulty, playAsKey, selectedPlayers],
  );

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const init = initialRef.current;
    const startPhase: GamePhase = init.cutscene ? 'cutscene' : init.autostart ? 'playing' : 'title';
    const initLocalSplit: 1 | 2 | 3 | 4 =
      init.gameMode === 'online' || init.players > 4 ? 1 : (init.players as 1 | 2 | 3 | 4);
    const engine = new GameEngine(
      container,
      startPhase,
      init.players,
      (nextHud) => setHud(nextHud),
      (nextPhase) => setPhase(nextPhase),
      init.chapter,
      (err) => setVoiceError(err),
      {
        gameMode: init.gameMode,
        matchVariant: init.matchVariant,
        difficulty: init.difficulty,
        playAsKey: init.playAsKey,
        localSplitCount: initLocalSplit,
      },
    );
    engineRef.current = engine;
    const loadedSettings = engine.getSettings();
    setSettings(loadedSettings);
    setVolumes({
      master: loadedSettings.masterVolume,
      sfx: loadedSettings.sfxVolume,
      voice: loadedSettings.voiceVolume,
    });
    setMuted(loadedSettings.muted);
    engine.setMuted(loadedSettings.muted);
    setVrSupported(engine.isVrSupported());
    setVrFreeHand(engine.isVrFreeHandMode());
    engine.setOnVrFreeHandChange((active) => setVrFreeHand(active));
    setGamepadCount(engine.getGamepadConnectedCount());

    const online = new OnlineClient(
      (nextOnline) => {
        setOnlineStatus(nextOnline);
        engineRef.current?.setRemotePeers(nextOnline.peers);
      },
      (patch) => {
        applyingPatchRef.current = true;
        engineRef.current?.applyWorldSyncState(patch);
        window.setTimeout(() => {
          applyingPatchRef.current = false;
        }, 40);
      },
    );
    onlineRef.current = online;
    setRoomCodeInput(online.getStatus().roomCode);
    setCallsignInput(online.getStatus().callsign);

    return () => {
      online.dispose();
      onlineRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Poll connected DualSense / Console controllers cleanly
  useEffect(() => {
    const syncPads = () => {
      setGamepadCount(engineRef.current?.getGamepadConnectedCount() ?? 0);
    };
    window.addEventListener('gamepadconnected', syncPads);
    window.addEventListener('gamepaddisconnected', syncPads);
    const id = showSettings || settings.platformMode === 'console' ? window.setInterval(syncPads, 900) : null;
    return () => {
      window.removeEventListener('gamepadconnected', syncPads);
      window.removeEventListener('gamepaddisconnected', syncPads);
      if (id !== null) window.clearInterval(id);
    };
  }, [showSettings, settings.platformMode]);

  const handleUpdateSettings = useCallback((patch: Partial<GameSettings>) => {
    const next = engineRef.current?.updateSettings(patch);
    if (next) {
      setSettings(next);
    } else {
      setSettings((prev) => ({ ...prev, ...patch }));
    }
  }, []);

  const handleLaunchVr = useCallback(async () => {
    setVrMessage(null);
    const ok = await engineRef.current?.enterVrSession();
    if (ok) {
      setSettings(engineRef.current!.getSettings());
      setShowSettings(false);
    } else {
      handleUpdateSettings({ platformMode: 'vr' });
      setVrMessage(
        'VR Stereo Profile activated (92° wide FOV). Connect a WebXR headset or Quest Link to bind immersive tracking.',
      );
    }
  }, [handleUpdateSettings]);

  // Sync Audio Mixer Volumes & Mute to GameEngine, WebRTC Voice Audio, & persistent GameSettings
  useEffect(() => {
    engineRef.current?.setVolumes(volumes);
    engineRef.current?.updateSettings({
      masterVolume: volumes.master,
      sfxVolume: volumes.sfx,
      voiceVolume: volumes.voice,
      muted,
    });
    onlineRef.current?.setVoiceVolume(muted ? 0 : volumes.master * volumes.voice);
  }, [volumes, muted]);

  // Periodically send live player coordinates, flashlight, & Key Hunter state to squadmates
  useEffect(() => {
    const id = window.setInterval(() => {
      const h = latestHudRef.current;
      if (h.phase === 'playing') {
        onlineRef.current?.sendPlayerState(
          h.playerX,
          1.62,
          h.playerZ,
          h.playerYaw,
          h.flashlightOn,
          h.hp > 0,
          h.isPlayerKey,
          h.activeWeapon,
        );
      }
    }, 110);
    return () => window.clearInterval(id);
  }, []);

  // Broadcast world progression milestones (tasks, doors, pressure plates) to connected room
  const unlockedDoorCount = hud.doors.filter((d) => !d.locked).length;
  const activatedPlateCount = hud.pressurePlates.filter((p) => p.activated).length;
  useEffect(() => {
    if (phase !== 'playing' || applyingPatchRef.current || !engineRef.current) return;
    onlineRef.current?.sendWorldPatch(engineRef.current.getWorldSyncState());
  }, [phase, hud.tasksCompleted, unlockedDoorCount, activatedPlateCount]);

  const handleCompleteTask = useCallback(() => {
    if (!hud.activeTask) return;
    engineRef.current?.completeTask(hud.activeTask.id);
  }, [hud.activeTask]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (phase === 'chapter_clear' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        engineRef.current?.advanceChapter();
        return;
      }

      if (e.code === 'KeyM' && !e.repeat) {
        setMuted((prev) => {
          const next = !prev;
          engineRef.current?.setMuted(next);
          return next;
        });
      }

      if (e.code === 'KeyV' && !e.repeat) {
        onlineRef.current?.toggleMic();
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [phase]);

  const handleSelectMode = (nextMode: GameMode, e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    setGameMode(nextMode);
    if (nextMode === 'story') {
      setMatchVariant('coop');
      const localSplit = (selectedPlayers > 4 ? 1 : selectedPlayers) as 1 | 2 | 3 | 4;
      engineRef.current?.setOptions({ gameMode: 'story', matchVariant: 'coop', localSplitCount: localSplit });
    } else {
      const nextP: PlayerCount = selectedPlayers < 2 ? 10 : selectedPlayers;
      setSelectedPlayers(nextP);
      engineRef.current?.setOptions({ gameMode: 'online', matchVariant, localSplitCount: 1 });
      engineRef.current?.setPlayerCount(nextP);
      onlineRef.current?.sendRoomConfig({ gameMode: 'online', matchVariant, targetPlayers: nextP });
    }
  };

  const handleSelectVariant = (nextVar: MatchVariant, e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    setGameMode('online');
    setMatchVariant(nextVar);
    const nextP: PlayerCount = nextVar === 'become_key' && selectedPlayers < 2 ? 10 : selectedPlayers;
    setSelectedPlayers(nextP);
    engineRef.current?.setOptions({ gameMode: 'online', matchVariant: nextVar, playAsKey, localSplitCount: 1 });
    engineRef.current?.setPlayerCount(nextP);
    onlineRef.current?.sendRoomConfig({
      gameMode: 'online',
      matchVariant: nextVar,
      targetPlayers: nextP,
      claimKey: nextVar === 'become_key' && playAsKey,
    });
  };

  const handleSelectNetworkMode = (nextNet: NetworkMode, e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    setNetworkMode(nextNet);
    onlineRef.current?.setNetworkMode(nextNet, lanHostInput);
    onlineRef.current?.refreshDiscovery();
  };

  const handleSelectDifficulty = (nextDiff: DifficultyTier, e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    setDifficulty(nextDiff);
    engineRef.current?.setOptions({ difficulty: nextDiff });
    onlineRef.current?.sendRoomConfig({ difficulty: nextDiff });
  };

  const handleSelectPlayers = (count: PlayerCount, e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    setSelectedPlayers(count);
    const localSplit = (gameMode === 'online' || count > 4 ? 1 : count) as 1 | 2 | 3 | 4;
    engineRef.current?.setOptions({ localSplitCount: localSplit });
    engineRef.current?.setPlayerCount(count);
    onlineRef.current?.sendRoomConfig({ targetPlayers: count });
  };

  const handleSelectChapter = (chapter: ChapterId, e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    setSelectedChapter(chapter);
    engineRef.current?.setChapter(chapter);
  };

  const handleStart = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    const localSplit = (gameMode === 'online' || selectedPlayers > 4 ? 1 : selectedPlayers) as 1 | 2 | 3 | 4;
    engineRef.current?.startGame(selectedPlayers, selectedChapter, currentOptions({ localSplitCount: localSplit }));
  };

  const handleRestart = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    engineRef.current?.restartGame(hud.playerCount, hud.chapter, currentOptions());
  };

  const handleResume = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    engineRef.current?.setPhase('playing');
  };

  const handleTitle = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.currentTarget.blur();
    engineRef.current?.returnToTitle();
  };

  const handleToggleMute = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      return next;
    });
  };

  const handleSyncRoom = () => {
    if (networkMode === 'lan') {
      onlineRef.current?.setNetworkMode('lan', lanHostInput);
    }
    onlineRef.current?.setRoomAndName(roomCodeInput, callsignInput);
  };

  const chaserAlert = phase === 'playing' && (hud.nearRedAlert || hud.isChased || hud.keyHuntingAlert);
  const dangerOpacity =
    hud.localSplitCount === 1
      ? hud.isPlayerKey
        ? 0.24
        : hud.hurtFlash > 0
          ? 0.68
          : (hud.nearRedAlert || hud.nearestChaserDist < 6.8) && !hud.isHiding
            ? Math.min(0.54, (7.0 - hud.nearestChaserDist) * 0.082)
            : hud.keyHuntingAlert && !hud.isHiding
              ? 0.16
              : 0
      : 0;

  const activeChapterDef = CHAPTER_DEFS[selectedChapter - 1] ?? CHAPTER_DEFS[0];
  const nextChapterDef = CHAPTER_DEFS[hud.chapter] ?? null;
  const internetBlocked =
    gameMode === 'online' &&
    networkMode === 'online' &&
    (!onlineStatus.isOnline || (onlineStatus.checkedServer && !onlineStatus.serverConnected));

  const introCaption =
    hud.introTime < 3.2
      ? 'LOGISTICS FEED · 2011 JUPITER ORBIT: USCSS Aegis-09 (360m Dreadnought) went dark 4 hours ago after a catastrophic Vault Deck breach.'
      : hud.introTime < 6.4
        ? 'WARNING: Giant Keys turn RED within 6.8m before spotting you at 3 FEET! Raid Security Armory for Shotgun, Carbine & Railgun.'
        : 'MISSION ORDERS: Follow Commander Vance, recover Project Keymaker Black-Box Logs, or hunt survivors in 10-Player Become the Key!';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#050914]">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={mountRef}
        data-testid="game-viewport"
        className="absolute inset-0 w-full h-full"
      />

      {/* INTERNET-REQUIRED GATE (Only when Online Relay Mode fails; Story & Local LAN never blocked) */}
      {internetBlocked && (
        <div
          data-testid="internet-required-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#03060f]/94 p-4"
        >
          <div className="w-full max-w-md rounded-lg bg-[#0b1326] border-2 border-rose-500 p-6 text-center shadow-2xl">
            <div className="mx-auto w-12 h-12 rounded-full bg-rose-500/20 border border-rose-400 flex items-center justify-center text-rose-400 mb-3">
              <WifiOff className="w-6 h-6" />
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              Online Relay Disconnected
            </h2>
            <p className="mt-2 text-xs md:text-sm text-slate-300 leading-relaxed">
              Online Relay Mode requires an internet connection to the WebSocket relay. Switch to
              <strong> Story Mode</strong> or <strong>Local LAN Mode</strong> to play offline or on your home Wi-Fi!
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onlineRef.current?.connect()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry Online
              </button>
              <button
                type="button"
                onClick={() => handleSelectNetworkMode('lan')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-xs cursor-pointer"
              >
                <Laptop className="w-3.5 h-3.5" />
                Switch to LAN
              </button>
              <button
                type="button"
                onClick={() => handleSelectMode('story')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-xs cursor-pointer"
              >
                <Rocket className="w-3.5 h-3.5" />
                Story Mode
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hiding Locker / Cryo-Pod Dark Louvered Peephole Slit Overlay */}
      {phase === 'playing' && hud.localSplitCount === 1 && hud.isHiding && (
        <div
          data-testid="hiding-slits-overlay"
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10 flex justify-between"
        >
          <div className="w-[18%] h-full bg-[#02050c]/92 border-r-2 border-slate-700/80" />
          <div className="flex-1 h-full shadow-[inset_0_0_95px_36px_rgba(2,5,12,0.9)]" />
          <div className="w-[18%] h-full bg-[#02050c]/92 border-l-2 border-slate-700/80" />
        </div>
      )}

      {/* 1P Peripheral Danger / Crimson Key-Hunter Vignette */}
      {dangerOpacity > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 transition-opacity duration-150"
          style={{
            boxShadow: `inset 0 0 120px 32px rgba(239, 68, 68, ${dangerOpacity.toFixed(2)})`,
          }}
        />
      )}

      {/* TERRIFYING ANIMATED JUMPSCARE OVERLAY */}
      {hud.jumpscareActive && (
        <div
          data-testid="jumpscare-overlay"
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center animate-jumpscare-strobe"
          style={{
            boxShadow: 'inset 0 0 200px 80px rgba(220, 38, 38, 0.96)',
          }}
        >
          <div className="animate-jumpscare-shake flex flex-col items-center">
            <div className="animate-jumpscare-lunge flex flex-col items-center">
              <KeyFaceJumpscareSvg />
              <div className="mt-2 px-5 py-1.5 rounded bg-rose-600 border-2 border-amber-300 text-white font-display font-black text-xl tracking-[0.22em] uppercase shadow-2xl">
                ONE-SHOT BREACH BY {hud.jumpscareChaserName ?? 'GIANT KEY'}!
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TITLE SCREEN · TWO MODES (STORY / ONLINE) · LOCAL LAN · 1-10 PLAYERS · BECOME THE KEY */}
      {phase === 'title' && (
        <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 md:p-6 overflow-y-auto pointer-events-none bg-gradient-to-r from-[#040812]/96 via-[#040812]/78 to-transparent">
          <div className="max-w-[740px] my-auto pointer-events-auto">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <TitleLockupSvg />
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="online-status-badge"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-mono-tabular font-bold whitespace-nowrap shrink-0 ${
                    networkMode === 'lan'
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                      : onlineStatus.serverConnected
                        ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                        : 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                  }`}
                >
                  {networkMode === 'lan' ? <Laptop className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
                  {networkMode === 'lan'
                    ? `LOCAL LAN · ${onlineStatus.peers.length + 1} IN ROOM`
                    : onlineStatus.serverConnected
                      ? `ONLINE · ${onlineStatus.peers.length + 1} IN ROOM`
                      : 'RELAY STANDBY'}
                </span>
                <button
                  type="button"
                  data-testid="open-story-btn"
                  onClick={() => setShowStoryArchive(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0b1020] border border-slate-700 hover:border-amber-400 text-xs font-mono-tabular text-amber-200 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                  Story Logs ({hud.storyLogs.length})
                </button>
                <button
                  type="button"
                  data-testid="open-settings-btn"
                  onClick={() => {
                    setSettingsTab('graphics');
                    setShowSettings(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0b1020] border border-slate-700 hover:border-sky-400 text-xs font-mono-tabular text-sky-200 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Settings className="w-3.5 h-3.5 text-sky-400" />
                  Settings
                </button>
                <button
                  type="button"
                  data-testid="title-mixer-toggle"
                  onClick={() => setShowMixer((s) => !s)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0b1020] border border-slate-700 hover:border-sky-400 text-xs font-mono-tabular text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
                  Audio
                </button>
              </div>
            </div>

            {/* PRIMARY TWO-MODE SWITCHER: STORY MODE VS ONLINE MODE */}
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="mode-story-btn"
                aria-pressed={gameMode === 'story'}
                onClick={(e) => handleSelectMode('story', e)}
                className={`px-3.5 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                  gameMode === 'story'
                    ? 'bg-sky-500/25 border-sky-400 text-white shadow-lg'
                    : 'bg-[#0b1020]/90 border-slate-700 text-slate-300 hover:border-sky-400/50'
                }`}
              >
                <div className="flex items-center gap-2 font-display font-bold text-sm">
                  <Rocket className="w-4 h-4 text-sky-300" />
                  <span>Story Mode</span>
                </div>
                <div className="text-[11px] text-slate-300">
                  6-Chapter Campaign · 360m Ship · 8 Black-Box Logs
                </div>
              </button>

              <button
                type="button"
                data-testid="mode-online-btn"
                aria-pressed={gameMode === 'online'}
                onClick={(e) => handleSelectMode('online', e)}
                className={`px-3.5 py-2 rounded-md border text-left transition-colors cursor-pointer ${
                  gameMode === 'online'
                    ? 'bg-rose-500/25 border-rose-400 text-white shadow-lg'
                    : 'bg-[#0b1020]/90 border-slate-700 text-slate-300 hover:border-rose-400/50'
                }`}
              >
                <div className="flex items-center gap-2 font-display font-bold text-sm">
                  <Globe className="w-4 h-4 text-rose-300" />
                  <span>Online &amp; LAN Mode (1–10P)</span>
                </div>
                <div className="text-[11px] text-slate-300">
                  Become the Key Hunt · Co-Op Squads · Local LAN
                </div>
              </button>
            </div>

            {/* STORY MODE: 6-CHAPTER SELECTOR | ONLINE MODE: VARIANT & LAN ROOMS */}
            {gameMode === 'story' ? (
              <div className="mt-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular uppercase tracking-wider text-sky-300 mb-1.5">
                  <span className="shrink-0">Starting Chapter (6 Chapters · 360m Ship)</span>
                  <span className="text-slate-400 normal-case truncate">{activeChapterDef.objectiveSummary}</span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {CHAPTER_DEFS.map((ch) => {
                    const active = selectedChapter === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        data-testid={`select-chapter-${ch.id}`}
                        aria-pressed={active}
                        onClick={(e) => handleSelectChapter(ch.id, e)}
                        className={`px-2 py-1.5 rounded-md border text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-sky-500/25 border-sky-400 text-white shadow'
                            : 'bg-[#0b1020]/90 border-slate-700 text-slate-300 hover:border-sky-400/50'
                        }`}
                      >
                        <div className="text-[10px] font-mono-tabular uppercase text-amber-300 font-bold">
                          Ch {ch.id}
                        </div>
                        <div className="text-[11px] font-display font-bold leading-tight truncate">
                          {ch.title.replace(/^Chapter \d+\s*·\s*/, '')}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="variant-become-key-btn"
                    aria-pressed={matchVariant === 'become_key'}
                    onClick={(e) => handleSelectVariant('become_key', e)}
                    className={`px-3 py-2 rounded-md border text-left cursor-pointer ${
                      matchVariant === 'become_key'
                        ? 'bg-rose-600/25 border-rose-400 text-white shadow'
                        : 'bg-[#0b1020]/90 border-slate-700 text-slate-300 hover:border-rose-400/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-display font-bold text-xs text-rose-200">
                        <KeyHunterCrownIcon active={matchVariant === 'become_key'} />
                        BECOME THE KEY (1–10P)
                      </span>
                      <span className="text-[10px] font-mono-tabular text-amber-300 font-bold">
                        1 KEY vs 9
                      </span>
                    </div>
                    <div className="text-[10.5px] text-slate-300 mt-0.5">
                      One player is the 5m Giant Key hunting armed survivors!
                    </div>
                  </button>

                  <button
                    type="button"
                    data-testid="variant-coop-btn"
                    aria-pressed={matchVariant === 'coop'}
                    onClick={(e) => handleSelectVariant('coop', e)}
                    className={`px-3 py-2 rounded-md border text-left cursor-pointer ${
                      matchVariant === 'coop'
                        ? 'bg-cyan-500/25 border-cyan-400 text-white shadow'
                        : 'bg-[#0b1020]/90 border-slate-700 text-slate-300 hover:border-cyan-400/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-display font-bold text-xs text-cyan-200">
                        <Users className="w-3.5 h-3.5" />
                        CO-OP SQUAD ESCAPE (1–10P)
                      </span>
                      <span className="text-[10px] font-mono-tabular text-cyan-300 font-bold">
                        PVE SQUAD
                      </span>
                    </div>
                    <div className="text-[10.5px] text-slate-300 mt-0.5">
                      Team up to unlock bulkhead doors &amp; defeat AI Giant Keys!
                    </div>
                  </button>
                </div>

                {matchVariant === 'become_key' && (
                  <div className="flex flex-wrap items-center gap-2 p-2 rounded-md bg-[#120810]/90 border border-rose-500/45">
                    <span className="text-[11px] font-mono-tabular uppercase text-rose-300 font-bold mr-1">
                      Your Role:
                    </span>
                    <button
                      type="button"
                      data-testid="role-key-btn"
                      onClick={() => {
                        setPlayAsKey(true);
                        engineRef.current?.setOptions({ playAsKey: true });
                        onlineRef.current?.sendRoomConfig({ claimKey: true });
                      }}
                      className={`px-2.5 py-1 rounded border text-xs font-display font-bold cursor-pointer ${
                        playAsKey
                          ? 'bg-rose-600 border-amber-300 text-white'
                          : 'bg-[#080d1a] border-slate-700 text-slate-300'
                      }`}
                    >
                      Play as Giant Key Hunter
                    </button>
                    <button
                      type="button"
                      data-testid="role-survivor-btn"
                      onClick={() => {
                        setPlayAsKey(false);
                        engineRef.current?.setOptions({ playAsKey: false });
                        onlineRef.current?.sendRoomConfig({ claimKey: false });
                      }}
                      className={`px-2.5 py-1 rounded border text-xs font-display font-bold cursor-pointer ${
                        !playAsKey
                          ? 'bg-sky-600 border-sky-300 text-white'
                          : 'bg-[#080d1a] border-slate-700 text-slate-300'
                      }`}
                    >
                      Play as Armed Survivor
                    </button>
                  </div>
                )}

                {/* NETWORK MODE: ONLINE RELAY vs LOCAL LAN MODE + LAN IP HOSTING */}
                <div className="p-2.5 rounded-md bg-[#0b1020]/90 border border-slate-800 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="net-online-btn"
                        onClick={(e) => handleSelectNetworkMode('online', e)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-mono-tabular font-bold cursor-pointer ${
                          networkMode === 'online'
                            ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                            : 'bg-[#050914] border-slate-700 text-slate-400'
                        }`}
                      >
                        <Globe className="w-3 h-3" />
                        Online Relay
                      </button>
                      <button
                        type="button"
                        data-testid="net-lan-btn"
                        onClick={(e) => handleSelectNetworkMode('lan', e)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-mono-tabular font-bold cursor-pointer ${
                          networkMode === 'lan'
                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                            : 'bg-[#050914] border-slate-700 text-slate-400'
                        }`}
                      >
                        <Laptop className="w-3 h-3" />
                        Local LAN Mode
                      </button>
                    </div>

                    {networkMode === 'lan' && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          aria-label="LAN Host IP"
                          value={lanHostInput}
                          onChange={(e) => setLanHostInput(e.target.value)}
                          placeholder="LAN Host IP:3000 (auto)"
                          className="w-40 px-2 py-1 rounded bg-[#050914] border border-emerald-500/50 text-[11px] font-mono-tabular text-white"
                        />
                        <button
                          type="button"
                          onClick={() => onlineRef.current?.setNetworkMode('lan', lanHostInput)}
                          className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-mono-tabular font-bold cursor-pointer"
                        >
                          Connect LAN
                        </button>
                      </div>
                    )}
                  </div>

                  {networkMode === 'lan' && (
                    <div
                      data-testid="lan-discovery-box"
                      className="text-[10.5px] font-mono-tabular text-emerald-200/90 flex flex-wrap items-center gap-2 pt-1 border-t border-slate-800/80"
                    >
                      <span className="text-slate-400">Share Wi-Fi LAN URL:</span>
                      {onlineStatus.lanUrls.length > 0 ? (
                        onlineStatus.lanUrls.map((u) => (
                          <span key={u} className="px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/40 text-emerald-200">
                            {u}
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-300">Same-network broadcast active</span>
                      )}
                      {onlineStatus.discoveredRooms.slice(0, 3).map((r) => (
                        <button
                          key={r.roomCode}
                          type="button"
                          onClick={() => {
                            setRoomCodeInput(r.roomCode);
                            onlineRef.current?.setRoomAndName(r.roomCode, callsignInput);
                          }}
                          className="px-2 py-0.5 rounded bg-slate-800 border border-sky-500/40 text-sky-200 hover:border-sky-300 cursor-pointer"
                        >
                          Join {r.roomCode} ({r.players}/{r.targetPlayers})
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 1-10 PLAYER COUNT + CHALLENGE DIFFICULTY + SQUAD VOICE */}
            <div className="mt-3 grid grid-cols-1 lg:grid-cols-12 gap-2.5">
              {/* 1–10 Player Selector */}
              <div className="lg:col-span-7 p-2.5 rounded-md bg-[#0b1020]/90 border border-slate-800">
                <div className="flex items-center justify-between text-[11px] font-mono-tabular uppercase tracking-wider text-amber-300 mb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>Match Size (1–10 Players)</span>
                  </span>
                  <span className="text-[10px] text-slate-400 normal-case">
                    {gameMode === 'online'
                      ? selectedPlayers === 1
                        ? 'Solo Hunter / Explorer'
                        : `1P Screen + ${selectedPlayers - 1} Bots / LAN Peers`
                      : selectedPlayers <= 4
                        ? `${selectedPlayers} Local Split-Screen`
                        : `1P Screen + ${selectedPlayers - 1} AI Bots`}
                  </span>
                </div>
                <div className="grid grid-cols-5 sm:grid-cols-10 gap-1">
                  {ALL_PLAYER_COUNTS.map((count) => {
                    const active = selectedPlayers === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        data-testid={`select-players-${count}`}
                        aria-pressed={active}
                        onClick={(e) => handleSelectPlayers(count, e)}
                        className={`py-1.5 rounded border text-xs font-display font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-amber-500 border-amber-300 text-slate-950 shadow'
                            : 'bg-[#060b16] border-slate-700 text-slate-200 hover:border-amber-400/60'
                        }`}
                      >
                        {count}P
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Challenge Difficulty Tier */}
              <div className="lg:col-span-5 p-2.5 rounded-md bg-[#0b1020]/90 border border-slate-800">
                <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-wider text-rose-300 mb-1.5">
                  <Flame className="w-3.5 h-3.5" />
                  <span>Challenge Level</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['standard', 'hardcore', 'nightmare'] as DifficultyTier[]).map((tier) => {
                    const active = difficulty === tier;
                    return (
                      <button
                        key={tier}
                        type="button"
                        data-testid={`difficulty-${tier}-btn`}
                        aria-pressed={active}
                        onClick={(e) => handleSelectDifficulty(tier, e)}
                        className={`px-2 py-1.5 rounded border text-[11px] font-display font-bold uppercase cursor-pointer ${
                          active
                            ? tier === 'nightmare'
                              ? 'bg-rose-600 border-rose-300 text-white'
                              : tier === 'hardcore'
                                ? 'bg-orange-500 border-orange-300 text-slate-950'
                                : 'bg-sky-500 border-sky-300 text-slate-950'
                            : 'bg-[#060b16] border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {tier}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Room Code + Callsign + Voice Mic */}
            <div className="mt-2.5 p-2 rounded-md bg-[#0b1020]/90 border border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-mono-tabular uppercase text-cyan-300 font-bold mr-1">
                  Room:
                </span>
                <input
                  type="text"
                  aria-label="Online Room Code"
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                  placeholder="ROOM"
                  className="w-24 px-2 py-1 rounded bg-[#050914] border border-slate-700 text-xs font-mono-tabular text-white"
                />
                <input
                  type="text"
                  aria-label="Crew Callsign"
                  value={callsignInput}
                  onChange={(e) => setCallsignInput(e.target.value)}
                  placeholder="Name"
                  className="w-28 px-2 py-1 rounded bg-[#050914] border border-slate-700 text-xs font-mono-tabular text-white"
                />
                <button
                  type="button"
                  onClick={handleSyncRoom}
                  className="px-2.5 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-mono-tabular font-bold cursor-pointer"
                >
                  Join
                </button>
              </div>
              <button
                type="button"
                data-testid="title-mic-btn"
                onClick={() => onlineRef.current?.toggleMic()}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-xs font-mono-tabular font-bold cursor-pointer ${
                  onlineStatus.micEnabled
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-[#050914] border-slate-700 text-slate-300 hover:border-cyan-400'
                }`}
              >
                {onlineStatus.micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                <span>{onlineStatus.micEnabled ? 'Mic Live [V]' : 'Voice [V]'}</span>
              </button>
            </div>

            {/* Volume Mixer Popover on Title */}
            {showMixer && (
              <div
                data-testid="volume-mixer-panel"
                className="mt-2.5 p-2.5 rounded-md bg-[#0b1326] border border-sky-500/45 grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                <label className="text-[11px] font-mono-tabular text-slate-200 flex flex-col gap-1">
                  <span>Master Volume: {Math.round(volumes.master * 100)}%</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(volumes.master * 100)}
                    onChange={(e) => setVolumes((v) => ({ ...v, master: Number(e.target.value) / 100 }))}
                  />
                </label>
                <label className="text-[11px] font-mono-tabular text-slate-200 flex flex-col gap-1">
                  <span>SFX &amp; Jumpscare: {Math.round(volumes.sfx * 100)}%</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(volumes.sfx * 100)}
                    onChange={(e) => setVolumes((v) => ({ ...v, sfx: Number(e.target.value) / 100 }))}
                  />
                </label>
                <label className="text-[11px] font-mono-tabular text-slate-200 flex flex-col gap-1">
                  <span>Voice Chat Volume: {Math.round(volumes.voice * 100)}%</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(volumes.voice * 100)}
                    onChange={(e) => setVolumes((v) => ({ ...v, voice: Number(e.target.value) / 100 }))}
                  />
                </label>
              </div>
            )}

            <div className="mt-3.5 flex flex-wrap items-center gap-4">
              <button
                type="button"
                data-start="true"
                onClick={handleStart}
                className={`inline-flex items-center gap-2.5 px-7 py-2.5 rounded-md font-display font-bold text-base tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  matchVariant === 'become_key' && gameMode === 'online'
                    ? 'bg-rose-600 hover:bg-rose-500 text-white focus-visible:outline-rose-300'
                    : 'bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 focus-visible:outline-amber-300'
                }`}
              >
                <Play className="w-4 h-4 fill-current" />
                {gameMode === 'story'
                  ? `Launch Story Ch.${selectedChapter} (${selectedPlayers}P)`
                  : matchVariant === 'become_key'
                    ? `Launch Become the Key (${selectedPlayers}P · ${playAsKey ? 'Key Hunter' : 'Survivor'})`
                    : `Launch ${networkMode === 'lan' ? 'LAN' : 'Online'} Co-Op (${selectedPlayers}P)`}
              </button>
              <span className="text-[11px] font-mono-tabular text-slate-400">
                360m Dreadnought · Real 3D Hands · {settings.graphicsQuality.toUpperCase()}{settings.rayTracing ? ' + RT' : ''} · {settings.platformMode.toUpperCase()} · {settings.fpsLimit === 0 ? 'MAX FPS' : `${settings.fpsLimit} FPS`}
              </span>
            </div>
          </div>

          <div className="pt-2 text-[11px] text-slate-300 font-mono-tabular tracking-wide">
            {selectedPlayers === 1 ? (
              settings.platformMode === 'vr' ? (
                <span>
                  L-Stick / WASD Move · R-Stick / Mouse Turn · Y / F Torch · Z / R-Drag Move Hands · E / X / A Act · Trigger / Click Grab &amp; Fire
                </span>
              ) : settings.platformMode === 'mobile' ? (
                <span>
                  Left Stick Move · Drag Right Screen Look · Grab/Fire · Act Door/Climb · Torch · Sneak · Sprint · Swap · Tap Weapon Slot
                </span>
              ) : (
                <span>
                  WASD Move · Shift Sprint · C Sneak · [1] Bare Hands · [2–5] Guns / Q Cycle · E Act · F / Y Torch · V Voice
                </span>
              )
            ) : (
              <span>
                1–4 Local Split-Screen + Up to 10 Total Players (Bots &amp; Online/LAN) · [1–5] Arsenal · [Click/Space] Shoot / Lunge Catch
              </span>
            )}
          </div>
        </div>
      )}

      {/* OPENING ARRIVAL STORY CUTSCENE OVERLAY */}
      {phase === 'intro_cutscene' && (
        <div
          data-testid="intro-cutscene-overlay"
          className="fixed inset-0 z-30 flex flex-col justify-between pointer-events-none"
        >
          <div className="bg-[#04060d]/92 border-b border-slate-800 px-6 py-3 flex items-center justify-between pointer-events-auto">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-sky-500/20 border border-sky-400/50 text-sky-300 font-mono-tabular text-xs font-bold tracking-wider uppercase">
                <Rocket className="w-3.5 h-3.5" />
                {activeChapterDef.title}
              </span>
              <span className="text-xs font-mono-tabular text-slate-300">
                Approach Vector · Jupiter Orbit · Rescue Pod Docking
              </span>
            </div>
            <button
              type="button"
              data-testid="intro-skip-btn"
              onClick={() => engineRef.current?.skipIntro()}
              className="px-3.5 py-1.5 rounded border border-amber-400/60 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-display font-bold cursor-pointer"
            >
              Skip Intro [SPACE]
            </button>
          </div>

          <div className="bg-[#04060d]/94 border-t border-slate-800 px-6 py-5 text-center pointer-events-auto">
            <div className="font-display text-lg md:text-2xl font-bold text-white tracking-wide">
              BOARDING USCSS AEGIS-09
            </div>
            <div className="mt-2 inline-flex items-center gap-2 px-2.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-sky-200 text-[11px] font-mono-tabular font-bold">
              <Radio className="w-3.5 h-3.5 text-amber-300" />
              <span>{hud.activeDialog?.speaker ?? 'Cmdr. Marcus Vance'}</span>
            </div>
            <p
              data-testid="intro-dialog-text"
              className="mt-1.5 max-w-3xl mx-auto text-xs md:text-sm font-mono-tabular text-amber-200 leading-relaxed"
            >
              “{hud.activeDialog?.text ?? introCaption}”
            </p>
          </div>
        </div>
      )}

      {/* SINGLE-VIEWPORT HUD (1P Solo OR 1–10P Host Viewport with AI Bots / Online Peers) */}
      {phase === 'playing' && hud.localSplitCount === 1 && (
        <div className="fixed inset-0 z-10 pointer-events-none">
          {/* ALWAYS-VISIBLE TOP CENTER STARSHIP DECK MAP + ESCAPE GUIDE VANCE TRACKER */}
          <div className="hidden lg:flex absolute top-3 left-1/2 -translate-x-1/2 pointer-events-none flex-col items-center gap-1.5">
            <StarshipTopMap hud={hud} onlineStatus={onlineStatus} />

            {/* Escape Guide Commander Vance Guidance Pill */}
            <div
              data-testid="guide-banner"
              className="max-w-[460px] px-2.5 py-1 rounded-md bg-[#060b16]/94 border border-sky-400/50 text-[10.5px] font-mono-tabular text-sky-100 flex items-center gap-2 shadow-lg text-left leading-snug pointer-events-auto"
            >
              <Compass className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="flex-1">
                <strong className="text-amber-300">
                  {hud.isPlayerKey ? 'GIANT KEY HUNTER:' : `${hud.guide.name}:`}
                </strong>{' '}
                {hud.isPlayerKey
                  ? `Catch all ${hud.survivorsTotal} survivors before Escape Pod unlocks! [Click] Lunge · [E] Heat-Sense`
                  : hud.guide.activeTip}
              </span>
              {!hud.isPlayerKey && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hail-vance-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    engineRef.current?.hailGuide();
                  }}
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/60 hover:bg-amber-500/35 text-amber-200 text-[10px] font-bold cursor-pointer"
                >
                  <Radio className="w-3 h-3" />
                  <span>Talk [H]</span>
                </button>
              )}
            </div>
          </div>

          {/* Top-Left Primary Telemetry: Key Hunter vs Survivor */}
          <div className="absolute top-3 left-3 flex flex-col gap-2 pointer-events-none">
            {hud.isPlayerKey ? (
              <div
                data-testid="key-hunter-telemetry"
                className="flex items-center gap-3.5 px-3.5 py-2.5 rounded-md bg-[#18070d]/94 border-2 border-rose-500/75 shadow-lg"
              >
                <KeyHunterCrownIcon active />
                <div>
                  <div className="text-xs font-display font-bold text-rose-300 uppercase tracking-wider">
                    YOU ARE THE GIANT KEY
                  </div>
                  <div className="text-[11px] font-mono-tabular text-amber-200 font-bold">
                    Caught: {hud.catchesCount} · Survivors Left: {hud.survivorsRemaining}/{hud.survivorsTotal}
                  </div>
                </div>
                <div className="h-8 w-px bg-rose-800/70" />
                <div>
                  <div className="text-[10px] font-mono-tabular text-slate-300 uppercase">Hunter HP</div>
                  <div className="text-sm font-mono-tabular font-bold text-rose-400">
                    {hud.hp}/{hud.maxHp}
                  </div>
                </div>
                <div className="h-8 w-px bg-rose-800/70" />
                <div>
                  <div className="text-[10px] font-mono-tabular text-slate-300 uppercase">Heat-Sense [E]</div>
                  <div className="text-xs font-mono-tabular font-bold text-amber-300">
                    {hud.keySenseActive
                      ? 'SCANNING MAP!'
                      : hud.keySenseCooldown > 0
                        ? `${Math.ceil(hud.keySenseCooldown)}s CD`
                        : 'READY'}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-3.5 px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-md bg-[#080d1a]/92 border border-sky-500/35 shadow-lg">
                {/* Flashlight Battery */}
                <div className="min-w-[44px] sm:min-w-[122px]">
                  <div className="flex items-baseline justify-between gap-1 sm:gap-2">
                    <span className="inline-flex items-center gap-1 text-[9.5px] sm:text-[10px] font-mono-tabular uppercase tracking-wider text-slate-400">
                      <BatteryIcon level={hud.battery} />
                      <span className="hidden sm:inline">Torch</span>
                    </span>
                    <span
                      data-testid="hud-battery"
                      className={`text-[11px] sm:text-sm font-mono-tabular font-bold leading-none hud-stroke ${
                        hud.battery <= 20 ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {hud.battery}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full rounded-sm bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-[width] duration-150 ${
                        hud.battery <= 20 ? 'bg-rose-500' : 'bg-emerald-400'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, hud.battery))}%` }}
                    />
                  </div>
                  <div className="mt-1 hidden sm:flex items-center justify-between text-[10px] font-mono-tabular text-slate-400">
                    <span data-testid="hud-batteries">Packs: {hud.batteries}</span>
                    {hud.batteries > 0 && hud.battery < 98 && (
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          engineRef.current?.reloadBattery(0);
                        }}
                        className="pointer-events-auto text-emerald-300 hover:text-emerald-200 underline cursor-pointer"
                      >
                        [R] Load
                      </button>
                    )}
                  </div>
                </div>

                <div className="h-6 sm:h-9 w-px bg-slate-700/70" />

                {/* Stamina + Stealth Posture */}
                <div className="min-w-[44px] sm:min-w-[114px]">
                  <div className="flex items-baseline justify-between gap-1 sm:gap-2">
                    <span className="text-[9px] sm:text-[10px] font-mono-tabular uppercase tracking-wider text-slate-400">
                      Stm<span className="hidden sm:inline">ina</span>
                    </span>
                    <span
                      data-testid="hud-stamina"
                      className="text-[11px] sm:text-xs font-mono-tabular font-bold text-amber-300"
                    >
                      {hud.stamina}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full rounded-sm bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-[width] duration-100"
                      style={{ width: `${Math.max(0, Math.min(100, hud.stamina))}%` }}
                    />
                  </div>
                  <div className="mt-1 hidden sm:flex items-center gap-1.5 text-[10px] font-mono-tabular">
                    <button
                      type="button"
                      tabIndex={-1}
                      data-testid="hud-sneak-btn"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        engineRef.current?.toggleSneak(0);
                      }}
                      className={`pointer-events-auto px-1.5 py-0.5 rounded border cursor-pointer ${
                        hud.isSneaking
                          ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 font-bold'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                    >
                      {hud.isSneaking ? 'SNEAKING' : '[C] Sneak'}
                    </button>
                    {hud.isHiding && (
                      <span data-testid="hud-hiding-badge" className="text-emerald-300 font-bold inline-flex items-center gap-0.5">
                        <EyeOff className="w-3 h-3" /> HIDDEN
                      </span>
                    )}
                    {hud.isClimbing && (
                      <span data-testid="hud-climbing-badge" className="text-amber-300 font-bold">
                        CLIMB {Math.round(hud.climbProgress * 100)}%
                      </span>
                    )}
                  </div>
                </div>

                <div className="h-6 sm:h-9 w-px bg-slate-700/70" />

                {/* HP & Medkit Trauma Shield */}
                <div className="min-w-[42px] sm:min-w-[116px]">
                  <div className="flex items-baseline justify-between gap-1 sm:gap-2">
                    <span className="inline-flex items-center gap-1 text-[9.5px] sm:text-[10px] font-mono-tabular uppercase tracking-wider text-rose-300">
                      <HeartPulse className="w-3 h-3 shrink-0" />
                      <span className="hidden sm:inline">Vitals</span>
                    </span>
                    <span
                      data-testid="hud-hp"
                      className={`text-[11px] sm:text-xs font-mono-tabular font-bold leading-none ${
                        hud.hp <= 45 ? 'text-rose-400' : 'text-emerald-300'
                      }`}
                    >
                      {hud.hp}
                      <span className="hidden sm:inline">/{hud.maxHp}</span>
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full rounded-sm bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-[width] duration-150 ${
                        hud.hp <= 45 ? 'bg-rose-500' : 'bg-emerald-400'
                      }`}
                      style={{
                        width: `${Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100))}%`,
                      }}
                    />
                  </div>
                  <div className="mt-1 hidden sm:flex items-center justify-between gap-1.5 text-[10px] font-mono-tabular">
                    <span data-testid="hud-medkits" className="text-rose-200 font-bold">
                      Kit ×{hud.medkits}
                    </span>
                    {hud.medkitShieldSeconds > 0 ? (
                      <span
                        data-testid="hud-medkit-shield"
                        className="text-emerald-300 font-bold"
                      >
                        SHIELD {hud.medkitShieldSeconds}s
                      </span>
                    ) : (
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="hud-medkit-btn"
                        disabled={hud.medkits <= 0}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          engineRef.current?.triggerUseMedkit(0);
                        }}
                        className={`pointer-events-auto underline cursor-pointer ${
                          hud.medkits > 0
                            ? 'text-rose-300 hover:text-rose-200 font-bold'
                            : 'text-slate-500 cursor-default no-underline'
                        }`}
                      >
                        [T] Heal
                      </button>
                    )}
                  </div>
                </div>

                <div className="hidden lg:block h-9 w-px bg-slate-700/70" />

                {/* High-Voltage Fuses + Chapter Tasks */}
                <div className="hidden lg:block">
                  <div className="flex items-center gap-2">
                    <FuseIcon active={hud.fuses > 0} />
                    <span data-testid="hud-fuses" className="text-xs font-mono-tabular font-bold text-amber-300">
                      Fuses: {hud.fuses}
                    </span>
                    <span className="text-slate-600">|</span>
                    <span data-testid="hud-tasks" className="text-xs font-mono-tabular font-bold text-cyan-300">
                      {hud.tasksCompleted}/{hud.totalTasks}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1">
                    {hud.tasks.map((t) => (
                      <TaskSocketIcon key={t.id} completed={t.completed} color="#10b981" />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Chapter Mission & Tasks Checklist (shown on lg+ landscape tablet & desktop so portrait phone/tablet stay open) */}
            <div className="hidden lg:block w-[300px] xl:w-[346px] px-2.5 py-1.5 rounded-md bg-[#080d1a]/90 border border-slate-700/80 text-[10px] font-mono-tabular space-y-0.5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-0.5">
                <span data-testid="hud-chapter" className="text-sky-300 font-bold uppercase text-[10.5px]">
                  {hud.matchVariant === 'become_key'
                    ? `BECOME THE KEY · ${hud.playerCount}P`
                    : `${hud.chapterTitle} · ${hud.difficulty.toUpperCase()}`}
                </span>
                <span className="inline-flex items-center gap-1 text-[9.5px] text-rose-400 font-bold">
                  <ShieldAlert className="w-3 h-3" /> 1-SHOT · 3FT SIGHT
                </span>
              </div>
              <div className="text-[9.5px] text-amber-200 leading-snug pb-0.5">
                {hud.chapterObjective}
              </div>
              {hud.tasks.map((t) => (
                <div
                  key={t.id}
                  className={`flex items-center justify-between gap-2 ${
                    t.completed
                      ? 'text-emerald-400 line-through opacity-75'
                      : t.chapter === hud.chapter
                        ? 'text-white font-semibold'
                        : 'text-slate-400'
                  }`}
                >
                  <span className="whitespace-nowrap">
                    [Ch{t.chapter}] {t.roomName}: {t.name}
                  </span>
                  <span className="shrink-0">{t.completed ? 'OK' : '·'}</span>
                </div>
              ))}
              <div className="pt-1 border-t border-slate-800 flex items-center justify-between text-[10px] text-slate-400">
                <span data-testid="hud-drawers">Drawers {hud.drawersOpenedCount}/{hud.totalDrawers}</span>
                <span data-testid="hud-time">{formatTime(hud.elapsedTime)}</span>
                {chaserAlert && (
                  <span
                    data-testid="hud-chase-alert"
                    className={`font-bold animate-pulse ${
                      hud.isChased || hud.nearRedAlert ? 'text-rose-400' : 'text-amber-400'
                    }`}
                  >
                    {hud.isChased
                      ? 'KEY CHASING!'
                      : hud.nearRedAlert
                        ? 'KEY RED (<6.8M)'
                        : 'KEY HUNTING NOISE!'}
                  </span>
                )}
              </div>
            </div>

            {/* 10-Player Match Roster Strip when playerCount > 1 */}
            {hud.playerCount > 1 && (
              <div
                data-testid="match-roster-strip"
                className="w-[346px] px-2.5 py-1.5 rounded-md bg-[#080d1a]/90 border border-slate-700/80 text-[10px] font-mono-tabular"
              >
                <div className="flex items-center justify-between text-sky-300 font-bold mb-1">
                  <span>SQUAD ROSTER ({hud.playerCount} PLAYERS)</span>
                  <span className="text-amber-300">ALIVE: {hud.playersHud.filter((pl) => pl.alive).length}/{hud.playerCount}</span>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {hud.playersHud.map((pl) => (
                    <div
                      key={pl.id}
                      className={`flex items-center justify-between px-1.5 py-0.5 rounded border ${
                        pl.isKeyHunter
                          ? 'bg-rose-950/75 border-rose-500/70 text-rose-200'
                          : pl.alive
                            ? 'bg-slate-900/80 border-slate-700/70 text-slate-200'
                            : 'bg-slate-950/80 border-slate-800 text-slate-500 line-through'
                      }`}
                    >
                      <span className="truncate font-semibold">
                        {pl.isKeyHunter ? 'KEY ' : ''}{pl.name}
                      </span>
                      <span className={pl.isKeyHunter ? 'text-amber-300 font-bold' : pl.alive ? 'text-emerald-400' : 'text-rose-400'}>
                        {pl.isKeyHunter ? `${pl.catchesCount} KO` : pl.alive ? 'OK' : 'DOWN'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {hud.statusBanner && hud.statusBanner !== `${hud.chapterTitle}: ${hud.chapterObjective}` && (
              <div className="max-w-[372px] px-3 py-1.5 rounded-md bg-[#080d1a]/92 border border-amber-500/40 text-xs text-amber-200 font-medium">
                {hud.statusBanner}
              </div>
            )}
          </div>

          {/* Top-Right Controls: Lights, Torch, Voice Mic, Volume Mixer, Mute, Pause */}
          <div className="absolute top-3 right-3 flex flex-col items-end gap-2 pointer-events-auto">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current?.toggleLights();
                }}
                aria-label="Toggle Ship Lights"
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  hud.roomLightsOn
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-[#080d1a]/90 border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                <BulbIcon active={hud.roomLightsOn} />
                <span className="hidden sm:inline">Lights [L]</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current?.toggleFlashlight(0);
                }}
                aria-label="Toggle Flashlight"
                className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  hud.flashlightOn
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-[#080d1a]/90 border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                <FlashlightIcon active={hud.flashlightOn} />
                <span className="hidden sm:inline">Torch [{settings.platformMode === 'vr' ? 'Y/F' : 'F'}]</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-mic-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onlineRef.current?.toggleMic();
                }}
                aria-label="Toggle Voice Chat Mic"
                className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-2 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  onlineStatus.micEnabled
                    ? onlineStatus.isSpeaking
                      ? 'bg-emerald-500/35 border-emerald-300 text-white'
                      : 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-[#080d1a]/90 border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                {onlineStatus.micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                <span>[V]</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-story-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowStoryArchive(true);
                }}
                aria-label="Project Keymaker Story Logs"
                className="hidden sm:inline-flex p-2 rounded-md bg-[#080d1a]/90 border border-slate-700 text-amber-300 hover:text-amber-200 hover:border-amber-400 transition-colors cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-settings-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowSettings(true);
                }}
                aria-label="Open Settings"
                className="p-2 rounded-md bg-[#080d1a]/90 border border-slate-700 text-sky-300 hover:text-white hover:border-sky-400 transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4" />
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-mixer-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowMixer((s) => !s);
                }}
                aria-label="Volume Mixer"
                className={`hidden sm:inline-flex p-2 rounded-md border transition-colors cursor-pointer ${
                  showMixer
                    ? 'bg-sky-500/25 border-sky-400 text-white'
                    : 'bg-[#080d1a]/90 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
                className="hidden sm:inline-flex p-2 rounded-md bg-[#080d1a]/90 border border-slate-700 text-slate-300 hover:text-white hover:border-slate-500 transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current?.setPhase('paused');
                }}
                aria-label="Pause Game"
                className="p-2 rounded-md bg-[#080d1a]/90 border border-slate-700 text-slate-300 hover:text-white hover:border-slate-500 transition-colors cursor-pointer"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>

            {showMixer && (
              <div
                data-testid="hud-volume-mixer"
                className="w-64 p-3 rounded-md bg-[#080d1a]/96 border border-sky-500/45 shadow-xl space-y-2.5"
              >
                <label className="text-[11px] font-mono-tabular text-slate-200 flex flex-col gap-1">
                  <span>Master: {Math.round(volumes.master * 100)}%</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(volumes.master * 100)}
                    onChange={(e) => setVolumes((v) => ({ ...v, master: Number(e.target.value) / 100 }))}
                  />
                </label>
                <label className="text-[11px] font-mono-tabular text-slate-200 flex flex-col gap-1">
                  <span>SFX &amp; Jumpscare: {Math.round(volumes.sfx * 100)}%</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(volumes.sfx * 100)}
                    onChange={(e) => setVolumes((v) => ({ ...v, sfx: Number(e.target.value) / 100 }))}
                  />
                </label>
                <label className="text-[11px] font-mono-tabular text-slate-200 flex flex-col gap-1">
                  <span>Voice Chat: {Math.round(volumes.voice * 100)}%</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(volumes.voice * 100)}
                    onChange={(e) => setVolumes((v) => ({ ...v, voice: Number(e.target.value) / 100 }))}
                  />
                </label>
              </div>
            )}

            {voiceError && (
              <div
                data-testid="voice-error-banner"
                className="w-72 px-3 py-2 rounded-md bg-[#1a0a12]/95 border border-rose-500/70 text-[11px] font-mono-tabular text-rose-200 shadow-xl flex items-start justify-between gap-2"
              >
                <span>{voiceError}</span>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setVoiceError(null)}
                  className="shrink-0 text-rose-300 hover:text-white font-bold cursor-pointer"
                >
                  ×
                </button>
              </div>
            )}
          </div>

          {/* VR Stereo Visor Overlay when platformMode === 'vr' */}
          {settings.platformMode === 'vr' && (
            <div
              data-testid="vr-hud-visor"
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 z-10 border-[12px] border-black/45 shadow-[inset_0_0_80px_rgba(0,0,0,0.65)]"
            >
              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-sky-400/20" />
              <div className="absolute top-14 right-4 px-2.5 py-1 rounded bg-[#060d1c]/88 border border-sky-400/40 text-[10px] font-mono-tabular text-sky-200 shadow">
                VR VISOR · 92° FOV · {vrFreeHand ? 'FREE HANDS ON' : '6-DOF TRACKING READY'}
              </div>
            </div>
          )}

          {/* Center Tactical Crosshair & Contextual Prompt */}
          {!hud.activeTask && (
            <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none">
              <div className="relative flex items-center justify-center w-7 h-7">
                <span
                  className={`absolute left-0 w-1.5 h-0.5 rounded-full transition-colors ${
                    hud.hoverTarget ? 'bg-amber-300' : 'bg-blue-400/80'
                  }`}
                />
                <span
                  className={`absolute right-0 w-1.5 h-0.5 rounded-full transition-colors ${
                    hud.hoverTarget ? 'bg-amber-300' : 'bg-rose-400/80'
                  }`}
                />
                <span
                  className={`absolute top-0 h-1.5 w-0.5 rounded-full transition-colors ${
                    hud.hoverTarget ? 'bg-amber-300' : 'bg-white/60'
                  }`}
                />
                <span
                  className={`absolute bottom-0 h-1.5 w-0.5 rounded-full transition-colors ${
                    hud.hoverTarget ? 'bg-amber-300' : 'bg-white/60'
                  }`}
                />
                <div
                  className={`w-1.5 h-1.5 rounded-full transition-transform duration-100 ${
                    hud.hoverTarget
                      ? 'bg-amber-300 scale-125'
                      : 'bg-white/85 scale-100'
                  }`}
                />
              </div>
              {hud.hoverTarget && (
                <div className="mt-5 flex flex-col items-center text-center pointer-events-auto">
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.triggerInteract(0);
                    }}
                    className="px-3.5 py-1.5 rounded-md bg-[#080d1a]/92 border border-amber-400/60 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 cursor-pointer whitespace-nowrap"
                  >
                    [E] {hud.hoverTarget.prompt}
                  </button>
                  <span className="mt-1 text-[11px] text-slate-300 hud-stroke">
                    {hud.hoverTarget.sublabel}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* SPOKEN CHARACTER DIALOG PANEL (Commander Vance / Audio Tapes / Urgent Comms) */}
          {hud.activeDialog && !hud.activeTask && (
            <div
              data-testid="dialog-box"
              className={`fixed left-1/2 -translate-x-1/2 z-30 w-[min(92vw,560px)] pointer-events-auto ${
                settings.platformMode === 'mobile' || settings.touchControls
                  ? 'bottom-[232px] xl:bottom-24'
                  : 'bottom-24'
              }`}
            >
              <div
                data-testid="story-caption"
                className={`rounded-lg px-3.5 py-2 shadow-2xl border flex items-start gap-3 ${
                  hud.activeDialog.tone === 'urgent'
                    ? 'bg-[#1a0910]/95 border-rose-500/75 text-rose-100'
                    : hud.activeDialog.tone === 'tape'
                      ? 'bg-[#120e06]/95 border-amber-400/75 text-amber-100'
                      : 'bg-[#060d1c]/95 border-sky-400/75 text-sky-50'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-md shrink-0 flex flex-col items-center justify-center border font-mono-tabular text-[10px] font-black tracking-tight ${
                    hud.activeDialog.tone === 'urgent'
                      ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                      : hud.activeDialog.tone === 'tape'
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-sky-500/25 border-sky-400 text-sky-200'
                  }`}
                >
                  <Radio className="w-4 h-4 mb-0.5" />
                  <span>{hud.activeDialog.tone === 'tape' ? 'TAPE' : 'LIVE'}</span>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-display text-xs font-bold tracking-wide text-amber-300 truncate">
                        {hud.activeDialog.speaker}
                      </span>
                      <span className="text-[10px] font-mono-tabular uppercase tracking-wider text-slate-400 truncate">
                        {hud.activeDialog.role}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {hud.dialogQueueCount > 0 && (
                        <span className="text-[10px] font-mono-tabular text-sky-300">
                          +{hud.dialogQueueCount} more
                        </span>
                      )}
                      <button
                        type="button"
                        tabIndex={-1}
                        data-testid="dialog-next-btn"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          engineRef.current?.advanceDialog();
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800/95 hover:bg-slate-700 border border-slate-600 text-[10px] font-mono-tabular text-slate-200 cursor-pointer"
                      >
                        <span>{hud.dialogQueueCount > 0 ? 'Next [N]' : 'Skip [N]'}</span>
                        <SkipForward className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-1 text-xs md:text-[13px] leading-snug text-slate-100">
                    “{hud.activeDialog.text}”
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Bottom-Left Waypoint Compass + Held Cargo Indicator */}
          <div className="absolute bottom-3 left-3 flex flex-col gap-1.5 pointer-events-none max-w-[92vw] sm:max-w-none">
            {hud.grabbedPropLabel && (
              <div
                data-testid="held-prop-badge"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-sky-700/92 border border-sky-300 text-xs font-mono-tabular font-bold text-white shadow-lg"
              >
                <Package className="w-4 h-4 shrink-0" />
                <span className="truncate">HOLDING BY HAND: {hud.grabbedPropLabel} · [Click / G] Throw</span>
              </div>
            )}
            <div className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-md bg-[#080d1a]/88 border border-slate-700 text-[10.5px] sm:text-[11px] font-mono-tabular text-slate-300">
              <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">Target: {hud.guide.waypointLabel}</span>
            </div>
            {settings.platformMode === 'console' && (
              <div
                data-testid="console-glyph-bar"
                className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#080d1a]/92 border border-indigo-400/50 text-[10.5px] font-mono-tabular text-indigo-200"
              >
                <Gamepad2 className="w-3.5 h-3.5 text-indigo-300" />
                <span>✕ Act · ○ Sneak · □ Interact/Reload · △ Weapon · R1 Grab · R2 Fire · L1 Torch</span>
              </div>
            )}
            {settings.platformMode === 'vr' && (
              <div
                data-testid="vr-controls-bar"
                className="pointer-events-auto flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded bg-[#071122]/94 border border-sky-400/55 text-[10.5px] font-mono-tabular text-sky-100 shadow-lg"
              >
                <Glasses className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                <span>L-Stick Move · [Y] Flashlight · [X/A/E] Act · [Trig] Grab/Fire · [B/Q] Weapon</span>
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="vr-free-hands-toggle"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    engineRef.current?.toggleVrFreeHandMode();
                  }}
                  className={`px-2 py-0.5 rounded border text-[10px] font-bold cursor-pointer transition-colors ${
                    vrFreeHand
                      ? 'bg-sky-500 border-sky-300 text-slate-950'
                      : 'bg-[#0b162a] border-sky-500/60 text-sky-200 hover:border-sky-300'
                  }`}
                >
                  [Z] Move Hands: {vrFreeHand ? 'ON' : 'HOLD R-DRAG / LB'}
                </button>
              </div>
            )}
          </div>

          {/* Bottom-Right Arsenal Bar (Bare Hands [1] + 4 Guns [2-5]) OR Key Hunter Claws Bar */}
          {hud.isPlayerKey ? (
            <div
              data-testid="hud-key-abilities"
              className="absolute bottom-4 right-4 flex items-center gap-2 pointer-events-auto"
            >
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current?.triggerInteract(0);
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-md border bg-[#1a0810]/94 border-rose-500 text-rose-100 text-xs font-mono-tabular font-bold cursor-pointer"
              >
                <Crosshair className="w-4 h-4 text-amber-300" />
                <span>[E] Heat-Sense {hud.keySenseCooldown > 0 ? `(${Math.ceil(hud.keySenseCooldown)}s)` : 'Ready'}</span>
              </button>
              <div className="flex items-center gap-2 px-3 py-2 rounded-md border bg-rose-600/90 border-amber-300 text-white text-xs font-mono-tabular font-bold">
                <Skull className="w-4 h-4" />
                <span>[Click / Space] Lunge Catch (1-Shot)</span>
              </div>
            </div>
          ) : (
            <div
              data-testid="hud-arsenal-bar"
              className="hidden sm:flex absolute bottom-3 right-3 flex-wrap items-center justify-end gap-1.5 pointer-events-auto max-w-[680px]"
            >
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-hands-slot"
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current?.selectSlot(1, 0);
                  engineRef.current?.triggerHandAction(0, 'right');
                }}
                className={`flex items-center gap-1.5 px-2.5 py-2 rounded-md border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  hud.activeSlot === 1
                    ? 'bg-slate-800/95 border-amber-400 text-white'
                    : 'bg-[#080d1a]/90 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                <HandsIcon hand="left" active={hud.activeSlot === 1} />
                <HandsIcon hand="right" active={hud.activeSlot === 1} />
                <span>
                  {hud.grabbedPropLabel
                    ? `[G] Throw ${hud.grabbedPropLabel}`
                    : '[1] Bare Hands'}
                </span>
              </button>

              {ARSENAL_ORDER.map((wk) => {
                const def = WEAPON_DEFS[wk];
                const unlocked = hud.weaponsUnlocked.includes(wk);
                const isActive = unlocked && hud.activeSlot === def.slot;
                return (
                  <button
                    key={wk}
                    type="button"
                    tabIndex={-1}
                    disabled={!unlocked}
                    data-testid={`hud-gun-slot-${def.slot}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.selectSlot(def.slot, 0);
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-2 rounded-md border text-[11px] font-mono-tabular font-bold transition-colors whitespace-nowrap shrink-0 ${
                      !unlocked
                        ? 'bg-[#080d1a]/70 border-slate-800 text-slate-500 cursor-not-allowed'
                        : isActive
                          ? 'bg-slate-800/95 border-sky-400 text-white cursor-pointer shadow'
                          : 'bg-[#080d1a]/90 border-slate-700 text-slate-300 hover:text-white cursor-pointer'
                    }`}
                  >
                    {renderWeaponIcon(wk, unlocked && isActive)}
                    <span>
                      [{def.slot}] {def.shortName}
                    </span>
                  </button>
                );
              })}

              <div
                data-testid="hud-ammo-counter"
                className="px-2.5 py-2 rounded-md bg-[#080d1a]/94 border border-sky-500/45 text-[11px] font-mono-tabular font-bold text-amber-300"
              >
                AMMO: {hud.ammo}/{hud.maxAmmo}
              </div>
            </div>
          )}

          {/* Mobile & Tablet On-Screen Dual-Stick Touch Controller */}
          {(settings.platformMode === 'mobile' || settings.touchControls) && !hud.activeTask && (
            <MobileTouchControls
              hasGunActive={hud.activeSlot >= 2}
              isKeyHunter={hud.isPlayerKey}
              hasHoverPrompt={Boolean(hud.hoverTarget)}
              hoverLabel={hud.hoverTarget?.prompt}
              torchOn={hud.flashlightOn}
              sneaking={hud.isSneaking}
              holdingProp={Boolean(hud.grabbedPropLabel)}
              medkits={hud.medkits}
              medkitShieldSeconds={hud.medkitShieldSeconds}
              onMoveInput={(fwd, str, spr, snk) => {
                engineRef.current?.setTouchMove(fwd, str, spr, snk);
              }}
              onLookDelta={(turn, pitch) => {
                engineRef.current?.addTouchLookDelta(turn, pitch);
              }}
              onPrimaryAction={() => {
                engineRef.current?.triggerPrimaryAction(0);
              }}
              onInteract={() => {
                engineRef.current?.triggerInteract(0);
              }}
              onToggleTorch={() => {
                engineRef.current?.toggleFlashlight(0);
              }}
              onToggleSneak={() => {
                engineRef.current?.toggleSneak(0);
              }}
              onCycleWeapon={() => {
                engineRef.current?.cycleWeaponSlot(0, 1);
              }}
              onReload={() => {
                engineRef.current?.triggerReloadBattery(0);
              }}
              onUseMedkit={() => {
                engineRef.current?.triggerUseMedkit(0);
              }}
            />
          )}
        </div>
      )}

      {/* 2–4 PLAYER LOCAL CONSOLE SPLIT-SCREEN HUD */}
      {phase === 'playing' && hud.localSplitCount >= 2 && (
        <div className="fixed inset-0 z-10 pointer-events-none">
          <div
            data-testid="splitscreen-grid"
            className={`w-full h-full grid ${
              hud.localSplitCount === 2 ? 'grid-cols-2 grid-rows-1' : 'grid-cols-2 grid-rows-2'
            }`}
          >
            {hud.playersHud.slice(0, hud.localSplitCount).map((p) => {
              const hints = PLAYER_KEY_HINTS[p.id] ?? PLAYER_KEY_HINTS[0];
              const pDanger =
                !p.alive
                  ? 0.48
                  : p.hurtFlash > 0
                    ? 0.42
                    : p.nearestChaserDist < 6.8 && !p.isHiding
                      ? Math.min(0.32, (7.0 - p.nearestChaserDist) * 0.06)
                      : 0;

              const isRightCol = p.id === 1 || p.id === 3;
              return (
                <div
                  key={p.id}
                  data-testid={`player-quadrant-${p.id + 1}`}
                  className="relative border border-slate-700/80 overflow-hidden"
                  style={
                    pDanger > 0
                      ? { boxShadow: `inset 0 0 70px 16px rgba(239, 68, 68, ${pDanger.toFixed(2)})` }
                      : undefined
                  }
                >
                  {/* Player Quadrant Corner Telemetry */}
                  <div
                    className={`absolute top-2.5 ${
                      isRightCol ? 'right-2.5' : 'left-2.5'
                    } flex items-center gap-2 px-2.5 py-1.5 rounded bg-[#080d1a]/90 border border-slate-700/85`}
                  >
                    <span
                      className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[11px] font-mono-tabular font-bold text-slate-950"
                      style={{ backgroundColor: p.color }}
                    >
                      {p.name}
                    </span>

                    <div className="flex flex-col">
                      <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular">
                        <span className={p.alive ? 'text-slate-100 font-semibold' : 'text-rose-400 font-bold'}>
                          {p.alive ? (p.isHiding ? 'HIDDEN' : p.isSneaking ? 'SNEAK' : `STM ${p.stamina}%`) : 'DOWNED'}
                        </span>
                        <span className="text-slate-500">|</span>
                        <span className={p.battery <= 20 ? 'text-rose-400 font-semibold' : 'text-emerald-300 font-semibold'}>
                          {p.battery}%
                        </span>
                        <span className="text-slate-500">|</span>
                        <span className="text-amber-300 font-semibold">
                          F:{p.fuses}
                        </span>
                        {p.grabbedPropLabel && (
                          <>
                            <span className="text-slate-500">|</span>
                            <span className="text-blue-300 font-semibold">PROP</span>
                          </>
                        )}
                      </div>
                      <div className="mt-1 h-1 w-32 rounded-xs bg-slate-800 overflow-hidden">
                        <div
                          className="h-full transition-[width] duration-150"
                          style={{
                            width: `${Math.max(0, Math.min(100, p.stamina))}%`,
                            backgroundColor: p.alive ? p.color : '#f43f5e',
                          }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        engineRef.current?.toggleFlashlight(p.id);
                      }}
                      className={`pointer-events-auto p-1 rounded border text-[10px] cursor-pointer ${
                        p.flashlightOn
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                      title="Toggle Flashlight"
                    >
                      <FlashlightIcon active={p.flashlightOn} />
                    </button>
                  </div>

                  {p.statusBanner && (
                    <div
                      className={`absolute top-14 ${
                        isRightCol ? 'right-2.5' : 'left-2.5'
                      } px-2.5 py-1 rounded bg-[#080d1a]/90 border border-amber-500/40 text-[11px] text-amber-200 max-w-[260px]`}
                    >
                      {p.statusBanner}
                    </div>
                  )}

                  {p.alive ? (
                    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none">
                      <div
                        className={`w-2 h-2 rounded-full border ${
                          p.hoverTarget
                            ? 'border-amber-300 bg-amber-300/70 scale-125'
                            : 'border-white/75 bg-white/25'
                        }`}
                      />
                      {p.hoverTarget && (
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            engineRef.current?.triggerInteract(p.id);
                          }}
                          className="mt-3 pointer-events-auto px-2.5 py-1 rounded bg-[#080d1a]/92 border border-amber-400/70 text-[11px] font-semibold text-amber-200 whitespace-nowrap cursor-pointer"
                        >
                          [{hints.interactKey.trim()}] {p.hoverTarget.prompt}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center bg-rose-950/35 pointer-events-none">
                      <div className="px-4 py-2 rounded-md bg-[#080d1a]/92 border border-rose-500/60 text-center">
                        <div className="text-xs font-mono-tabular font-bold text-rose-400 uppercase tracking-wider">
                          {p.name} 1-Shot Downed
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-300">
                          Teammate can revive nearby
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="absolute bottom-2 left-2.5 px-2 py-0.5 rounded bg-[#050914]/78 text-[10px] font-mono-tabular text-slate-300">
                    {hints.controls}
                  </div>
                </div>
              );
            })}

            {/* 3-Player Mode: Bottom-Right Ship Tasks Checklist Quadrant */}
            {hud.localSplitCount === 3 && (
              <div
                data-testid="squad-radar-quadrant"
                className="relative border border-slate-700/80 bg-[#070b16] p-4 flex flex-col justify-between overflow-hidden"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono-tabular uppercase tracking-wider text-sky-300 font-bold">
                      {hud.chapterTitle} ({hud.tasksCompleted}/{hud.totalTasks})
                    </span>
                    <span className="text-[11px] font-mono-tabular text-emerald-400">
                      Power Dock: Power Room
                    </span>
                  </div>
                  <div className="mt-3 space-y-1.5">
                    {hud.tasks.map((t) => (
                      <div
                        key={t.id}
                        className={`flex items-center justify-between px-3 py-1.5 rounded border text-xs font-mono-tabular ${
                          t.completed
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                            : 'bg-slate-900/90 border-slate-700 text-slate-200'
                        }`}
                      >
                        <span>[Ch{t.chapter}] {t.roomName} · {t.name}</span>
                        <span>{t.completed ? 'COMPLETE' : 'PENDING'}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="text-[11px] font-mono-tabular text-slate-400">
                  {hud.statusBanner || hud.chapterObjective}
                </div>
              </div>
            )}
          </div>

          {/* Shared Top-Center Console Header Bar + ALWAYS-VISIBLE TOP STARSHIP MAP */}
          <div className="fixed top-2 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 pointer-events-none">
            <div className="flex items-center gap-2.5 px-3 py-1 rounded-md bg-[#080c18]/95 border border-sky-500/45 shadow-xl pointer-events-auto">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-mono-tabular uppercase text-amber-300 font-bold">
                  Ch.{hud.chapter}/{hud.totalChapters}
                </span>
                <span
                  data-testid="hud-tasks"
                  className="text-xs font-mono-tabular font-bold text-cyan-300 mr-1"
                >
                  {hud.tasksCompleted}/{hud.totalTasks}
                </span>
                {hud.tasks.map((t) => (
                  <TaskSocketIcon key={t.id} completed={t.completed} color="#10b981" />
                ))}
              </div>

              <div className="h-4 w-px bg-slate-700" />

              <span data-testid="hud-time" className="text-xs font-mono-tabular text-slate-200">
                {formatTime(hud.elapsedTime)}
              </span>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current?.toggleLights();
                }}
                aria-label="Toggle Ship Lights"
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                  hud.roomLightsOn
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                <BulbIcon active={hud.roomLightsOn} />
                <span>[L]</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onlineRef.current?.toggleMic();
                }}
                aria-label="Toggle Mic"
                className={`p-1 rounded border cursor-pointer ${
                  onlineStatus.micEnabled
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                {onlineStatus.micEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
                className="p-1 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  engineRef.current?.setPhase('paused');
                }}
                aria-label="Pause Game"
                className="p-1 rounded bg-slate-900 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
            </div>

            <StarshipTopMap hud={hud} onlineStatus={onlineStatus} compact />

            {hud.activeDialog && (
              <div className="mt-1 w-[min(92vw,420px)] rounded-md bg-[#060d1c]/95 border border-sky-400/70 px-3 py-1.5 text-[11px] font-mono-tabular text-sky-50 shadow-xl pointer-events-auto flex items-center justify-between gap-2">
                <span className="truncate">
                  <strong className="text-amber-300">{hud.activeDialog.speaker}:</strong> “{hud.activeDialog.text}”
                </span>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => engineRef.current?.advanceDialog()}
                  className="shrink-0 px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 text-[10px] text-slate-200 cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CHAPTER COMPLETE DEBRIEF MODAL (CH 1 -> CH 2 -> ... -> CH 6) */}
      {phase === 'chapter_clear' && (
        <div
          data-testid="chapter-clear-modal"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#050914]/88 p-4"
        >
          <div className="w-full max-w-lg rounded-lg bg-[#0b1326] border border-emerald-400/55 p-7 shadow-2xl">
            <div className="text-xs font-mono-tabular uppercase tracking-widest text-emerald-400 font-bold">
              Sector Unsealed · Chapter {hud.chapter} Clear
            </div>
            <h2 className="mt-1 font-display text-3xl font-bold text-white">
              {nextChapterDef ? `Next: ${nextChapterDef.title}` : 'Campaign Milestone Reached'}
            </h2>
            <p className="mt-2.5 text-sm text-slate-300 leading-relaxed">
              {nextChapterDef?.storyBrief ?? 'Continue deeper into USCSS Aegis-09.'}
            </p>

            <div className="mt-5 grid grid-cols-3 gap-3 border-y border-slate-800 py-3.5">
              <div>
                <div className="text-[11px] font-mono-tabular uppercase text-slate-400">Elapsed</div>
                <div className="mt-1 text-lg font-mono-tabular font-bold text-white">
                  {formatTime(hud.elapsedTime)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono-tabular uppercase text-slate-400">Ship Tasks</div>
                <div className="mt-1 text-lg font-mono-tabular font-bold text-cyan-300">
                  {hud.tasksCompleted}/{hud.totalTasks}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono-tabular uppercase text-slate-400">Drawers</div>
                <div className="mt-1 text-lg font-mono-tabular font-bold text-amber-300">
                  {hud.drawersOpenedCount}/{hud.totalDrawers}
                </div>
              </div>
            </div>

            <button
              type="button"
              data-testid="next-chapter-btn"
              onClick={() => engineRef.current?.advanceChapter()}
              className="mt-6 w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm tracking-wide cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Continue to Chapter {Math.min(6, hud.chapter + 1)} [ENTER]
            </button>
          </div>
        </div>
      )}

      {/* AMONG US STYLE INTERACTIVE SHIP TASK MODAL */}
      {phase === 'playing' && hud.activeTask && (
        <AmongUsTaskModal
          task={hud.activeTask}
          onComplete={handleCompleteTask}
          onClose={() => engineRef.current?.closeTaskModal()}
        />
      )}

      {/* 3-ACT ESCAPE SPACESHIP -> EARTH LANDING -> BREAKING NEWS FAME CUTSCENE */}
      {phase === 'cutscene' && (
        <div
          data-testid="cutscene-overlay"
          className="fixed inset-0 z-30 flex flex-col justify-between pointer-events-none"
        >
          <div className="bg-[#04060d]/92 border-b border-slate-800/80 px-6 py-3 flex items-center justify-between pointer-events-auto">
            <div className="flex items-center gap-3">
              {hud.cutsceneAct === 'news_fame' ? (
                <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-rose-600 text-white font-mono-tabular text-xs font-bold tracking-wider uppercase">
                  <Tv className="w-3.5 h-3.5" />
                  GNN World News · Live
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300 font-mono-tabular text-xs font-bold tracking-wider uppercase">
                  <Rocket className="w-3.5 h-3.5" />
                  {hud.cutsceneAct === 'launch' ? 'Act I · Escape Pod Liftoff' : 'Act II · Earth Touchdown'}
                </span>
              )}
              <span className="text-xs font-mono-tabular text-slate-300">
                {hud.cutsceneAct === 'launch' && 'Blasting away from USCSS Aegis-09...'}
                {hud.cutsceneAct === 'earth_landing' && 'Landing at Earth Spaceport after surviving all 6 Chapters...'}
                {hud.cutsceneAct === 'news_fame' && 'Worldwide Broadcast — You Survived & Became Famous!'}
              </span>
            </div>

            <button
              type="button"
              data-testid="cutscene-skip-btn"
              onClick={() => engineRef.current?.skipCutscene()}
              className="px-3 py-1.5 rounded border border-slate-600 bg-slate-900/90 hover:bg-slate-800 text-xs font-mono-tabular text-slate-200 cursor-pointer"
            >
              {hud.cutsceneAct === 'news_fame' ? 'Mission Summary' : 'Skip Cutscene'}
            </button>
          </div>

          {hud.cutsceneAct !== 'news_fame' ? (
            <div className="bg-[#04060d]/92 border-t border-slate-800/80 px-6 py-4 text-center">
              <div className="font-display text-xl md:text-2xl font-bold text-white tracking-wide">
                {hud.cutsceneAct === 'launch'
                  ? 'ESCAPING USCSS AEGIS-09 IN THE RESCUE SHUTTLE'
                  : 'TOUCHDOWN ON PLANET EARTH'}
              </div>
              <div className="mt-1 text-xs md:text-sm font-mono-tabular text-amber-300">
                {hud.activeDialog?.text ??
                  (hud.cutsceneAct === 'launch'
                    ? 'All 6 Chapters cleared — leaving the Colossal Brass Keys in deep space'
                    : 'Welcome home! Global news networks are broadcasting your survival live...')}
              </div>
            </div>
          ) : (
            <div
              data-testid="breaking-news-broadcast"
              className="mx-auto mb-6 w-[min(94vw,860px)] rounded-lg overflow-hidden border-2 border-rose-500 shadow-2xl pointer-events-auto"
            >
              <div className="bg-rose-600 px-5 py-2 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-0.5 rounded bg-white text-rose-700 font-mono-tabular text-xs font-black uppercase">
                    Breaking News
                  </span>
                  <span className="font-display font-bold text-sm md:text-base text-white tracking-wide uppercase">
                    Global Fame · Earth Spaceport Live Feed
                  </span>
                </div>
                <span className="text-xs font-mono-tabular font-bold text-amber-200">
                  FAME: WORLDWIDE HEROES
                </span>
              </div>

              <div className="bg-[#080d1c]/96 px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl md:text-2xl font-bold text-white leading-snug">
                    {hud.playerCount === 1
                      ? 'STARSHIP SURVIVOR CONQUERS ALL 6 CHAPTERS & ESCAPES GIANT KEYS BACK TO EARTH!'
                      : `${hud.playerCount}-PLAYER CREW CONQUERS ALL 6 CHAPTERS & SURVIVES GIANT KEYS — GLOBAL HEROES!`}
                  </h2>
                  <p className="mt-1.5 text-xs md:text-sm text-slate-300">
                    Crowds celebrate outside Earth Spaceport after your daring escape in {formatTime(hud.elapsedTime)}.
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="cutscene-continue-btn"
                  onClick={() => engineRef.current?.skipCutscene()}
                  className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm tracking-wide cursor-pointer whitespace-nowrap"
                >
                  Continue to Summary
                </button>
              </div>

              <div className="bg-amber-400 text-slate-950 px-5 py-1.5 text-xs font-mono-tabular font-bold tracking-wide uppercase truncate">
                TICKER: 6 SECTOR BLAST DOORS UNSEALED · BARE-HAND WEIGHT LOCKS OVERRIDDEN · PROJECT KEYMAKER EXPOSED!
              </div>
            </div>
          )}
        </div>
      )}

      {/* PAUSED MODAL */}
      {phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#050914]/82 p-4">
          <div className="w-full max-w-sm rounded-lg bg-[#0d1120] border border-sky-500/35 p-6 shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white">Mission Paused</h2>
            <p className="mt-1.5 text-sm text-slate-400">
              {hud.chapterTitle} · {hud.playerCount}P Crew · {hud.tasksCompleted}/{hud.totalTasks} Tasks
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleResume}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Resume
              </button>
              <button
                type="button"
                data-testid="pause-settings-btn"
                onClick={() => setShowSettings(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-slate-800 hover:bg-slate-700 text-sky-200 font-medium text-sm cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                Settings (Graphics, RT, VR &amp; Builds)
              </button>
              <button
                type="button"
                data-testid="pause-story-btn"
                onClick={() => setShowStoryArchive(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-slate-800 hover:bg-slate-700 text-amber-200 font-medium text-sm cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                Project Keymaker Story Logs ({hud.storyLogs.filter((l) => l.played).length}/{hud.storyLogs.length})
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-sm cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Restart Chapter {hud.chapter}
              </button>
              <button
                type="button"
                onClick={handleTitle}
                className="w-full px-4 py-2 rounded-md border border-slate-700 hover:border-slate-500 text-slate-300 text-sm cursor-pointer"
              >
                Return to Campaign Launcher
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY / GAME OVER MODAL */}
      {phase === 'gameover' && !hud.jumpscareActive && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#050914]/86 p-4">
          <div className="w-full max-w-md rounded-lg bg-[#0d1120] border border-sky-500/40 p-7 shadow-2xl">
            <div
              className={`text-xs font-mono-tabular uppercase tracking-widest ${
                hud.outcome === 'victory' ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {hud.matchVariant === 'become_key'
                ? hud.outcome === 'victory'
                  ? 'Become the Key · Victory!'
                  : 'Become the Key · Match Over'
                : hud.outcome === 'victory'
                  ? 'All 6 Chapters Cleared · Survived!'
                  : `${hud.chapterTitle} · 1-Shot Breach`}
            </div>
            <h2 className="mt-1 font-display text-3xl font-bold text-white">
              {hud.matchVariant === 'become_key'
                ? hud.keyOutcomeReason === 'caught_all'
                  ? hud.isPlayerKey
                    ? 'All Survivors Caught!'
                    : 'Key Hunter Caught Everyone!'
                  : hud.keyOutcomeReason === 'key_downed'
                    ? 'Key Hunter Neutralized!'
                    : 'Survivors Escaped!'
                : hud.outcome === 'victory'
                  ? 'Escaped & Survived!'
                  : 'Caught by Giant Key'}
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              {hud.matchVariant === 'become_key'
                ? `${hud.playerCount}-Player Become the Key match finished in ${formatTime(hud.elapsedTime)}. Total catches: ${hud.catchesCount}.`
                : hud.outcome === 'victory'
                  ? `Your ${hud.playerCount === 1 ? 'solo mission' : `${hud.playerCount}-player crew`} conquered all 6 Chapters, locked every weight pad by hand, and returned to Earth!`
                  : hud.playerCount > 1
                    ? 'All crew members were caught by the colossal Key-Face sentinels.'
                    : 'A colossal Giant Key turned crimson red and caught you! Stay beyond 3 feet, crouch behind cargo, or hide in lockers.'}
            </p>

            <div className="mt-6 grid grid-cols-3 gap-3 border-y border-slate-800 py-4">
              <div>
                <div className="text-[11px] font-mono-tabular uppercase text-slate-400">Time</div>
                <div className="mt-1 text-xl font-mono-tabular font-bold text-white">
                  {formatTime(hud.elapsedTime)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono-tabular uppercase text-slate-400">Ship Tasks</div>
                <div className="mt-1 text-xl font-mono-tabular font-bold text-cyan-300">
                  {hud.tasksCompleted}/{hud.totalTasks}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-mono-tabular uppercase text-slate-400">Keys Stunned</div>
                <div className="mt-1 text-xl font-mono-tabular font-bold text-amber-300">
                  {hud.chasersNeutralized}
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                data-start="true"
                onClick={handleRestart}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm tracking-wide cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Retry Chapter {hud.chapter}
              </button>
              <button
                type="button"
                onClick={handleTitle}
                className="px-4 py-3 rounded-md border border-slate-700 hover:border-slate-500 text-slate-300 text-sm font-medium cursor-pointer"
              >
                Campaign
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SETTINGS MODAL (GRAPHICS, RAY-TRACING, FPS, RESOLUTION, VR/PC/CONSOLE, AUDIO, BUILDS) */}
      {showSettings && (
        <div
          data-testid="settings-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#03060f]/88 p-4"
        >
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-lg bg-[#0b1120] border border-sky-500/45 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <Settings className="w-5 h-5 text-sky-400" />
                <h2 className="font-display text-lg font-bold text-white">Game Settings &amp; Platforms</h2>
              </div>
              <button
                type="button"
                data-testid="close-settings-btn"
                onClick={() => setShowSettings(false)}
                aria-label="Close Settings"
                className="p-1.5 rounded border border-slate-700 text-slate-300 hover:text-white hover:border-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 px-5 py-2.5 border-b border-slate-800 bg-[#070b15]">
              {(
                [
                  { id: 'graphics', label: 'Graphics & RT', Icon: Cpu },
                  { id: 'platform', label: 'Controls & Platforms', Icon: Gamepad2 },
                  { id: 'audio', label: 'Audio Mixer', Icon: Volume2 },
                  { id: 'builds', label: 'Web · HTML · ZIP · APK', Icon: Download },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`settings-tab-${id}`}
                  onClick={() => setSettingsTab(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-display font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    settingsTab === id
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-slate-900 text-slate-300 hover:text-white border border-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              {settingsTab === 'graphics' && (
                <div className="space-y-4">
                  <div>
                    <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-sky-300 font-bold mb-2">
                      Graphics Quality Preset
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {(['low', 'high'] as GraphicsQuality[]).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          data-testid={`setting-quality-${preset}`}
                          onClick={() => handleUpdateSettings({ graphicsQuality: preset })}
                          className={`p-3 rounded border text-left cursor-pointer ${
                            settings.graphicsQuality === preset
                              ? 'bg-sky-500/20 border-sky-400 text-white'
                              : 'bg-[#070b15] border-slate-700 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          <div className="font-display font-bold text-sm uppercase">{preset} Graphics</div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            {preset === 'high'
                              ? 'Dynamic soft shadows, bloom post-FX, floating dust & steam plumes'
                              : 'Fast compatibility mode with crisp flat shadows & zero post-FX overhead'}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded border border-slate-800 bg-[#070b15]">
                    <div>
                      <div className="font-display font-bold text-sm text-white">
                        Hardware Ray-Tracing Reflections &amp; GI
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Planar mirror deck reflectors, live CubeCamera reflections, and dynamic GI bounce light
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="setting-rt-toggle"
                      onClick={() => handleUpdateSettings({ rayTracing: !settings.rayTracing })}
                      className={`px-4 py-2 rounded font-display font-bold text-xs cursor-pointer whitespace-nowrap shrink-0 ${
                        settings.rayTracing
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 border border-slate-600 text-slate-200 hover:border-sky-400'
                      }`}
                    >
                      {settings.rayTracing ? 'Ray-Tracing ON' : 'Ray-Tracing OFF'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-amber-300 font-bold mb-2">
                        FPS Frame Rate Limiter
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {([30, 60, 120, 0] as FpsLimit[]).map((fps) => (
                          <button
                            key={fps}
                            type="button"
                            data-testid={`setting-fps-${fps}`}
                            onClick={() => handleUpdateSettings({ fpsLimit: fps })}
                            className={`py-2 rounded border font-mono-tabular font-bold cursor-pointer whitespace-nowrap ${
                              settings.fpsLimit === fps
                                ? 'bg-amber-500 border-amber-300 text-slate-950'
                                : 'bg-[#070b15] border-slate-700 text-slate-300 hover:border-amber-400/60'
                            }`}
                          >
                            {fps === 0 ? 'MAX' : `${fps}`}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-cyan-300 font-bold mb-2">
                        Render Resolution Scale
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {([0.5, 0.75, 1.0, 1.5] as ResolutionScale[]).map((scale) => (
                          <button
                            key={scale}
                            type="button"
                            data-testid={`setting-res-${scale}`}
                            onClick={() => handleUpdateSettings({ resolutionScale: scale })}
                            className={`py-2 rounded border font-mono-tabular font-bold cursor-pointer whitespace-nowrap ${
                              settings.resolutionScale === scale
                                ? 'bg-cyan-500 border-cyan-300 text-slate-950'
                                : 'bg-[#070b15] border-slate-700 text-slate-300 hover:border-cyan-400/60'
                            }`}
                          >
                            {scale}x
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <label className="block p-3 rounded border border-slate-800 bg-[#070b15]">
                    <div className="flex items-center justify-between font-mono-tabular text-slate-200 mb-1.5">
                      <span>Field of View (FOV)</span>
                      <span className="font-bold text-sky-300 tabular-nums">{settings.fov}°</span>
                    </div>
                    <input
                      type="range"
                      min={60}
                      max={105}
                      value={settings.fov}
                      onChange={(e) => handleUpdateSettings({ fov: Number(e.target.value) })}
                      className="w-full"
                    />
                  </label>
                </div>
              )}

              {settingsTab === 'platform' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        {
                          id: 'pc',
                          title: 'PC Desktop',
                          desc: 'Mouse + Keyboard FPS',
                          Icon: Monitor,
                        },
                        {
                          id: 'mobile',
                          title: 'Mobile / Tablet',
                          desc: 'Touch stick & look pad',
                          Icon: Smartphone,
                        },
                        {
                          id: 'vr',
                          title: 'VR Headset',
                          desc: 'WebXR & 3D hands',
                          Icon: Glasses,
                        },
                        {
                          id: 'console',
                          title: 'PS / Console',
                          desc: 'DualSense gamepad',
                          Icon: Gamepad2,
                        },
                      ] as { id: PlatformMode; title: string; desc: string; Icon: typeof Monitor }[]
                    ).map(({ id, title, desc, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        data-testid={`setting-platform-${id}`}
                        onClick={() => handleUpdateSettings({ platformMode: id })}
                        className={`p-2.5 rounded border text-left cursor-pointer ${
                          settings.platformMode === id
                            ? 'bg-indigo-500/25 border-indigo-400 text-white'
                            : 'bg-[#070b15] border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-display font-bold text-xs sm:text-sm">
                          <Icon className="w-4 h-4 text-indigo-300 shrink-0" />
                          <span className="truncate">{title}</span>
                        </div>
                        <div className="mt-1 text-[10.5px] text-slate-400">{desc}</div>
                      </button>
                    ))}
                  </div>

                  {/* Always-Available On-Screen Touch Controller Switch for Phones, Tablets & 2-in-1s */}
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded border border-slate-800 bg-[#070b15]">
                    <div>
                      <div className="font-display font-bold text-xs sm:text-sm text-white">
                        On-Screen Mobile &amp; Tablet Touch Controller
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Shows the left move thumbstick, right swipe look pad, and thumb action buttons
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="setting-touch-toggle"
                      onClick={() => handleUpdateSettings({ touchControls: !settings.touchControls })}
                      className={`px-3.5 py-1.5 rounded font-display font-bold text-xs cursor-pointer whitespace-nowrap shrink-0 ${
                        settings.touchControls || settings.platformMode === 'mobile'
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 border border-slate-600 text-slate-200 hover:border-sky-400'
                      }`}
                    >
                      {settings.touchControls || settings.platformMode === 'mobile' ? 'Touch Pad ON' : 'Touch Pad OFF'}
                    </button>
                  </div>

                  {settings.platformMode === 'vr' && (
                    <div className="p-3.5 rounded border border-sky-500/40 bg-[#070e1c] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-display font-bold text-sm text-sky-200">
                            WebXR Headset &amp; Hand Controls
                          </div>
                          <div className="text-[11px] text-slate-300">
                            Browser WebXR API: {vrSupported ? 'Detected' : 'Simulated Stereo Visor Mode'} · Gamepads: {gamepadCount}
                          </div>
                        </div>
                        <button
                          type="button"
                          data-testid="enter-vr-btn"
                          onClick={handleLaunchVr}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-xs cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Glasses className="w-4 h-4" />
                          Enter VR Headset
                        </button>
                      </div>
                      <div
                        data-testid="vr-settings-bindings"
                        className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] font-mono-tabular text-slate-200 pt-2 border-t border-sky-500/25"
                      >
                        <span>Left Stick / WASD · Move</span>
                        <span>Right Stick / Mouse · Turn &amp; Look</span>
                        <span>Y Button / Y Key · Flashlight</span>
                        <span>Z / Right-Drag / LB+Stick · Move Hands</span>
                        <span>Trigger / Click · Grab Crate or Fire</span>
                        <span>Grip / Left Trigger · Curl &amp; Aim Torch</span>
                        <span>X / A / E · Interact, Doors &amp; Climb</span>
                        <span>B / Q / [1–5] · Cycle Hands &amp; Guns</span>
                        <span>L3 / Shift · Sprint</span>
                        <span>R3 / C · Sneak / Crouch</span>
                      </div>
                      {vrMessage && (
                        <div className="text-[11px] font-mono-tabular text-amber-200">{vrMessage}</div>
                      )}
                    </div>
                  )}

                  {settings.platformMode === 'mobile' && (
                    <div
                      data-testid="mobile-settings-info"
                      className="p-3.5 rounded border border-emerald-500/40 bg-[#071412] space-y-1.5"
                    >
                      <div className="font-display font-bold text-sm text-emerald-200">
                        Phone &amp; Tablet Touch Layout Active
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        Multi-touch lets you steer with the Left Stick while swiping anywhere on the right half of the screen to aim and tapping Grab/Fire, Act, Torch, Sneak, Sprint, Swap, or Reload.
                      </p>
                    </div>
                  )}

                  {settings.platformMode === 'console' && (
                    <div className="p-3.5 rounded border border-indigo-500/40 bg-[#070b18] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-display font-bold text-sm text-indigo-200">
                          PS / DualSense Controller Binding
                        </span>
                        <span className="font-mono-tabular text-[11px] text-emerald-300">
                          Connected Gamepads: {gamepadCount}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] font-mono-tabular text-slate-300">
                        <span>Left Stick · Move</span>
                        <span>Right Stick · Aim Camera</span>
                        <span>✕ Cross · Action / Climb</span>
                        <span>○ Circle · Sneak</span>
                        <span>□ Square · Interact / Reload</span>
                        <span>△ Triangle · Cycle Weapons</span>
                        <span>R1 / R2 · Grab Prop / Shoot</span>
                        <span>L1 / D-Up · Left Hand / Lights</span>
                      </div>
                    </div>
                  )}

                  {/* Cross-Platform Controls Comparison Table */}
                  <div className="rounded border border-slate-800 bg-[#070b15] overflow-hidden">
                    <div className="px-3 py-2 border-b border-slate-800 font-display font-bold text-xs text-sky-300 uppercase tracking-wider">
                      All-Platform Controls Table
                    </div>
                    <div className="overflow-x-auto">
                      <table
                        data-testid="controls-comparison-table"
                        className="w-full text-left border-collapse text-[11px] font-mono-tabular"
                      >
                        <thead>
                          <tr className="border-b border-slate-800 text-slate-400 bg-[#050811]">
                            <th className="py-2 px-2.5 font-bold">Action</th>
                            <th className="py-2 px-2.5 font-bold">PC</th>
                            <th className="py-2 px-2.5 font-bold text-emerald-300">Mobile / Tablet</th>
                            <th className="py-2 px-2.5 font-bold text-sky-300">VR</th>
                            <th className="py-2 px-2.5 font-bold text-indigo-300">Console</th>
                          </tr>
                        </thead>
                        <tbody>
                          {PLATFORM_CONTROL_TABLE.map((row) => (
                            <tr
                              key={row.action}
                              className="border-b border-slate-800/70 last:border-b-0 hover:bg-slate-900/50"
                            >
                              <td className="py-1.5 px-2.5 font-bold text-white whitespace-nowrap">{row.action}</td>
                              <td className="py-1.5 px-2.5 text-slate-300">{row.pc}</td>
                              <td className="py-1.5 px-2.5 text-emerald-200">{row.mobile}</td>
                              <td className="py-1.5 px-2.5 text-sky-200">{row.vr}</td>
                              <td className="py-1.5 px-2.5 text-indigo-200">{row.console}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {settingsTab === 'audio' && (
                <div className="space-y-4">
                  <label className="block p-3 rounded border border-slate-800 bg-[#070b15]">
                    <div className="flex justify-between font-mono-tabular text-slate-200 mb-1.5">
                      <span>Master Volume</span>
                      <span className="font-bold text-sky-300 tabular-nums">
                        {Math.round(volumes.master * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(volumes.master * 100)}
                      onChange={(e) => setVolumes((v) => ({ ...v, master: Number(e.target.value) / 100 }))}
                      className="w-full"
                    />
                  </label>
                  <label className="block p-3 rounded border border-slate-800 bg-[#070b15]">
                    <div className="flex justify-between font-mono-tabular text-slate-200 mb-1.5">
                      <span>SFX, Gunfire &amp; Jumpscares</span>
                      <span className="font-bold text-amber-300 tabular-nums">
                        {Math.round(volumes.sfx * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(volumes.sfx * 100)}
                      onChange={(e) => setVolumes((v) => ({ ...v, sfx: Number(e.target.value) / 100 }))}
                      className="w-full"
                    />
                  </label>
                  <label className="block p-3 rounded border border-slate-800 bg-[#070b15]">
                    <div className="flex justify-between font-mono-tabular text-slate-200 mb-1.5">
                      <span>Crew Comms &amp; Voice Chat</span>
                      <span className="font-bold text-emerald-300 tabular-nums">
                        {Math.round(volumes.voice * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(volumes.voice * 100)}
                      onChange={(e) => setVolumes((v) => ({ ...v, voice: Number(e.target.value) / 100 }))}
                      className="w-full"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    className={`w-full py-2.5 rounded font-display font-bold text-xs cursor-pointer ${
                      muted
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-800 border border-slate-600 text-slate-200 hover:border-sky-400'
                    }`}
                  >
                    {muted ? 'Unmute All Audio' : 'Mute All Audio [M]'}
                  </button>
                </div>
              )}

              {settingsTab === 'builds' && (
                <div className="space-y-3.5" data-testid="builds-tab-content">
                  <div className="p-3.5 rounded border border-emerald-500/45 bg-[#071514] flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-[200px] flex-1">
                      <div className="flex items-center gap-2 font-display font-bold text-sm text-emerald-200">
                        <Archive className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>Complete Project .ZIP Archive</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-300 leading-relaxed">
                        Downloads a runnable bundle containing full source code, 3D assets,{' '}
                        <code className="text-emerald-200">README-HOW-TO-RUN.txt</code>, and scripts for standalone{' '}
                        <code className="text-amber-200">.html</code>, Windows <code className="text-sky-200">.exe</code>, and Android <code className="text-emerald-200">.apk</code>.
                      </div>
                    </div>
                    <a
                      href="/api/download-zip"
                      download="uscss-aegis-09-project-keymaker.zip"
                      data-testid="download-zip-btn"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-xs cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      Download Complete .ZIP
                    </a>
                  </div>

                  <div className="p-3.5 rounded border border-sky-500/40 bg-[#070e1c] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-display font-bold text-sm text-white">
                        Install as Website App (PWA)
                      </div>
                      <div className="text-[11px] text-slate-300">
                        Offline Service Worker precaching with standalone window support on desktop &amp; mobile
                      </div>
                    </div>
                    <PWAInstallButton />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="p-3 rounded border border-slate-800 bg-[#070b15] space-y-1.5">
                      <div className="flex items-center gap-1.5 font-display font-bold text-amber-300">
                        <HardDrive className="w-4 h-4" />
                        <span>Standalone .HTML</span>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        Single self-contained offline HTML file built into{' '}
                        <code className="text-amber-200">dist-html/index.html</code>.
                      </p>
                      <div className="px-2 py-1 rounded bg-black/50 font-mono-tabular text-[10.5px] text-sky-300">
                        npm run build:html
                      </div>
                    </div>

                    <div className="p-3 rounded border border-slate-800 bg-[#070b15] space-y-1.5">
                      <div className="flex items-center gap-1.5 font-display font-bold text-sky-300">
                        <Monitor className="w-4 h-4" />
                        <span>Windows .EXE</span>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        Electron desktop wrapper configured in{' '}
                        <code className="text-sky-200">electron-builder.json</code>.
                      </p>
                      <div className="px-2 py-1 rounded bg-black/50 font-mono-tabular text-[10.5px] text-sky-300">
                        npm run build:exe
                      </div>
                    </div>

                    <div className="p-3 rounded border border-emerald-500/35 bg-[#070b15] space-y-1.5">
                      <div className="flex items-center gap-1.5 font-display font-bold text-emerald-300">
                        <Smartphone className="w-4 h-4" />
                        <span>Android .APK &amp; Tablet</span>
                      </div>
                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        On Android phones/tablets, use <strong>Install App (PWA)</strong> above for instant fullscreen offline play—no sideload needed. To compile a native <code className="text-emerald-200">.apk</code> via <code className="text-emerald-200">capacitor.config.ts</code> on your PC (Android Studio/SDK required):
                      </p>
                      <div className="px-2 py-1 rounded bg-black/50 font-mono-tabular text-[10px] text-emerald-300 break-all">
                        npx cap add android &amp;&amp; npm run build:apk
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PROJECT KEYMAKER STORY ARCHIVE MODAL (8 BLACK-BOX LOGS) */}
      {showStoryArchive && (
        <div
          data-testid="story-archive-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#03060f]/88 p-4"
        >
          <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-lg bg-[#0b1120] border border-amber-500/45 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-5 h-5 text-amber-400" />
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    Project Keymaker · Crew Black-Box Archive
                  </h2>
                  <p className="text-[11px] font-mono-tabular text-slate-400">
                    Recovered {hud.storyLogs.filter((l) => l.played).length}/{hud.storyLogs.length} Field Recordings aboard USCSS Aegis-09
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="close-story-btn"
                onClick={() => setShowStoryArchive(false)}
                aria-label="Close Story Archive"
                className="p-1.5 rounded border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3">
              {hud.storyLogs.map((log) => (
                <div
                  key={log.id}
                  className={`p-3.5 rounded border ${
                    log.played
                      ? 'bg-[#120e06]/85 border-amber-500/50'
                      : 'bg-[#070b15] border-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <span className="font-display font-bold text-sm text-amber-300">{log.title}</span>
                    <span className="text-[11px] font-mono-tabular text-slate-400">
                      {log.roomName} · {log.played ? 'Recovered' : 'Signal Unscanned'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">{log.transcript}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
