import { CHAPTER_DEFS, PLAYER_SPAWNS, createLevelGeometry, getRoomAtPosition } from './levelData';
import type {
  BoxCollider,
  BulkheadDoorState,
  ChapterId,
  ChaserEntity,
  CylinderCollider,
  DialogLine,
  DialogTone,
  DifficultyTier,
  DrawerState,
  HudSnapshot,
  InteractTarget,
  LootItem,
  MovablePropState,
  PlayerCount,
  PlayerHudSnapshot,
  PlayerState,
  SimEvent,
  SimInput,
  SimulationOptions,
  SimulationState,
  TaskHudInfo,
  WeaponDef,
  WeaponKind,
} from './types';

export const PLAYER_EYE_HEIGHT = 1.62;
export const PLAYER_SNEAK_EYE_HEIGHT = 1.02;
export const KEY_EYE_HEIGHT = 2.55;
export const PLAYER_RADIUS = 0.45;
export const KEY_PLAYER_RADIUS = 0.85;
export const PLAYER_WALK_SPEED = 5.2;
export const PLAYER_SPRINT_SPEED = 8.8;
export const PLAYER_SNEAK_SPEED = 3.0;
export const KEY_WALK_SPEED = 6.4;
export const KEY_SPRINT_SPEED = 10.4;
export const ROOM_LIGHTS_DRAIN_PER_SEC = 1.8;
export const FLASHLIGHT_BATTERY_DRAIN_PER_SEC = 1.65;
export const BATTERY_RESTORE_AMOUNT = 60;
export const INTERACT_RANGE = 3.8;
export const HAND_GRAB_RANGE = 4.6;

export const WEAPON_DEFS: Record<WeaponKind, WeaponDef> = {
  sidearm: {
    kind: 'sidearm',
    slot: 2,
    name: 'Pulse Sidearm',
    shortName: 'SIDEARM',
    cooldown: 0.26,
    damage: 1,
    pellets: 1,
    spread: 0,
    range: 38,
    stunSec: 2.2,
    knockback: 1.15,
    ammoPerPickup: 8,
    colorHex: 0x38bdf8,
  },
  shotgun: {
    kind: 'shotgun',
    slot: 3,
    name: 'Riot Scattergun',
    shortName: 'SHOTGUN',
    cooldown: 0.62,
    damage: 1,
    pellets: 5,
    spread: 0.09,
    range: 22,
    stunSec: 3.2,
    knockback: 2.5,
    ammoPerPickup: 6,
    colorHex: 0xf97316,
  },
  carbine: {
    kind: 'carbine',
    slot: 4,
    name: 'Auto-Carbine MK4',
    shortName: 'CARBINE',
    cooldown: 0.11,
    damage: 1,
    pellets: 1,
    spread: 0.025,
    range: 42,
    stunSec: 1.5,
    knockback: 0.65,
    ammoPerPickup: 14,
    colorHex: 0xa855f7,
  },
  railgun: {
    kind: 'railgun',
    slot: 5,
    name: 'Ion Railcannon',
    shortName: 'RAILGUN',
    cooldown: 0.92,
    damage: 3,
    pellets: 1,
    spread: 0,
    range: 58,
    stunSec: 4.0,
    knockback: 3.0,
    ammoPerPickup: 4,
    colorHex: 0x10b981,
  },
};

const SLOT_TO_WEAPON: Record<2 | 3 | 4 | 5, WeaponKind> = {
  2: 'sidearm',
  3: 'shotgun',
  4: 'carbine',
  5: 'railgun',
};

// Giant Key-Faces turn crimson RED within 6.8m, and only spot exposed crew within ~3 feet clear air (~2.3m center-to-center)
export const KEY_NEAR_RED_M = 6.8;
export const KEY_SIGHT_NORMAL_M = 2.3;
export const KEY_SIGHT_LIGHTS_M = 2.75;
export const KEY_SIGHT_SNEAK_M = 1.65;
export const KEY_SPRINT_NOISE_M = 3.6;

export const INTRO_CUTSCENE_DURATION = 9.0;
export const CUTSCENE_LAUNCH_END = 4.0;
export const CUTSCENE_LAND_END = 8.0;

const CHAPTER_SPAWNS: Record<ChapterId, { x: number; z: number; yaw: number }> = {
  1: { x: -4.0, z: 2.0, yaw: 1.57 },
  2: { x: -54.0, z: 0.0, yaw: Math.PI / 2 },
  3: { x: -108.0, z: -22.0, yaw: 0 },
  4: { x: 86.0, z: -20.0, yaw: -Math.PI / 2 },
  5: { x: 0.0, z: -42.0, yaw: 0 },
  6: { x: 0.0, z: 42.0, yaw: Math.PI },
};

function createPlayerState(
  index: number,
  startChapter: ChapterId = 1,
  isBot = false,
  isKeyHunter = false,
  armedSurvivor = false,
): PlayerState {
  const baseSpawn = PLAYER_SPAWNS[index] ?? {
    id: index,
    name: `P${index + 1}`,
    color: '#38bdf8',
    x: -4 + (index % 5) * 3.5,
    z: -4 + Math.floor(index / 5) * 5,
    yaw: 1.57,
  };
  const chSpawn = CHAPTER_SPAWNS[startChapter];
  const offsetZ = index === 0 ? 0 : ((index % 4) - 1.5) * 1.4;
  // In Become-the-Key, place the Key Hunter in open East Security Armory clear of the central pillar facing toward Bridge
  const x = isKeyHunter
    ? 57.5
    : startChapter === 1
      ? baseSpawn.x
      : chSpawn.x;
  const z = isKeyHunter
    ? 3.8
    : startChapter === 1
      ? baseSpawn.z
      : chSpawn.z + offsetZ;

  const startWeapons: WeaponKind[] = isKeyHunter
    ? []
    : startChapter > 1 || armedSurvivor
      ? ['sidearm']
      : [];

  return {
    id: index,
    name: isKeyHunter ? `THE KEY (${baseSpawn.name})` : isBot ? `BOT-${index + 1}` : baseSpawn.name,
    color: isKeyHunter ? '#ef4444' : baseSpawn.color,
    isBot,
    isKeyHunter,
    keySenseCooldown: 0,
    keySenseActiveTimer: 0,
    keyLungeTimer: 0,
    catchesCount: 0,
    aiGoalTimer: 0.4 + (index % 5) * 0.35,
    aiTargetX: x,
    aiTargetZ: z,
    x,
    y: isKeyHunter ? KEY_EYE_HEIGHT : PLAYER_EYE_HEIGHT,
    z,
    yaw: isKeyHunter ? Math.PI / 2 : startChapter === 1 ? baseSpawn.yaw : chSpawn.yaw,
    pitch: -0.04,
    radius: isKeyHunter ? KEY_PLAYER_RADIUS : PLAYER_RADIUS,
    hp: isKeyHunter ? 300 : 100,
    maxHp: isKeyHunter ? 300 : 100,
    stamina: 100,
    isSprinting: false,
    isSneaking: false,
    hidingSpotId: null,
    climbingRigId: null,
    climbProgress: 0,
    fuses: 0,
    alive: true,
    invulnTimer: 0,
    bobDistance: 0,
    hasHands: !isKeyHunter,
    grabbedPropId: null,
    leftGrabbedPropId: null,
    handReachTimer: 0,
    leftHandReachTimer: 0,
    activeHand: 'right',
    handReachX: 0,
    handReachY: 1,
    handReachZ: 0,
    hasGun: startWeapons.length > 0,
    weaponsUnlocked: startWeapons,
    activeWeapon: 'sidearm',
    activeSlot: isKeyHunter ? 1 : armedSurvivor ? 2 : 1,
    ammo: isKeyHunter ? 0 : armedSurvivor ? 14 : startChapter > 1 ? 8 : 0,
    maxAmmo: 36,
    fireCooldown: 0,
    recoil: 0,
    muzzleFlashTimer: 0,
    flashlightOn: true,
    battery: 100,
    batteries: 1,
    medkits: isKeyHunter ? 0 : startChapter > 1 || armedSurvivor ? 1 : 0,
    medkitShieldTimer: 0,
    hoverTarget: null,
    statusBanner: '',
    statusBannerTimer: 0,
    trauma: 0,
  };
}

export function createInitialSimulation(
  phase: SimulationState['phase'] = 'title',
  playerCount: PlayerCount = 1,
  startChapter: ChapterId = 1,
  options: SimulationOptions = {},
): SimulationState {
  const gameMode = options.gameMode ?? 'story';
  const matchVariant = options.matchVariant ?? 'coop';
  const difficulty: DifficultyTier = options.difficulty ?? 'standard';
  const playAsKey = options.playAsKey ?? true;
  const localSplitCount = options.localSplitCount ?? (Math.min(4, Math.max(1, playerCount)) as 1 | 2 | 3 | 4);

  const {
    rooms,
    tasks,
    doors,
    climbRigs,
    hidingSpots,
    storyLogs,
    props,
    switches,
    movableProps,
    pressurePlates,
    charger,
    guide,
    boxes,
    cylinders,
    cabinets,
    drawers,
    loot,
    chasers,
    exitDoor,
  } = createLevelGeometry();

  if (matchVariant === 'become_key') {
    for (const d of doors) {
      d.locked = false;
      d.fuseInserted = true;
      d.openProgress = 1;
    }
  } else if (startChapter > 1) {
    for (const t of tasks) {
      if (t.chapter < startChapter) t.completed = true;
    }
    for (const p of pressurePlates) {
      if (p.chapter < startChapter) p.activated = true;
    }
    for (const d of doors) {
      if (d.chapter < startChapter) {
        d.locked = false;
        d.fuseInserted = true;
        d.openProgress = 1;
      }
    }
    for (const r of climbRigs) {
      if (r.chapter < startChapter) r.fuseCollected = true;
    }
  }

  const effectiveChasers = matchVariant === 'become_key' ? [] : chasers;

  const players: PlayerState[] = [];
  const keyPlayerIndex = matchVariant === 'become_key' ? (playAsKey ? 0 : Math.max(0, playerCount - 1)) : -1;
  for (let i = 0; i < playerCount; i++) {
    const isBot = i >= localSplitCount;
    const isKeyHunter = i === keyPlayerIndex;
    const armedSurvivor = matchVariant === 'become_key' && !isKeyHunter;
    players.push(createPlayerState(i, startChapter, isBot, isKeyHunter, armedSurvivor));
  }

  const chDef = CHAPTER_DEFS[startChapter - 1] ?? CHAPTER_DEFS[0];
  const tasksCompleted = tasks.filter((t) => t.completed).length;

  const state: SimulationState = {
    phase,
    gameMode,
    matchVariant,
    difficulty,
    playerCount,
    localSplitCount,
    chapter: startChapter,
    maxUnlockedChapter: startChapter,
    introTime: 0,
    elapsedTime: 0,
    hitstopTimer: 0,
    trauma: 0,
    jumpscareTimer: 0,
    jumpscareChaserId: null,
    keyOutcomeReason: null,
    player: players[0],
    players,
    powerSupply: 100,
    roomLightsOn: false,
    flashlightOn: players[0].flashlightOn,
    tasksCompleted,
    totalTasks: tasks.length,
    activeTaskId: null,
    activeTaskPlayerId: null,
    drawersOpenedCount: 0,
    chasersNeutralized: 0,
    cutsceneTime: 0,
    cutsceneAct: 'launch',
    rooms,
    tasks,
    doors,
    climbRigs,
    hidingSpots,
    storyLogs,
    props,
    switches,
    movableProps,
    pressurePlates,
    charger,
    guide,
    boxes,
    cylinders,
    cabinets,
    drawers,
    loot,
    chasers: effectiveChasers,
    exitDoor,
    hoverTarget: null,
    statusBanner:
      matchVariant === 'become_key'
        ? players[0].isKeyHunter
          ? 'YOU ARE THE GIANT KEY! Press [E] for Heat-Sense · [Click] Lunge Catch all Survivors!'
          : 'SURVIVE THE KEY HUNTER! Visit the Security Armory for Heavy Guns & escape!'
        : startChapter === 1
          ? 'Use Bare Hands [Click/E] to haul Power Cube onto Plate · Raid Armory [2-5] Guns · [Shift] Sprint · [C] Sneak.'
          : `${chDef.title}: ${chDef.objectiveSummary}`,
    statusBannerTimer: 6.5,
    activeStoryCaption: '',
    activeStoryCaptionTimer: 0,
    activeDialog: null,
    activeDialogTimer: 0,
    dialogQueue: [],
    spokenTriggerIds: [],
  };
  updateGuideGuidance(state);
  if (phase === 'intro_cutscene') {
    const firstIntro = makeDialogLine(
      'intro-0',
      'Cmdr. Marcus Vance',
      'Rescue Shuttle Echo-7',
      'This is Commander Marcus Vance on shuttle Echo-Seven. USCSS Aegis-09 went silent over Jupiter after Project Keymaker triggered a deck-wide containment lock!',
      'commander',
      3.5,
    );
    state.activeDialog = firstIntro;
    state.activeDialogTimer = firstIntro.duration;
    state.activeStoryCaption = `${firstIntro.speaker}: "${firstIntro.text}"`;
    state.activeStoryCaptionTimer = firstIntro.duration;
    state.spokenTriggerIds.push('intro-0');
  } else if (phase === 'playing') {
    const welcome =
      matchVariant === 'become_key'
        ? makeDialogLine(
            'open-bkey-1',
            'Ship Security AI',
            'AEGIS-09 HUNT PROTOCOL',
            players[0].isKeyHunter
              ? `Become the Key active across all 9 decks! Track down and catch all ${players.filter((pl) => !pl.isKeyHunter).length} Survivors before they arm up.`
              : 'Alert! A Giant Key Hunter is loose on board! Raid the Security Armory for Shotguns, Carbines & Railguns!',
            'urgent',
            6.2,
          )
        : makeDialogLine(
            'open-1',
            'Cmdr. Marcus Vance',
            'Deck Comms · Bridge',
            'Welcome aboard Aegis-09! Pick up the Blue Power Cube with your Hands [Click or E] and raid East Armory for heavy weapons!',
            'commander',
            6.4,
          );
    const followUp = makeDialogLine(
      'open-2',
      'Cmdr. Marcus Vance',
      'Deck Comms · Bridge',
      'Press [1-5] or [Q] to switch between Bare Hands, Sidearm, Shotgun, Carbine, and Railgun · Press [H] to radio me anytime.',
      'commander',
      6.0,
    );
    state.activeDialog = welcome;
    state.activeDialogTimer = welcome.duration;
    state.dialogQueue = matchVariant === 'become_key' ? [] : [followUp];
    state.activeStoryCaption = `${welcome.speaker}: "${welcome.text}"`;
    state.activeStoryCaptionTimer = welcome.duration;
    state.spokenTriggerIds.push('opening-bridge');
  }
  return state;
}

function doorToBoxCollider(door: BulkheadDoorState): BoxCollider {
  const halfX = door.orientation === 'x' ? door.width * 0.5 : door.depth * 0.5;
  const halfZ = door.orientation === 'z' ? door.width * 0.5 : door.depth * 0.5;
  return {
    id: `col-${door.id}`,
    minX: door.x - halfX,
    maxX: door.x + halfX,
    minZ: door.z - halfZ,
    maxZ: door.z + halfZ,
    height: 5.5,
    kind: 'wall',
  };
}

export function resolveCircleCollisions(
  x: number,
  z: number,
  radius: number,
  boxes: BoxCollider[],
  cylinders: CylinderCollider[],
  exitDoorOpen: boolean,
  exitDoorX: number,
  exitDoorZ: number,
  exitDoorWidth: number,
  doors: BulkheadDoorState[] = [],
  movableProps: MovablePropState[] = [],
  ignorePropId?: string | null,
): { x: number; z: number } {
  let nx = x;
  let nz = z;

  const extraBoxes: BoxCollider[] = [];
  if (!exitDoorOpen) {
    extraBoxes.push({
      id: 'exit-closed-blocker',
      minX: exitDoorX - exitDoorWidth * 0.5,
      maxX: exitDoorX + exitDoorWidth * 0.5,
      minZ: exitDoorZ - 0.5,
      maxZ: exitDoorZ + 0.5,
      height: 4,
      kind: 'wall',
    });
  }
  for (const d of doors) {
    if (d.locked || d.openProgress < 0.72) {
      extraBoxes.push(doorToBoxCollider(d));
    }
  }

  const allBoxes = extraBoxes.length > 0 ? [...boxes, ...extraBoxes] : boxes;

  for (let pass = 0; pass < 2; pass++) {
    for (const box of allBoxes) {
      const closestX = Math.max(box.minX, Math.min(nx, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(nz, box.maxZ));
      const dx = nx - closestX;
      const dz = nz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 1e-5) {
          const push = radius - dist;
          nx += (dx / dist) * push;
          nz += (dz / dist) * push;
        } else {
          const leftPen = nx - box.minX;
          const rightPen = box.maxX - nx;
          const topPen = nz - box.minZ;
          const bottomPen = box.maxZ - nz;
          const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
          if (minPen === leftPen) nx = box.minX - radius;
          else if (minPen === rightPen) nx = box.maxX + radius;
          else if (minPen === topPen) nz = box.minZ - radius;
          else nz = box.maxZ + radius;
        }
      }
    }

    for (const cyl of cylinders) {
      const dx = nx - cyl.x;
      const dz = nz - cyl.z;
      const minDist = radius + cyl.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        const push = minDist - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      }
    }

    for (const mp of movableProps) {
      if (mp.id === ignorePropId || mp.heldByPlayerId !== null || mp.y > 1.35) continue;
      const dx = nx - mp.x;
      const dz = nz - mp.z;
      const minDist = radius + mp.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        const push = minDist - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      }
    }
  }

  return { x: nx, z: nz };
}

export function getForwardVector(yaw: number, pitch = 0): { x: number; y: number; z: number } {
  const cosPitch = Math.cos(pitch);
  return {
    x: -Math.sin(yaw) * cosPitch,
    y: Math.sin(pitch),
    z: -Math.cos(yaw) * cosPitch,
  };
}

export function hasLineOfSight(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  boxes: BoxCollider[],
  cylinders: CylinderCollider[],
  doors: BulkheadDoorState[] = [],
  includeCoverProps = false,
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return true;
  const steps = Math.ceil(len / 0.45);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x1 + dx * t;
    const pz = z1 + dz * t;
    for (const b of boxes) {
      if (b.kind === 'cabinet' || b.kind === 'console' || b.kind === 'charger' || b.kind === 'climb') continue;
      if (!includeCoverProps && b.kind === 'prop') continue;
      if (px >= b.minX && px <= b.maxX && pz >= b.minZ && pz <= b.maxZ) return false;
    }
    for (const d of doors) {
      if (d.openProgress < 0.72) {
        const db = doorToBoxCollider(d);
        if (px >= db.minX && px <= db.maxX && pz >= db.minZ && pz <= db.maxZ) return false;
      }
    }
    for (const c of cylinders) {
      if ((px - c.x) ** 2 + (pz - c.z) ** 2 <= c.radius * c.radius) return false;
    }
  }
  return true;
}

export function getLootWorldPos(item: LootItem, drawers: DrawerState[]): { x: number; y: number; z: number } {
  if (!item.drawerId) {
    return { x: item.x, y: item.y, z: item.z };
  }
  const drawer = drawers.find((d) => d.id === item.drawerId);
  if (!drawer) return { x: item.x, y: item.y, z: item.z };
  const slideDist = drawer.openProgress * 0.48;
  return {
    x: item.x + drawer.slideDirX * (0.34 + slideDist),
    y: drawer.worldY + 0.04,
    z: item.z + drawer.slideDirZ * (0.34 + slideDist),
  };
}

function intersectRaySphere(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cy: number,
  cz: number,
  r: number,
): number | null {
  const vx = ox - cx;
  const vy = oy - cy;
  const vz = oz - cz;
  const b = vx * dx + vy * dy + vz * dz;
  const c = vx * vx + vy * vy + vz * vz - r * r;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  if (t >= 0.05) return t;
  const t2 = -b + Math.sqrt(disc);
  return t2 >= 0.05 ? t2 : null;
}

function intersectRayBox(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
): number | null {
  let tmin = -Infinity;
  let tmax = Infinity;

  const axes: [number, number, number, number][] = [
    [ox, dx, minX, maxX],
    [oy, dy, minY, maxY],
    [oz, dz, minZ, maxZ],
  ];

  for (const [o, d, bmin, bmax] of axes) {
    if (Math.abs(d) < 1e-6) {
      if (o < bmin || o > bmax) return null;
    } else {
      let t1 = (bmin - o) / d;
      let t2 = (bmax - o) / d;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      if (t1 > tmin) tmin = t1;
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
  }

  return tmin >= 0.05 ? tmin : tmax >= 0.05 ? tmax : null;
}

function getLootSublabel(item: LootItem): string {
  switch (item.type) {
    case 'gun':
      return 'Equips Pulse Sidearm · Press [2] to shoot Giant Keys';
    case 'shotgun':
      return 'Equips Riot Scattergun · Press [3] · 5-pellet close blast';
    case 'carbine':
      return 'Equips Auto-Carbine MK4 · Press [4] · Rapid-fire stun rifle';
    case 'railgun':
      return 'Equips Ion Railcannon · Press [5] · High-energy instant KO';
    case 'battery':
      return 'Adds +1 Battery Pack (+60% Flashlight Charge)';
    case 'medkit':
      return 'Adds +1 Medkit · [T] heals +60 HP & activates 10s Trauma Shield';
    case 'ammo':
      return 'Reloads +8 Energy Rounds';
    case 'fuse':
      return 'Inserts into Sealed Bulkhead Doors';
  }
}

export function findLookTargetForPlayer(state: SimulationState, p: PlayerState): InteractTarget | null {
  if (!p.alive || p.isKeyHunter) return null;

  if (p.hidingSpotId) {
    const spot = state.hidingSpots.find((h) => h.id === p.hidingSpotId);
    return {
      kind: 'hide',
      id: p.hidingSpotId,
      prompt: `Exit ${spot?.name ?? 'Hiding Spot'}`,
      sublabel: 'Hidden from Giant Key-Face sightlines · Press [E] to step out',
    };
  }

  if (p.climbingRigId) {
    const rig = state.climbRigs.find((r) => r.id === p.climbingRigId);
    if (rig) {
      if (p.climbProgress >= 0.8 && !rig.fuseCollected) {
        return {
          kind: 'climb_fuse',
          id: rig.id,
          prompt: `Grab ${rig.fuseLabel}`,
          sublabel: 'Use High-Voltage Fuse to unlock sealed Bulkhead Door',
        };
      }
      return {
        kind: 'climb',
        id: rig.id,
        prompt: p.climbProgress >= 0.8 ? 'Climb Down Scaffolding' : 'Dismount Ladder (Hold W to Climb Up)',
        sublabel: rig.fuseCollected
          ? 'Fuse collected — climb down and unlock the Blast Door'
          : 'Hold [W] to climb to upper catwalk · [E] to drop down',
      };
    }
  }

  const { drawers, loot, tasks, doors, climbRigs, hidingSpots, storyLogs, charger, exitDoor, players, movableProps } = state;
  const dir = getForwardVector(p.yaw, p.pitch);
  const ox = p.x;
  const oy = p.y;
  const oz = p.z;

  // If currently holding a movable prop with your Hands, prioritize Throw / Drop hint unless looking directly at a door/console nearby
  let bestDist = INTERACT_RANGE + 0.8;
  let bestTarget: InteractTarget | null = null;

  for (const other of players) {
    if (other.id === p.id || other.alive) continue;
    const dist = Math.hypot(other.x - p.x, other.z - p.z);
    if (dist <= 2.5) {
      const toOtherX = (other.x - p.x) / (dist || 1);
      const toOtherZ = (other.z - p.z) / (dist || 1);
      const facingDot = dir.x * toOtherX + dir.z * toOtherZ;
      if (facingDot > 0.35 || dist < 1.4) {
        bestDist = dist - 0.8;
        bestTarget = {
          kind: 'revive',
          id: String(other.id),
          prompt: `Revive ${other.name}`,
          sublabel: 'Restore downed crewmate (50 HP)',
        };
      }
    }
  }

  for (const item of loot) {
    if (item.collected) continue;
    if (item.drawerId) {
      const parentDrawer = drawers.find((d) => d.id === item.drawerId);
      if (!parentDrawer || parentDrawer.openProgress < 0.45) continue;
    }
    const pos = getLootWorldPos(item, drawers);
    const hitT = intersectRaySphere(ox, oy, oz, dir.x, dir.y, dir.z, pos.x, pos.y + 0.04, pos.z, 0.38);
    if (hitT !== null && hitT <= INTERACT_RANGE + 0.4 && hitT < bestDist) {
      bestDist = hitT - 0.55;
      bestTarget = {
        kind: 'loot',
        id: item.id,
        prompt: `Take ${item.label}`,
        sublabel: getLootSublabel(item),
      };
    }
  }

  // Movable Heavy Props (Physical Hands carry within arm reach!)
  if (!p.grabbedPropId || !p.leftGrabbedPropId) {
    for (const mp of movableProps) {
      if (mp.heldByPlayerId !== null) continue;
      const pad = mp.halfSize + 0.25;
      const hitT = intersectRayBox(
        ox,
        oy,
        oz,
        dir.x,
        dir.y,
        dir.z,
        mp.x - pad,
        mp.x + pad,
        mp.y,
        mp.y + mp.height + 0.2,
        mp.z - pad,
        mp.z + pad,
      );
      if (hitT !== null && hitT <= HAND_GRAB_RANGE && hitT < bestDist) {
        bestDist = hitT;
        bestTarget = {
          kind: 'prop',
          id: mp.id,
          prompt: `Grab ${mp.label}`,
          sublabel: mp.isBlockade
            ? 'Doorway Blockade · Click / [E] to haul aside or hurl'
            : 'Carry onto glowing Weight Pad or Click to Throw at Giant Keys!',
        };
      }
    }
  }

  for (const h of hidingSpots) {
    if (h.occupantPlayerId !== null) continue;
    const hitT = intersectRayBox(ox, oy, oz, dir.x, dir.y, dir.z, h.x - 0.85, h.x + 0.85, 0, 2.45, h.z - 0.85, h.z + 0.85);
    if (hitT !== null && hitT <= INTERACT_RANGE + 0.5 && hitT < bestDist) {
      bestDist = hitT;
      bestTarget = {
        kind: 'hide',
        id: h.id,
        prompt: `Hide in ${h.name}`,
        sublabel: 'Giant Key-Face sentinels cannot spot you inside',
      };
    }
  }

  for (const rig of climbRigs) {
    const hitT = intersectRayBox(
      ox,
      oy,
      oz,
      dir.x,
      dir.y,
      dir.z,
      rig.x - 1.9,
      rig.x + 1.9,
      0,
      3.8,
      rig.z - 2.3,
      rig.z + 2.3,
    );
    if (hitT !== null && hitT <= INTERACT_RANGE + 0.9 && hitT < bestDist) {
      bestDist = hitT;
      bestTarget = {
        kind: 'climb',
        id: rig.id,
        prompt: rig.fuseCollected ? `Climb ${rig.name}` : `Climb Ladder for ${rig.fuseLabel}`,
        sublabel: rig.fuseCollected
          ? 'Fuse already collected'
          : `${rig.roomName} · Ascend catwalk to grab High-Voltage Fuse`,
      };
    }
  }

  for (const door of doors) {
    if (!door.locked) continue;
    const halfX = door.orientation === 'x' ? door.width * 0.5 + 0.4 : door.depth * 0.5 + 0.7;
    const halfZ = door.orientation === 'z' ? door.width * 0.5 + 0.4 : door.depth * 0.5 + 0.7;
    const hitT = intersectRayBox(
      ox,
      oy,
      oz,
      dir.x,
      dir.y,
      dir.z,
      door.x - halfX,
      door.x + halfX,
      0,
      4.5,
      door.z - halfZ,
      door.z + halfZ,
    );
    if (hitT !== null && hitT <= INTERACT_RANGE + 1.0 && hitT < bestDist) {
      bestDist = hitT;
      bestTarget = {
        kind: 'door',
        id: door.id,
        prompt: p.fuses > 0 ? `Insert Fuse · Open ${door.name}` : `Locked · ${door.name} (Need Fuse)`,
        sublabel:
          p.fuses > 0
            ? `Unlocks ${door.leadsTo} (${p.fuses} Fuse carried)`
            : `Climb scaffolding tower to grab a Fuse · Leads to ${door.leadsTo}`,
      };
    }
  }

  for (const task of tasks) {
    const hitT = intersectRayBox(
      ox,
      oy,
      oz,
      dir.x,
      dir.y,
      dir.z,
      task.x - 1.1,
      task.x + 1.1,
      0.0,
      2.3,
      task.z - 0.95,
      task.z + 0.95,
    );
    if (hitT !== null && hitT <= INTERACT_RANGE + 0.8 && hitT < bestDist) {
      bestDist = hitT;
      bestTarget = {
        kind: 'task',
        id: task.id,
        prompt: task.completed ? `${task.roomName} Online` : `Start ${task.name}`,
        sublabel: task.completed ? 'Task already completed' : `${task.roomName} · ${task.description}`,
      };
    }
  }

  for (const log of storyLogs) {
    const hitT = intersectRayBox(ox, oy, oz, dir.x, dir.y, dir.z, log.x - 0.65, log.x + 0.65, 0.2, 1.8, log.z - 0.65, log.z + 0.65);
    if (hitT !== null && hitT <= INTERACT_RANGE + 0.3 && hitT < bestDist) {
      bestDist = hitT;
      bestTarget = {
        kind: 'story_log',
        id: log.id,
        prompt: `Play ${log.title}`,
        sublabel: `${log.roomName} · Black-Box Story Log`,
      };
    }
  }

  const guideHitT = intersectRayBox(
    ox,
    oy,
    oz,
    dir.x,
    dir.y,
    dir.z,
    state.guide.x - 0.85,
    state.guide.x + 0.85,
    0.0,
    2.2,
    state.guide.z - 0.85,
    state.guide.z + 0.85,
  );
  if (guideHitT !== null && guideHitT <= INTERACT_RANGE + 0.9 && guideHitT < bestDist) {
    bestDist = guideHitT;
    bestTarget = {
      kind: 'guide',
      id: state.guide.id,
      prompt: `Ask ${state.guide.name} for Escape Route`,
      sublabel: state.guide.waypointLabel,
    };
  }

  const chargerHitT = intersectRayBox(
    ox,
    oy,
    oz,
    dir.x,
    dir.y,
    dir.z,
    charger.x - 1.0,
    charger.x + 1.0,
    0.0,
    2.4,
    charger.z - 1.0,
    charger.z + 1.0,
  );
  if (chargerHitT !== null && chargerHitT <= INTERACT_RANGE + 0.8 && chargerHitT < bestDist) {
    bestDist = chargerHitT;
    bestTarget = {
      kind: 'charger',
      id: charger.id,
      prompt: 'Charge Flashlight (100%)',
      sublabel: 'Power Room Charging Dock · Restores Flashlight & Grid',
    };
  }

  for (const sw of state.switches) {
    const hitT = intersectRayBox(
      ox,
      oy,
      oz,
      dir.x,
      dir.y,
      dir.z,
      sw.x - 0.72,
      sw.x + 0.72,
      sw.y - 0.72,
      sw.y + 0.72,
      sw.z - 0.72,
      sw.z + 0.72,
    );
    if (hitT !== null && hitT <= INTERACT_RANGE + 0.5 && hitT < bestDist) {
      bestDist = hitT;
      bestTarget = {
        kind: 'switch',
        id: sw.id,
        prompt: `Flip ${sw.name}`,
        sublabel: `${sw.roomName} · Toggle ship relay (${sw.isOn ? 'Currently ON' : 'Currently OFF'})`,
      };
    }
  }

  for (const drawer of drawers) {
    const slide = drawer.openProgress * 0.48;
    const isX = Math.abs(drawer.slideDirX) > 0.5;
    const frontX = drawer.worldX + drawer.slideDirX * slide;
    const frontZ = drawer.worldZ + drawer.slideDirZ * slide;
    const backX = drawer.worldX - drawer.slideDirX * 0.42;
    const backZ = drawer.worldZ - drawer.slideDirZ * 0.42;
    const halfSpan = 0.85;

    const minX = isX ? Math.min(backX, frontX) : frontX - halfSpan;
    const maxX = isX ? Math.max(backX, frontX) : frontX + halfSpan;
    const minZ = isX ? frontZ - halfSpan : Math.min(backZ, frontZ);
    const maxZ = isX ? frontZ + halfSpan : Math.max(backZ, frontZ);
    const minY = drawer.worldY - 0.07;
    const maxY = drawer.worldY + (drawer.slotIndex === 0 && !drawer.isOpen ? 0.32 : 0.07);

    const hitT = intersectRayBox(ox, oy, oz, dir.x, dir.y, dir.z, minX, maxX, minY, maxY, minZ, maxZ);
    if (hitT !== null && hitT <= INTERACT_RANGE && hitT < bestDist) {
      const containedLoot =
        drawer.isOpen && drawer.openProgress >= 0.45 && drawer.lootId
          ? loot.find((l) => l.id === drawer.lootId && !l.collected)
          : undefined;
      bestDist = hitT;
      if (containedLoot) {
        bestTarget = {
          kind: 'loot',
          id: containedLoot.id,
          prompt: `Take ${containedLoot.label}`,
          sublabel: getLootSublabel(containedLoot),
        };
      } else {
        bestTarget = {
          kind: 'drawer',
          id: drawer.id,
          prompt: drawer.isOpen ? 'Close Drawer' : 'Open Drawer',
          sublabel: drawer.label,
        };
      }
    }
  }

  const exitHitT = intersectRayBox(
    ox,
    oy,
    oz,
    dir.x,
    dir.y,
    dir.z,
    exitDoor.x - exitDoor.width * 0.5,
    exitDoor.x + exitDoor.width * 0.5,
    0,
    3.8,
    exitDoor.z - 0.65,
    exitDoor.z + 0.65,
  );
  if (exitHitT !== null && exitHitT <= INTERACT_RANGE + 0.9 && exitHitT < bestDist) {
    bestTarget = {
      kind: 'exit',
      id: 'exit-door',
      prompt:
        state.tasksCompleted >= state.totalTasks && state.chapter === 6
          ? exitDoor.unlocked
            ? 'Launch Escape Pod'
            : 'Open Escape Pod Airlock'
          : `Locked · ${state.tasksCompleted}/${state.totalTasks} Ship Tasks`,
      sublabel:
        state.tasksCompleted >= state.totalTasks && state.chapter === 6
          ? 'All 6 Chapters complete — evacuate now!'
          : 'Complete all 6 Chapter Tasks & Plates to launch Escape Pod',
    };
  }

  if (!bestTarget && (p.grabbedPropId || p.leftGrabbedPropId)) {
    const heldId = p.grabbedPropId ?? p.leftGrabbedPropId;
    const held = movableProps.find((m) => m.id === heldId);
    if (held) {
      return {
        kind: 'prop',
        id: held.id,
        prompt: `Throw / Drop ${held.label}`,
        sublabel: 'Click / Release to THROW · [E] to Drop onto Weight Pad',
      };
    }
  }

  return bestTarget;
}

export interface HandPickCandidate {
  kind: 'prop' | 'loot' | 'climb_fuse' | 'drawer' | 'switch' | 'story_log';
  id: string;
  label: string;
  dist: number;
  x: number;
  y: number;
  z: number;
}

export function findHandPickTarget(
  state: SimulationState,
  p: PlayerState,
  handPos: { x: number; y: number; z: number },
  handDir: { x: number; y: number; z: number },
): HandPickCandidate | null {
  const dirLen = Math.hypot(handDir.x, handDir.y, handDir.z) || 1;
  const dx = handDir.x / dirLen;
  const dy = handDir.y / dirLen;
  const dz = handDir.z / dirLen;

  let best: HandPickCandidate | null = null;
  let bestScore = Infinity;

  const consider = (cand: HandPickCandidate, score: number) => {
    if (score < bestScore) {
      bestScore = score;
      best = cand;
    }
  };

  // 1) Movable props (crates, power cubes, fuel barrels, debris)
  for (const mp of state.movableProps) {
    if (mp.heldByPlayerId !== null) continue;
    const cy = mp.y + mp.height * 0.5;
    const dist = Math.hypot(mp.x - handPos.x, cy - handPos.y, mp.z - handPos.z);
    if (dist <= mp.radius + 1.15) {
      consider({ kind: 'prop', id: mp.id, label: mp.label, dist, x: mp.x, y: cy, z: mp.z }, dist * 0.45);
      continue;
    }
    const pad = mp.halfSize + 0.3;
    const hitT = intersectRayBox(
      handPos.x,
      handPos.y,
      handPos.z,
      dx,
      dy,
      dz,
      mp.x - pad,
      mp.x + pad,
      mp.y - 0.1,
      mp.y + mp.height + 0.25,
      mp.z - pad,
      mp.z + pad,
    );
    if (hitT !== null && hitT <= 3.8) {
      consider({ kind: 'prop', id: mp.id, label: mp.label, dist: hitT, x: mp.x, y: cy, z: mp.z }, hitT);
    }
  }

  // 2) Loose or open-drawer loot (Medkits, Batteries, Guns, Ammo)
  for (const item of state.loot) {
    if (item.collected) continue;
    if (item.drawerId) {
      const parentDrawer = state.drawers.find((d) => d.id === item.drawerId);
      if (!parentDrawer || parentDrawer.openProgress < 0.45) continue;
    }
    const pos = getLootWorldPos(item, state.drawers);
    const dist = Math.hypot(pos.x - handPos.x, pos.y - handPos.y, pos.z - handPos.z);
    if (dist <= 1.05) {
      consider({ kind: 'loot', id: item.id, label: item.label, dist, x: pos.x, y: pos.y, z: pos.z }, dist * 0.4);
      continue;
    }
    const hitT = intersectRaySphere(handPos.x, handPos.y, handPos.z, dx, dy, dz, pos.x, pos.y + 0.04, pos.z, 0.42);
    if (hitT !== null && hitT <= 3.6) {
      consider({ kind: 'loot', id: item.id, label: item.label, dist: hitT, x: pos.x, y: pos.y, z: pos.z }, hitT * 0.92);
    }
  }

  // 3) Climb fuses within reach
  for (const rig of state.climbRigs) {
    if (rig.fuseCollected) continue;
    const fy = rig.topY + 0.95;
    const dist = Math.hypot(rig.topX - handPos.x, fy - handPos.y, rig.topZ - handPos.z);
    if (dist <= 1.45) {
      consider(
        { kind: 'climb_fuse', id: rig.id, label: rig.fuseLabel, dist, x: rig.topX, y: fy, z: rig.topZ },
        dist * 0.5,
      );
    }
  }

  // 4) Drawers (pull open / push shut)
  for (const drawer of state.drawers) {
    const lx = drawer.worldX + drawer.slideDirX * drawer.openProgress * 0.45;
    const lz = drawer.worldZ + drawer.slideDirZ * drawer.openProgress * 0.45;
    const dist = Math.hypot(lx - handPos.x, drawer.worldY - handPos.y, lz - handPos.z);
    if (dist <= 0.95) {
      consider({ kind: 'drawer', id: drawer.id, label: drawer.label, dist, x: lx, y: drawer.worldY, z: lz }, dist * 0.65);
      continue;
    }
    const hitT = intersectRaySphere(handPos.x, handPos.y, handPos.z, dx, dy, dz, lx, drawer.worldY, lz, 0.34);
    if (hitT !== null && hitT <= 2.9) {
      consider({ kind: 'drawer', id: drawer.id, label: drawer.label, dist: hitT, x: lx, y: drawer.worldY, z: lz }, hitT * 1.05);
    }
  }

  // 5) Wall Switches & Story Logs
  for (const sw of state.switches) {
    const dist = Math.hypot(sw.x - handPos.x, sw.y - handPos.y, sw.z - handPos.z);
    if (dist <= 1.0) {
      consider({ kind: 'switch', id: sw.id, label: sw.name, dist, x: sw.x, y: sw.y, z: sw.z }, dist * 0.6);
      continue;
    }
    const hitT = intersectRaySphere(handPos.x, handPos.y, handPos.z, dx, dy, dz, sw.x, sw.y, sw.z, 0.35);
    if (hitT !== null && hitT <= 2.8) {
      consider({ kind: 'switch', id: sw.id, label: sw.name, dist: hitT, x: sw.x, y: sw.y, z: sw.z }, hitT * 1.05);
    }
  }

  return best;
}

export function findLookTarget(state: SimulationState): InteractTarget | null {
  return findLookTargetForPlayer(state, state.player);
}

function checkChapterProgression(state: SimulationState, events: SimEvent[]): void {
  const chDef = CHAPTER_DEFS[state.chapter - 1];
  if (!chDef) return;

  const tasksDone = chDef.requiredTaskIds.every((id) => state.tasks.find((t) => t.id === id)?.completed);
  const platesDone = chDef.requiredPlateIds.every((id) => state.pressurePlates.find((pl) => pl.id === id)?.activated);
  const door = state.doors.find((d) => d.id === chDef.requiredDoorId);
  const doorOpen = Boolean(door && !door.locked);

  if (tasksDone && platesDone && doorOpen) {
    if (state.chapter < 6) {
      state.phase = 'chapter_clear';
      const nextCh = (state.chapter + 1) as ChapterId;
      if (nextCh > state.maxUnlockedChapter) state.maxUnlockedChapter = nextCh;
      events.push({ type: 'chapter_complete' });
    } else if (!state.exitDoor.unlocked) {
      state.exitDoor.unlocked = true;
      events.push({ type: 'exit_unlocked', x: state.exitDoor.x, y: 1.6, z: state.exitDoor.z });
      state.statusBanner = 'ALL 6 CHAPTERS COMPLETE! Reach the SE Escape Pod Airlock to blast off!';
      state.statusBannerTimer = 6.5;
    }
  }
}

function makeDialogLine(
  id: string,
  speaker: string,
  role: string,
  text: string,
  tone: DialogTone = 'commander',
  duration = 6.2,
): DialogLine {
  return { id, speaker, role, text, tone, duration };
}

function activateDialogLine(
  state: SimulationState,
  line: DialogLine,
  events: SimEvent[],
): void {
  state.activeDialog = line;
  state.activeDialogTimer = line.duration;
  state.activeStoryCaption = `${line.speaker}: "${line.text}"`;
  state.activeStoryCaptionTimer = line.duration;
  events.push({
    type: 'dialog_line',
    x: state.guide.x,
    y: 1.6,
    z: state.guide.z,
    dialogText: line.text,
    dialogSpeaker: line.speaker,
    dialogTone: line.tone,
  });
}

export function enqueueDialogLines(
  state: SimulationState,
  lines: DialogLine[],
  events: SimEvent[],
  interrupt = false,
): void {
  if (lines.length === 0) return;
  if (interrupt || !state.activeDialog) {
    state.dialogQueue = lines.slice(1);
    activateDialogLine(state, lines[0], events);
  } else {
    state.dialogQueue.push(...lines);
  }
}

function stepDialogTimer(state: SimulationState, dt: number, events: SimEvent[]): void {
  if (!state.activeDialog) return;
  state.activeDialogTimer = Math.max(0, state.activeDialogTimer - dt);
  if (state.activeDialogTimer === 0) {
    const next = state.dialogQueue.shift() ?? null;
    if (next) {
      activateDialogLine(state, next, events);
    } else {
      state.activeDialog = null;
    }
  }
}

export function advanceActiveDialog(state: SimulationState): SimEvent[] {
  const events: SimEvent[] = [];
  const next = state.dialogQueue.shift() ?? null;
  if (next) {
    activateDialogLine(state, next, events);
  } else {
    state.activeDialog = null;
    state.activeDialogTimer = 0;
    state.activeStoryCaption = '';
    state.activeStoryCaptionTimer = 0;
  }
  return events;
}

export function hailGuideVance(state: SimulationState): SimEvent[] {
  const events: SimEvent[] = [];
  updateGuideGuidance(state);
  const room = getRoomAtPosition(state.players[0].x, state.players[0].z);
  const chDef = CHAPTER_DEFS[state.chapter - 1] ?? CHAPTER_DEFS[0];
  const survivalTip =
    room.id === 'power'
      ? 'You are inside the Power Room! Step onto the green Reactor Dock to recharge your Flashlight and keep the ship power steady.'
      : room.isDark
        ? `Stay alert in ${room.name}—it is pitch dark! Watch for Keys turning crimson red and hide in Cryo-Lockers before they spot you at three feet.`
        : `Tip from Deck Control: carry crates with your hands onto weight plates, or throw heavy crates at Giant Keys to stun them!`;

  const lines: DialogLine[] = [
    makeDialogLine(
      `hail-${state.chapter}-${Math.round(state.elapsedTime * 10)}-1`,
      state.guide.name,
      `Comms · ${chDef.subtitle}`,
      state.guide.activeTip,
      'commander',
      6.4,
    ),
    makeDialogLine(
      `hail-${state.chapter}-${Math.round(state.elapsedTime * 10)}-2`,
      state.guide.name,
      `Tactical Radio · ${room.name}`,
      survivalTip,
      'commander',
      6.2,
    ),
  ];

  enqueueDialogLines(state, lines, events, true);
  events.push({ type: 'guide_talk', x: state.guide.x, y: 1.6, z: state.guide.z });
  return events;
}

function triggerOnceDialog(
  state: SimulationState,
  triggerId: string,
  lines: DialogLine[],
  events: SimEvent[],
  interrupt = false,
): void {
  if (state.spokenTriggerIds.includes(triggerId)) return;
  state.spokenTriggerIds.push(triggerId);
  enqueueDialogLines(state, lines, events, interrupt);
}

export function updateGuideGuidance(state: SimulationState): void {
  const chDef = CHAPTER_DEFS[state.chapter - 1] ?? CHAPTER_DEFS[0];
  const pendingPlate = state.pressurePlates.find((pl) => pl.chapter === state.chapter && !pl.activated);
  const pendingTask = state.tasks.find((t) => t.chapter === state.chapter && !t.completed);
  const rig = state.climbRigs.find((r) => r.chapter === state.chapter);
  const door = state.doors.find((d) => d.id === chDef.requiredDoorId);

  if (state.exitDoor.unlocked || (state.tasksCompleted >= state.totalTasks && state.chapter === 6 && !door?.locked && !pendingPlate)) {
    state.guide.waypointX = state.exitDoor.x;
    state.guide.waypointZ = state.exitDoor.z - 1.6;
    state.guide.waypointLabel = 'Escape Pod Airlock (SE Hangar)';
    state.guide.activeTip =
      'All 6 Chapters cleared! Follow the golden beacon to the SE Escape Pod Airlock and blast off!';
  } else if (pendingPlate) {
    state.guide.waypointX = pendingPlate.x;
    state.guide.waypointZ = pendingPlate.z;
    state.guide.waypointLabel = `${pendingPlate.name} (Heavy Weight)`;
    state.guide.activeTip = `Pick up a Power Cube or Heavy Crate with your Hands [Click / E] and drop it onto ${pendingPlate.name} in ${pendingPlate.roomName}!`;
  } else if (rig && !rig.fuseCollected && state.players.every((pl) => pl.fuses === 0) && door?.locked) {
    state.guide.waypointX = rig.x;
    state.guide.waypointZ = rig.z;
    state.guide.waypointLabel = `${rig.name} (${rig.fuseLabel})`;
    state.guide.activeTip = `Climb ${rig.name} in ${rig.roomName} to pull the Fuse! Keys glow RED when near and spot you at 3 feet.`;
  } else if (door && door.locked) {
    state.guide.waypointX = door.x;
    state.guide.waypointZ = door.z;
    state.guide.waypointLabel = `${door.name} (Insert Fuse)`;
    state.guide.activeTip = `You have the Fuse! Follow the beacon to ${door.name} and press [E] to unseal ${door.leadsTo}.`;
  } else if (pendingTask) {
    state.guide.waypointX = pendingTask.x;
    state.guide.waypointZ = pendingTask.z;
    state.guide.waypointLabel = `${pendingTask.roomName}: ${pendingTask.name}`;
    state.guide.activeTip = `Head into ${pendingTask.roomName} and complete "${pendingTask.name}". Use your Torch in dark rooms!`;
  } else {
    state.guide.waypointX = state.exitDoor.x;
    state.guide.waypointZ = state.exitDoor.z - 1.6;
    state.guide.waypointLabel = 'Escape Pod Airlock';
    state.guide.activeTip = 'Keep moving toward the Escape Pod Airlock!';
  }
}

export function advanceToNextChapter(state: SimulationState): void {
  if (state.phase !== 'chapter_clear') return;
  if (state.chapter < 6) {
    state.chapter = (state.chapter + 1) as ChapterId;
    const nextDef = CHAPTER_DEFS[state.chapter - 1];
    state.statusBanner = `${nextDef.title}: ${nextDef.objectiveSummary}`;
    state.statusBannerTimer = 6.5;
  }
  updateGuideGuidance(state);
  state.phase = 'playing';
}

export function completeShipTask(
  state: SimulationState,
  taskId: string,
): { ok: boolean; events: SimEvent[] } {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return { ok: false, events: [] };

  const events: SimEvent[] = [];
  if (!task.completed) {
    task.completed = true;
    state.tasksCompleted = state.tasks.filter((t) => t.completed).length;
    events.push({ type: 'task_complete', x: task.x, y: 1.4, z: task.z });
  }

  state.activeTaskId = null;
  state.activeTaskPlayerId = null;

  if (state.tasksCompleted >= state.totalTasks && state.chapter === 6) {
    state.statusBanner = `All ${state.totalTasks} Ship Tasks completed! Unlock the Escape Pod door & launch!`;
    state.statusBannerTimer = 6.0;
  } else {
    state.statusBanner = `${task.roomName} task complete (${state.tasksCompleted}/${state.totalTasks})!`;
    state.statusBannerTimer = 4.2;
  }

  checkChapterProgression(state, events);
  updateGuideGuidance(state);
  return { ok: true, events };
}

export function closeTaskModal(state: SimulationState): void {
  state.activeTaskId = null;
  state.activeTaskPlayerId = null;
}

export function stepIntroCutscene(state: SimulationState, rawDt: number): SimEvent[] {
  const events: SimEvent[] = [];
  if (state.phase !== 'intro_cutscene') return events;
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  state.introTime += dt;
  stepDialogTimer(state, dt, events);

  if (state.introTime >= 0.05 && !state.spokenTriggerIds.includes('intro-0')) {
    triggerOnceDialog(
      state,
      'intro-0',
      [
        makeDialogLine(
          'intro-0',
          'Cmdr. Marcus Vance',
          'Rescue Shuttle Echo-7',
          'This is Commander Marcus Vance on shuttle Echo-Seven. USCSS Aegis-09 went silent over Jupiter after Project Keymaker triggered a deck-wide containment lock!',
          'commander',
          3.4,
        ),
      ],
      events,
      true,
    );
  } else if (state.introTime >= 3.2 && !state.spokenTriggerIds.includes('intro-1')) {
    triggerOnceDialog(
      state,
      'intro-1',
      [
        makeDialogLine(
          'intro-1',
          'Cmdr. Marcus Vance',
          'Rescue Shuttle Echo-7',
          'Sixteen Giant Key Sentinels now hunt the darkened wings. Use your hands, recover every black-box log, solve crew consoles, and climb for fuses!',
          'urgent',
          3.4,
        ),
      ],
      events,
      true,
    );
  } else if (state.introTime >= 6.4 && !state.spokenTriggerIds.includes('intro-2')) {
    triggerOnceDialog(
      state,
      'intro-2',
      [
        makeDialogLine(
          'intro-2',
          'Cmdr. Marcus Vance',
          'Rescue Shuttle Echo-7',
          'Docking clamps engaged! Stay low with C if a Key turns crimson red—they spot you at three feet!',
          'commander',
          3.4,
        ),
      ],
      events,
      true,
    );
  }

  if (state.introTime >= INTRO_CUTSCENE_DURATION) {
    state.phase = 'playing';
    events.push({ type: 'intro_finish' });
    triggerOnceDialog(
      state,
      'opening-bridge',
      [
        makeDialogLine(
          'open-1',
          'Cmdr. Marcus Vance',
          'Deck Comms · Bridge',
          'Welcome aboard Aegis-09! Pick up the Blue Power Cube with your Hands and drop it on the Bridge Weight Pad.',
          'commander',
          6.4,
        ),
        makeDialogLine(
          'open-2',
          'Cmdr. Marcus Vance',
          'Deck Comms · Bridge',
          'Check wall switches, search drawers for a Pulse Sidearm, and press [H] anytime to talk to me on comms.',
          'commander',
          5.8,
        ),
      ],
      events,
      true,
    );
  }
  return events;
}

export function skipIntroCutscene(state: SimulationState): void {
  if (state.phase === 'intro_cutscene') {
    state.phase = 'playing';
    state.activeDialog = makeDialogLine(
      'open-1',
      'Cmdr. Marcus Vance',
      'Deck Comms · Bridge',
      'Welcome aboard Aegis-09! Pick up the Blue Power Cube with your Hands and drop it on the Bridge Weight Pad.',
      'commander',
      6.4,
    );
    state.activeDialogTimer = 6.4;
    state.dialogQueue = [
      makeDialogLine(
        'open-2',
        'Cmdr. Marcus Vance',
        'Deck Comms · Bridge',
        'Check wall switches, search drawers for a Pulse Sidearm, and press [H] anytime to talk to me on comms.',
        'commander',
        5.8,
      ),
    ];
    state.activeStoryCaption = `${state.activeDialog.speaker}: "${state.activeDialog.text}"`;
    state.activeStoryCaptionTimer = 6.4;
    if (!state.spokenTriggerIds.includes('opening-bridge')) {
      state.spokenTriggerIds.push('opening-bridge');
    }
  }
}

export function stepCutscene(state: SimulationState, rawDt: number): SimEvent[] {
  const events: SimEvent[] = [];
  if (state.phase !== 'cutscene') return events;
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  const prevAct = state.cutsceneAct;
  state.cutsceneTime += dt;
  stepDialogTimer(state, dt, events);

  if (!state.spokenTriggerIds.includes('cutscene-launch-voice')) {
    triggerOnceDialog(
      state,
      'cutscene-launch-voice',
      [
        makeDialogLine(
          'cutscene-launch-1',
          'Cmdr. Marcus Vance',
          'Escape Pod Radio',
          'Main thrusters firing! We cleared USCSS Aegis-09—setting return burn for Earth Spaceport!',
          'commander',
          4.4,
        ),
      ],
      events,
      true,
    );
  }

  if (state.cutsceneTime >= CUTSCENE_LAND_END) {
    state.cutsceneAct = 'news_fame';
  } else if (state.cutsceneTime >= CUTSCENE_LAUNCH_END) {
    state.cutsceneAct = 'earth_landing';
  } else {
    state.cutsceneAct = 'launch';
  }

  if (prevAct !== state.cutsceneAct) {
    if (state.cutsceneAct === 'earth_landing') {
      events.push({ type: 'cutscene_land' });
      triggerOnceDialog(
        state,
        'cutscene-land-voice',
        [
          makeDialogLine(
            'cutscene-land-1',
            'Cmdr. Marcus Vance',
            'Earth Spaceport Control',
            'Landing gear locked! Touchdown confirmed at Earth Spaceport—you actually survived all six decks!',
            'commander',
            4.2,
          ),
        ],
        events,
        true,
      );
    } else if (state.cutsceneAct === 'news_fame') {
      events.push({ type: 'cutscene_news' });
      triggerOnceDialog(
        state,
        'cutscene-news-voice',
        [
          makeDialogLine(
            'cutscene-news-1',
            'Global Space Network',
            'Breaking Broadcast',
            'Breaking news! The USCSS Aegis-09 survivor and Commander Vance escaped Project Keymaker aboard Shuttle Echo-Seven with all flight data!',
            'urgent',
            5.5,
          ),
        ],
        events,
        true,
      );
    }
  }

  return events;
}

export function finishCutscene(state: SimulationState): void {
  if (state.phase === 'cutscene') {
    state.phase = 'gameover';
  }
}

function alertChasersToNoise(
  state: SimulationState,
  x: number,
  z: number,
  radius: number,
  duration: number,
): void {
  for (const chaser of state.chasers) {
    if (chaser.state === 'ko' || chaser.state === 'stunned') continue;
    const dist = Math.hypot(chaser.x - x, chaser.z - z);
    if (dist <= radius) {
      chaser.noiseX = x;
      chaser.noiseZ = z;
      chaser.noiseTimer = Math.max(chaser.noiseTimer ?? 0, duration);
    }
  }
}

function collectLootItemForPlayer(
  state: SimulationState,
  p: PlayerState,
  item: LootItem,
  events: SimEvent[],
): void {
  if (item.collected) return;
  item.collected = true;
  const pos = getLootWorldPos(item, state.drawers);
  if (item.type === 'gun' || item.type === 'shotgun' || item.type === 'carbine' || item.type === 'railgun') {
    const wKind: WeaponKind = item.type === 'gun' ? 'sidearm' : item.type;
    const wDef = WEAPON_DEFS[wKind];
    if (!p.weaponsUnlocked.includes(wKind)) {
      p.weaponsUnlocked.push(wKind);
    }
    p.hasGun = true;
    p.activeWeapon = wKind;
    p.activeSlot = wDef.slot;
    p.maxAmmo = 36;
    p.ammo = Math.min(p.maxAmmo, p.ammo + wDef.ammoPerPickup);
    p.statusBanner = `${wDef.name} [${wDef.slot}] equipped!`;
    p.statusBannerTimer = 3.5;
    state.statusBanner = `${p.name} equipped the ${wDef.name}!`;
    state.statusBannerTimer = 3.8;
    events.push({ type: 'pickup_gun', x: pos.x, y: pos.y, z: pos.z, weaponKind: wKind });
  } else if (item.type === 'battery') {
    if (p.battery <= 40) {
      p.battery = Math.min(100, p.battery + BATTERY_RESTORE_AMOUNT);
      p.flashlightOn = true;
      p.statusBanner = `Battery installed (${Math.round(p.battery)}%)`;
    } else {
      p.batteries += 1;
      p.statusBanner = `+1 Spare Battery (${p.batteries} held · [R] to load)`;
    }
    p.statusBannerTimer = 3.0;
    state.statusBanner = `${p.name} collected a Flashlight Battery!`;
    state.statusBannerTimer = 3.0;
    events.push({ type: 'pickup_battery', x: pos.x, y: pos.y, z: pos.z, amount: 1 });
  } else if (item.type === 'medkit') {
    if (p.hp < 55) {
      p.hp = Math.min(p.maxHp, p.hp + 60);
      p.stamina = 100;
      p.medkitShieldTimer = 10.0;
      p.statusBanner = `Emergency Medkit applied! (${Math.round(p.hp)} HP · 10s Trauma Shield)`;
      p.statusBannerTimer = 3.2;
      state.statusBanner = `${p.name} used an Emergency Bio-Medkit!`;
      state.statusBannerTimer = 3.0;
      events.push({ type: 'use_medkit', x: pos.x, y: pos.y, z: pos.z, amount: 60 });
    } else {
      p.medkits += 1;
      p.statusBanner = `+1 Bio-Medkit (${p.medkits} held · [T] to Heal & Trauma Shield)`;
      p.statusBannerTimer = 3.2;
      state.statusBanner = `${p.name} collected a Bio-Medkit!`;
      state.statusBannerTimer = 3.0;
      events.push({ type: 'pickup_medkit', x: pos.x, y: pos.y, z: pos.z, amount: 1 });
    }
  } else if (item.type === 'ammo') {
    p.ammo = Math.min(p.maxAmmo, p.ammo + 8);
    p.statusBanner = '+8 Energy Rounds';
    p.statusBannerTimer = 2.5;
    state.statusBanner = `${p.name} picked up +8 Energy Rounds.`;
    state.statusBannerTimer = 2.8;
    events.push({ type: 'pickup_ammo', x: pos.x, y: pos.y, z: pos.z, amount: 8 });
  }
}

function grabOrThrowPropForPlayer(
  state: SimulationState,
  p: PlayerState,
  prop: MovablePropState | null,
  isThrow: boolean,
  hand: 'left' | 'right',
  events: SimEvent[],
  handDir?: { x: number; y: number; z: number } | null,
  handVel?: { x: number; y: number; z: number } | null,
): boolean {
  const heldPropId = hand === 'left' ? p.leftGrabbedPropId : p.grabbedPropId;
  if (heldPropId) {
    const held = state.movableProps.find((m) => m.id === heldPropId);
    if (hand === 'left') p.leftGrabbedPropId = null;
    else p.grabbedPropId = null;
    if (held) {
      held.heldByPlayerId = null;
      const dir = handDir
        ? (() => {
            const len = Math.hypot(handDir.x, handDir.y, handDir.z) || 1;
            return { x: handDir.x / len, y: handDir.y / len, z: handDir.z / len };
          })()
        : getForwardVector(p.yaw, p.pitch);
      if (hand === 'left') p.leftHandReachTimer = 0.28;
      else p.handReachTimer = 0.28;
      p.activeHand = hand;
      p.handReachX = held.x;
      p.handReachY = held.y + held.height * 0.5;
      p.handReachZ = held.z;

      const swingSpeed = handVel ? Math.hypot(handVel.x, handVel.y, handVel.z) : 0;
      if (isThrow || swingSpeed > 1.25) {
        if (handVel && swingSpeed > 1.25) {
          const boost = Math.min(18, swingSpeed * 4.8);
          held.vx = (handVel.x / swingSpeed) * boost + dir.x * 5.5;
          held.vy = Math.max(2.2, (handVel.y / swingSpeed) * boost + dir.y * 4.5 + 2.4);
          held.vz = (handVel.z / swingSpeed) * boost + dir.z * 5.5;
        } else {
          const throwSpeed = hand === 'right' ? 19.5 : 17.5;
          held.vx = dir.x * throwSpeed;
          held.vy = Math.max(2.6, dir.y * throwSpeed + 3.2);
          held.vz = dir.z * throwSpeed;
        }
        p.statusBanner = `Threw ${held.label}!`;
        p.statusBannerTimer = 2.0;
        events.push({ type: 'prop_throw', x: held.x, y: held.y, z: held.z });
        alertChasersToNoise(state, held.x, held.z, 13.5, 4.2);
      } else {
        held.vx = dir.x * 1.8;
        held.vy = 0.55;
        held.vz = dir.z * 1.8;
        p.statusBanner = `Dropped ${held.label}`;
        p.statusBannerTimer = 1.8;
        events.push({ type: 'hand_reach', x: held.x, y: held.y, z: held.z });
      }
      return true;
    }
  }

  if (prop && prop.heldByPlayerId === null) {
    prop.heldByPlayerId = p.id;
    prop.vx = 0;
    prop.vy = 0;
    prop.vz = 0;
    if (hand === 'left') {
      p.leftGrabbedPropId = prop.id;
      p.leftHandReachTimer = 0.34;
    } else {
      p.grabbedPropId = prop.id;
      p.handReachTimer = 0.34;
    }
    p.activeHand = hand;
    p.handReachX = prop.x;
    p.handReachY = prop.y + prop.height * 0.5;
    p.handReachZ = prop.z;
    p.statusBanner = `${hand === 'left' ? 'Left' : 'Right'} Hand holding ${prop.label}`;
    p.statusBannerTimer = 3.0;
    events.push({ type: 'prop_grab', x: prop.x, y: prop.y + 0.5, z: prop.z });
    return true;
  }

  return false;
}

function handleVrHandAction(
  state: SimulationState,
  p: PlayerState,
  hand: 'left' | 'right',
  handPos: { x: number; y: number; z: number } | null | undefined,
  handDir: { x: number; y: number; z: number } | null | undefined,
  handVel: { x: number; y: number; z: number } | null | undefined,
  events: SimEvent[],
): boolean {
  const heldId = hand === 'left' ? p.leftGrabbedPropId : p.grabbedPropId;
  if (heldId) {
    return grabOrThrowPropForPlayer(state, p, null, true, hand, events, handDir, handVel);
  }

  if (handPos && handDir) {
    const pick = findHandPickTarget(state, p, handPos, handDir);
    if (pick) {
      if (pick.kind === 'prop') {
        const prop = state.movableProps.find((m) => m.id === pick.id) ?? null;
        if (prop) return grabOrThrowPropForPlayer(state, p, prop, false, hand, events);
      } else if (pick.kind === 'loot') {
        const item = state.loot.find((l) => l.id === pick.id);
        if (item && !item.collected) {
          collectLootItemForPlayer(state, p, item, events);
          if (hand === 'left') p.leftHandReachTimer = 0.28;
          else p.handReachTimer = 0.28;
          return true;
        }
      } else if (pick.kind === 'climb_fuse') {
        const rig = state.climbRigs.find((r) => r.id === pick.id);
        if (rig && !rig.fuseCollected) {
          rig.fuseCollected = true;
          p.fuses += 1;
          p.statusBanner = `Grabbed ${rig.fuseLabel}!`;
          p.statusBannerTimer = 3.6;
          events.push({ type: 'pickup_fuse', x: rig.topX, y: rig.topY + 1.0, z: rig.topZ });
          if (hand === 'left') p.leftHandReachTimer = 0.28;
          else p.handReachTimer = 0.28;
          return true;
        }
      } else if (pick.kind === 'drawer') {
        const drawer = state.drawers.find((d) => d.id === pick.id);
        if (drawer) {
          drawer.isOpen = !drawer.isOpen;
          if (drawer.isOpen && !drawer.hasBeenOpened) {
            drawer.hasBeenOpened = true;
            state.drawersOpenedCount += 1;
          }
          events.push({
            type: drawer.isOpen ? 'drawer_open' : 'drawer_close',
            x: drawer.worldX,
            y: drawer.worldY,
            z: drawer.worldZ,
          });
          if (hand === 'left') p.leftHandReachTimer = 0.25;
          else p.handReachTimer = 0.25;
          return true;
        }
      } else if (pick.kind === 'switch') {
        const sw = state.switches.find((s) => s.id === pick.id);
        if (sw) {
          sw.isOn = !sw.isOn;
          p.statusBanner = `${sw.name}: ${sw.isOn ? 'ROUTED ON' : 'TRIPPED OFF'}`;
          p.statusBannerTimer = 2.4;
          events.push({ type: 'switch_flip', x: sw.x, y: sw.y, z: sw.z, amount: sw.isOn ? 1 : 0 });
          if (hand === 'left') p.leftHandReachTimer = 0.24;
          else p.handReachTimer = 0.24;
          return true;
        }
      }
    }
  }

  // Fallback to center look target for props or loot when hand is near camera center
  if (p.hoverTarget?.kind === 'prop') {
    const prop = state.movableProps.find((m) => m.id === p.hoverTarget?.id) ?? null;
    if (prop) return grabOrThrowPropForPlayer(state, p, prop, false, hand, events);
  } else if (p.hoverTarget?.kind === 'loot') {
    const item = state.loot.find((l) => l.id === p.hoverTarget?.id);
    if (item && !item.collected) {
      collectLootItemForPlayer(state, p, item, events);
      if (hand === 'left') p.leftHandReachTimer = 0.26;
      else p.handReachTimer = 0.26;
      return true;
    }
  }

  const dir = getForwardVector(p.yaw, p.pitch);
  if (hand === 'left') p.leftHandReachTimer = 0.25;
  else p.handReachTimer = 0.25;
  p.activeHand = hand;
  p.handReachX = p.x + dir.x * 2.2;
  p.handReachY = Math.max(0.4, p.y + dir.y * 2.2);
  p.handReachZ = p.z + dir.z * 2.2;
  events.push({ type: 'hand_reach', x: p.x, y: p.y, z: p.z });
  return false;
}

const NEUTRAL_INPUT: SimInput = {
  forward: 0,
  strafe: 0,
  turnDelta: 0,
  pitchDelta: 0,
  sprintHeld: false,
  sneakHeld: false,
  sneakTogglePressed: false,
  interactPressed: false,
  shootPressed: false,
  grabPressed: false,
  redHandPressed: false,
  reloadBatteryPressed: false,
  useMedkitPressed: false,
  toggleLightsPressed: false,
  lightsOnShortcut: false,
  lightsOffShortcut: false,
  toggleFlashlightPressed: false,
  equipSlot: null,
};

export function stepSimulation(state: SimulationState, input: SimInput, rawDt: number): SimEvent[] {
  state.players[0].flashlightOn = state.flashlightOn;
  return stepSimulationMulti(state, [input], rawDt);
}

export function stepSimulationMulti(
  state: SimulationState,
  inputs: SimInput[],
  rawDt: number,
): SimEvent[] {
  if (state.phase === 'intro_cutscene') {
    return stepIntroCutscene(state, rawDt);
  }
  if (state.phase === 'cutscene') {
    return stepCutscene(state, rawDt);
  }

  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (state.jumpscareTimer > 0) {
    state.jumpscareTimer = Math.max(0, state.jumpscareTimer - dt);
  }
  const events: SimEvent[] = [];
  if (state.phase !== 'playing') return events;

  state.trauma = Math.max(0, state.trauma - dt * 1.9);
  for (const p of state.players) {
    p.trauma = Math.max(0, p.trauma - dt * 1.9);
    p.muzzleFlashTimer = Math.max(0, p.muzzleFlashTimer - dt);
    p.recoil = Math.max(0, p.recoil - dt * 5.5);
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.medkitShieldTimer = Math.max(0, p.medkitShieldTimer - dt);
    p.handReachTimer = Math.max(0, p.handReachTimer - dt);
    p.leftHandReachTimer = Math.max(0, p.leftHandReachTimer - dt);
    p.keySenseCooldown = Math.max(0, p.keySenseCooldown - dt);
    p.keySenseActiveTimer = Math.max(0, p.keySenseActiveTimer - dt);
    p.keyLungeTimer = Math.max(0, p.keyLungeTimer - dt);
    if (p.statusBannerTimer > 0) {
      p.statusBannerTimer = Math.max(0, p.statusBannerTimer - dt);
      if (p.statusBannerTimer === 0) p.statusBanner = '';
    }
  }

  if (state.statusBannerTimer > 0) {
    state.statusBannerTimer = Math.max(0, state.statusBannerTimer - dt);
    if (state.statusBannerTimer === 0) state.statusBanner = '';
  }
  if (state.activeStoryCaptionTimer > 0) {
    state.activeStoryCaptionTimer = Math.max(0, state.activeStoryCaptionTimer - dt);
    if (state.activeStoryCaptionTimer === 0) state.activeStoryCaption = '';
  }
  stepDialogTimer(state, dt, events);

  for (const chaser of state.chasers) {
    chaser.hitFlashTimer = Math.max(0, chaser.hitFlashTimer - dt);
  }

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return events;
  }

  for (const drawer of state.drawers) {
    const target = drawer.isOpen ? 1 : 0;
    const diff = target - drawer.openProgress;
    if (Math.abs(diff) > 0.001) {
      drawer.openProgress += diff * (1 - Math.exp(-10 * dt));
    } else {
      drawer.openProgress = target;
    }
  }

  for (const door of state.doors) {
    if (!door.locked && door.openProgress < 1) {
      door.openProgress = Math.min(1, door.openProgress + (1 - door.openProgress) * (1 - Math.exp(-5.0 * dt)));
    }
  }

  if (state.exitDoor.unlocked) {
    state.exitDoor.openProgress += (1 - state.exitDoor.openProgress) * (1 - Math.exp(-4.5 * dt));
  }

  if (state.activeTaskId && state.playerCount === 1) {
    return events;
  }

  state.elapsedTime += dt;

  // 1. Lights, Flashlight Batteries, Sprint Stamina & Sneak Toggle
  const lightsOnShortcut = inputs.some((inp) => inp.lightsOnShortcut);
  const lightsOffShortcut = inputs.some((inp) => inp.lightsOffShortcut);
  const toggleLightsPressed = inputs.some((inp) => inp.toggleLightsPressed);

  if (lightsOnShortcut && !state.roomLightsOn) {
    if (state.powerSupply > 0) {
      state.roomLightsOn = true;
      events.push({ type: 'lights_on' });
    }
  } else if (lightsOffShortcut && state.roomLightsOn) {
    state.roomLightsOn = false;
    events.push({ type: 'lights_off' });
  } else if (toggleLightsPressed) {
    if (state.roomLightsOn) {
      state.roomLightsOn = false;
      events.push({ type: 'lights_off' });
    } else if (state.powerSupply > 0) {
      state.roomLightsOn = true;
      events.push({ type: 'lights_on' });
    }
  }

  if (state.roomLightsOn && state.powerSupply > 0) {
    state.powerSupply = Math.max(0, state.powerSupply - ROOM_LIGHTS_DRAIN_PER_SEC * dt);
    if (state.powerSupply === 0) {
      state.roomLightsOn = false;
      state.statusBanner = 'Ship Grid Lights offline! Recharge at the Power Room Dock.';
      state.statusBannerTimer = 4.0;
      events.push({ type: 'power_depleted' });
    }
  }

  const difficultyMult =
    state.difficulty === 'nightmare' ? 1.38 : state.difficulty === 'hardcore' ? 1.2 : 1.04;
  const batteryDiffMult =
    state.difficulty === 'nightmare' ? 1.52 : state.difficulty === 'hardcore' ? 1.28 : 1.1;

  // Build effective inputs (merge human inputs with AI bots for slots >= localSplitCount)
  const effectiveInputs: SimInput[] = state.players.map((p, idx) => {
    const raw = inputs[idx];
    if (!p.isBot) return raw ?? NEUTRAL_INPUT;
    if (!p.alive) return NEUTRAL_INPUT;

    const botInp: SimInput = { ...NEUTRAL_INPUT };
    p.aiGoalTimer -= dt;

    if (p.isKeyHunter) {
      // Bot Key Hunter stalks & lunges nearest exposed Survivor
      let target: PlayerState | null = null;
      let bestDist = 9999;
      for (const cand of state.players) {
        if (cand.isKeyHunter || !cand.alive || cand.hidingSpotId) continue;
        const d = Math.hypot(cand.x - p.x, cand.z - p.z);
        if (d < bestDist) {
          bestDist = d;
          target = cand;
        }
      }
      if (p.keySenseCooldown <= 0 && bestDist > 12) {
        botInp.interactPressed = true;
      }
      if (target) {
        const desiredYaw = Math.atan2(-(target.x - p.x), -(target.z - p.z));
        let diff = desiredYaw - p.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        botInp.turnDelta = Math.max(-3.6 * dt, Math.min(3.6 * dt, diff));
        botInp.forward = 1;
        botInp.sprintHeld = bestDist < 24 && p.stamina > 12;
        if (bestDist <= 2.65 && Math.abs(diff) < 0.7 && p.fireCooldown <= 0) {
          botInp.shootPressed = true;
        }
      }
      return botInp;
    }

    // Bot Survivor flees Key threats, fires back if armed, or patrols rooms/tasks
    let threatX = 0;
    let threatZ = 0;
    let threatDist = 9999;
    let hasThreat = false;
    for (const c of state.chasers) {
      if (c.state === 'ko' || c.state === 'stunned') continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d < threatDist) {
        threatDist = d;
        threatX = c.x;
        threatZ = c.z;
        hasThreat = true;
      }
    }
    for (const kp of state.players) {
      if (!kp.isKeyHunter || !kp.alive) continue;
      const d = Math.hypot(kp.x - p.x, kp.z - p.z);
      if (d < threatDist) {
        threatDist = d;
        threatX = kp.x;
        threatZ = kp.z;
        hasThreat = true;
      }
    }

    if (hasThreat && threatDist <= 14.5) {
      if (p.hasGun && p.ammo > 0 && p.fireCooldown <= 0 && threatDist <= 12.5 && hasLineOfSight(p.x, p.z, threatX, threatZ, state.boxes, state.cylinders, state.doors, false)) {
        const desiredYaw = Math.atan2(-(threatX - p.x), -(threatZ - p.z));
        let diff = desiredYaw - p.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        botInp.turnDelta = Math.max(-4.5 * dt, Math.min(4.5 * dt, diff));
        botInp.equipSlot = WEAPON_DEFS[p.activeWeapon].slot;
        if (Math.abs(diff) < 0.25) botInp.shootPressed = true;
        botInp.forward = -0.6;
      } else {
        const awayYaw = Math.atan2(-(p.x - threatX), -(p.z - threatZ));
        let diff = awayYaw - p.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        botInp.turnDelta = Math.max(-3.6 * dt, Math.min(3.6 * dt, diff));
        botInp.forward = 1;
        botInp.sprintHeld = p.stamina > 20;
      }
      return botInp;
    }

    if (p.aiGoalTimer <= 0 || Math.hypot(p.aiTargetX - p.x, p.aiTargetZ - p.z) < 2.2) {
      p.aiGoalTimer = 3.2 + ((p.id * 13 + Math.round(state.elapsedTime)) % 3);
      const unlockedRooms = state.rooms.filter((r) => {
        if (state.matchVariant === 'become_key') return true;
        return r.id === 'bridge' || r.id === 'armory';
      });
      const pick = unlockedRooms[(p.id + Math.floor(state.elapsedTime * 0.4)) % unlockedRooms.length] ?? state.rooms[0];
      p.aiTargetX = (pick.minX + pick.maxX) * 0.5 + (((p.id * 7) % 9) - 4) * 1.4;
      p.aiTargetZ = (pick.minZ + pick.maxZ) * 0.5 + (((p.id * 5) % 9) - 4) * 1.4;
    }

    const desiredYaw = Math.atan2(-(p.aiTargetX - p.x), -(p.aiTargetZ - p.z));
    let diff = desiredYaw - p.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    botInp.turnDelta = Math.max(-2.6 * dt, Math.min(2.6 * dt, diff));
    botInp.forward = Math.abs(diff) < 0.9 ? 0.85 : 0.25;
    return botInp;
  });

  const batteryDrainRate = (state.playerCount > 1 ? 0.95 : FLASHLIGHT_BATTERY_DRAIN_PER_SEC) * batteryDiffMult;
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    const inp = effectiveInputs[i] ?? NEUTRAL_INPUT;
    if (!p.alive) continue;

    if (inp.sneakTogglePressed && !p.hidingSpotId && !p.climbingRigId && !p.isKeyHunter) {
      p.isSneaking = !p.isSneaking;
    }
    if (inp.sneakHeld && !p.hidingSpotId && !p.climbingRigId && !p.isKeyHunter) {
      p.isSneaking = true;
    }

    if (inp.reloadBatteryPressed && p.batteries > 0 && p.battery < 98) {
      p.batteries -= 1;
      p.battery = Math.min(100, p.battery + BATTERY_RESTORE_AMOUNT);
      p.flashlightOn = !p.hidingSpotId;
      p.statusBanner = `Battery loaded (${Math.round(p.battery)}%)`;
      p.statusBannerTimer = 2.4;
      events.push({ type: 'battery_reload', x: p.x, y: p.y, z: p.z });
    }

    if (inp.useMedkitPressed && !p.isKeyHunter) {
      if (p.medkits <= 0) {
        p.statusBanner = 'No Medkits left! Grab white Bio-Medkit cases in Bridge or Medbay.';
        p.statusBannerTimer = 2.8;
      } else if (p.hp < p.maxHp || p.medkitShieldTimer <= 0 || p.stamina < 95) {
        p.medkits -= 1;
        p.hp = Math.min(p.maxHp, p.hp + 60);
        p.stamina = 100;
        p.medkitShieldTimer = 10.0;
        p.statusBanner = `Medkit applied! ${Math.round(p.hp)}/${p.maxHp} HP · 10s Trauma Shield active`;
        p.statusBannerTimer = 3.4;
        events.push({ type: 'use_medkit', x: p.x, y: p.y, z: p.z, amount: 60 });
      }
    }

    if (inp.toggleFlashlightPressed && !p.hidingSpotId) {
      if (p.flashlightOn) {
        p.flashlightOn = false;
        events.push({ type: 'flashlight_off' });
      } else if (p.battery > 0) {
        p.flashlightOn = true;
        events.push({ type: 'flashlight_on' });
      } else if (p.batteries > 0) {
        p.batteries -= 1;
        p.battery = Math.min(100, BATTERY_RESTORE_AMOUNT);
        p.flashlightOn = true;
        events.push({ type: 'battery_reload', x: p.x, y: p.y, z: p.z });
      } else {
        p.statusBanner = 'Flashlight Battery empty! Find Batteries or visit the Power Room.';
        p.statusBannerTimer = 3.2;
        events.push({ type: 'power_depleted' });
      }
    }

    if (p.flashlightOn && p.battery > 0 && !p.isKeyHunter) {
      p.battery = Math.max(0, p.battery - batteryDrainRate * dt);
      if (p.battery === 0) {
        if (p.batteries > 0) {
          p.batteries -= 1;
          p.battery = BATTERY_RESTORE_AMOUNT;
          p.statusBanner = `Auto-swapped spare Battery (${p.batteries} left)`;
          p.statusBannerTimer = 2.8;
          events.push({ type: 'battery_reload', x: p.x, y: p.y, z: p.z });
        } else {
          p.flashlightOn = false;
          p.statusBanner = 'Flashlight Battery dead! Charge in Power Room or find a Battery.';
          p.statusBannerTimer = 4.0;
          events.push({ type: 'power_depleted' });
        }
      }
    }

    if (!p.isKeyHunter) {
      if (inp.equipSlot === 1) {
        p.activeSlot = 1;
      } else if (inp.equipSlot === 2 || inp.equipSlot === 3 || inp.equipSlot === 4 || inp.equipSlot === 5) {
        const wKind = SLOT_TO_WEAPON[inp.equipSlot];
        if (p.weaponsUnlocked.includes(wKind)) {
          p.activeSlot = inp.equipSlot;
          p.activeWeapon = wKind;
        }
      }
    }
  }

  // 2. Camera look, Sprint, Sneak, Climbing & Movement
  const doorPassable = state.exitDoor.unlocked && state.exitDoor.openProgress > 0.5;
  const playerVelById = new Map<number, { vx: number; vz: number }>();
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    const inp = effectiveInputs[i] ?? NEUTRAL_INPUT;
    if (!p.alive) continue;
    if (state.activeTaskPlayerId === p.id && state.activeTaskId) continue;

    p.yaw += inp.turnDelta;
    p.pitch = Math.max(-1.25, Math.min(1.25, p.pitch + inp.pitchDelta));

    if (p.hidingSpotId) {
      p.isSprinting = false;
      p.stamina = Math.min(100, p.stamina + 22 * dt);
      p.y += (1.42 - p.y) * (1 - Math.exp(-12 * dt));
      continue;
    }

    if (p.climbingRigId) {
      const rig = state.climbRigs.find((r) => r.id === p.climbingRigId);
      if (!rig) {
        p.climbingRigId = null;
        p.y = PLAYER_EYE_HEIGHT;
      } else {
        p.isSprinting = false;
        p.isSneaking = false;
        if (Math.abs(inp.forward) > 0.05) {
          p.climbProgress = Math.max(0, Math.min(1, p.climbProgress + inp.forward * 0.72 * dt));
        }
        const blend = p.climbProgress;
        const onTop = blend >= 0.82;
        if (onTop) {
          const topT = (blend - 0.82) / 0.18;
          p.x = rig.ladderX + (rig.topX - rig.ladderX) * topT;
          p.z = rig.ladderZ + (rig.topZ - rig.ladderZ) * topT;
        } else {
          p.x = rig.ladderX;
          p.z = rig.ladderZ;
        }
        const climbFrac = Math.min(1, blend / 0.82);
        p.y = PLAYER_EYE_HEIGHT + climbFrac * rig.topY;

        if (inp.forward < -0.1 && p.climbProgress <= 0.01) {
          p.climbingRigId = null;
          p.climbProgress = 0;
          p.y = PLAYER_EYE_HEIGHT;
          events.push({ type: 'climb_exit', x: p.x, y: p.y, z: p.z });
        }
        continue;
      }
    }

    const forwardX = -Math.sin(p.yaw);
    const forwardZ = -Math.cos(p.yaw);
    const rightX = Math.cos(p.yaw);
    const rightZ = -Math.sin(p.yaw);

    let moveX = forwardX * inp.forward + rightX * inp.strafe;
    let moveZ = forwardZ * inp.forward + rightZ * inp.strafe;
    const moveLen = Math.hypot(moveX, moveZ);
    if (moveLen > 1) {
      moveX /= moveLen;
      moveZ /= moveLen;
    }

    const wantsSprint = Boolean(inp.sprintHeld) && moveLen > 0.05 && p.stamina > 3;
    if (wantsSprint) {
      p.isSneaking = false;
      p.isSprinting = true;
      p.stamina = Math.max(0, p.stamina - (p.isKeyHunter ? 18 : 24) * dt);
    } else {
      p.isSprinting = false;
      p.stamina = Math.min(100, p.stamina + (p.isKeyHunter ? 24 : 18) * dt);
    }

    const targetEyeY = p.isKeyHunter
      ? KEY_EYE_HEIGHT
      : p.isSneaking
        ? PLAYER_SNEAK_EYE_HEIGHT
        : PLAYER_EYE_HEIGHT;
    p.y += (targetEyeY - p.y) * (1 - Math.exp(-12 * dt));

    const speed = p.isKeyHunter
      ? p.isSprinting
        ? KEY_SPRINT_SPEED
        : KEY_WALK_SPEED
      : p.isSprinting
        ? PLAYER_SPRINT_SPEED
        : p.isSneaking
          ? PLAYER_SNEAK_SPEED
          : PLAYER_WALK_SPEED;

    if (moveLen > 0.01) {
      const beforeX = p.x;
      const beforeZ = p.z;
      const stepX = p.x + moveX * speed * dt;
      const stepZ = p.z + moveZ * speed * dt;
      const resolved = resolveCircleCollisions(
        stepX,
        stepZ,
        p.radius,
        state.boxes,
        state.cylinders,
        doorPassable,
        state.exitDoor.x,
        state.exitDoor.z,
        state.exitDoor.width,
        state.doors,
        state.movableProps,
        p.grabbedPropId,
      );
      const actualDist = Math.hypot(resolved.x - p.x, resolved.z - p.z);
      p.x = resolved.x;
      p.z = resolved.z;
      p.bobDistance += actualDist;
      if (dt > 1e-4) {
        playerVelById.set(p.id, {
          vx: (p.x - beforeX) / dt,
          vz: (p.z - beforeZ) / dt,
        });
      }
      if (p.isSprinting && actualDist > 0.01 && !p.isKeyHunter) {
        alertChasersToNoise(state, p.x, p.z, 10.5, 2.8);
      }
    }
  }

  // 3. Per-player Interaction raycast, Key-Hunter Lunge & Sense, Bare Hands, & Multi-Gun Arsenal
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    const inp = effectiveInputs[i] ?? NEUTRAL_INPUT;
    if (!p.alive) {
      p.hoverTarget = null;
      continue;
    }

    // Giant Key Player Controls in Become-the-Key Mode
    if (p.isKeyHunter) {
      p.hoverTarget = null;
      if (inp.interactPressed && p.keySenseCooldown <= 0) {
        p.keySenseCooldown = 8.0;
        p.keySenseActiveTimer = 4.5;
        p.statusBanner = 'HEAT-SENSE ACTIVE: Survivor heartbeats revealed on radar!';
        p.statusBannerTimer = 3.2;
        events.push({ type: 'key_sense', x: p.x, y: p.y, z: p.z });
      }
      if ((inp.shootPressed || inp.grabPressed) && p.fireCooldown <= 0) {
        p.fireCooldown = 0.65;
        p.keyLungeTimer = 0.25;
        p.recoil = 1.0;
        p.trauma = Math.min(1, p.trauma + 0.25);
        const dir = getForwardVector(p.yaw, 0);
        const lunged = resolveCircleCollisions(
          p.x + dir.x * 1.55,
          p.z + dir.z * 1.55,
          p.radius,
          state.boxes,
          state.cylinders,
          doorPassable,
          state.exitDoor.x,
          state.exitDoor.z,
          state.exitDoor.width,
          state.doors,
          state.movableProps,
        );
        p.x = lunged.x;
        p.z = lunged.z;
        events.push({ type: 'key_lunge', x: p.x, y: p.y, z: p.z });

        for (const other of state.players) {
          if (other.isKeyHunter || !other.alive || other.hidingSpotId || other.invulnTimer > 0) continue;
          const d = Math.hypot(other.x - p.x, other.z - p.z);
          const fwdDot = ((other.x - p.x) / (d || 1)) * dir.x + ((other.z - p.z) / (d || 1)) * dir.z;
          if (d <= 2.95 && (fwdDot > 0.22 || d <= 1.75)) {
            if (other.medkitShieldTimer > 0) {
              other.medkitShieldTimer = 0;
              other.hp = Math.max(25, other.hp - 55);
              other.invulnTimer = 1.6;
              other.trauma = 0.85;
              state.trauma = 0.65;
              other.statusBanner = `Trauma Shield absorbed lunge (${Math.round(other.hp)} HP left)!`;
              other.statusBannerTimer = 3.6;
              events.push({ type: 'player_hurt', x: other.x, y: 1.3, z: other.z, amount: 55 });
              continue;
            }
            other.hp = 0;
            other.alive = false;
            other.flashlightOn = false;
            other.hoverTarget = null;
            other.grabbedPropId = null;
            p.catchesCount += 1;
            state.trauma = 0.9;
            state.jumpscareTimer = 1.35;
            state.jumpscareChaserId = 'key-player';
            events.push({ type: 'jumpscare', x: other.x, y: 2.2, z: other.z });
            events.push({ type: 'player_hurt', x: other.x, y: 1.3, z: other.z, amount: 100 });

            const rem = state.players.filter((pl) => !pl.isKeyHunter && pl.alive).length;
            const tot = state.players.filter((pl) => !pl.isKeyHunter).length;
            p.statusBanner = `CAUGHT ${other.name}! (${p.catchesCount}/${tot} Caught)`;
            p.statusBannerTimer = 3.2;
            state.statusBanner = `THE KEY CAUGHT ${other.name}! (${rem} Survivors remaining)`;
            state.statusBannerTimer = 3.8;

            if (tot > 0 && rem === 0) {
              state.keyOutcomeReason = 'caught_all';
              state.phase = 'gameover';
              events.push({ type: 'victory' });
              state.flashlightOn = state.players[0].flashlightOn;
              state.hoverTarget = state.players[0].hoverTarget;
              return events;
            }
          }
        }
      }
      continue;
    }

    p.hoverTarget = findLookTargetForPlayer(state, p);

    // VR & Bare Hands Dual-Hand Actions (Left Hand + Right Hand independent pick, carry, drop & throw)
    if (inp.leftGrabPressed && !p.hidingSpotId && !p.climbingRigId) {
      handleVrHandAction(state, p, 'left', inp.leftHandPos, inp.leftHandDir, inp.leftHandVel, events);
    }
    if ((inp.grabPressed || inp.redHandPressed) && !p.hidingSpotId && !p.climbingRigId) {
      const targetHand: 'left' | 'right' = inp.redHandPressed && !p.grabbedPropId && p.leftGrabbedPropId ? 'left' : 'right';
      handleVrHandAction(
        state,
        p,
        targetHand,
        targetHand === 'left' ? inp.leftHandPos : inp.rightHandPos,
        targetHand === 'left' ? inp.leftHandDir : inp.rightHandDir,
        targetHand === 'left' ? inp.leftHandVel : inp.rightHandVel,
        events,
      );
    }
    if (inp.leftGrabReleased && p.leftGrabbedPropId && !p.hidingSpotId && !p.climbingRigId) {
      const spd = inp.leftHandVel ? Math.hypot(inp.leftHandVel.x, inp.leftHandVel.y, inp.leftHandVel.z) : 0;
      grabOrThrowPropForPlayer(state, p, null, spd > 1.25, 'left', events, inp.leftHandDir, inp.leftHandVel);
    }
    if (inp.rightGrabReleased && p.grabbedPropId && !p.hidingSpotId && !p.climbingRigId) {
      const spd = inp.rightHandVel ? Math.hypot(inp.rightHandVel.x, inp.rightHandVel.y, inp.rightHandVel.z) : 0;
      grabOrThrowPropForPlayer(state, p, null, spd > 1.25, 'right', events, inp.rightHandDir, inp.rightHandVel);
    }

    if (inp.interactPressed && (p.hoverTarget || p.grabbedPropId || p.leftGrabbedPropId)) {
      const target = p.hoverTarget;
      if (target?.kind === 'prop' || ((!target || target.kind !== 'door') && (p.grabbedPropId || p.leftGrabbedPropId))) {
        const prop = target?.kind === 'prop' ? state.movableProps.find((m) => m.id === target.id) ?? null : null;
        if (p.grabbedPropId) {
          grabOrThrowPropForPlayer(state, p, null, false, 'right', events);
        } else if (p.leftGrabbedPropId && !prop) {
          grabOrThrowPropForPlayer(state, p, null, false, 'left', events);
        } else if (prop) {
          grabOrThrowPropForPlayer(state, p, prop, false, p.grabbedPropId ? 'left' : 'right', events);
        }
      } else if (target && target.kind === 'revive') {
        const mate = state.players.find((pl) => String(pl.id) === target.id);
        if (mate && !mate.alive) {
          mate.alive = true;
          mate.hp = 50;
          mate.invulnTimer = 2.0;
          mate.flashlightOn = mate.battery > 0;
          mate.statusBanner = `Revived by ${p.name}!`;
          mate.statusBannerTimer = 3.0;
          state.statusBanner = `${p.name} revived ${mate.name}!`;
          state.statusBannerTimer = 3.2;
          events.push({ type: 'charge_flashlight', x: mate.x, y: 1.1, z: mate.z, amount: 50 });
        }
      } else if (target && target.kind === 'hide') {
        const spot = state.hidingSpots.find((h) => h.id === target.id);
        if (spot) {
          if (p.hidingSpotId === spot.id) {
            p.hidingSpotId = null;
            spot.occupantPlayerId = null;
            p.x = spot.exitX;
            p.z = spot.exitZ;
            p.y = PLAYER_EYE_HEIGHT;
            p.flashlightOn = p.battery > 0;
            p.statusBanner = `Exited ${spot.name}`;
            p.statusBannerTimer = 2.0;
            events.push({ type: 'hide_exit', x: p.x, y: 1.2, z: p.z });
          } else if (spot.occupantPlayerId === null) {
            p.hidingSpotId = spot.id;
            spot.occupantPlayerId = p.id;
            p.x = spot.x;
            p.z = spot.z;
            p.yaw = spot.rotationY;
            p.isSneaking = false;
            p.isSprinting = false;
            p.flashlightOn = false;
            p.statusBanner = `Hidden inside ${spot.name} — Giant Keys cannot see you!`;
            p.statusBannerTimer = 3.2;
            events.push({ type: 'hide_enter', x: spot.x, y: 1.2, z: spot.z });
          }
        }
      } else if (target && target.kind === 'climb') {
        const rig = state.climbRigs.find((r) => r.id === target.id);
        if (rig) {
          if (p.climbingRigId === rig.id) {
            p.climbingRigId = null;
            p.climbProgress = 0;
            p.x = rig.ladderX;
            p.z = rig.ladderZ;
            p.y = PLAYER_EYE_HEIGHT;
            events.push({ type: 'climb_exit', x: p.x, y: p.y, z: p.z });
          } else {
            p.climbingRigId = rig.id;
            p.climbProgress = 0.08;
            p.x = rig.ladderX;
            p.z = rig.ladderZ;
            p.y = PLAYER_EYE_HEIGHT + 0.08 * rig.topY;
            p.isSneaking = false;
            p.statusBanner = `Climbing ${rig.name} — Hold [W] to reach the Fuse!`;
            p.statusBannerTimer = 3.2;
            events.push({ type: 'climb_start', x: rig.x, y: 1.4, z: rig.z });
          }
        }
      } else if (target && target.kind === 'climb_fuse') {
        const rig = state.climbRigs.find((r) => r.id === target.id);
        if (rig && !rig.fuseCollected) {
          rig.fuseCollected = true;
          p.fuses += 1;
          p.statusBanner = `Collected ${rig.fuseLabel}! Climb down & insert at Bulkhead Door.`;
          p.statusBannerTimer = 4.2;
          state.statusBanner = `${p.name} climbed ${rig.name} and grabbed ${rig.fuseLabel}!`;
          state.statusBannerTimer = 4.4;
          updateGuideGuidance(state);
          events.push({ type: 'pickup_fuse', x: rig.topX, y: rig.topY + 1.0, z: rig.topZ });
        }
      } else if (target && target.kind === 'door') {
        const door = state.doors.find((d) => d.id === target.id);
        if (door && door.locked) {
          if (p.fuses > 0) {
            p.fuses -= 1;
            door.fuseInserted = true;
            door.locked = false;
            p.statusBanner = `${door.name} unlocked! Entering ${door.leadsTo}`;
            p.statusBannerTimer = 3.5;
            state.statusBanner = `${door.name} unsealed! Access granted to ${door.leadsTo}.`;
            state.statusBannerTimer = 4.2;
            events.push({ type: 'door_unlock', x: door.x, y: 1.8, z: door.z });
            alertChasersToNoise(state, door.x, door.z, 16.0, 4.5);
            checkChapterProgression(state, events);
            updateGuideGuidance(state);
          } else {
            p.statusBanner = `${door.name} needs a High-Voltage Fuse! Climb scaffolding to find one.`;
            p.statusBannerTimer = 3.5;
            events.push({ type: 'locked_hint' });
          }
        }
      } else if (target && target.kind === 'story_log') {
        const log = state.storyLogs.find((l) => l.id === target.id);
        if (log) {
          log.played = true;
          events.push({ type: 'story_log', x: log.x, y: 1.2, z: log.z });
          enqueueDialogLines(
            state,
            [
              makeDialogLine(`tape-${log.id}`, log.title, 'Aegis-09 Black-Box Log', log.transcript, 'tape', 7.2),
              makeDialogLine(
                `tape-react-${log.id}`,
                state.guide.name,
                'Deck Comms · Bridge',
                `Keep moving, crew. ${state.guide.activeTip}`,
                'commander',
                5.4,
              ),
            ],
            events,
            true,
          );
        }
      } else if (target && target.kind === 'guide') {
        updateGuideGuidance(state);
        p.statusBanner = `Guide Beacon locked -> ${state.guide.waypointLabel}`;
        p.statusBannerTimer = 3.8;
        const room = getRoomAtPosition(p.x, p.z);
        enqueueDialogLines(
          state,
          [
            makeDialogLine(
              `npc-guide-${Math.round(state.elapsedTime * 10)}-1`,
              state.guide.name,
              'Bridge Escape Guide',
              state.guide.activeTip,
              'commander',
              6.5,
            ),
            makeDialogLine(
              `npc-guide-${Math.round(state.elapsedTime * 10)}-2`,
              state.guide.name,
              `Tactical Advice · ${room.name}`,
              'Remember: carry heavy crates with your bare hands or hurl them directly to stun Giant Keys, and recharge your Torch in the Power Room!',
              'commander',
              6.0,
            ),
          ],
          events,
          true,
        );
        events.push({ type: 'guide_talk', x: state.guide.x, y: 1.6, z: state.guide.z });
      } else if (target && target.kind === 'task') {
        const task = state.tasks.find((t) => t.id === target.id);
        if (task && !task.completed) {
          state.activeTaskId = task.id;
          state.activeTaskPlayerId = p.id;
        } else if (task && task.completed) {
          p.statusBanner = `${task.roomName} task already complete!`;
          p.statusBannerTimer = 2.4;
        }
      } else if (target && target.kind === 'charger') {
        p.battery = 100;
        p.flashlightOn = true;
        state.powerSupply = 100;
        p.statusBanner = 'Flashlight charged to 100% at Power Room Dock!';
        p.statusBannerTimer = 3.0;
        state.statusBanner = `${p.name} charged their Flashlight at the Power Room Dock!`;
        state.statusBannerTimer = 3.4;
        events.push({ type: 'charge_flashlight', x: state.charger.x, y: 1.2, z: state.charger.z });
      } else if (target && target.kind === 'switch') {
        const sw = state.switches.find((s) => s.id === target.id);
        if (sw) {
          sw.isOn = !sw.isOn;
          p.statusBanner = `${sw.name}: ${sw.isOn ? 'ROUTED ON' : 'TRIPPED OFF'}`;
          p.statusBannerTimer = 2.4;
          events.push({ type: 'switch_flip', x: sw.x, y: sw.y, z: sw.z, amount: sw.isOn ? 1 : 0 });
          alertChasersToNoise(state, sw.x, sw.z, 12.0, 3.6);
        }
      } else if (target && target.kind === 'drawer') {
        const drawer = state.drawers.find((d) => d.id === target.id);
        if (drawer) {
          drawer.isOpen = !drawer.isOpen;
          if (drawer.isOpen && !drawer.hasBeenOpened) {
            drawer.hasBeenOpened = true;
            state.drawersOpenedCount += 1;
          }
          events.push({
            type: drawer.isOpen ? 'drawer_open' : 'drawer_close',
            x: drawer.worldX,
            y: drawer.worldY,
            z: drawer.worldZ,
          });
        }
      } else if (target && target.kind === 'loot') {
        const item = state.loot.find((l) => l.id === target.id);
        if (item && !item.collected) {
          collectLootItemForPlayer(state, p, item, events);
        }
      } else if (target && target.kind === 'exit') {
        if (state.tasksCompleted >= state.totalTasks && state.chapter === 6) {
          if (!state.exitDoor.unlocked) {
            state.exitDoor.unlocked = true;
            state.statusBanner = 'Escape Pod Airlock open! Step through to evacuate!';
            state.statusBannerTimer = 4.5;
            events.push({ type: 'exit_unlocked', x: state.exitDoor.x, y: 1.6, z: state.exitDoor.z });
          }
        } else {
          const remaining = state.totalTasks - state.tasksCompleted;
          p.statusBanner = `Complete all 6 Chapters (${remaining} Ship Tasks left)`;
          p.statusBannerTimer = 2.8;
          events.push({ type: 'locked_hint' });
        }
      }
    }

    if (inp.shootPressed && p.hasGun && p.activeSlot >= 2 && p.fireCooldown <= 0 && !p.hidingSpotId) {
      const slotWeapon = SLOT_TO_WEAPON[p.activeSlot as 2 | 3 | 4 | 5] ?? p.activeWeapon;
      const wDef = WEAPON_DEFS[p.weaponsUnlocked.includes(slotWeapon) ? slotWeapon : p.activeWeapon] ?? WEAPON_DEFS.sidearm;
      if (p.ammo > 0) {
        p.ammo -= 1;
        p.fireCooldown = wDef.cooldown;
        p.recoil = wDef.kind === 'shotgun' || wDef.kind === 'railgun' ? 1.35 : 0.85;
        p.muzzleFlashTimer = 0.09;
        p.trauma = Math.min(1, p.trauma + (wDef.kind === 'railgun' ? 0.35 : 0.2));
        state.trauma = Math.min(1, state.trauma + (wDef.kind === 'railgun' ? 0.35 : 0.2));
        events.push({ type: 'shoot', x: p.x, y: p.y, z: p.z, weaponKind: wDef.kind });
        alertChasersToNoise(state, p.x, p.z, wDef.kind === 'railgun' ? 28.0 : 18.0, 4.8);

        const baseDir = getForwardVector(p.yaw, p.pitch);
        const hitTotals = new Map<ChaserEntity, number>();

        for (let pel = 0; pel < wDef.pellets; pel++) {
          const spreadOffset = wDef.pellets > 1 ? ((pel - (wDef.pellets - 1) * 0.5) * wDef.spread) : 0;
          const pelDir = spreadOffset !== 0 ? getForwardVector(p.yaw + spreadOffset, p.pitch) : baseDir;
          let closestChaser: ChaserEntity | null = null;
          let closestDist = wDef.range;

          for (const chaser of state.chasers) {
            if (chaser.state === 'ko') continue;
            const cx = chaser.x - p.x;
            const cy = 2.15 - p.y;
            const cz = chaser.z - p.z;
            const proj = cx * pelDir.x + cy * pelDir.y + cz * pelDir.z;
            if (proj < 0.2 || proj > closestDist) continue;
            const perpSq = cx * cx + cy * cy + cz * cz - proj * proj;
            const hitRadius = chaser.radius + 0.85;
            if (perpSq <= hitRadius * hitRadius) {
              if (hasLineOfSight(p.x, p.z, chaser.x, chaser.z, state.boxes, state.cylinders, state.doors, false)) {
                closestDist = proj;
                closestChaser = chaser;
              }
            }
          }

          if (closestChaser) {
            hitTotals.set(closestChaser, (hitTotals.get(closestChaser) ?? 0) + wDef.damage);
          } else {
            // Also allow shooting Key Hunter Player in Become-the-Key mode!
            for (const kp of state.players) {
              if (!kp.isKeyHunter || !kp.alive) continue;
              const cx = kp.x - p.x;
              const cy = kp.y - 0.4 - p.y;
              const cz = kp.z - p.z;
              const proj = cx * pelDir.x + cy * pelDir.y + cz * pelDir.z;
              if (proj < 0.2 || proj > wDef.range) continue;
              const perpSq = cx * cx + cy * cy + cz * cz - proj * proj;
              if (perpSq <= (kp.radius + 0.75) ** 2) {
                kp.hp = Math.max(0, kp.hp - wDef.damage * 24);
                kp.trauma = Math.min(1, kp.trauma + 0.45);
                kp.fireCooldown = Math.max(kp.fireCooldown, wDef.stunSec * 0.42);
                kp.statusBanner = `HIT BY ${wDef.name.toUpperCase()}! (${Math.round(kp.hp)} HP)`;
                kp.statusBannerTimer = 2.4;
                events.push({ type: 'chaser_hit', x: kp.x, y: 2.0, z: kp.z });
                if (kp.hp <= 0) {
                  kp.alive = false;
                  state.keyOutcomeReason = 'key_downed';
                  state.phase = 'gameover';
                  events.push({ type: 'victory' });
                }
                break;
              }
            }
          }
        }

        for (const [hitChaser, dmg] of hitTotals.entries()) {
          hitChaser.hp -= dmg;
          hitChaser.hitFlashTimer = 0.16;
          state.hitstopTimer = wDef.kind === 'railgun' ? 0.065 : 0.04;
          const kx = hitChaser.x - p.x;
          const kz = hitChaser.z - p.z;
          const kLen = Math.hypot(kx, kz) || 1;
          const pushed = resolveCircleCollisions(
            hitChaser.x + (kx / kLen) * wDef.knockback,
            hitChaser.z + (kz / kLen) * wDef.knockback,
            hitChaser.radius,
            state.boxes,
            state.cylinders,
            false,
            state.exitDoor.x,
            state.exitDoor.z,
            state.exitDoor.width,
            state.doors,
          );
          hitChaser.x = pushed.x;
          hitChaser.z = pushed.z;

          if (hitChaser.hp <= 0) {
            hitChaser.state = 'ko';
            hitChaser.koTimer = 0.45;
            state.chasersNeutralized += 1;
            p.trauma = Math.min(1, p.trauma + 0.3);
            state.trauma = Math.min(1, state.trauma + 0.3);
            events.push({ type: 'chaser_ko', x: hitChaser.x, y: 2.0, z: hitChaser.z });
          } else {
            hitChaser.state = 'stunned';
            hitChaser.stunTimer = wDef.stunSec;
            events.push({ type: 'chaser_hit', x: hitChaser.x, y: 2.0, z: hitChaser.z });
          }
        }
      } else {
        p.statusBanner = 'Out of ammo! Find Energy Magazines.';
        p.statusBannerTimer = 2.4;
      }
    }
  }

  // 3b. Movable Props Physics (Carry in Left or Right Hand, Throw arc + Gravity, Stun Keys on impact, & Weight Plates)
  for (const mp of state.movableProps) {
    if (mp.heldByPlayerId !== null) {
      const holderIdx = state.players.findIndex((pl) => pl.id === mp.heldByPlayerId && pl.alive && !pl.hidingSpotId);
      const holder = holderIdx >= 0 ? state.players[holderIdx] : null;
      if (!holder) {
        mp.heldByPlayerId = null;
      } else {
        const holderInp = inputs[holderIdx];
        const isLeft = holder.leftGrabbedPropId === mp.id;
        const handPos = isLeft ? holderInp?.leftHandPos : holderInp?.rightHandPos;
        const handDir = isLeft ? holderInp?.leftHandDir : holderInp?.rightHandDir;

        let targetX: number;
        let targetY: number;
        let targetZ: number;
        if (handPos) {
          const hd = handDir
            ? (() => {
                const len = Math.hypot(handDir.x, handDir.y, handDir.z) || 1;
                return { x: handDir.x / len, y: handDir.y / len, z: handDir.z / len };
              })()
            : getForwardVector(holder.yaw, holder.pitch * 0.45);
          const palmOffset = mp.radius * 0.72 + 0.16;
          targetX = handPos.x + hd.x * palmOffset;
          targetY = Math.max(0.14, handPos.y + hd.y * palmOffset - mp.height * 0.42);
          targetZ = handPos.z + hd.z * palmOffset;
        } else {
          const dir = getForwardVector(holder.yaw, holder.pitch * 0.45);
          const sideSign = isLeft ? -1 : 1;
          const rightX = Math.cos(holder.yaw);
          const rightZ = -Math.sin(holder.yaw);
          const holdDist = isLeft ? 1.55 : 1.85;
          const sideOff = isLeft ? 0.34 * sideSign : holder.leftGrabbedPropId ? 0.34 * sideSign : 0;
          targetX = holder.x + dir.x * holdDist + rightX * sideOff;
          targetZ = holder.z + dir.z * holdDist + rightZ * sideOff;
          targetY = Math.max(0.25, holder.y - 0.55 + dir.y * 0.8);
        }

        const clamped = resolveCircleCollisions(
          targetX,
          targetZ,
          mp.radius * 0.82,
          state.boxes,
          state.cylinders,
          doorPassable,
          state.exitDoor.x,
          state.exitDoor.z,
          state.exitDoor.width,
          state.doors,
        );
        mp.x = clamped.x;
        mp.z = clamped.z;
        mp.y = targetY;
        mp.rotationY = holder.yaw;
        mp.vx = 0;
        mp.vy = 0;
        mp.vz = 0;
      }
      continue;
    }

    const movingHoriz = Math.abs(mp.vx) > 0.04 || Math.abs(mp.vz) > 0.04;
    if (movingHoriz || mp.y > 0.001 || mp.vy !== 0) {
      mp.vy -= 18.0 * dt;
      mp.y += mp.vy * dt;
      if (mp.y <= 0) {
        mp.y = 0;
        if (mp.vy < -3.5) {
          mp.vy = -mp.vy * 0.25;
        } else {
          mp.vy = 0;
        }
      }

      const nextX = mp.x + mp.vx * dt;
      const nextZ = mp.z + mp.vz * dt;
      const resolved = resolveCircleCollisions(
        nextX,
        nextZ,
        mp.radius,
        state.boxes,
        state.cylinders,
        doorPassable,
        state.exitDoor.x,
        state.exitDoor.z,
        state.exitDoor.width,
        state.doors,
        state.movableProps,
        mp.id,
      );
      const bouncedWall = Math.abs(resolved.x - nextX) > 0.02 || Math.abs(resolved.z - nextZ) > 0.02;
      if (Math.abs(resolved.x - nextX) > 0.02) mp.vx *= -0.35;
      if (Math.abs(resolved.z - nextZ) > 0.02) mp.vz *= -0.35;
      mp.x = resolved.x;
      mp.z = resolved.z;
      if (bouncedWall && mp.vx * mp.vx + mp.vz * mp.vz > 14) {
        alertChasersToNoise(state, mp.x, mp.z, 14.0, 4.5);
      }

      const damp = Math.exp((mp.y > 0.05 ? -1.4 : -6.5) * dt);
      mp.vx *= damp;
      mp.vz *= damp;

      // High-velocity thrown crate impacts & stuns Giant Key-Faces!
      const speedSq = mp.vx * mp.vx + mp.vz * mp.vz;
      if (speedSq > 25) {
        for (const chaser of state.chasers) {
          if (chaser.state === 'ko') continue;
          const dist = Math.hypot(chaser.x - mp.x, chaser.z - mp.z);
          if (dist <= chaser.radius + mp.radius + 0.45 && mp.y < 3.5) {
            chaser.hp = Math.max(0, chaser.hp - 1);
            chaser.hitFlashTimer = 0.2;
            chaser.state = chaser.hp <= 0 ? 'ko' : 'stunned';
            chaser.stunTimer = 2.8;
            if (chaser.hp <= 0) {
              chaser.koTimer = 0.45;
              state.chasersNeutralized += 1;
              events.push({ type: 'chaser_ko', x: chaser.x, y: 1.8, z: chaser.z });
            } else {
              events.push({ type: 'chaser_hit', x: chaser.x, y: 1.8, z: chaser.z });
            }
            mp.vx *= -0.4;
            mp.vz *= -0.4;
            state.statusBanner = `Direct Crate Throw stunned ${chaser.name}!`;
            state.statusBannerTimer = 3.0;
            break;
          }
        }
      }
    }
  }

  // Evaluate Weight Pressure Plates
  let anyPlateChanged = false;
  for (const plate of state.pressurePlates) {
    let restingProp: MovablePropState | null = null;
    for (const mp of state.movableProps) {
      if (mp.heldByPlayerId !== null || mp.y > 0.45) continue;
      if (Math.hypot(mp.x - plate.x, mp.z - plate.z) <= plate.radius + mp.radius * 0.4) {
        restingProp = mp;
        break;
      }
    }
    const wasActive = plate.activated;
    plate.activated = Boolean(restingProp);
    plate.linkedPropId = restingProp?.id;
    if (plate.activated && !wasActive) {
      anyPlateChanged = true;
      state.statusBanner = `${plate.name} weighted & powered!`;
      state.statusBannerTimer = 3.5;
      events.push({ type: 'plate_activate', x: plate.x, y: 0.3, z: plate.z });
    } else if (!plate.activated && wasActive) {
      anyPlateChanged = true;
    }
  }
  if (anyPlateChanged) {
    checkChapterProgression(state, events);
    updateGuideGuidance(state);
  }

  // 4. Smarter & Scarier Key-Face AI: Sound tracking, Dark Flashlight Beam detection, Corner Carry Pursuit,
  //    Coordinated Pincer Pack Alerts, Predictive Intercept, Wall-Follow Anti-Stuck Steering, & Horror Kinematics.
  const chDef = CHAPTER_DEFS[state.chapter - 1] ?? CHAPTER_DEFS[0];
  const chSpeedMult = chDef.chaserSpeedScale * difficultyMult;
  const exposedPlayers = state.players.filter((p) => p.alive && !p.hidingSpotId && !p.climbingRigId && !p.isKeyHunter);
  const whiskerAngles = [0, 0.52, -0.52, 1.02, -1.02, 1.52, -1.52, 2.08, -2.08];

  for (const chaser of state.chasers) {
    if (chaser.state === 'ko') {
      chaser.koTimer = Math.max(0, chaser.koTimer - dt);
      chaser.nearAlert = false;
      chaser.chaseMomentum = 0;
      chaser.stuckTimer = 0;
      chaser.jawOpen = 0;
      chaser.headTwitch = 0;
      continue;
    }
    if (chaser.state === 'stunned') {
      chaser.stunTimer -= dt;
      chaser.nearAlert = false;
      chaser.investigateTimer = 0;
      chaser.noiseTimer = 0;
      chaser.chaseMomentum = 0;
      chaser.stuckTimer = 0;
      chaser.jawOpen = 0.25;
      chaser.headTwitch = Math.sin(state.elapsedTime * 28) * 0.22;
      if (chaser.stunTimer <= 0) {
        chaser.state = 'patrol';
        chaser.stateTimer = 2.0;
      }
      continue;
    }

    let minExposedDist = 999;
    let nearestExposedPlayer: PlayerState | null = null;
    let targetPlayer: PlayerState | null = null;
    let distToPlayer = 999;
    let canDetectTarget = false;
    let beamLitAlert = false;

    for (const cand of exposedPlayers) {
      const d = Math.hypot(cand.x - chaser.x, cand.z - chaser.z);
      if (d < minExposedDist) {
        minExposedDist = d;
        nearestExposedPlayer = cand;
      }

      const sightRange = cand.isSneaking
        ? KEY_SIGHT_SNEAK_M
        : state.roomLightsOn
          ? KEY_SIGHT_LIGHTS_M
          : KEY_SIGHT_NORMAL_M;
      const noiseRange = cand.isSprinting ? KEY_SPRINT_NOISE_M : 0;
      const los =
        d <= sightRange &&
        hasLineOfSight(chaser.x, chaser.z, cand.x, cand.z, state.boxes, state.cylinders, state.doors, true);
      const heardSprint =
        noiseRange > 0 &&
        d <= noiseRange &&
        cand.isSprinting &&
        hasLineOfSight(chaser.x, chaser.z, cand.x, cand.z, state.boxes, state.cylinders, state.doors, false);

      // Flashlight beam detection in dark wings: shining a lit torch toward a Key alerts it from 11.5m!
      const candRoom = getRoomAtPosition(cand.x, cand.z);
      if (candRoom.isDark && cand.flashlightOn && cand.battery > 0 && d <= 11.5 && d > 0.4) {
        const pDir = getForwardVector(cand.yaw, 0);
        const dotToChaser = ((chaser.x - cand.x) / d) * pDir.x + ((chaser.z - cand.z) / d) * pDir.z;
        if (
          dotToChaser > 0.78 &&
          hasLineOfSight(cand.x, cand.z, chaser.x, chaser.z, state.boxes, state.cylinders, state.doors, true)
        ) {
          beamLitAlert = true;
          chaser.noiseX = cand.x;
          chaser.noiseZ = cand.z;
          chaser.noiseTimer = Math.max(chaser.noiseTimer ?? 0, 3.4);
        }
      }

      if ((los || heardSprint) && d < distToPlayer) {
        distToPlayer = d;
        targetPlayer = cand;
        canDetectTarget = true;
      }
    }

    chaser.nearAlert = minExposedDist <= KEY_NEAR_RED_M || canDetectTarget || beamLitAlert;
    if (chaser.nearAlert && !state.spokenTriggerIds.includes('first-red-alert')) {
      triggerOnceDialog(
        state,
        'first-red-alert',
        [
          makeDialogLine(
            'first-red-alert',
            state.guide.name,
            'Urgent Proximity Alert',
            'Watch out! A Giant Key just turned crimson red—crouch with C or dive into a locker before it spots you at three feet!',
            'urgent',
            5.5,
          ),
        ],
        events,
        true,
      );
    }

    if (chaser.state === 'windup') {
      chaser.stateTimer -= dt;
      chaser.jawOpen = Math.min(1, (chaser.jawOpen ?? 0) + dt * 6);
      chaser.headTwitch = Math.sin(state.elapsedTime * 36) * 0.28;
      if (targetPlayer) {
        chaser.yaw = Math.atan2(-(targetPlayer.x - chaser.x), -(targetPlayer.z - chaser.z));
      }
      if (chaser.stateTimer <= 0) {
        if (targetPlayer && distToPlayer <= 2.35 && targetPlayer.invulnTimer <= 0 && targetPlayer.alive && !targetPlayer.hidingSpotId) {
          if (targetPlayer.medkitShieldTimer > 0) {
            targetPlayer.medkitShieldTimer = 0;
            targetPlayer.hp = Math.max(25, targetPlayer.hp - 55);
            targetPlayer.invulnTimer = 1.6;
            targetPlayer.trauma = 0.85;
            state.trauma = 0.72;
            state.hitstopTimer = 0.05;
            chaser.stunTimer = 1.4;
            chaser.state = 'stunned';
            targetPlayer.statusBanner = `Medkit Trauma Shield saved you (${Math.round(targetPlayer.hp)} HP left)! Press [T] to heal!`;
            targetPlayer.statusBannerTimer = 4.2;
            state.statusBanner = `${targetPlayer.name}'s Medkit Trauma Shield deflected a lethal swipe!`;
            state.statusBannerTimer = 3.5;
            events.push({
              type: 'player_hurt',
              x: targetPlayer.x,
              y: 1.3,
              z: targetPlayer.z,
              amount: 55,
            });
            continue;
          }
          targetPlayer.hp = 0;
          targetPlayer.alive = false;
          targetPlayer.flashlightOn = false;
          targetPlayer.hoverTarget = null;
          targetPlayer.grabbedPropId = null;
          targetPlayer.leftGrabbedPropId = null;
          targetPlayer.invulnTimer = 1.4;
          targetPlayer.trauma = 1.0;
          state.trauma = 1.0;
          state.jumpscareTimer = 1.95;
          state.jumpscareChaserId = chaser.id;
          state.hitstopTimer = 0.06;
          events.push({ type: 'jumpscare', x: chaser.x, y: 2.3, z: chaser.z });
          events.push({
            type: 'player_hurt',
            x: targetPlayer.x,
            y: 1.3,
            z: targetPlayer.z,
            amount: 100,
          });

          const anyStillAlive = state.players.some((pl) => pl.alive && !pl.isKeyHunter);
          if (!anyStillAlive) {
            state.phase = 'gameover';
            events.push({ type: 'defeat' });
            state.flashlightOn = state.players[0].flashlightOn;
            state.hoverTarget = state.players[0].hoverTarget;
            return events;
          }
          targetPlayer.statusBanner = '1-SHOT DOWNED! Crewmate press Interact nearby to revive.';
          targetPlayer.statusBannerTimer = 6.0;
          state.statusBanner = `${targetPlayer.name} was caught by a Giant Key! Approach to revive.`;
          state.statusBannerTimer = 4.5;
        }
        chaser.state = canDetectTarget ? 'chase' : 'patrol';
      }
      continue;
    }

    const hiddenNearby = state.players.some(
      (pl) => pl.hidingSpotId !== null && Math.hypot(pl.x - chaser.x, pl.z - chaser.z) <= 4.5,
    );
    if (!canDetectTarget && hiddenNearby) {
      chaser.investigateTimer = 0;
      chaser.noiseTimer = 0;
      chaser.lastSeenX = null;
      chaser.lastSeenZ = null;
    }

    const prevState = chaser.state;
    if (!canDetectTarget || !targetPlayer) {
      chaser.state = 'patrol';
      chaser.chaseMomentum = Math.max(0, (chaser.chaseMomentum ?? 0) - dt * 1.4);
      if ((chaser.investigateTimer ?? 0) > 0) {
        chaser.investigateTimer = Math.max(0, (chaser.investigateTimer ?? 0) - dt);
      }
      if ((chaser.noiseTimer ?? 0) > 0) {
        chaser.noiseTimer = Math.max(0, (chaser.noiseTimer ?? 0) - dt);
      }
    } else {
      chaser.state = 'chase';
      chaser.chaseMomentum = Math.min(1, (chaser.chaseMomentum ?? 0) + dt * 0.65);
      const vel = playerVelById.get(targetPlayer.id) ?? { vx: 0, vz: 0 };
      chaser.lastVelX = vel.vx;
      chaser.lastVelZ = vel.vz;
      // Store slightly projected corner-carry point so losing sight around a bend leads the Key around it
      const vLen = Math.hypot(vel.vx, vel.vz);
      const carryDist = vLen > 0.4 ? Math.min(1.0, vLen * 0.25) : 0;
      chaser.lastSeenX = targetPlayer.x + (vLen > 0.4 ? (vel.vx / vLen) * carryDist : 0);
      chaser.lastSeenZ = targetPlayer.z + (vLen > 0.4 ? (vel.vz / vLen) * carryDist : 0);
      chaser.investigateTimer = 5.2;
      chaser.noiseTimer = 0;

      if (prevState === 'patrol') {
        events.push({ type: 'chaser_spot', x: chaser.x, y: 2.2, z: chaser.z });
        // Coordinated Pack Alert: nearby Keys cut off the target's predicted escape path!
        const interceptX = targetPlayer.x + vel.vx * 1.1;
        const interceptZ = targetPlayer.z + vel.vz * 1.1;
        for (const ally of state.chasers) {
          if (ally.id === chaser.id || ally.state !== 'patrol') continue;
          if (Math.hypot(ally.x - chaser.x, ally.z - chaser.z) <= 28.0) {
            ally.noiseX = interceptX;
            ally.noiseZ = interceptZ;
            ally.noiseTimer = Math.max(ally.noiseTimer ?? 0, 4.8);
          }
        }
      }

      if (distToPlayer <= 1.8 && targetPlayer.invulnTimer <= 0) {
        chaser.state = 'windup';
        chaser.stateTimer = 0.22;
        continue;
      }
    }

    let targetX = chaser.x;
    let targetZ = chaser.z;
    let moveSpeed = chaser.speed * chSpeedMult;
    let mode: 'chase' | 'investigate' | 'noise' | 'patrol' = 'patrol';

    if (chaser.state === 'chase' && targetPlayer) {
      mode = 'chase';
      const vel = playerVelById.get(targetPlayer.id) ?? { vx: 0, vz: 0 };
      const leadSec = Math.min(0.55, (distToPlayer / Math.max(moveSpeed, 1)) * 0.55);
      targetX = targetPlayer.x + vel.vx * leadSec;
      targetZ = targetPlayer.z + vel.vz * leadSec;
      moveSpeed *= 1.44;
      if (chaser.archetype === 'charger' && distToPlayer > 1.8) {
        moveSpeed *= 1.14 + (chaser.chaseMomentum ?? 0) * 0.16;
      } else if (chaser.archetype === 'flanker' && distToPlayer > 2.4) {
        const dx = targetPlayer.x - chaser.x;
        const dz = targetPlayer.z - chaser.z;
        const flankSide = chaser.id.charCodeAt(chaser.id.length - 1) % 2 === 0 ? 1 : -1;
        const perpX = (-dz / (distToPlayer || 1)) * flankSide;
        const perpZ = (dx / (distToPlayer || 1)) * flankSide;
        targetX += perpX * 2.8;
        targetZ += perpZ * 2.8;
      }
    } else if ((chaser.investigateTimer ?? 0) > 0 && chaser.lastSeenX != null && chaser.lastSeenZ != null) {
      mode = 'investigate';
      targetX = chaser.lastSeenX;
      targetZ = chaser.lastSeenZ;
      moveSpeed *= 1.18;
      if (Math.hypot(targetX - chaser.x, targetZ - chaser.z) < 0.85) {
        chaser.investigateTimer = 0;
      }
    } else if ((chaser.noiseTimer ?? 0) > 0 && chaser.noiseX != null && chaser.noiseZ != null) {
      mode = 'noise';
      targetX = chaser.noiseX;
      targetZ = chaser.noiseZ;
      moveSpeed *= 1.12;
      if (Math.hypot(targetX - chaser.x, targetZ - chaser.z) < 0.95) {
        chaser.noiseTimer = 0;
      }
    } else {
      const wp = chaser.patrolPoints[chaser.patrolIndex];
      targetX = wp.x;
      targetZ = wp.z;
      moveSpeed *= 0.85;
      if (Math.hypot(targetX - chaser.x, targetZ - chaser.z) < 0.9) {
        chaser.patrolIndex = (chaser.patrolIndex + 1) % chaser.patrolPoints.length;
      }
    }

    const tx = targetX - chaser.x;
    const tz = targetZ - chaser.z;
    const tDist = Math.hypot(tx, tz) || 1;
    const stepDist = moveSpeed * dt;
    const baseAngle = Math.atan2(tz, tx);

    if ((chaser.wallFollowTimer ?? 0) > 0) {
      chaser.wallFollowTimer = Math.max(0, (chaser.wallFollowTimer ?? 0) - dt);
    }

    let bestPos = { x: chaser.x, z: chaser.z };
    let bestScore = -Infinity;
    let bestMoveDist = 0;
    let bestOffset = 0;
    const followBiasSign = (chaser.wallFollowTimer ?? 0) > 0 ? (chaser.wallFollowSign ?? 1) : 0;

    for (const offset of whiskerAngles) {
      const ang = baseAngle + offset;
      const candX = chaser.x + Math.cos(ang) * stepDist;
      const candZ = chaser.z + Math.sin(ang) * stepDist;
      const resolved = resolveCircleCollisions(
        candX,
        candZ,
        chaser.radius,
        state.boxes,
        state.cylinders,
        false,
        state.exitDoor.x,
        state.exitDoor.z,
        state.exitDoor.width,
        state.doors,
      );
      const dxMove = resolved.x - chaser.x;
      const dzMove = resolved.z - chaser.z;
      const moveDist = Math.hypot(dxMove, dzMove);
      if (moveDist < stepDist * 0.14 && offset !== 0) continue;
      const progressTowardTarget = (dxMove * tx + dzMove * tz) / tDist;
      const wallFollowBonus =
        followBiasSign !== 0 && Math.sign(offset) === followBiasSign ? 0.35 * stepDist : 0;
      const score = progressTowardTarget + moveDist * 0.28 + wallFollowBonus - Math.abs(offset) * 0.025;
      if (score > bestScore) {
        bestScore = score;
        bestPos = resolved;
        bestMoveDist = moveDist;
        bestOffset = offset;
      }
    }

    if (bestMoveDist < stepDist * 0.25 && tDist > 1.0) {
      chaser.stuckTimer = (chaser.stuckTimer ?? 0) + dt;
      if (chaser.stuckTimer > 0.2) {
        chaser.wallFollowSign =
          bestOffset !== 0 ? (bestOffset > 0 ? 1 : -1) : chaser.wallFollowSign === -1 ? 1 : -1;
        chaser.wallFollowTimer = 0.65;
        chaser.stuckTimer = 0;
      }
    } else {
      chaser.stuckTimer = Math.max(0, (chaser.stuckTimer ?? 0) - dt * 2);
    }

    chaser.x = bestPos.x;
    chaser.z = bestPos.z;

    if (chaser.nearAlert && nearestExposedPlayer && mode !== 'chase') {
      chaser.yaw = Math.atan2(-(nearestExposedPlayer.x - chaser.x), -(nearestExposedPlayer.z - chaser.z));
    } else {
      chaser.yaw = Math.atan2(-(targetX - chaser.x), -(targetZ - chaser.z));
    }

    const targetJaw =
      mode === 'chase'
        ? 0.68 + 0.22 * Math.sin(state.elapsedTime * 15)
        : chaser.nearAlert
          ? 0.3 + 0.14 * Math.sin(state.elapsedTime * 7.5)
          : mode === 'investigate' || mode === 'noise'
            ? 0.18
            : 0.05;
    chaser.jawOpen = (chaser.jawOpen ?? 0) + (targetJaw - (chaser.jawOpen ?? 0)) * Math.min(1, dt * 10);

    const idSeed = chaser.id.charCodeAt(chaser.id.length - 1) * 0.7;
    const twitchPulse = Math.pow(Math.max(0, Math.sin(state.elapsedTime * 3.1 + idSeed)), 6);
    const twitchAmp = mode === 'chase' ? 0.26 : chaser.nearAlert ? 0.22 : mode !== 'patrol' ? 0.14 : 0.08;
    chaser.headTwitch =
      (Math.sin(state.elapsedTime * 21 + idSeed) * twitchPulse + Math.sin(state.elapsedTime * 2.2 + idSeed) * 0.35) *
      twitchAmp;
  }

  // 5. Escape Pod Airlock victory walk-through in Chapter 6
  for (const p of state.players) {
    if (!p.alive || p.hidingSpotId || p.climbingRigId) continue;
    const distToExit = Math.hypot(p.x - state.exitDoor.x, p.z - state.exitDoor.z);
    if (state.tasksCompleted >= state.totalTasks && state.chapter === 6 && distToExit < 3.5 && !state.exitDoor.unlocked) {
      state.exitDoor.unlocked = true;
      state.statusBanner = 'Escape Pod Airlock unlocked! Evacuate the Starship!';
      state.statusBannerTimer = 4.2;
      events.push({ type: 'exit_unlocked', x: state.exitDoor.x, y: 1.6, z: state.exitDoor.z });
    }
    if (
      state.exitDoor.unlocked &&
      p.z >= state.exitDoor.z - 0.2 &&
      Math.abs(p.x - state.exitDoor.x) <= 2.8
    ) {
      state.phase = 'cutscene';
      state.cutsceneTime = 0;
      state.cutsceneAct = 'launch';
      state.activeTaskId = null;
      state.activeTaskPlayerId = null;
      events.push({ type: 'cutscene_launch' });
      events.push({ type: 'victory' });
      break;
    }
  }

  const currentPlayRoom = getRoomAtPosition(state.players[0].x, state.players[0].z);
  const roomTriggerId = `room-${currentPlayRoom.id}`;
  if (
    currentPlayRoom.id !== 'bridge' &&
    !state.players[0].isKeyHunter &&
    !state.spokenTriggerIds.includes(roomTriggerId)
  ) {
    const roomBriefs: Record<string, string> = {
      armory:
        'You entered the dark Security Armory! Grab the Riot Scattergun, Auto-Carbine, or Ion Railcannon from the weapon racks!',
      medbay:
        'You entered the dark Medbay Wing! Keep your Torch active, hide inside Cryo-Lockers if a Key approaches, and run the Medbay Bio-Scan.',
      o2:
        'O2 Room ahead! Scrubbers are offline—clear the cargo blockade, clean the O2 filter terminal, and climb for Fuse Three.',
      power:
        'Welcome to the Power Room! Stand on the glowing green Reactor Dock anytime to recharge your Torch to 100 percent.',
      nav:
        'Navigation Deck reached! Watch the overhead cables and chart the Star-Map course on the central gyro console.',
      engine:
        'Engine Bay—almost out! Fuel the warp turbines, clear the cargo hatch, and grab the last fuse for the Escape Pod Airlock.',
      hangar:
        'Cargo Hangar deck cleared! Push past the storage containers to reach the Escape Pod Airlock!',
      pod:
        'Escape Pod Airlock ahead! Once all chapters are cleared, trigger the Escape Pod launch console to get off Aegis-09!',
    };
    const brief = roomBriefs[currentPlayRoom.id];
    if (brief) {
      triggerOnceDialog(
        state,
        roomTriggerId,
        [
          makeDialogLine(
            roomTriggerId,
            state.guide.name,
            `Sector Comms · ${currentPlayRoom.name}`,
            brief,
            currentPlayRoom.isDark ? 'urgent' : 'commander',
            6.5,
          ),
        ],
        events,
        false,
      );
    }
  }

  state.flashlightOn = state.players[0].flashlightOn;
  state.hoverTarget = state.players[0].hoverTarget;

  return events;
}

export function buildHudSnapshot(state: SimulationState): HudSnapshot {
  const playersHud: PlayerHudSnapshot[] = state.players.map((p) => {
    let nearestChaserDist = 999;
    for (const c of state.chasers) {
      if (c.state === 'ko') continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d < nearestChaserDist) nearestChaserDist = d;
    }
    if (!p.isKeyHunter) {
      for (const kp of state.players) {
        if (!kp.isKeyHunter || !kp.alive) continue;
        const d = Math.hypot(kp.x - p.x, kp.z - p.z);
        if (d < nearestChaserDist) nearestChaserDist = d;
      }
    }
    const heldProp = p.grabbedPropId
      ? state.movableProps.find((m) => m.id === p.grabbedPropId) ?? null
      : null;
    const leftHeldProp = p.leftGrabbedPropId
      ? state.movableProps.find((m) => m.id === p.leftGrabbedPropId) ?? null
      : null;
    return {
      id: p.id,
      name: p.name,
      color: p.color,
      isBot: p.isBot,
      isKeyHunter: p.isKeyHunter,
      keySenseCooldown: p.keySenseCooldown,
      keySenseActiveTimer: p.keySenseActiveTimer,
      keyLungeTimer: p.keyLungeTimer,
      catchesCount: p.catchesCount,
      hp: Math.round(p.hp),
      maxHp: p.maxHp,
      stamina: Math.round(p.stamina),
      isSprinting: p.isSprinting,
      isSneaking: p.isSneaking,
      isHiding: p.hidingSpotId !== null,
      isClimbing: p.climbingRigId !== null,
      climbProgress: p.climbProgress,
      fuses: p.fuses,
      alive: p.alive,
      flashlightOn: p.flashlightOn,
      battery: Math.round(p.battery),
      batteries: p.batteries,
      medkits: p.medkits,
      medkitShieldSeconds: Math.ceil(p.medkitShieldTimer),
      hasHands: p.hasHands,
      grabbedPropLabel: heldProp?.label ?? null,
      leftGrabbedPropLabel: leftHeldProp?.label ?? null,
      hasGun: p.hasGun,
      weaponsUnlocked: [...p.weaponsUnlocked],
      activeWeapon: p.activeWeapon,
      activeSlot: p.activeSlot,
      ammo: p.ammo,
      maxAmmo: p.maxAmmo,
      hoverTarget: p.hoverTarget,
      statusBanner: p.statusBanner,
      hurtFlash: p.invulnTimer > 0.7 ? 1 : 0,
      nearestChaserDist,
      playerX: p.x,
      playerZ: p.z,
      playerYaw: p.yaw,
    };
  });

  const p1 = playersHud[0];
  const survivors = state.players.filter((pl) => !pl.isKeyHunter);
  const survivorsRemaining = survivors.filter((pl) => pl.alive).length;
  const survivorsTotal = survivors.length;
  const keyPlayer = state.players.find((pl) => pl.isKeyHunter) ?? null;

  let outcome: 'victory' | 'defeat' | null = null;
  if (state.phase === 'gameover' || state.phase === 'cutscene') {
    if (state.matchVariant === 'become_key') {
      if (p1.isKeyHunter) {
        outcome = state.keyOutcomeReason === 'caught_all' ? 'victory' : 'defeat';
      } else {
        outcome = state.keyOutcomeReason === 'caught_all' ? 'defeat' : 'victory';
      }
    } else {
      const allDown = state.players.every((p) => !p.alive);
      outcome = allDown ? 'defeat' : 'victory';
    }
  }

  const isChased =
    state.phase === 'playing' &&
    state.chasers.some((c) => c.state === 'chase' || c.state === 'windup');

  const nearRedAlert =
    state.phase === 'playing' &&
    (state.chasers.some((c) => c.state !== 'ko' && c.nearAlert) ||
      (!p1.isKeyHunter && Boolean(keyPlayer && keyPlayer.alive && Math.hypot(keyPlayer.x - p1.playerX, keyPlayer.z - p1.playerZ) <= KEY_NEAR_RED_M)));

  const keyHuntingAlert =
    state.phase === 'playing' &&
    state.chasers.some(
      (c) =>
        c.state !== 'ko' &&
        c.state !== 'stunned' &&
        ((c.investigateTimer ?? 0) > 0 || (c.noiseTimer ?? 0) > 0),
    );

  const tasksInfo: TaskHudInfo[] = state.tasks.map((t) => ({
    id: t.id,
    name: t.name,
    chapter: t.chapter,
    roomId: t.roomId,
    roomName: t.roomName,
    description: t.description,
    taskKind: t.taskKind,
    x: t.x,
    z: t.z,
    completed: t.completed,
  }));

  const activeTask = state.activeTaskId
    ? tasksInfo.find((t) => t.id === state.activeTaskId) ?? null
    : null;

  const currentRoom = getRoomAtPosition(p1.playerX, p1.playerZ);
  const chDef = CHAPTER_DEFS[state.chapter - 1] ?? CHAPTER_DEFS[0];
  const jumpscareChaser = state.jumpscareChaserId
    ? state.chasers.find((c) => c.id === state.jumpscareChaserId) ?? null
    : null;

  return {
    phase: state.phase,
    gameMode: state.gameMode,
    matchVariant: state.matchVariant,
    difficulty: state.difficulty,
    playerCount: state.playerCount,
    localSplitCount: state.localSplitCount,
    chapter: state.chapter,
    totalChapters: CHAPTER_DEFS.length,
    chapterTitle: state.matchVariant === 'become_key' ? 'BECOME THE KEY · HUNT MODE' : chDef.title,
    chapterSubtitle: state.matchVariant === 'become_key' ? `${state.playerCount}-Player Shipwide Hunt` : chDef.subtitle,
    chapterObjective:
      state.matchVariant === 'become_key'
        ? p1.isKeyHunter
          ? `Catch all ${survivorsTotal} Survivors across 9 decks (${survivorsRemaining} remaining)`
          : 'Survive the Key Hunter · Raid Armory for heavy weapons!'
        : chDef.objectiveSummary,
    introTime: state.introTime,
    outcome,
    keyOutcomeReason: state.keyOutcomeReason,
    isPlayerKey: p1.isKeyHunter,
    keySenseActive: p1.keySenseActiveTimer > 0,
    keySenseCooldown: p1.keySenseCooldown,
    catchesCount: p1.catchesCount,
    survivorsRemaining,
    survivorsTotal,
    hp: p1.hp,
    maxHp: p1.maxHp,
    stamina: p1.stamina,
    isSprinting: p1.isSprinting,
    isSneaking: p1.isSneaking,
    isHiding: p1.isHiding,
    isClimbing: p1.isClimbing,
    climbProgress: p1.climbProgress,
    fuses: p1.fuses,
    hasHands: p1.hasHands,
    grabbedPropLabel: p1.grabbedPropLabel,
    leftGrabbedPropLabel: p1.leftGrabbedPropLabel,
    leftHandHoverLabel: null,
    rightHandHoverLabel: null,
    powerSupply: Math.round(state.powerSupply),
    battery: p1.battery,
    batteries: p1.batteries,
    medkits: p1.medkits,
    medkitShieldSeconds: p1.medkitShieldSeconds,
    roomLightsOn: state.roomLightsOn,
    flashlightOn: p1.flashlightOn,
    hasGun: p1.hasGun,
    weaponsUnlocked: p1.weaponsUnlocked,
    activeWeapon: p1.activeWeapon,
    activeSlot: p1.activeSlot,
    ammo: p1.ammo,
    maxAmmo: p1.maxAmmo,
    tasksCompleted: state.tasksCompleted,
    totalTasks: state.totalTasks,
    tasks: tasksInfo,
    doors: state.doors.map((d) => ({
      id: d.id,
      name: d.name,
      chapter: d.chapter,
      x: d.x,
      z: d.z,
      orientation: d.orientation,
      locked: d.locked,
    })),
    climbRigs: state.climbRigs.map((r) => ({
      id: r.id,
      x: r.x,
      z: r.z,
      fuseCollected: r.fuseCollected,
      chapter: r.chapter,
    })),
    hidingSpots: state.hidingSpots.map((h) => ({
      id: h.id,
      x: h.x,
      z: h.z,
      kind: h.kind,
    })),
    movableProps: state.movableProps.map((m) => ({
      id: m.id,
      x: m.x,
      z: m.z,
      held: m.heldByPlayerId !== null,
      colorHex: m.colorHex,
    })),
    pressurePlates: state.pressurePlates.map((pl) => ({
      id: pl.id,
      name: pl.name,
      chapter: pl.chapter,
      x: pl.x,
      z: pl.z,
      activated: pl.activated,
    })),
    storyLogs: state.storyLogs.map((l) => ({
      id: l.id,
      title: l.title,
      roomName: l.roomName,
      transcript: l.transcript,
      played: l.played,
    })),
    exitDoor: {
      x: state.exitDoor.x,
      z: state.exitDoor.z,
      unlocked: state.exitDoor.unlocked,
    },
    activeTask,
    charger: state.charger,
    guide: { ...state.guide },
    rooms: state.rooms,
    currentRoomName: currentRoom.name,
    currentRoomDark: Boolean(currentRoom.isDark),
    drawersOpenedCount: state.drawersOpenedCount,
    totalDrawers: state.drawers.length,
    chasersNeutralized: state.chasersNeutralized,
    isChased,
    nearRedAlert,
    keyHuntingAlert,
    jumpscareActive: state.jumpscareTimer > 0,
    jumpscareTimer: state.jumpscareTimer,
    jumpscareChaserName: jumpscareChaser?.name ?? (state.jumpscareChaserId === 'key-player' ? 'Giant Key Hunter' : null),
    cutsceneTime: state.cutsceneTime,
    cutsceneAct: state.cutsceneAct,
    elapsedTime: state.elapsedTime,
    hoverTarget: p1.hoverTarget,
    statusBanner: state.statusBanner,
    activeStoryCaption: state.activeStoryCaption,
    activeDialog: state.activeDialog,
    dialogQueueCount: state.dialogQueue.length,
    nearestChaserDist: p1.nearestChaserDist,
    playerX: p1.playerX,
    playerZ: p1.playerZ,
    playerYaw: p1.playerYaw,
    exitUnlocked: state.exitDoor.unlocked,
    hurtFlash: p1.hurtFlash,
    playersHud,
  };
}
