export type GamePhase =
  | 'title'
  | 'intro_cutscene'
  | 'playing'
  | 'paused'
  | 'chapter_clear'
  | 'cutscene'
  | 'gameover';

export type GameMode = 'story' | 'online';

export type MatchVariant = 'coop' | 'become_key';

export type NetworkMode = 'online' | 'lan';

export type DifficultyTier = 'standard' | 'hardcore' | 'nightmare';

export type ChapterId = 1 | 2 | 3 | 4 | 5 | 6;

export type GraphicsQuality = 'low' | 'high';

export type FpsLimit = 30 | 60 | 120 | 0;

export type ResolutionScale = 0.5 | 0.75 | 1.0 | 1.5;

export type PlatformMode = 'pc' | 'vr' | 'console' | 'mobile';

export type VrTurnMode = 'smooth' | 'snap';

export type VrReachScale = 0.85 | 1.0 | 1.25;

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  rayTracing: boolean;
  fpsLimit: FpsLimit;
  resolutionScale: ResolutionScale;
  platformMode: PlatformMode;
  touchControls: boolean;
  fov: number;
  lookSensitivity: number;
  vrTurnMode: VrTurnMode;
  vrReachScale: VrReachScale;
  vrShowRays: boolean;
  vrVignette: boolean;
  masterVolume: number;
  sfxVolume: number;
  voiceVolume: number;
  muted: boolean;
}

export type WeaponKind = 'sidearm' | 'shotgun' | 'carbine' | 'railgun';

export type LootType = 'gun' | 'shotgun' | 'carbine' | 'railgun' | 'battery' | 'ammo' | 'fuse' | 'medkit';

export type ChaserArchetype = 'stalker' | 'charger' | 'flanker';

export type ChaserBehaviorState = 'patrol' | 'chase' | 'windup' | 'attack' | 'stunned' | 'ko';

export type CutsceneAct = 'launch' | 'earth_landing' | 'news_fame';

export type MovablePropKind = 'toy_crate' | 'toy_block' | 'fuel_barrel' | 'power_cube' | 'debris_crate';

export interface WeaponDef {
  kind: WeaponKind;
  slot: 2 | 3 | 4 | 5;
  name: string;
  shortName: string;
  cooldown: number;
  damage: number;
  pellets: number;
  spread: number;
  range: number;
  stunSec: number;
  knockback: number;
  ammoPerPickup: number;
  colorHex: number;
}

export interface Vec2 {
  x: number;
  z: number;
}

export interface ChapterDef {
  id: ChapterId;
  title: string;
  subtitle: string;
  storyBrief: string;
  objectiveSummary: string;
  requiredTaskIds: string[];
  requiredPlateIds: string[];
  requiredDoorId: string;
  chaserSpeedScale: number;
}

export interface BoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  kind: 'wall' | 'divider' | 'cabinet' | 'console' | 'charger' | 'prop' | 'hiding' | 'climb';
}

export interface CylinderCollider {
  id: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  kind: 'pillar' | 'tank';
}

export interface ShipRoomDef {
  id: string;
  name: string;
  shortName: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  accentColor: string;
  isDark?: boolean;
}

export interface EscapeGuideState {
  id: string;
  name: string;
  role: string;
  x: number;
  z: number;
  rotationY: number;
  activeTip: string;
  waypointX: number;
  waypointZ: number;
  waypointLabel: string;
}

export interface MovablePropState {
  id: string;
  label: string;
  kind: MovablePropKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotationY: number;
  radius: number;
  halfSize: number;
  height: number;
  colorHex: number;
  accentHex: number;
  heldByPlayerId: number | null;
  isBlockade?: boolean;
}

export interface PressurePlateState {
  id: string;
  name: string;
  chapter: ChapterId;
  roomName: string;
  x: number;
  z: number;
  radius: number;
  activated: boolean;
  linkedPropId?: string;
}

export interface ShipTaskState {
  id: string;
  name: string;
  chapter: ChapterId;
  roomId: string;
  roomName: string;
  description: string;
  taskKind: 'bridge' | 'o2' | 'power' | 'nav' | 'medbay' | 'engine';
  x: number;
  z: number;
  rotationY: number;
  accentHex: number;
  completed: boolean;
}

export interface BulkheadDoorState {
  id: string;
  name: string;
  chapter: ChapterId;
  x: number;
  z: number;
  width: number;
  depth: number;
  orientation: 'x' | 'z';
  locked: boolean;
  fuseInserted: boolean;
  openProgress: number;
  leadsTo: string;
}

export interface ClimbRigState {
  id: string;
  name: string;
  chapter: ChapterId;
  roomName: string;
  x: number;
  z: number;
  rotationY: number;
  ladderX: number;
  ladderZ: number;
  topX: number;
  topY: number;
  topZ: number;
  fuseLabel: string;
  fuseCollected: boolean;
}

export interface HidingSpotState {
  id: string;
  name: string;
  kind: 'locker' | 'cryopod';
  roomName: string;
  x: number;
  z: number;
  rotationY: number;
  exitX: number;
  exitZ: number;
  occupantPlayerId: number | null;
}

export interface StoryPropDef {
  id: string;
  kind:
    | 'crate_stack'
    | 'conveyor'
    | 'pipe_arch'
    | 'cryo_bed'
    | 'holo_table'
    | 'toy_mural'
    | 'hazard_barrel'
    | 'hanging_cable'
    | 'server_rack'
    | 'command_chair'
    | 'wall_console'
    | 'airlock_arch'
    | 'floor_grate'
    | 'reactor_turbine'
    | 'med_scanner'
    | 'valve_manifold'
    | 'switch_bank'
    | 'dangling_wires';
  x: number;
  y: number;
  z: number;
  rotationY: number;
  scale?: number;
  accentHex?: number;
  hasCollider?: boolean;
  colliderW?: number;
  colliderD?: number;
  colliderH?: number;
}

export interface ShipSwitchState {
  id: string;
  name: string;
  roomName: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  isOn: boolean;
  accentHex: number;
  switchCount: number;
}

export interface StoryLogState {
  id: string;
  title: string;
  roomName: string;
  transcript: string;
  x: number;
  z: number;
  rotationY: number;
  played: boolean;
}

export interface ChargerStationState {
  id: string;
  name: string;
  roomId: string;
  x: number;
  z: number;
  rotationY: number;
}

export interface LootItem {
  id: string;
  type: LootType;
  label: string;
  collected: boolean;
  x: number;
  y: number;
  z: number;
  drawerId?: string;
}

export interface DrawerState {
  id: string;
  cabinetId: string;
  slotIndex: number;
  label: string;
  isOpen: boolean;
  openProgress: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  slideDirX: number;
  slideDirZ: number;
  lootId: string | null;
  hasBeenOpened: boolean;
}

export interface CabinetDef {
  id: string;
  name: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotationY: number;
  slideDirX: number;
  slideDirZ: number;
}

export interface ChaserEntity {
  id: string;
  name: string;
  archetype: ChaserArchetype;
  chapterMin: ChapterId;
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  hp: number;
  maxHp: number;
  state: ChaserBehaviorState;
  stateTimer: number;
  stunTimer: number;
  hitFlashTimer: number;
  koTimer: number;
  nearAlert: boolean;
  patrolPoints: Vec2[];
  patrolIndex: number;
  speed: number;
  radius: number;
  scale: number;
  lastSeenX?: number | null;
  lastSeenZ?: number | null;
  lastVelX?: number;
  lastVelZ?: number;
  investigateTimer?: number;
  noiseX?: number | null;
  noiseZ?: number | null;
  noiseTimer?: number;
  stuckTimer?: number;
  wallFollowSign?: -1 | 1;
  wallFollowTimer?: number;
  chaseMomentum?: number;
  jawOpen?: number;
  headTwitch?: number;
}

export interface ExitDoorState {
  x: number;
  z: number;
  width: number;
  depth: number;
  openProgress: number;
  unlocked: boolean;
}

export interface InteractTarget {
  kind:
    | 'drawer'
    | 'loot'
    | 'exit'
    | 'revive'
    | 'task'
    | 'charger'
    | 'door'
    | 'climb'
    | 'climb_fuse'
    | 'hide'
    | 'story_log'
    | 'guide'
    | 'prop'
    | 'switch';
  id: string;
  prompt: string;
  sublabel: string;
}

export interface SimInput {
  forward: number;
  strafe: number;
  turnDelta: number;
  pitchDelta: number;
  sprintHeld?: boolean;
  sneakHeld?: boolean;
  sneakTogglePressed?: boolean;
  interactPressed: boolean;
  shootPressed: boolean;
  grabPressed?: boolean;
  leftGrabPressed?: boolean;
  leftGrabReleased?: boolean;
  rightGrabReleased?: boolean;
  redHandPressed?: boolean;
  leftHandPos?: { x: number; y: number; z: number } | null;
  rightHandPos?: { x: number; y: number; z: number } | null;
  leftHandDir?: { x: number; y: number; z: number } | null;
  rightHandDir?: { x: number; y: number; z: number } | null;
  leftHandVel?: { x: number; y: number; z: number } | null;
  rightHandVel?: { x: number; y: number; z: number } | null;
  reloadBatteryPressed?: boolean;
  useMedkitPressed?: boolean;
  toggleLightsPressed: boolean;
  lightsOnShortcut: boolean;
  lightsOffShortcut: boolean;
  toggleFlashlightPressed: boolean;
  equipSlot: 1 | 2 | 3 | 4 | 5 | null;
}

export type DialogTone = 'commander' | 'tape' | 'urgent';

export interface DialogLine {
  id: string;
  speaker: string;
  role: string;
  text: string;
  tone: DialogTone;
  duration: number;
}

export interface SimEvent {
  type:
    | 'drawer_open'
    | 'drawer_close'
    | 'pickup_gun'
    | 'pickup_battery'
    | 'pickup_medkit'
    | 'use_medkit'
    | 'pickup_fuse'
    | 'battery_reload'
    | 'charge_flashlight'
    | 'pickup_ammo'
    | 'task_complete'
    | 'door_unlock'
    | 'hide_enter'
    | 'hide_exit'
    | 'climb_start'
    | 'climb_exit'
    | 'story_log'
    | 'guide_talk'
    | 'dialog_line'
    | 'prop_grab'
    | 'prop_throw'
    | 'plate_activate'
    | 'hand_reach'
    | 'chapter_complete'
    | 'intro_finish'
    | 'shoot'
    | 'chaser_hit'
    | 'chaser_ko'
    | 'chaser_spot'
    | 'player_hurt'
    | 'jumpscare'
    | 'lights_on'
    | 'lights_off'
    | 'flashlight_on'
    | 'flashlight_off'
    | 'power_depleted'
    | 'exit_unlocked'
    | 'cutscene_launch'
    | 'cutscene_land'
    | 'cutscene_news'
    | 'victory'
    | 'defeat'
    | 'locked_hint'
    | 'switch_flip'
    | 'key_lunge'
    | 'key_sense';
  x?: number;
  y?: number;
  z?: number;
  amount?: number;
  weaponKind?: WeaponKind;
  dialogText?: string;
  dialogSpeaker?: string;
  dialogTone?: DialogTone;
}

// Supports 1-10 players total in match (1-4 local split-screen + bots/online/LAN peers up to 10)
export type PlayerCount = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export interface PlayerState {
  id: number;
  name: string;
  color: string;
  isBot: boolean;
  isKeyHunter: boolean;
  keySenseCooldown: number;
  keySenseActiveTimer: number;
  keyLungeTimer: number;
  catchesCount: number;
  aiGoalTimer: number;
  aiTargetX: number;
  aiTargetZ: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  radius: number;
  hp: number;
  maxHp: number;
  stamina: number;
  isSprinting: boolean;
  isSneaking: boolean;
  hidingSpotId: string | null;
  climbingRigId: string | null;
  climbProgress: number;
  fuses: number;
  alive: boolean;
  invulnTimer: number;
  bobDistance: number;
  hasHands: boolean;
  grabbedPropId: string | null;
  leftGrabbedPropId: string | null;
  handReachTimer: number;
  leftHandReachTimer: number;
  activeHand: 'left' | 'right';
  handReachX: number;
  handReachY: number;
  handReachZ: number;
  hasGun: boolean;
  weaponsUnlocked: WeaponKind[];
  activeWeapon: WeaponKind;
  activeSlot: 1 | 2 | 3 | 4 | 5;
  ammo: number;
  maxAmmo: number;
  fireCooldown: number;
  recoil: number;
  muzzleFlashTimer: number;
  flashlightOn: boolean;
  battery: number;
  batteries: number;
  medkits: number;
  medkitShieldTimer: number;
  hoverTarget: InteractTarget | null;
  statusBanner: string;
  statusBannerTimer: number;
  trauma: number;
}

export interface SimulationOptions {
  gameMode?: GameMode;
  matchVariant?: MatchVariant;
  difficulty?: DifficultyTier;
  playAsKey?: boolean;
  localSplitCount?: 1 | 2 | 3 | 4;
}

export interface SimulationState {
  phase: GamePhase;
  gameMode: GameMode;
  matchVariant: MatchVariant;
  difficulty: DifficultyTier;
  playerCount: PlayerCount;
  localSplitCount: 1 | 2 | 3 | 4;
  chapter: ChapterId;
  maxUnlockedChapter: ChapterId;
  introTime: number;
  elapsedTime: number;
  hitstopTimer: number;
  trauma: number;
  jumpscareTimer: number;
  jumpscareChaserId: string | null;
  keyOutcomeReason: 'caught_all' | 'survivors_escaped' | 'key_downed' | null;
  player: PlayerState;
  players: PlayerState[];
  powerSupply: number;
  roomLightsOn: boolean;
  flashlightOn: boolean;
  tasksCompleted: number;
  totalTasks: number;
  activeTaskId: string | null;
  activeTaskPlayerId: number | null;
  drawersOpenedCount: number;
  chasersNeutralized: number;
  cutsceneTime: number;
  cutsceneAct: CutsceneAct;
  rooms: ShipRoomDef[];
  tasks: ShipTaskState[];
  doors: BulkheadDoorState[];
  climbRigs: ClimbRigState[];
  hidingSpots: HidingSpotState[];
  storyLogs: StoryLogState[];
  props: StoryPropDef[];
  switches: ShipSwitchState[];
  movableProps: MovablePropState[];
  pressurePlates: PressurePlateState[];
  charger: ChargerStationState;
  guide: EscapeGuideState;
  boxes: BoxCollider[];
  cylinders: CylinderCollider[];
  cabinets: CabinetDef[];
  drawers: DrawerState[];
  loot: LootItem[];
  chasers: ChaserEntity[];
  exitDoor: ExitDoorState;
  hoverTarget: InteractTarget | null;
  statusBanner: string;
  statusBannerTimer: number;
  activeStoryCaption: string;
  activeStoryCaptionTimer: number;
  activeDialog: DialogLine | null;
  activeDialogTimer: number;
  dialogQueue: DialogLine[];
  spokenTriggerIds: string[];
}

export interface PlayerHudSnapshot {
  id: number;
  name: string;
  color: string;
  isBot: boolean;
  isKeyHunter: boolean;
  keySenseCooldown: number;
  keySenseActiveTimer: number;
  keyLungeTimer: number;
  catchesCount: number;
  hp: number;
  maxHp: number;
  stamina: number;
  isSprinting: boolean;
  isSneaking: boolean;
  isHiding: boolean;
  isClimbing: boolean;
  climbProgress: number;
  fuses: number;
  alive: boolean;
  flashlightOn: boolean;
  battery: number;
  batteries: number;
  medkits: number;
  medkitShieldSeconds: number;
  hasHands: boolean;
  grabbedPropLabel: string | null;
  leftGrabbedPropLabel: string | null;
  hasGun: boolean;
  weaponsUnlocked: WeaponKind[];
  activeWeapon: WeaponKind;
  activeSlot: 1 | 2 | 3 | 4 | 5;
  ammo: number;
  maxAmmo: number;
  hoverTarget: InteractTarget | null;
  statusBanner: string;
  hurtFlash: number;
  nearestChaserDist: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
}

export interface TaskHudInfo {
  id: string;
  name: string;
  chapter: ChapterId;
  roomId: string;
  roomName: string;
  description: string;
  taskKind: ShipTaskState['taskKind'];
  x: number;
  z: number;
  completed: boolean;
}

export interface DoorHudInfo {
  id: string;
  name: string;
  chapter: ChapterId;
  x: number;
  z: number;
  orientation: 'x' | 'z';
  locked: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  gameMode: GameMode;
  matchVariant: MatchVariant;
  difficulty: DifficultyTier;
  playerCount: PlayerCount;
  localSplitCount: 1 | 2 | 3 | 4;
  chapter: ChapterId;
  totalChapters: number;
  chapterTitle: string;
  chapterSubtitle: string;
  chapterObjective: string;
  introTime: number;
  outcome: 'victory' | 'defeat' | null;
  keyOutcomeReason: SimulationState['keyOutcomeReason'];
  isPlayerKey: boolean;
  keySenseActive: boolean;
  keySenseCooldown: number;
  catchesCount: number;
  survivorsRemaining: number;
  survivorsTotal: number;
  hp: number;
  maxHp: number;
  stamina: number;
  isSprinting: boolean;
  isSneaking: boolean;
  isHiding: boolean;
  isClimbing: boolean;
  climbProgress: number;
  fuses: number;
  hasHands: boolean;
  grabbedPropLabel: string | null;
  leftGrabbedPropLabel: string | null;
  leftHandHoverLabel: string | null;
  rightHandHoverLabel: string | null;
  powerSupply: number;
  battery: number;
  batteries: number;
  medkits: number;
  medkitShieldSeconds: number;
  roomLightsOn: boolean;
  flashlightOn: boolean;
  hasGun: boolean;
  weaponsUnlocked: WeaponKind[];
  activeWeapon: WeaponKind;
  activeSlot: 1 | 2 | 3 | 4 | 5;
  ammo: number;
  maxAmmo: number;
  tasksCompleted: number;
  totalTasks: number;
  tasks: TaskHudInfo[];
  doors: DoorHudInfo[];
  climbRigs: { id: string; x: number; z: number; fuseCollected: boolean; chapter: ChapterId }[];
  hidingSpots: { id: string; x: number; z: number; kind: 'locker' | 'cryopod' }[];
  movableProps: { id: string; x: number; z: number; held: boolean; colorHex: number }[];
  pressurePlates: { id: string; name: string; chapter: ChapterId; x: number; z: number; activated: boolean }[];
  storyLogs: { id: string; title: string; roomName: string; transcript: string; played: boolean }[];
  activeTask: TaskHudInfo | null;
  charger: ChargerStationState;
  guide: EscapeGuideState;
  rooms: ShipRoomDef[];
  currentRoomName: string;
  currentRoomDark: boolean;
  drawersOpenedCount: number;
  totalDrawers: number;
  chasersNeutralized: number;
  isChased: boolean;
  nearRedAlert: boolean;
  keyHuntingAlert: boolean;
  jumpscareActive: boolean;
  jumpscareTimer: number;
  jumpscareChaserName: string | null;
  cutsceneTime: number;
  cutsceneAct: CutsceneAct;
  elapsedTime: number;
  hoverTarget: InteractTarget | null;
  statusBanner: string;
  activeStoryCaption: string;
  activeDialog: DialogLine | null;
  dialogQueueCount: number;
  nearestChaserDist: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  exitDoor: { x: number; z: number; unlocked: boolean };
  exitUnlocked: boolean;
  hurtFlash: number;
  playersHud: PlayerHudSnapshot[];
}
