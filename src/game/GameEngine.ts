import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { GameAudio, type VolumeSettings } from './audio';
import { PLAYER_SPAWNS, ROOM_HALF_D, ROOM_HALF_W, WALL_HEIGHT, getRoomAtPosition } from './levelData';
import {
  buildBulkheadDoorModel,
  buildCabinetWithDrawers,
  buildCarbineModel,
  buildChargerStationModel,
  buildChaserModel,
  buildClimbScaffoldingModel,
  buildEarthAndLandingPad,
  buildExitDoorModel,
  buildFlashlightModel,
  buildGuideNpcModel,
  buildGunModel,
  buildHidingSpotModel,
  buildInteractiveSwitchPanelModel,
  buildKeyClawViewModel,
  buildMovablePropModel,
  buildPlayerAvatarModel,
  buildPressurePlateModel,
  buildRailgunModel,
  buildRealHandsViewModel,
  buildRemoteCrewmateAvatar,
  buildShotgunModel,
  buildSpaceshipArchitectureShell,
  buildSpaceshipModel,
  buildStarfieldWindowModel,
  buildStoryLogModel,
  buildStoryPropModel,
  buildTaskConsoleModel,
  buildWaypointBeaconModel,
  buildWeaponPickupModel,
  type BulkheadDoorRig,
  type CabinetRig,
  type ChargerStationRig,
  type ClimbRigVisual,
  type EarthLandingRig,
  type EscapeGuideRig,
  type ExitDoorRig,
  type HidingSpotRig,
  type InteractiveSwitchRig,
  type PressurePlateRig,
  type RealHandsRig,
  type RemoteAvatarRig,
  type SpaceshipRig,
  type StoryLogRig,
  type TaskConsoleRig,
  type WaypointBeaconRig,
} from './models';
import {
  CUTSCENE_LAND_END,
  CUTSCENE_LAUNCH_END,
  INTRO_CUTSCENE_DURATION,
  KEY_EYE_HEIGHT,
  PLAYER_EYE_HEIGHT,
  WEAPON_DEFS,
  advanceActiveDialog,
  advanceToNextChapter,
  buildHudSnapshot,
  closeTaskModal as simCloseTaskModal,
  completeShipTask as simCompleteShipTask,
  createInitialSimulation,
  findHandPickTarget,
  finishCutscene,
  hailGuideVance,
  skipIntroCutscene,
  stepSimulationMulti,
} from './simulation';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  computeXrHandPinch,
  createDefaultVrHandState,
  cycleActiveVrHand,
  mapStandardGamepadVrToInput,
  mapXrControllersToInput,
  stepDualVrHandKinematics,
  stepVrHandKinematics,
  type ActiveVrHandSelection,
  type VrControllerSnapshot,
  type VrHandPoseState,
} from './vrControls';
import { isCoarseTouchDevice } from './mobileControls';
import {
  assignNearestChaserLights,
  computeChaserVisualMode,
  isWithinCullRadiusSq,
  snapShadowAnchor,
  type ChaserVisualMode,
} from './perf';
import type {
  ChapterId,
  DrawerState,
  GamePhase,
  GameSettings,
  HudSnapshot,
  PlayerCount,
  SimEvent,
  SimInput,
  SimulationOptions,
  SimulationState,
  WeaponKind,
} from './types';

const SETTINGS_STORAGE_KEY = 'aegis09_settings_v1';

export interface RemotePeerView {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  flashlightOn: boolean;
  alive: boolean;
  speaking: boolean;
  isKeyHunter?: boolean;
  weapon?: string;
}

export interface WorldSyncPayload {
  chapter: ChapterId;
  completedTaskIds: string[];
  unlockedDoorIds: string[];
  collectedFuseRigIds: string[];
  activatedPlateIds: string[];
  propPositions: { id: string; x: number; y: number; z: number }[];
}

const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);
const _vrMat4 = new THREE.Matrix4();
const _vrInvMat4 = new THREE.Matrix4();
const _vrLocalMat4 = new THREE.Matrix4();
const _vrVec = new THREE.Vector3();
const _vrTargetVec = new THREE.Vector3();
const _vrQuat = new THREE.Quaternion();
const _negZ = new THREE.Vector3(0, 0, -1);
const _vrCamQuat = new THREE.Quaternion();
const _lHandWorldPos = new THREE.Vector3();
const _lHandWorldDir = new THREE.Vector3();
const _rHandWorldPos = new THREE.Vector3();
const _rHandWorldDir = new THREE.Vector3();
const _lHandWorldVel = new THREE.Vector3();
const _rHandWorldVel = new THREE.Vector3();
const _prevLHandWorld = new THREE.Vector3();
const _prevRHandWorld = new THREE.Vector3();
const _rayTargetPos = new THREE.Vector3();
const _renderSize = new THREE.Vector2();
const _roomAccentColor = new THREE.Color();
const _baseBgColor = new THREE.Color(0x02040a);
const _darkVoidColor = new THREE.Color(0x02040a);
const _whiteColor = new THREE.Color(0xffffff);
const _burstColor = new THREE.Color();

function freezeStaticHierarchy(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    child.updateMatrix();
    child.matrixAutoUpdate = false;
  });
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: number;
}

const HorrorGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uDanger: { value: 0.0 },
    uTime: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uDanger;
    uniform float uTime;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      vec2 dir = dist > 0.0001 ? centered / dist : vec2(0.0);

      // Chromatic aberration only under danger alerts (zero calm color fringing)
      float caAmt = (uDanger * 0.0036) * smoothstep(0.22, 0.78, dist);
      float r = texture2D(tDiffuse, vUv + dir * caAmt).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir * caAmt).b;
      vec3 col = max(vec3(r, g, b), 0.0);

      // Subtle micro-grain (HDR-safe, clamped below extreme specular overflow)
      float grain = fract(sin(dot(vUv * (uTime * 17.0 + 131.0), vec2(12.9898, 78.233))) * 43758.5453);
      col = clamp(col + (grain - 0.5) * (0.004 + uDanger * 0.008), 0.0, 12.0);

      // Filmic dark-steel shadow contrast (preserves neutral pure-white flashlight highlights)
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowMask = 1.0 - smoothstep(0.02, 0.36, lum);
      col *= mix(vec3(1.0), vec3(0.92, 0.97, 1.06), shadowMask * 0.45);
      vec3 shaped = col / (1.0 + col);
      vec3 contrastCol = shaped * shaped * (3.0 - 2.0 * shaped);
      col = mix(col, contrastCol * (1.0 + col) * 1.04, smoothstep(0.0, 0.5, lum) * 0.14);

      // Horror edge vignette (edge0 < edge1 guaranteed per GLSL ES spec)
      float vig = 1.0 - smoothstep(0.26, 0.92 - uDanger * 0.14, dist);
      vec3 vigTint = mix(vec3(0.003, 0.005, 0.011), vec3(0.18, 0.015, 0.02), uDanger);
      col = mix(vigTint, col, mix(0.52, 1.0, vig));

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

function createVolumetricBeamShader(colorHex: number, opacity: number, softPower = 1.9): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uTime: { value: 0.0 },
      uSoftPower: { value: softPower },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      uniform float uSoftPower;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec2 vUv;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(-vViewPos);
        float fresnel = pow(clamp(abs(dot(n, v)), 0.0, 1.0), uSoftPower);
        float axialFade = smoothstep(0.0, 0.48, vUv.y) * (1.0 - smoothstep(0.94, 1.0, vUv.y));
        float dustWave = 0.84 + 0.16 * sin(vUv.y * 22.0 - uTime * 1.15) * cos(vUv.x * 18.0 + uTime * 0.45);
        float alpha = uOpacity * fresnel * axialFade * dustWave;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

interface PlayerRig {
  xrRig: THREE.Group;
  camera: THREE.PerspectiveCamera;
  flashlightSpot: THREE.SpotLight;
  flashlightTarget: THREE.Object3D;
  flashlightCone: THREE.Mesh;
  flashlightConeMat: THREE.ShaderMaterial;
  flashlightDust: THREE.Points;
  flashlightDustBase: Float32Array;
  flashlightLensMat: THREE.MeshStandardMaterial | null;
  flashlightLedMat: THREE.MeshStandardMaterial | null;
  flashlightFlare: THREE.Sprite | null;
  viewModelGroup: THREE.Group;
  viewModelFillLight: THREE.PointLight;
  handFlashlight: THREE.Group;
  handsRig: RealHandsRig;
  weaponMeshes: Record<WeaponKind, THREE.Group>;
  keyClawRig: THREE.Group;
  muzzleFlashMesh: THREE.Mesh;
  muzzleLight: THREE.PointLight;
  avatar: THREE.Group;
  keyAvatar: THREE.Group;
  leftHandRay: THREE.Line;
  leftHandReticle: THREE.Mesh;
  rightHandRay: THREE.Line;
  rightHandReticle: THREE.Mesh;
  lastFov: number;
  lastAspect: number;
}

interface ViewportRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const PARTICLE_COUNT = 64;
const MAX_PLAYERS = 4;
const CUTSCENE_STAGE_Y = 140;

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getViewportRect(
  playerIndex: number,
  playerCount: PlayerCount,
  width: number,
  height: number,
): ViewportRect {
  if (playerCount === 1) {
    return { x: 0, y: 0, w: width, h: height };
  }
  const halfW = Math.floor(width / 2);
  if (playerCount === 2) {
    return playerIndex === 0
      ? { x: 0, y: 0, w: halfW, h: height }
      : { x: halfW, y: 0, w: width - halfW, h: height };
  }
  const halfH = Math.floor(height / 2);
  if (playerIndex === 0) return { x: 0, y: halfH, w: halfW, h: height - halfH };
  if (playerIndex === 1) return { x: halfW, y: halfH, w: width - halfW, h: height - halfH };
  if (playerIndex === 2) return { x: 0, y: 0, w: halfW, h: halfH };
  return { x: halfW, y: 0, w: width - halfW, h: halfH };
}

export class GameEngine {
  private container: HTMLElement;
  private onHudChange: (hud: HudSnapshot) => void;
  private onPhaseChange: (phase: GamePhase) => void;

  private isSoftwareGl: boolean;
  private settings: GameSettings;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private staticEnvTex: THREE.Texture | null = null;
  private cubeRt: THREE.WebGLCubeRenderTarget | null = null;
  private cubeCamera: THREE.CubeCamera | null = null;
  private rtReflectors: Reflector[] = [];
  private rtBounceLight!: THREE.PointLight;
  private rtProbeFrame = 0;
  private scene: THREE.Scene;
  private shipFog: THREE.FogExp2;
  private playerRigs: PlayerRig[] = [];
  private textures: ProceduralTextureSet;
  private audio = new GameAudio();

  private sim: SimulationState;
  private selectedPlayerCount: PlayerCount;
  private selectedChapter: ChapterId;
  private selectedOptions: SimulationOptions;
  private frameId = 0;
  private lastTime = 0;
  private lastRenderTime = 0;
  private lastHudEmit = 0;
  private disposed = false;

  private hemiLight!: THREE.HemisphereLight;
  private roomDirLight!: THREE.DirectionalLight;
  private ceilingEmissiveMat!: THREE.MeshStandardMaterial;
  private dustPoints: THREE.Points | null = null;
  private dustBasePos: Float32Array | null = null;
  private steamPoints: THREE.Points | null = null;
  private steamBasePos: Float32Array | null = null;

  private cabinetRigs: CabinetRig[] = [];
  private drawerGroups = new Map<string, { group: THREE.Group; baseLocalZ: number; lootGroup: THREE.Group | null }>();
  private taskRigs = new Map<string, TaskConsoleRig>();
  private doorRigs = new Map<string, BulkheadDoorRig>();
  private climbVisuals = new Map<string, ClimbRigVisual>();
  private hidingRigs = new Map<string, HidingSpotRig>();
  private storyLogRigs = new Map<string, StoryLogRig>();
  private switchRigs = new Map<string, InteractiveSwitchRig>();
  private swayingWireGroups: THREE.Group[] = [];
  private blinkingLedNodes: { mat: THREE.MeshStandardMaterial; phase: number; baseHex: number }[] = [];
  private spinningTurbineHubs: THREE.Object3D[] = [];
  private wireSparkTips: THREE.Mesh[] = [];
  private nextSparkTime = 0;
  private movablePropMeshes = new Map<string, THREE.Group>();
  private pressurePlateRigs = new Map<string, PressurePlateRig>();
  private guideRig!: EscapeGuideRig;
  private waypointRig!: WaypointBeaconRig;
  private jumpscareSpot!: THREE.PointLight;
  private chargerRig!: ChargerStationRig;
  private lootMeshes = new Map<string, THREE.Group>();
  private chaserRigs = new Map<
    string,
    {
      group: THREE.Group;
      headGroup: THREE.Group;
      jawGroup: THREE.Group;
      visorMat: THREE.MeshStandardMaterial;
      coreMat: THREE.MeshStandardMaterial;
      brassMats: THREE.MeshStandardMaterial[];
      eyeFlares: THREE.Sprite[];
      faceLight: THREE.PointLight | null;
      baseBrassHex: number;
      trimBrassHex: number;
      baseEmissiveHex: number;
      lastMode: ChaserVisualMode | null;
    }
  >();
  private chaserBaseEmissiveById = new Map<string, number>();
  private chaserLightPool: THREE.PointLight[] = [];
  private drawerById = new Map<string, DrawerState>();
  private doorLastLocked = new Map<string, boolean>();
  private plateLastActivated = new Map<string, boolean>();
  private switchLastOn = new Map<string, boolean>();
  private logLastPlayed = new Map<string, boolean>();
  private taskLastCompleted = new Map<string, boolean>();
  private lastExitUnlocked: boolean | null = null;
  private envParticleAccum = 0;
  private activePeerIdsScratch = new Set<string>();
  private reusableStepInputs: SimInput[] = [];
  private remotePeerRigs = new Map<string, RemoteAvatarRig>();
  private botAvatars = new Map<number, { group: THREE.Group; crewGroup: THREE.Group; keyGroup: THREE.Group }>();
  private remotePeers: RemotePeerView[] = [];
  private exitDoorRig!: ExitDoorRig;

  private cutsceneGroup!: THREE.Group;
  private spaceshipRig!: SpaceshipRig;
  private earthLandingRig!: EarthLandingRig;
  private cutsceneSunLight!: THREE.DirectionalLight;

  private particleMesh!: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  private keys = new Set<string>();
  private pendingInteract = [false, false, false, false];
  private pendingShoot = [false, false, false, false];
  private pendingGrab = [false, false, false, false];
  private pendingLeftGrab = [false, false, false, false];
  private pendingLeftGrabRelease = false;
  private pendingRightGrabRelease = false;
  private pendingRedHand = [false, false, false, false];
  private pendingReloadBattery = [false, false, false, false];
  private pendingUseMedkit = [false, false, false, false];
  private pendingToggleFlashlight = [false, false, false, false];
  private pendingSneakToggle = [false, false, false, false];
  private pendingEquipSlot: (1 | 2 | 3 | 4 | 5 | null)[] = [null, null, null, null];
  private pendingToggleLights = false;
  private pendingLightsOn = false;
  private pendingLightsOff = false;

  private accumTurnDelta = 0;
  private accumPitchDelta = 0;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerMovedDuringDrag = false;
  private prevTaskModalOpen = false;

  private prevGamepadButtons: boolean[][] = [[], [], [], []];
  private prevXrLeftButtons: boolean[] = [];
  private prevXrRightButtons: boolean[] = [];
  private prevXrSnapDir: -1 | 0 | 1 = 0;
  private prevGamepadSnapDir: -1 | 0 | 1 = 0;
  private xrControllers: { group: THREE.Group; handedness: 'left' | 'right' | 'none' }[] = [];
  private vrHandState: VrHandPoseState = createDefaultVrHandState();
  private vrFreeHandMode = false;
  private isRightDraggingHands = false;
  private rightMouseDownTime = 0;
  private rightMouseMoved = false;
  private vrHandDeltaX = 0;
  private vrHandDeltaY = 0;
  private vrLeftHandDeltaX = 0;
  private vrLeftHandDeltaY = 0;
  private vrLeftHandDeltaZ = 0;
  private vrRightHandDeltaX = 0;
  private vrRightHandDeltaY = 0;
  private vrRightHandDeltaZ = 0;
  private hasPrevWorldHands = false;
  private leftHandHoverLabel: string | null = null;
  private rightHandHoverLabel: string | null = null;
  private hasLastPointer = false;
  private onVrFreeHandChange: ((active: boolean) => void) | null = null;
  private onVrHandSelectChange: ((hand: ActiveVrHandSelection) => void) | null = null;
  private touchForward = 0;
  private touchStrafe = 0;
  private touchSprintHeld = false;
  private touchSneakHeld = false;

  constructor(
    container: HTMLElement,
    initialPhase: GamePhase,
    initialPlayerCount: PlayerCount,
    onHudChange: (hud: HudSnapshot) => void,
    onPhaseChange: (phase: GamePhase) => void,
    initialChapter: ChapterId = 1,
    onVoiceError?: (msg: string) => void,
    initialOptions: SimulationOptions = {},
  ) {
    this.container = container;
    this.selectedPlayerCount = initialPlayerCount;
    this.selectedChapter = initialChapter;
    this.selectedOptions = { ...initialOptions };
    this.onHudChange = onHudChange;
    this.onPhaseChange = onPhaseChange;
    this.audio.onVoiceError = onVoiceError ?? null;
    this.isSoftwareGl = detectSoftwareGl();
    this.settings = this.loadPersistedSettings();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.xr.enabled = true;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.graphicsQuality === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x02040a, 1);

    const width = Math.max(container.clientWidth || window.innerWidth, 320);
    const height = Math.max(container.clientHeight || window.innerHeight, 240);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x02040a);
    this.shipFog = new THREE.FogExp2(0x02040a, 0.019);
    this.scene.fog = this.shipFog;

    // Smooth dark starship ambient reflection dome with crisp overhead steel rim specular
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0d1526);
    const envHemi = new THREE.HemisphereLight(0x475569, 0x060b14, 1.35);
    envScene.add(envHemi);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.staticEnvTex = pmrem.fromScene(envScene, 0.07).texture;
    this.scene.environment = this.staticEnvTex;
    pmrem.dispose();

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.sim = createInitialSimulation(
      initialPhase,
      initialPlayerCount,
      initialChapter,
      this.selectedOptions,
    );
    this.rebuildSimIndexes();
    document.body.dataset.state = initialPhase;

    this.buildScene(width, height);
    this.syncPlayerRigLightActivity();
    this.bindEvents();
    this.syncThreeScene(0, 1.0);

    if (!this.isSoftwareGl) {
      this.initPostProcessing(width, height);
      this.initRayTracingRig();
      this.renderer.compile(this.scene, this.playerRigs[0].camera);
    }
    this.applyGraphicsSettings();

    if (initialPhase !== 'title') {
      this.prefetchDialogQueue();
    }

    this.renderFrame();
    this.emitHud(true);
    this.lastTime = performance.now();
    this.lastRenderTime = this.lastTime;
    this.scheduleNextTick();
  }

  private loadPersistedSettings(): GameSettings {
    const touchDetected =
      typeof window !== 'undefined' &&
      isCoarseTouchDevice(
        'ontouchstart' in window,
        typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0,
        Boolean(window.matchMedia?.('(pointer: coarse)')?.matches),
      );
    const defaults: GameSettings = {
      graphicsQuality: this.isSoftwareGl ? 'low' : 'high',
      rayTracing: false,
      fpsLimit: 60,
      resolutionScale: 1.0,
      platformMode: touchDetected ? 'mobile' : 'pc',
      touchControls: touchDetected,
      fov: 85,
      lookSensitivity: 1.0,
      vrTurnMode: 'smooth',
      vrReachScale: 1.0,
      vrShowRays: true,
      vrVignette: true,
      masterVolume: 0.85,
      sfxVolume: 0.9,
      voiceVolume: 0.9,
      muted: false,
    };
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      const platformMode =
        parsed.platformMode === 'vr' ||
        parsed.platformMode === 'console' ||
        parsed.platformMode === 'mobile' ||
        parsed.platformMode === 'pc'
          ? parsed.platformMode
          : defaults.platformMode;
      return {
        graphicsQuality: parsed.graphicsQuality === 'low' || parsed.graphicsQuality === 'high' ? parsed.graphicsQuality : defaults.graphicsQuality,
        rayTracing: Boolean(parsed.rayTracing),
        fpsLimit: parsed.fpsLimit === 30 || parsed.fpsLimit === 60 || parsed.fpsLimit === 120 || parsed.fpsLimit === 0 ? parsed.fpsLimit : 60,
        resolutionScale: parsed.resolutionScale === 0.5 || parsed.resolutionScale === 0.75 || parsed.resolutionScale === 1.0 || parsed.resolutionScale === 1.5 ? parsed.resolutionScale : 1.0,
        platformMode,
        touchControls:
          typeof parsed.touchControls === 'boolean'
            ? parsed.touchControls
            : platformMode === 'mobile' || touchDetected,
        fov: typeof parsed.fov === 'number' && parsed.fov >= 65 && parsed.fov <= 115 ? parsed.fov : 85,
        lookSensitivity:
          typeof parsed.lookSensitivity === 'number' && Number.isFinite(parsed.lookSensitivity)
            ? Math.max(0.25, Math.min(2.5, Math.round(parsed.lookSensitivity * 20) / 20))
            : 1.0,
        vrTurnMode: parsed.vrTurnMode === 'snap' ? 'snap' : 'smooth',
        vrReachScale: parsed.vrReachScale === 0.85 || parsed.vrReachScale === 1.25 ? parsed.vrReachScale : 1.0,
        vrShowRays: typeof parsed.vrShowRays === 'boolean' ? parsed.vrShowRays : true,
        vrVignette: typeof parsed.vrVignette === 'boolean' ? parsed.vrVignette : true,
        masterVolume: typeof parsed.masterVolume === 'number' ? Math.max(0, Math.min(1, parsed.masterVolume)) : defaults.masterVolume,
        sfxVolume: typeof parsed.sfxVolume === 'number' ? Math.max(0, Math.min(1, parsed.sfxVolume)) : defaults.sfxVolume,
        voiceVolume: typeof parsed.voiceVolume === 'number' ? Math.max(0, Math.min(1, parsed.voiceVolume)) : defaults.voiceVolume,
        muted: Boolean(parsed.muted),
      };
    } catch {
      return defaults;
    }
  }

  private initPostProcessing(width: number, height: number): void {
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.playerRigs[0].camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, width >> 1), Math.max(1, height >> 1)),
      0.24,
      0.44,
      1.28,
    );
    this.gradePass = new ShaderPass(HorrorGradeShader);
    const outputPass = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.gradePass);
    this.composer.addPass(outputPass);
  }

  private initRayTracingRig(): void {
    this.cubeRt = new THREE.WebGLCubeRenderTarget(128, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    this.cubeCamera = new THREE.CubeCamera(0.25, 95, this.cubeRt);
    this.scene.add(this.cubeCamera);

    // Subtle planar Reflector inlays on Bridge & Power Reactor polished deck corridors
    const rtZones: [number, number, number, number][] = [
      [0, 0, 26, 16],
      [114, -22, 24, 20],
    ];
    for (const [rx, rz, rw, rd] of rtZones) {
      const reflector = new Reflector(new THREE.PlaneGeometry(rw, rd), {
        clipBias: 0.004,
        textureWidth: 512,
        textureHeight: 512,
        color: 0x334155,
      });
      reflector.rotation.x = -Math.PI / 2;
      reflector.position.set(rx, 0.012, rz);
      reflector.visible = false;
      this.scene.add(reflector);
      this.rtReflectors.push(reflector);
    }
  }

  public getSettings(): GameSettings {
    return { ...this.settings };
  }

  public updateSettings(patch: Partial<GameSettings>): GameSettings {
    const nextPatch = { ...patch };
    if (patch.platformMode === 'mobile' && patch.touchControls === undefined) {
      nextPatch.touchControls = true;
    } else if (
      patch.platformMode &&
      patch.platformMode !== 'mobile' &&
      patch.touchControls === undefined &&
      this.settings.platformMode === 'mobile'
    ) {
      nextPatch.touchControls = false;
    }
    this.settings = { ...this.settings, ...nextPatch };
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore storage quota failures
    }
    this.applyGraphicsSettings();
    return this.getSettings();
  }

  public applyGraphicsSettings(): void {
    const width = Math.max(this.container.clientWidth || window.innerWidth, 320);
    const height = Math.max(this.container.clientHeight || window.innerHeight, 240);
    const baseDpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const resMult = this.settings.resolutionScale;
    const effectiveRatio = Math.max(0.4, Math.min(2.5, baseDpr * resMult));

    this.renderer.setPixelRatio(effectiveRatio);
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setPixelRatio(effectiveRatio);
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(Math.max(1, width >> 1), Math.max(1, height >> 1));
      this.bloomPass.enabled = this.settings.graphicsQuality === 'high';
    }

    const isHigh = this.settings.graphicsQuality === 'high' && !this.isSoftwareGl;
    this.renderer.shadowMap.enabled = isHigh;
    if (this.dustPoints) this.dustPoints.visible = isHigh;
    if (this.steamPoints) this.steamPoints.visible = isHigh;

    const rtActive = this.settings.rayTracing && !this.isSoftwareGl;
    for (const ref of this.rtReflectors) {
      ref.visible = rtActive;
    }
    if (!rtActive && this.staticEnvTex) {
      this.scene.environment = this.staticEnvTex;
    }
    if (this.rtBounceLight) {
      this.rtBounceLight.visible = rtActive;
    }
  }

  public isVrSupported(): boolean {
    return typeof navigator !== 'undefined' && 'xr' in navigator;
  }

  public async enterVrSession(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !('xr' in navigator) || !navigator.xr) return false;
    try {
      const supported = await navigator.xr.isSessionSupported('immersive-vr');
      if (!supported) return false;
      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
      });
      this.updateSettings({ platformMode: 'vr' });
      await this.renderer.xr.setSession(session);
      cancelAnimationFrame(this.frameId);
      clearTimeout(this.frameId);
      this.renderer.setAnimationLoop((now) => this.tick(now));
      session.addEventListener('end', () => {
        this.renderer.setAnimationLoop(null);
        this.lastTime = performance.now();
        this.scheduleNextTick();
      });
      return true;
    } catch {
      return false;
    }
  }

  public getGamepadConnectedCount(): number {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return 0;
    return Array.from(navigator.getGamepads()).filter((g) => Boolean(g && g.connected)).length;
  }

  public isVrFreeHandMode(): boolean {
    return this.vrFreeHandMode;
  }

  public setOnVrFreeHandChange(cb: ((active: boolean) => void) | null): void {
    this.onVrFreeHandChange = cb;
  }

  public getVrActiveHand(): ActiveVrHandSelection {
    return this.vrHandState.activeHand;
  }

  public setVrActiveHand(hand: ActiveVrHandSelection): void {
    this.vrHandState = { ...this.vrHandState, activeHand: hand };
    this.onVrHandSelectChange?.(hand);
  }

  public cycleVrActiveHand(): ActiveVrHandSelection {
    const next = cycleActiveVrHand(this.vrHandState.activeHand);
    this.setVrActiveHand(next);
    return next;
  }

  public setOnVrHandSelectChange(cb: ((hand: ActiveVrHandSelection) => void) | null): void {
    this.onVrHandSelectChange = cb;
  }

  public triggerVrGrab(hand: 'left' | 'right'): void {
    this.audio.unlock();
    if (hand === 'left') {
      this.pendingLeftGrab[0] = true;
    } else {
      this.pendingGrab[0] = true;
    }
  }

  public recenterVrHands(): void {
    const fresh = createDefaultVrHandState();
    this.vrHandState = {
      ...fresh,
      freeHandMode: this.vrFreeHandMode,
      activeHand: this.vrHandState.activeHand,
    };
    this.clearHandDeltas();
    this.hasPrevWorldHands = false;
    this.hasLastPointer = false;
  }

  public toggleVrFreeHandMode(force?: boolean): boolean {
    const next = typeof force === 'boolean' ? force : !this.vrFreeHandMode;
    this.vrFreeHandMode = next;
    this.vrHandState = { ...this.vrHandState, freeHandMode: next };
    this.hasLastPointer = false;
    this.onVrFreeHandChange?.(next);
    return next;
  }

  public getVrHandPoseSnapshot(): {
    aimX: number;
    aimY: number;
    reachZ: number;
    freeHandMode: boolean;
    activeHand: ActiveVrHandSelection;
    left: { x: number; y: number; z: number; curl: number };
    right: { x: number; y: number; z: number; curl: number };
  } {
    return {
      aimX: this.vrHandState.aimX,
      aimY: this.vrHandState.aimY,
      reachZ: this.vrHandState.reachZ,
      freeHandMode: this.vrFreeHandMode,
      activeHand: this.vrHandState.activeHand,
      left: {
        x: this.vrHandState.left.x,
        y: this.vrHandState.left.y,
        z: this.vrHandState.left.z,
        curl: this.vrHandState.left.curl,
      },
      right: {
        x: this.vrHandState.right.x,
        y: this.vrHandState.right.y,
        z: this.vrHandState.right.z,
        curl: this.vrHandState.right.curl,
      },
    };
  }

  public applyVrHandGesture(
    deltaX: number,
    deltaY: number,
    reachHeld = false,
    targetHand?: ActiveVrHandSelection,
    deltaZ = 0,
  ): void {
    const active = targetHand ?? this.vrHandState.activeHand;
    const moveL = active === 'left' || active === 'both';
    const moveR = active === 'right' || active === 'both';
    if (moveL) {
      this.vrLeftHandDeltaX += deltaX;
      this.vrLeftHandDeltaY += deltaY;
      this.vrLeftHandDeltaZ += deltaZ;
    }
    if (moveR) {
      this.vrRightHandDeltaX += deltaX;
      this.vrRightHandDeltaY += deltaY;
      this.vrRightHandDeltaZ += deltaZ;
    }
    this.vrHandState = stepDualVrHandKinematics(this.vrHandState, 0.05, {
      leftDeltaX: moveL ? deltaX : 0,
      leftDeltaY: moveL ? deltaY : 0,
      leftDeltaZ: moveL ? deltaZ : 0,
      rightDeltaX: moveR ? deltaX : 0,
      rightDeltaY: moveR ? deltaY : 0,
      rightDeltaZ: moveR ? deltaZ : 0,
      leftReachHeld: reachHeld && moveL,
      rightReachHeld: reachHeld && moveR,
      leftGrip: reachHeld && moveL ? 0.85 : 0,
      rightGrip: reachHeld && moveR ? 0.85 : 0,
      returnLeftToCenter: false,
      returnRightToCenter: false,
    });
  }

  private prefetchDialogQueue(): void {
    if (this.sim.activeDialog) {
      this.audio.prefetchGuideLine(this.sim.activeDialog.text, this.sim.activeDialog.tone);
    }
    for (let i = 0; i < Math.min(2, this.sim.dialogQueue.length); i++) {
      const next = this.sim.dialogQueue[i];
      this.audio.prefetchGuideLine(next.text, next.tone);
    }
  }

  private createPlayerRig(index: number, aspect: number): PlayerRig {
    const spawn = PLAYER_SPAWNS[index] ?? PLAYER_SPAWNS[0];
    const xrRig = new THREE.Group();
    this.scene.add(xrRig);
    const camera = new THREE.PerspectiveCamera(70, aspect, 0.08, 220);
    xrRig.add(camera);

    if (index === 0) {
      for (let cIdx = 0; cIdx < 2; cIdx++) {
        const ctrl = this.renderer.xr.getControllerGrip(cIdx);
        const rec: { group: THREE.Group; handedness: 'left' | 'right' | 'none' } = {
          group: ctrl,
          handedness: cIdx === 0 ? 'left' : 'right',
        };
        ctrl.addEventListener('connected', (event) => {
          const data = (event as { data?: { handedness?: 'left' | 'right' | 'none' } }).data;
          if (data?.handedness === 'left' || data?.handedness === 'right') {
            rec.handedness = data.handedness;
          }
        });
        ctrl.addEventListener('disconnected', () => {
          rec.handedness = 'none';
        });
        xrRig.add(ctrl);
        this.xrControllers.push(rec);
      }
    }

    // Mount compact tactical torch cleanly into the left bare hand, with SpotLight originating just ahead of the front bezel
    const torchMountPos = new THREE.Vector3(-0.235, -0.185, -0.405);
    const torchLensTip = new THREE.Vector3(-0.21, -0.165, -0.545);
    const torchAimTarget = new THREE.Vector3(0, -0.04, -14.0);
    const torchAimDir = torchAimTarget.clone().sub(torchLensTip).normalize();
    const torchQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), torchAimDir);

    // Bright pure-white wide tactical beam with crisp hotspot, deep corridor reach, and smooth edge falloff
    const flashlightSpot = new THREE.SpotLight(0xffffff, 32, 72, Math.PI / 2.65, 0.78, 1.08);
    flashlightSpot.map = this.textures.flashlightCookie;
    flashlightSpot.position.copy(torchLensTip);
    if (!this.isSoftwareGl && index === 0) {
      flashlightSpot.shadow.mapSize.set(1024, 1024);
      flashlightSpot.shadow.camera.near = 0.25;
      flashlightSpot.shadow.camera.far = 65;
      flashlightSpot.shadow.bias = -0.0005;
      flashlightSpot.shadow.normalBias = 0.02;
    }
    const flashlightTarget = new THREE.Object3D();
    flashlightTarget.position.copy(torchAimTarget);
    camera.add(flashlightSpot);
    camera.add(flashlightTarget);
    flashlightSpot.target = flashlightTarget;

    // Subtle wide neutral atmospheric scatter whisper
    const outerConeGeo = new THREE.CylinderGeometry(0.04, 2.65, 11.5, 28, 1, true);
    outerConeGeo.translate(0, -5.75, 0);
    outerConeGeo.rotateX(Math.PI / 2);
    const flashlightConeMat = createVolumetricBeamShader(0xf8fafc, 0.014, 3.8);
    const flashlightCone = new THREE.Mesh(outerConeGeo, flashlightConeMat);
    flashlightCone.position.copy(torchLensTip);
    flashlightCone.quaternion.copy(torchQuat);
    flashlightCone.renderOrder = 2;
    camera.add(flashlightCone);

    // Subtle suspended dust motes drifting inside the wide beam
    const beamDustCount = 44;
    const beamDustBase = new Float32Array(beamDustCount * 3);
    for (let di = 0; di < beamDustCount; di++) {
      const tDist = 1.0 + ((di * 17) % 53) * 0.18;
      const spread = 0.08 + tDist * 0.16;
      const ang = di * 2.39996;
      beamDustBase[di * 3] = Math.cos(ang) * spread * (0.35 + ((di * 7) % 10) * 0.065);
      beamDustBase[di * 3 + 1] = Math.sin(ang) * spread * (0.35 + ((di * 11) % 10) * 0.065);
      beamDustBase[di * 3 + 2] = -tDist;
    }
    const beamDustGeo = new THREE.BufferGeometry();
    beamDustGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(beamDustBase), 3));
    const beamDustMat = new THREE.PointsMaterial({
      map: this.textures.dustSprite,
      color: 0xffffff,
      size: 0.032,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flashlightDust = new THREE.Points(beamDustGeo, beamDustMat);
    flashlightDust.position.copy(torchLensTip);
    flashlightDust.quaternion.copy(torchQuat);
    camera.add(flashlightDust);

    const viewModelGroup = new THREE.Group();
    camera.add(viewModelGroup);

    // Gentle 1.25m short-range shoulder rim light so player's bare hands & held items stay legible in dark corridors without lighting distant walls
    const viewModelFillLight = new THREE.PointLight(0xe2e8f0, 0.42, 1.25, 1.5);
    viewModelFillLight.position.set(0.02, 0.14, -0.18);
    camera.add(viewModelFillLight);

    const handFlashlight = buildFlashlightModel(this.textures.eyeGlowSprite);
    handFlashlight.position.copy(torchMountPos);
    handFlashlight.quaternion.copy(torchQuat);
    handFlashlight.scale.setScalar(0.76);
    viewModelGroup.add(handFlashlight);

    let flashlightLensMat: THREE.MeshStandardMaterial | null = null;
    let flashlightLedMat: THREE.MeshStandardMaterial | null = null;
    let flashlightFlare: THREE.Sprite | null = null;
    handFlashlight.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj.userData.isFlashlightLens) {
        flashlightLensMat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
      } else if ((obj as THREE.Mesh).isMesh && obj.userData.isFlashlightLed) {
        flashlightLedMat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
      } else if ((obj as THREE.Sprite).isSprite && obj.userData.isFlashlightFlare) {
        flashlightFlare = obj as THREE.Sprite;
      }
    });

    const handsRig = buildRealHandsViewModel();
    viewModelGroup.add(handsRig.group);

    const weaponMeshes: Record<WeaponKind, THREE.Group> = {
      sidearm: buildGunModel(),
      shotgun: buildShotgunModel(),
      carbine: buildCarbineModel(),
      railgun: buildRailgunModel(),
    };
    for (const wk of Object.keys(weaponMeshes) as WeaponKind[]) {
      const wm = weaponMeshes[wk];
      wm.position.set(0.23, -0.22, -0.38);
      wm.rotation.set(0.02, 0.05, 0);
      wm.visible = false;
      viewModelGroup.add(wm);
    }

    const keyClawRig = buildKeyClawViewModel();
    keyClawRig.visible = false;
    viewModelGroup.add(keyClawRig);

    const muzzleFlashMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.08, 0),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.92 }),
    );
    muzzleFlashMesh.position.set(0.23, -0.15, -0.58);
    muzzleFlashMesh.visible = false;
    viewModelGroup.add(muzzleFlashMesh);

    const muzzleLight = new THREE.PointLight(0x38bdf8, 0, 8, 2);
    muzzleLight.position.set(0.23, -0.12, -0.6);
    camera.add(muzzleLight);

    const avatar = buildPlayerAvatarModel(spawn.color, this.textures.contactShadow);
    avatar.position.set(spawn.x, 0, spawn.z);
    avatar.rotation.y = spawn.yaw;
    avatar.visible = false;
    this.scene.add(avatar);

    const keyAvatarRig = buildChaserModel('charger', this.textures.contactShadow);
    const keyAvatar = keyAvatarRig.group;
    keyAvatar.scale.setScalar(2.35);
    keyAvatar.visible = false;
    this.scene.add(keyAvatar);

    const makeHandRay = (colorHex: number) => {
      const rayGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, -1.6),
      ]);
      const rayMat = new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.55,
      });
      const ray = new THREE.Line(rayGeo, rayMat);
      ray.frustumCulled = false;
      ray.visible = false;
      this.scene.add(ray);

      const ret = new THREE.Mesh(
        new THREE.RingGeometry(0.032, 0.054, 18),
        new THREE.MeshBasicMaterial({
          color: colorHex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
          depthTest: false,
        }),
      );
      ret.renderOrder = 10;
      ret.visible = false;
      this.scene.add(ret);
      return { ray, ret };
    };

    const leftPointer = makeHandRay(0x38bdf8);
    const rightPointer = makeHandRay(0xfbbf24);

    return {
      xrRig,
      camera,
      flashlightSpot,
      flashlightTarget,
      flashlightCone,
      flashlightConeMat,
      flashlightDust,
      flashlightDustBase: beamDustBase,
      flashlightLensMat,
      flashlightLedMat,
      flashlightFlare,
      viewModelGroup,
      viewModelFillLight,
      handFlashlight,
      handsRig,
      weaponMeshes,
      keyClawRig,
      muzzleFlashMesh,
      muzzleLight,
      avatar,
      keyAvatar,
      leftHandRay: leftPointer.ray,
      leftHandReticle: leftPointer.ret,
      rightHandRay: rightPointer.ray,
      rightHandReticle: rightPointer.ret,
      lastFov: 70,
      lastAspect: aspect,
    };
  }

  private buildScene(width: number, height: number): void {
    // 1. Pitch-dark starship horror lighting rig + optional Ray-Traced GI bounce light
    this.hemiLight = new THREE.HemisphereLight(0x64748b, 0x02040a, 0.05);
    this.scene.add(this.hemiLight);

    this.rtBounceLight = new THREE.PointLight(0x94a3b8, 0, 26, 1.4);
    this.rtBounceLight.position.set(0, 2.5, 0);
    this.rtBounceLight.visible = false;
    this.scene.add(this.rtBounceLight);

    this.roomDirLight = new THREE.DirectionalLight(0xcbd5e1, 0.04);
    this.roomDirLight.position.set(24, 34, -20);
    if (!this.isSoftwareGl) {
      this.roomDirLight.castShadow = true;
      this.roomDirLight.shadow.mapSize.set(1024, 1024);
      this.roomDirLight.shadow.camera.left = -56;
      this.roomDirLight.shadow.camera.right = 56;
      this.roomDirLight.shadow.camera.top = 56;
      this.roomDirLight.shadow.camera.bottom = -56;
      this.roomDirLight.shadow.camera.near = 2;
      this.roomDirLight.shadow.camera.far = 110;
      this.roomDirLight.shadow.bias = -0.0004;
      this.roomDirLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.roomDirLight);
    this.scene.add(this.roomDirLight.target);

    // 2. Starship Matte-Satin Industrial Deck Floor & Vaulted Hull Ceiling
    const floorGeo = new THREE.PlaneGeometry(ROOM_HALF_W * 2 + 2, ROOM_HALF_D * 2 + 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.textures.floorAlbedo,
      bumpMap: this.textures.floorBump,
      bumpScale: 0.048,
      roughnessMap: this.textures.floorRoughness,
      emissiveMap: this.textures.floorEmissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.11,
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.22,
      envMapIntensity: 0.34,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    freezeStaticHierarchy(floor);
    this.scene.add(floor);

    const ceilMat = new THREE.MeshStandardMaterial({
      map: this.textures.floorAlbedo,
      color: 0x4b5f7d,
      emissive: 0x060d18,
      emissiveIntensity: 0.08,
      roughness: 0.86,
      metalness: 0.2,
      envMapIntensity: 0.2,
    });
    const ceiling = new THREE.Mesh(floorGeo, ceilMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = WALL_HEIGHT;
    freezeStaticHierarchy(ceiling);
    this.scene.add(ceiling);

    // Command Bridge Overhead Space Observation Skylights (looking up at Nebula & Jupiter!)
    const skyBezelMat = new THREE.MeshStandardMaterial({ color: 0x162033, roughness: 0.3, metalness: 0.85 });
    const skyGlassMat = new THREE.MeshBasicMaterial({ map: this.textures.starfieldAlbedo });
    for (const sx of [-13.5, 13.5]) {
      const skyGroup = new THREE.Group();
      skyGroup.position.set(sx, WALL_HEIGHT - 0.03, -2);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 16.5), skyGlassMat);
      pane.rotation.x = Math.PI / 2;
      skyGroup.add(pane);

      for (const mx of [-5.8, 0, 5.8]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 16.8), skyBezelMat);
        rib.position.x = mx;
        skyGroup.add(rib);
      }
      for (const mz of [-8.3, 0, 8.3]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.18, 0.32), skyBezelMat);
        bar.position.z = mz;
        skyGroup.add(bar);
      }
      freezeStaticHierarchy(skyGroup);
      this.scene.add(skyGroup);
    }

    // Starship Hull Overhead Structural Ribs (full 360m x 280m hull)
    const ribCount = 23;
    const ribGeo = new THREE.BoxGeometry(ROOM_HALF_W * 2, 0.42, 0.62);
    const ribMat = new THREE.MeshStandardMaterial({
      map: this.textures.metalAlbedo,
      bumpMap: this.textures.metalBump,
      bumpScale: 0.02,
      color: 0x26354d,
      roughness: 0.78,
      metalness: 0.34,
      envMapIntensity: 0.28,
    });
    const ribMesh = new THREE.InstancedMesh(ribGeo, ribMat, ribCount);
    for (let i = 0; i < ribCount; i++) {
      const rz = -132 + i * 12;
      _vec3.set(0, WALL_HEIGHT - 0.2, rz);
      _scale.set(1, 1, 1);
      _mat4.compose(_vec3, _quat, _scale);
      ribMesh.setMatrixAt(i, _mat4);
    }
    ribMesh.instanceMatrix.needsUpdate = true;
    ribMesh.computeBoundingSphere();
    freezeStaticHierarchy(ribMesh);
    this.scene.add(ribMesh);

    // Flush recessed ceiling LED coffers (Instanced: 98 meshes collapsed into 2 draw calls)
    this.ceilingEmissiveMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.14,
      roughness: 0.48,
    });
    const cofferFrameMat = new THREE.MeshStandardMaterial({
      color: 0x162033,
      roughness: 0.45,
      metalness: 0.72,
    });
    const panelXs = [-144, -96, -48, 0, 48, 96, 144];
    const panelZs = [-112, -74, -36, 0, 36, 74, 112];
    const totalPanels = panelXs.length * panelZs.length;
    const cofferInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(6.3, 0.16, 1.48),
      cofferFrameMat,
      totalPanels,
    );
    const panelInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(5.6, 0.12, 0.96),
      this.ceilingEmissiveMat,
      totalPanels,
    );
    let cIdx = 0;
    _quat.identity();
    _scale.set(1, 1, 1);
    for (const px of panelXs) {
      for (const pz of panelZs) {
        _vec3.set(px, WALL_HEIGHT - 0.08, pz);
        _mat4.compose(_vec3, _quat, _scale);
        cofferInst.setMatrixAt(cIdx, _mat4);

        _vec3.set(px, WALL_HEIGHT - 0.12, pz);
        _mat4.compose(_vec3, _quat, _scale);
        panelInst.setMatrixAt(cIdx, _mat4);
        cIdx += 1;
      }
    }
    cofferInst.instanceMatrix.needsUpdate = true;
    panelInst.instanceMatrix.needsUpdate = true;
    cofferInst.computeBoundingSphere();
    panelInst.computeBoundingSphere();
    freezeStaticHierarchy(cofferInst);
    freezeStaticHierarchy(panelInst);
    this.scene.add(cofferInst);
    this.scene.add(panelInst);

    // Atmospheric Floating Dust Motes + Subtle Coolant Mist across 360m x 280m Starship Deck
    const dustCount = 680;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = (((i * 73) % 344) - 172);
      dustPositions[i * 3 + 1] = 0.35 + ((i * 37) % 48) * 0.1;
      dustPositions[i * 3 + 2] = (((i * 109) % 264) - 132);
    }
    this.dustBasePos = new Float32Array(dustPositions);
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      map: this.textures.dustSprite,
      color: 0xbae6fd,
      size: 0.16,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.scene.add(this.dustPoints);

    // Rising Coolant Steam Wisps across all 9 expanded Starship Sectors
    const steamAnchors: [number, number][] = [
      [-10, 8],
      [12, -10],
      [54, -6],
      [-74, 24],
      [-126, 68],
      [-86, -48],
      [-148, -96],
      [92, -32],
      [148, -78],
      [-12, 62],
      [24, 108],
      [96, 48],
      [146, 112],
    ];
    const steamCount = steamAnchors.length * 8;
    const steamPositions = new Float32Array(steamCount * 3);
    for (let i = 0; i < steamCount; i++) {
      const [ax, az] = steamAnchors[i % steamAnchors.length];
      steamPositions[i * 3] = ax + ((i * 17) % 7 - 3) * 0.45;
      steamPositions[i * 3 + 1] = 0.2 + (i % 8) * 0.48;
      steamPositions[i * 3 + 2] = az + ((i * 23) % 7 - 3) * 0.45;
    }
    this.steamBasePos = new Float32Array(steamPositions);
    const steamGeo = new THREE.BufferGeometry();
    steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPositions, 3));
    const steamMat = new THREE.PointsMaterial({
      map: this.textures.dustSprite,
      color: 0x7dd3fc,
      size: 0.95,
      transparent: true,
      opacity: 0.065,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.steamPoints = new THREE.Points(steamGeo, steamMat);
    this.scene.add(this.steamPoints);

    // 3. Titanium Bulkheads & Interior Partitions (with Emissive Channels & Bump/Roughness PBR)
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallAlbedo,
      bumpMap: this.textures.wallBump,
      bumpScale: 0.056,
      roughnessMap: this.textures.wallRoughness,
      emissiveMap: this.textures.wallEmissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.26,
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.24,
      envMapIntensity: 0.36,
    });
    const skirtMat = new THREE.MeshStandardMaterial({
      color: 0x0b1220,
      roughness: 0.72,
      metalness: 0.4,
    });

    for (const box of this.sim.boxes) {
      if (box.kind !== 'wall' && box.kind !== 'divider') continue;
      const w = box.maxX - box.minX;
      const d = box.maxZ - box.minZ;
      const geo = new THREE.BoxGeometry(w, box.height, d);
      const uvAttr = geo.attributes.uv;
      const normAttr = geo.attributes.normal;
      for (let i = 0; i < uvAttr.count; i++) {
        const nx = Math.abs(normAttr.getX(i));
        const nz = Math.abs(normAttr.getZ(i));
        const span = nx > 0.5 ? d : nz > 0.5 ? w : Math.max(w, d);
        uvAttr.setX(i, uvAttr.getX(i) * Math.max(1, span / 9.0));
      }
      uvAttr.needsUpdate = true;
      const mesh = new THREE.Mesh(geo, wallMat);
      mesh.position.set((box.minX + box.maxX) * 0.5, box.height * 0.5, (box.minZ + box.maxZ) * 0.5);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      freezeStaticHierarchy(mesh);
      this.scene.add(mesh);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.18, d + 0.08), skirtMat);
      trim.position.set(mesh.position.x, 0.09, mesh.position.z);
      freezeStaticHierarchy(trim);
      this.scene.add(trim);
    }

    // 3b. Outer Hull Starfield Space Viewports (360m x 280m perimeter)
    const windowPlacements: { x: number; z: number; rotY: number }[] = [
      { x: -120, z: -139.25, rotY: 0 },
      { x: -24, z: -139.25, rotY: 0 },
      { x: 48, z: -139.25, rotY: 0 },
      { x: 128, z: -139.25, rotY: 0 },
      { x: -179.25, z: -85, rotY: Math.PI / 2 },
      { x: -179.25, z: 0, rotY: Math.PI / 2 },
      { x: -179.25, z: 78, rotY: Math.PI / 2 },
      { x: 179.25, z: -76, rotY: -Math.PI / 2 },
      { x: 179.25, z: 12, rotY: -Math.PI / 2 },
      { x: 179.25, z: 74, rotY: -Math.PI / 2 },
      { x: -116, z: 139.25, rotY: Math.PI },
      { x: -18, z: 139.25, rotY: Math.PI },
      { x: 44, z: 139.25, rotY: Math.PI },
      { x: 96, z: 139.25, rotY: Math.PI },
    ];
    for (const wp of windowPlacements) {
      const win = buildStarfieldWindowModel(this.textures.starfieldAlbedo);
      win.position.set(wp.x, 3.1, wp.z);
      win.rotation.y = wp.rotY;
      freezeStaticHierarchy(win);
      this.scene.add(win);
    }

    // 3c. Locked Starship Sector Blast Doors
    for (const door of this.sim.doors) {
      const rig = buildBulkheadDoorModel(door, this.textures.hazardAlbedo, this.textures.metalAlbedo);
      this.scene.add(rig.group);
      this.doorRigs.set(door.id, rig);
    }

    // 3d. Climbable Scaffolding Fuse Towers
    for (const climbRig of this.sim.climbRigs) {
      const visual = buildClimbScaffoldingModel(
        climbRig,
        this.textures.hazardAlbedo,
        this.textures.metalAlbedo,
        this.textures.contactShadow,
      );
      this.scene.add(visual.group);
      this.climbVisuals.set(climbRig.id, visual);
    }

    // 3e. Hiding Lockers & Cryo-Pods
    for (const spot of this.sim.hidingSpots) {
      const rig = buildHidingSpotModel(
        spot,
        this.textures.metalAlbedo,
        this.textures.hazardAlbedo,
        this.textures.contactShadow,
      );
      freezeStaticHierarchy(rig.group);
      this.scene.add(rig.group);
      this.hidingRigs.set(spot.id, rig);
    }

    // 3f. Dense Starship Equipment, Consoles, Server Racks, Grates, Switch Banks & Dangling Wires
    for (const prop of this.sim.props) {
      const mesh = buildStoryPropModel(
        prop,
        this.textures.metalAlbedo,
        this.textures.hazardAlbedo,
        this.textures.muralAlbedo,
        this.textures.brassAlbedo,
        this.textures.contactShadow,
        this.textures.monitorScreenAlbedo,
      );
      mesh.traverse((obj) => {
        if (obj.userData.swayPhase !== undefined) {
          this.swayingWireGroups.push(obj as THREE.Group);
        }
        if (obj.userData.spinAxis === 'z') {
          this.spinningTurbineHubs.push(obj);
        }
        if ((obj as THREE.Mesh).isMesh && obj.userData.isSparkTip) {
          this.wireSparkTips.push(obj as THREE.Mesh);
        }
        if ((obj as THREE.Mesh).isMesh && obj.userData.blinkPhase !== undefined) {
          this.blinkingLedNodes.push({
            mat: (obj as THREE.Mesh).material as THREE.MeshStandardMaterial,
            phase: obj.userData.blinkPhase as number,
            baseHex: obj.userData.blinkBaseHex as number,
          });
        }
      });
      this.scene.add(mesh);
    }

    // 3f-2. Starship Wall Bulkhead Ribs, Ceiling Cable Trays, Pipe Runs & Overhead Torn Junction Wire Bundles
    const archEffects = buildSpaceshipArchitectureShell(
      this.scene,
      this.sim.boxes,
      this.textures.metalAlbedo,
      this.textures.hazardAlbedo,
      this.textures.metalBump,
      this.textures.metalRoughness,
    );
    this.swayingWireGroups.push(...archEffects.swayingGroups);
    this.wireSparkTips.push(...archEffects.wireSparkTips);

    // 3f-3. Interactive Ship Wall Switches ([E] to toggle levers & spark)
    for (const sw of this.sim.switches) {
      const rig = buildInteractiveSwitchPanelModel(
        sw,
        this.textures.metalAlbedo,
        this.textures.hazardAlbedo,
      );
      this.scene.add(rig.group);
      this.switchRigs.set(sw.id, rig);
      this.swayingWireGroups.push(rig.wiresBundle);
    }

    // 3g. Story Tape Recorders
    for (const log of this.sim.storyLogs) {
      const rig = buildStoryLogModel(log, this.textures.metalAlbedo, this.textures.contactShadow);
      this.scene.add(rig.group);
      this.storyLogRigs.set(log.id, rig);
    }

    // 4. Cylindrical O2 Tanks, Power Reactor Cores & Bridge Pillars
    const tankBodyMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.74,
      metalness: 0.26,
    });
    const tankBandMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.56,
      metalness: 0.52,
    });
    const o2GlowMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const powerGlowMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const defaultGlowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.2,
      roughness: 0.2,
    });

    for (const cyl of this.sim.cylinders) {
      const colGroup = new THREE.Group();
      colGroup.position.set(cyl.x, 0, cyl.z);

      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(cyl.radius, cyl.radius, cyl.height, 24),
        tankBodyMat,
      );
      shaft.position.y = cyl.height * 0.5;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      colGroup.add(shaft);

      for (const ry of [0.24, 2.4, cyl.height - 0.24]) {
        const collar = new THREE.Mesh(
          new THREE.CylinderGeometry(cyl.radius + 0.08, cyl.radius + 0.08, 0.24, 24),
          tankBandMat,
        );
        collar.position.y = ry;
        colGroup.add(collar);
      }

      const glowMat = cyl.id.includes('o2')
        ? o2GlowMat
        : cyl.id.includes('power')
          ? powerGlowMat
          : defaultGlowMat;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(cyl.radius + 0.04, 0.03, 8, 28),
        glowMat,
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 2.65;
      colGroup.add(ring);

      const shadowDisc = new THREE.Mesh(
        new THREE.PlaneGeometry(cyl.radius * 2.7, cyl.radius * 2.7),
        new THREE.MeshBasicMaterial({
          map: this.textures.contactShadow,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        }),
      );
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = 0.015;
      colGroup.add(shadowDisc);

      freezeStaticHierarchy(colGroup);
      this.scene.add(colGroup);
    }

    // 5. Cabinets + Drawers + Drawer Loot & Open-World Armory Gun Pedestal Pickups
    for (const cab of this.sim.cabinets) {
      const rig = buildCabinetWithDrawers(
        cab,
        this.sim.drawers,
        this.sim.loot,
        this.textures.metalAlbedo,
        this.textures.contactShadow,
        this.textures.metalBump,
        this.textures.metalRoughness,
      );
      this.scene.add(rig.group);
      this.cabinetRigs.push(rig);
      rig.drawerGroups.forEach((v, k) => this.drawerGroups.set(k, v));
      rig.lootMeshes.forEach((v, k) => this.lootMeshes.set(k, v));
    }

    for (const item of this.sim.loot) {
      if (item.drawerId) continue;
      const openWrap = new THREE.Group();
      openWrap.position.set(item.x, item.y, item.z);

      const model = buildWeaponPickupModel(item.type);
      model.position.set(0, 0.35, 0);
      model.scale.multiplyScalar(1.35);
      openWrap.add(model);

      const accentColor =
        item.type === 'shotgun'
          ? 0xf97316
          : item.type === 'carbine'
            ? 0xa855f7
            : item.type === 'railgun'
              ? 0x10b981
              : item.type === 'medkit'
                ? 0xef4444
                : 0x38bdf8;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.035, 8, 24),
        new THREE.MeshBasicMaterial({ color: accentColor }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, -item.y + 0.08, 0);
      openWrap.add(ring);

      this.scene.add(openWrap);
      this.lootMeshes.set(item.id, openWrap);
    }

    // 6. 6 Starship Task Consoles
    for (const task of this.sim.tasks) {
      const rig = buildTaskConsoleModel(
        task,
        this.textures.metalAlbedo,
        this.textures.contactShadow,
        this.textures.monitorScreenAlbedo,
      );
      this.scene.add(rig.group);
      this.taskRigs.set(task.id, rig);
    }

    // 7. Power Room Flashlight Charging Dock & Escape Guide Officer + Waypoint Beacon
    this.chargerRig = buildChargerStationModel(
      this.sim.charger,
      this.textures.metalAlbedo,
      this.textures.contactShadow,
    );
    this.scene.add(this.chargerRig.group);

    this.guideRig = buildGuideNpcModel(this.textures.contactShadow);
    this.guideRig.group.position.set(this.sim.guide.x, 0, this.sim.guide.z);
    this.guideRig.group.rotation.y = this.sim.guide.rotationY;
    this.scene.add(this.guideRig.group);

    this.waypointRig = buildWaypointBeaconModel();
    this.waypointRig.group.position.set(this.sim.guide.waypointX, 0, this.sim.guide.waypointZ);
    this.scene.add(this.waypointRig.group);

    // 7b. Movable Poppy Playtime Toy/Cargo Physics Props & Weight Pressure Plates
    for (const mp of this.sim.movableProps) {
      const mesh = buildMovablePropModel(
        mp,
        this.textures.metalAlbedo,
        this.textures.hazardAlbedo,
        this.textures.toyPropAlbedo,
        this.textures.contactShadow,
      );
      this.scene.add(mesh);
      this.movablePropMeshes.set(mp.id, mesh);
    }

    for (const plate of this.sim.pressurePlates) {
      const rig = buildPressurePlateModel(plate, this.textures.hazardAlbedo);
      this.scene.add(rig.group);
      this.pressurePlateRigs.set(plate.id, rig);
    }

    // 8. 10 SUPER-BIG Towering Key-Face Sentinels (scale 2.35x - 2.65x = ~5m tall!)
    for (const chaser of this.sim.chasers) {
      const rig = buildChaserModel(
        chaser.archetype,
        this.textures.contactShadow,
        this.textures.brassAlbedo,
        this.textures.brassBump,
        this.textures.brassRoughness,
        this.textures.eyeGlowSprite,
        false,
      );
      rig.group.position.set(chaser.x, 0, chaser.z);
      rig.group.rotation.y = chaser.yaw;
      rig.group.scale.setScalar(chaser.scale);
      this.scene.add(rig.group);
      const baseBrassHex =
        chaser.archetype === 'stalker' ? 0xd9b058 : chaser.archetype === 'charger' ? 0xcc9644 : 0xc2a462;
      const trimBrassHex =
        chaser.archetype === 'stalker' ? 0x9b742c : chaser.archetype === 'charger' ? 0x8a5d22 : 0x86703d;
      const baseEmissiveHex =
        chaser.archetype === 'stalker' ? 0xf59e0b : chaser.archetype === 'charger' ? 0xef4444 : 0xeab308;
      this.chaserBaseEmissiveById.set(chaser.id, baseEmissiveHex);
      this.chaserRigs.set(chaser.id, {
        ...rig,
        baseBrassHex,
        trimBrassHex,
        baseEmissiveHex,
        lastMode: null,
      });
    }

    // Fixed 4-light pool for nearest Giant Key-Faces (avoids 22+ shader point-lights & zero runtime shader recompiles)
    for (let li = 0; li < 4; li++) {
      const pl = new THREE.PointLight(0xf59e0b, 0, 14, 1.8);
      this.scene.add(pl);
      this.chaserLightPool.push(pl);
    }

    this.jumpscareSpot = new THREE.PointLight(0xff1e1e, 0, 14, 1.5);
    this.scene.add(this.jumpscareSpot);

    // 9. Escape Pod Airlock (6 Task Status Beacons)
    this.exitDoorRig = buildExitDoorModel(this.sim.exitDoor.x, this.sim.exitDoor.z, this.sim.exitDoor.width);
    this.scene.add(this.exitDoorRig.group);

    // 10. Isolated 3D Deep Space Stage at y = 140 (shared by Opening Intro Arrival & Ending Escape Cutscene)
    this.cutsceneGroup = new THREE.Group();
    this.cutsceneGroup.position.set(0, CUTSCENE_STAGE_Y, 0);
    this.cutsceneGroup.visible = false;

    const starCount = 220;
    const starMesh = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc }),
      starCount,
    );
    for (let i = 0; i < starCount; i++) {
      const theta = ((i * 137.5) % 360) * (Math.PI / 180);
      const phi = ((i * 53.1) % 160) * (Math.PI / 180) - Math.PI * 0.4;
      const radius = 58 + (i % 7) * 7;
      _vec3.set(
        Math.cos(theta) * Math.cos(phi) * radius,
        Math.sin(phi) * radius * 0.75 + 14,
        Math.sin(theta) * Math.cos(phi) * radius - 18,
      );
      _scale.setScalar(0.55 + (i % 5) * 0.25);
      _mat4.compose(_vec3, _quat, _scale);
      starMesh.setMatrixAt(i, _mat4);
    }
    starMesh.instanceMatrix.needsUpdate = true;
    this.cutsceneGroup.add(starMesh);

    this.earthLandingRig = buildEarthAndLandingPad(this.textures.earthAlbedo);
    this.cutsceneGroup.add(this.earthLandingRig.group);

    this.spaceshipRig = buildSpaceshipModel();
    this.cutsceneGroup.add(this.spaceshipRig.group);

    this.cutsceneSunLight = new THREE.DirectionalLight(0xfff4d6, 2.4);
    this.cutsceneSunLight.position.set(28, 42, 32);
    this.cutsceneSunLight.target.position.set(0, 0, 0);
    this.cutsceneGroup.add(this.cutsceneSunLight);
    this.cutsceneGroup.add(this.cutsceneSunLight.target);

    this.scene.add(this.cutsceneGroup);

    // 11. Create 4 Local Player Camera + Viewmodel + Avatar Rigs & Bot Avatars (slots 4..9 up to 10P)
    const initAspect = width / height;
    for (let i = 0; i < MAX_PLAYERS; i++) {
      this.playerRigs.push(this.createPlayerRig(i, initAspect));
    }

    for (let bi = MAX_PLAYERS; bi < PLAYER_SPAWNS.length; bi++) {
      const spawn = PLAYER_SPAWNS[bi];
      const group = new THREE.Group();
      const crewGroup = buildPlayerAvatarModel(spawn.color, this.textures.contactShadow);
      group.add(crewGroup);
      const keyRig = buildChaserModel('charger', this.textures.contactShadow);
      const keyGroup = keyRig.group;
      keyGroup.scale.setScalar(2.35);
      keyGroup.visible = false;
      group.add(keyGroup);
      group.position.set(spawn.x, 0, spawn.z);
      group.visible = false;
      this.scene.add(group);
      this.botAvatars.set(bi, { group, crewGroup, keyGroup });
    }

    // 12. Zero-GC Pooled Particle Ring Buffer
    const pGeo = new THREE.OctahedronGeometry(0.055, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_COUNT);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.4,
        color: 0x38bdf8,
      });
      _mat4.makeTranslation(0, -50, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, new THREE.Color(0x38bdf8));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);
  }

  private spawnBurst(x: number, y: number, z: number, color: number, count: number): void {
    _burstColor.setHex(color);
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_COUNT;
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.4 + Math.random() * 3.4;
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = Math.cos(angle) * speed;
      slot.vy = 1.2 + Math.random() * 2.8;
      slot.vz = Math.sin(angle) * speed;
      slot.life = 0;
      slot.maxLife = 0.28 + Math.random() * 0.25;
      slot.color = color;
      this.particleMesh.setColorAt(this.particleCursor === 0 ? PARTICLE_COUNT - 1 : this.particleCursor - 1, _burstColor);
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private handleSimEvents(events: SimEvent[]): void {
    this.audio.playEvents(events);
    this.prefetchDialogQueue();
    for (const ev of events) {
      if (ev.type === 'pickup_gun' || ev.type === 'pickup_ammo' || ev.type === 'door_unlock') {
        this.spawnBurst(ev.x ?? 0, ev.y ?? 1, ev.z ?? 0, 0x38bdf8, 14);
      } else if (ev.type === 'pickup_fuse') {
        this.spawnBurst(ev.x ?? 0, ev.y ?? 3.5, ev.z ?? 0, 0xf59e0b, 18);
      } else if (ev.type === 'pickup_battery' || ev.type === 'battery_reload' || ev.type === 'charge_flashlight') {
        this.spawnBurst(ev.x ?? 0, ev.y ?? 1, ev.z ?? 0, 0x10b981, 14);
      } else if (ev.type === 'pickup_medkit' || ev.type === 'use_medkit') {
        this.spawnBurst(ev.x ?? 0, ev.y ?? 1, ev.z ?? 0, 0x34d399, 12);
        this.spawnBurst(ev.x ?? 0, ev.y ?? 1.1, ev.z ?? 0, 0xef4444, 8);
      } else if (ev.type === 'task_complete' || ev.type === 'exit_unlocked') {
        this.spawnBurst(ev.x ?? 0, ev.y ?? 1.4, ev.z ?? 0, 0x06b6d4, 18);
      } else if (ev.type === 'chaser_hit') {
        this.spawnBurst(ev.x ?? 0, ev.y ?? 2.0, ev.z ?? 0, 0xf97316, 14);
      } else if (ev.type === 'chaser_ko') {
        this.spawnBurst(ev.x ?? 0, ev.y ?? 2.0, ev.z ?? 0, 0xef4444, 24);
      } else if (ev.type === 'prop_grab' || ev.type === 'prop_throw' || ev.type === 'hand_reach') {
        this.spawnBurst(ev.x ?? 0, ev.y ?? 1.0, ev.z ?? 0, 0x3b82f6, 10);
      } else if (ev.type === 'plate_activate') {
        this.spawnBurst(ev.x ?? 0, ev.y ?? 0.5, ev.z ?? 0, 0x10b981, 20);
      } else if (ev.type === 'switch_flip') {
        this.spawnBurst(ev.x ?? 0, ev.y ?? 1.45, ev.z ?? 0, ev.amount ? 0x10b981 : 0xf59e0b, 14);
      } else if (ev.type === 'guide_talk') {
        this.spawnBurst(ev.x ?? 0, ev.y ?? 1.8, ev.z ?? 0, 0xfacc15, 14);
      } else if (ev.type === 'intro_finish') {
        document.body.dataset.state = 'playing';
        this.onPhaseChange('playing');
        this.emitHud(true);
      } else if (ev.type === 'chapter_complete') {
        this.audio.setChaseAudioActive(false);
        this.keys.clear();
        this.isDraggingLook = false;
        if (document.pointerLockElement === this.renderer.domElement) {
          document.exitPointerLock?.();
        }
        document.body.dataset.state = 'chapter_clear';
        this.onPhaseChange('chapter_clear');
        this.emitHud(true);
      } else if (ev.type === 'cutscene_launch') {
        this.audio.setChaseAudioActive(false);
        if (document.pointerLockElement === this.renderer.domElement) {
          document.exitPointerLock?.();
        }
        document.body.dataset.state = 'cutscene';
        this.onPhaseChange('cutscene');
        this.emitHud(true);
      } else if (ev.type === 'defeat' || (ev.type === 'victory' && this.sim.phase === 'gameover')) {
        this.audio.setChaseAudioActive(false);
        if (document.pointerLockElement === this.renderer.domElement) {
          document.exitPointerLock?.();
        }
        document.body.dataset.state = 'gameover';
        this.onPhaseChange('gameover');
        this.emitHud(true);
      }
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.onCanvasMouseDown);
    canvas.addEventListener('contextmenu', this.onCanvasContextMenu);
    canvas.addEventListener('wheel', this.onCanvasWheel, { passive: true });
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.onCanvasMouseDown);
    canvas.removeEventListener('contextmenu', this.onCanvasContextMenu);
    canvas.removeEventListener('wheel', this.onCanvasWheel);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
  }

  private onCanvasWheel = (e: WheelEvent): void => {
    if (this.sim.phase !== 'playing' || this.sim.activeTaskId) return;
    if (this.settings.platformMode !== 'vr' && !this.vrFreeHandMode) return;
    const dz = Math.max(-0.14, Math.min(0.14, -e.deltaY * 0.0011));
    const hand = this.vrHandState.activeHand;
    if (hand === 'left' || hand === 'both') this.vrLeftHandDeltaZ += dz;
    if (hand === 'right' || hand === 'both') this.vrRightHandDeltaZ += dz;
  };

  private onCanvasContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onResize = (): void => {
    if (this.disposed) return;
    this.applyGraphicsSettings();
    this.renderFrame();
  };

  private clearHandDeltas(): void {
    this.vrHandDeltaX = 0;
    this.vrHandDeltaY = 0;
    this.vrLeftHandDeltaX = 0;
    this.vrLeftHandDeltaY = 0;
    this.vrLeftHandDeltaZ = 0;
    this.vrRightHandDeltaX = 0;
    this.vrRightHandDeltaY = 0;
    this.vrRightHandDeltaZ = 0;
  }

  private onBlur = (): void => {
    this.keys.clear();
    this.isDraggingLook = false;
    this.isRightDraggingHands = false;
    this.clearHandDeltas();
    this.hasLastPointer = false;
    this.touchForward = 0;
    this.touchStrafe = 0;
    this.touchSprintHeld = false;
    this.touchSneakHeld = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.isDraggingLook = false;
      this.isRightDraggingHands = false;
      this.clearHandDeltas();
      this.hasLastPointer = false;
      this.touchForward = 0;
      this.touchStrafe = 0;
      this.touchSprintHeld = false;
      this.touchSneakHeld = false;
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.unlockAudioAndSpeakPending();
    const code = e.code;

    if (this.sim.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startGame(this.selectedPlayerCount, this.selectedChapter);
      }
      return;
    }

    if (this.sim.phase === 'intro_cutscene') {
      if (code === 'Escape' || code === 'Space' || code === 'Enter') {
        e.preventDefault();
        this.skipIntro();
      }
      return;
    }

    if (this.sim.phase === 'chapter_clear') {
      if (code === 'Space' || code === 'Enter') {
        e.preventDefault();
        this.advanceChapter();
      }
      return;
    }

    if (this.sim.phase === 'playing' && this.sim.activeTaskId) {
      return;
    }

    if (this.sim.phase === 'playing' && (code === 'Escape' || code === 'KeyP')) {
      e.preventDefault();
      this.setPhase('paused');
      return;
    }
    if (this.sim.phase === 'paused' && (code === 'Escape' || code === 'KeyP')) {
      e.preventDefault();
      this.setPhase('playing');
      return;
    }

    if (this.sim.phase !== 'playing') return;

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash'].includes(code)) {
      e.preventDefault();
    }

    if (!e.repeat) {
      const isSingle = this.sim.localSplitCount === 1;

      if (isSingle) {
        if (code === 'KeyE') this.pendingInteract[0] = true;
        if (code === 'KeyG') this.pendingGrab[0] = true;
        if (code === 'KeyU') this.pendingLeftGrab[0] = true;
        if (code === 'KeyH') this.hailGuide();
        if (code === 'KeyN') this.advanceDialog();
        if (code === 'KeyF' || code === 'KeyY') this.pendingToggleFlashlight[0] = true;
        if (code === 'KeyZ') this.toggleVrFreeHandMode();
        if (code === 'KeyX') this.cycleVrActiveHand();
        if (code === 'KeyR') this.pendingReloadBattery[0] = true;
        if (code === 'KeyT') this.pendingUseMedkit[0] = true;
        if (code === 'KeyC') this.pendingSneakToggle[0] = true;
        if (code === 'KeyL') this.pendingToggleLights = true;
        if (code === 'KeyQ') {
          const p0 = this.sim.players[0];
          const slots: (1 | 2 | 3 | 4 | 5)[] = [1];
          for (const wk of p0.weaponsUnlocked) {
            slots.push(WEAPON_DEFS[wk].slot);
          }
          const idx = slots.indexOf(p0.activeSlot);
          this.pendingEquipSlot[0] = slots[(idx + 1) % slots.length];
        }
        if (code === 'Digit1') this.pendingEquipSlot[0] = 1;
        if (code === 'Digit2') this.pendingEquipSlot[0] = 2;
        if (code === 'Digit3') this.pendingEquipSlot[0] = 3;
        if (code === 'Digit4') this.pendingEquipSlot[0] = 4;
        if (code === 'Digit5') this.pendingEquipSlot[0] = 5;
        if (code === 'Space') {
          const p0 = this.sim.players[0];
          if (p0.isKeyHunter || (p0.hasGun && p0.activeSlot >= 2)) {
            this.pendingShoot[0] = true;
          } else if (p0.grabbedPropId || p0.hoverTarget?.kind === 'prop') {
            this.pendingGrab[0] = true;
          } else {
            this.pendingInteract[0] = true;
          }
        }
      } else {
        if (code === 'KeyE') this.pendingInteract[0] = true;
        if (code === 'KeyF') this.pendingShoot[0] = true;
        if (code === 'KeyG') this.pendingGrab[0] = true;
        if (code === 'KeyC') this.pendingToggleFlashlight[0] = true;
        if (code === 'KeyT') this.pendingUseMedkit[0] = true;
        if (code === 'KeyZ') this.pendingSneakToggle[0] = true;
        if (code === 'Digit1') this.pendingEquipSlot[0] = 1;
        if (code === 'Digit2') this.pendingEquipSlot[0] = 2;
        if (code === 'Digit3') this.pendingEquipSlot[0] = 3;
        if (code === 'Digit4') this.pendingEquipSlot[0] = 4;
        if (code === 'Digit5') this.pendingEquipSlot[0] = 5;

        if (code === 'KeyH') this.pendingInteract[1] = true;
        if (code === 'KeyY') this.pendingShoot[1] = true;
        if (code === 'KeyN') this.pendingToggleFlashlight[1] = true;

        if (code === 'Slash') this.pendingInteract[2] = true;
        if (code === 'Quote') this.pendingShoot[2] = true;
        if (code === 'ShiftRight') this.pendingToggleFlashlight[2] = true;

        if (code === 'Numpad0') this.pendingInteract[3] = true;
        if (code === 'NumpadAdd') this.pendingShoot[3] = true;
        if (code === 'Numpad1') this.pendingToggleFlashlight[3] = true;

        if (code === 'KeyB' || code === 'Space') this.pendingToggleLights = true;
      }
    }

    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onCanvasMouseDown = (e: MouseEvent): void => {
    if (this.sim.phase !== 'playing' || this.sim.activeTaskId) return;
    this.audio.unlock();

    if (e.button === 2) {
      e.preventDefault();
      if (this.settings.platformMode === 'vr' || this.vrFreeHandMode) {
        this.isRightDraggingHands = true;
        this.rightMouseDownTime = performance.now();
        this.rightMouseMoved = false;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.hasLastPointer = true;
      } else {
        this.pendingRedHand[0] = true;
      }
      return;
    }

    if (e.button === 0) {
      this.isDraggingLook = true;
      this.pointerMovedDuringDrag = false;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.hasLastPointer = true;

      if (
        !this.isSoftwareGl &&
        this.settings.platformMode !== 'mobile' &&
        !this.settings.touchControls &&
        document.pointerLockElement !== this.renderer.domElement
      ) {
        this.renderer.domElement.requestPointerLock?.();
      }

      if (document.pointerLockElement === this.renderer.domElement) {
        const p = this.sim.players[0];
        if (p.isKeyHunter || (p.hasGun && p.activeSlot >= 2)) {
          this.pendingShoot[0] = true;
        } else if (this.vrHandState.activeHand === 'left') {
          this.pendingLeftGrab[0] = true;
        } else if (p.hoverTarget && p.hoverTarget.kind !== 'prop' && !p.grabbedPropId && !this.vrFreeHandMode && this.settings.platformMode !== 'vr') {
          this.pendingInteract[0] = true;
        } else {
          this.pendingGrab[0] = true;
        }
      }
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.sim.phase !== 'playing' || this.sim.activeTaskId) return;
    const sensitivity = 0.0026 * this.settings.lookSensitivity;
    const isLocked = document.pointerLockElement === this.renderer.domElement;

    const routeMouseHandDelta = (dx: number, dy: number, altLeftOnly: boolean) => {
      const mx = dx * 0.0024;
      const my = -dy * 0.0024;
      if (altLeftOnly || this.vrHandState.activeHand === 'left') {
        this.vrLeftHandDeltaX += mx;
        this.vrLeftHandDeltaY += my;
      } else if (this.vrHandState.activeHand === 'right') {
        this.vrRightHandDeltaX += mx;
        this.vrRightHandDeltaY += my;
      } else {
        this.vrLeftHandDeltaX += mx;
        this.vrLeftHandDeltaY += my;
        this.vrRightHandDeltaX += mx;
        this.vrRightHandDeltaY += my;
      }
      this.vrHandDeltaX += mx;
      this.vrHandDeltaY += my;
    };

    if (this.isRightDraggingHands) {
      if (!isLocked && !this.hasLastPointer) {
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.hasLastPointer = true;
        return;
      }
      const dx = isLocked ? e.movementX : Math.max(-90, Math.min(90, e.clientX - this.lastPointerX));
      const dy = isLocked ? e.movementY : Math.max(-90, Math.min(90, e.clientY - this.lastPointerY));
      if (Math.abs(dx) + Math.abs(dy) > 3) this.rightMouseMoved = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.hasLastPointer = true;
      routeMouseHandDelta(dx, dy, e.altKey);
      return;
    }

    if (this.vrFreeHandMode) {
      if (!isLocked && !this.hasLastPointer) {
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.hasLastPointer = true;
        return;
      }
      const dx = isLocked ? e.movementX : Math.max(-90, Math.min(90, e.clientX - this.lastPointerX));
      const dy = isLocked ? e.movementY : Math.max(-90, Math.min(90, e.clientY - this.lastPointerY));
      if (Math.abs(dx) + Math.abs(dy) > 3 && this.isDraggingLook) this.pointerMovedDuringDrag = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.hasLastPointer = true;
      routeMouseHandDelta(dx, dy, e.altKey);
      // Gently pan head only near hand bounds so camera remains natural
      if (Math.abs(this.vrHandState.aimX) > 0.34) {
        this.accumTurnDelta -= dx * sensitivity * 0.45;
      }
      return;
    }

    if (isLocked) {
      this.accumTurnDelta -= e.movementX * sensitivity;
      this.accumPitchDelta -= e.movementY * sensitivity;
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      if (Math.abs(dx) + Math.abs(dy) > 3) this.pointerMovedDuringDrag = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.accumTurnDelta -= dx * sensitivity * 1.4;
      this.accumPitchDelta -= dy * sensitivity * 1.4;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 2) {
      if (this.isRightDraggingHands) {
        const elapsed = performance.now() - this.rightMouseDownTime;
        if (!this.rightMouseMoved && elapsed < 260) {
          this.pendingLeftGrab[0] = true;
        }
        this.isRightDraggingHands = false;
      }
      return;
    }
    if (e.button !== 0) return;
    if (
      this.sim.phase === 'playing' &&
      !this.sim.activeTaskId &&
      this.isDraggingLook &&
      !this.pointerMovedDuringDrag
    ) {
      if (document.pointerLockElement !== this.renderer.domElement) {
        const p = this.sim.players[0];
        if (p.isKeyHunter || (p.hasGun && p.activeSlot >= 2)) {
          this.pendingShoot[0] = true;
        } else if (this.vrHandState.activeHand === 'left') {
          this.pendingLeftGrab[0] = true;
        } else if (p.hoverTarget && p.hoverTarget.kind !== 'prop' && !p.grabbedPropId && !this.vrFreeHandMode && this.settings.platformMode !== 'vr') {
          this.pendingInteract[0] = true;
        } else {
          this.pendingGrab[0] = true;
        }
      }
    }
    this.isDraggingLook = false;
  };

  public setPlayerCount(count: PlayerCount): void {
    this.selectedPlayerCount = count;
    if (this.sim.phase === 'title') {
      this.sim.playerCount = count;
      this.emitHud(true);
    }
  }

  public setChapter(chapter: ChapterId): void {
    this.selectedChapter = chapter;
    if (this.sim.phase === 'title') {
      this.sim.chapter = chapter;
      this.emitHud(true);
    }
  }

  private spokenOpeningOnce = false;

  private unlockAudioAndSpeakPending(): void {
    this.audio.unlock();
    if (!this.spokenOpeningOnce && this.sim.activeDialog && (this.sim.phase === 'playing' || this.sim.phase === 'intro_cutscene')) {
      this.spokenOpeningOnce = true;
      this.audio.speakGuideLine(this.sim.activeDialog.text, this.sim.activeDialog.tone);
    }
  }

  public hailGuide(): void {
    this.audio.unlock();
    this.spokenOpeningOnce = true;
    const events = hailGuideVance(this.sim);
    if (events.length > 0) this.handleSimEvents(events);
    this.emitHud(true);
  }

  public advanceDialog(): void {
    this.audio.unlock();
    this.spokenOpeningOnce = true;
    const events = advanceActiveDialog(this.sim);
    if (events.length > 0) {
      this.handleSimEvents(events);
    } else {
      this.audio.stopVoice();
    }
    this.emitHud(true);
  }

  public setOptions(options: SimulationOptions): void {
    this.selectedOptions = { ...this.selectedOptions, ...options };
    if (this.sim.phase === 'title') {
      if (options.gameMode) this.sim.gameMode = options.gameMode;
      if (options.matchVariant) this.sim.matchVariant = options.matchVariant;
      if (options.difficulty) this.sim.difficulty = options.difficulty;
      this.emitHud(true);
    }
  }

  public startGame(playerCount?: PlayerCount, chapter?: ChapterId, options?: SimulationOptions): void {
    this.audio.unlock();
    this.spokenOpeningOnce = false;
    if (playerCount) this.selectedPlayerCount = playerCount;
    if (chapter) this.selectedChapter = chapter;
    if (options) this.selectedOptions = { ...this.selectedOptions, ...options };
    const startImmediate =
      this.selectedOptions.gameMode === 'online' ||
      this.selectedOptions.matchVariant === 'become_key';
    this.resetSimulation(
      startImmediate ? 'playing' : 'intro_cutscene',
      this.selectedPlayerCount,
      this.selectedChapter,
      this.selectedOptions,
    );
    this.prefetchDialogQueue();
    if (this.sim.activeDialog) {
      this.spokenOpeningOnce = true;
      this.audio.speakGuideLine(this.sim.activeDialog.text, this.sim.activeDialog.tone);
    }
  }

  public skipIntro(): void {
    this.audio.unlock();
    skipIntroCutscene(this.sim);
    this.spokenOpeningOnce = true;
    this.prefetchDialogQueue();
    if (this.sim.activeDialog) {
      this.audio.speakGuideLine(this.sim.activeDialog.text, this.sim.activeDialog.tone);
    }
    document.body.dataset.state = 'playing';
    this.syncThreeScene(0, 0.016);
    this.renderFrame();
    this.onPhaseChange('playing');
    this.emitHud(true);
  }

  public advanceChapter(): void {
    this.audio.unlock();
    advanceToNextChapter(this.sim);
    const events = hailGuideVance(this.sim);
    if (events.length > 0) this.handleSimEvents(events);
    this.prefetchDialogQueue();
    document.body.dataset.state = 'playing';
    this.onPhaseChange('playing');
    this.emitHud(true);
  }

  public restartGame(playerCount?: PlayerCount, chapter?: ChapterId, options?: SimulationOptions): void {
    this.audio.unlock();
    if (playerCount) this.selectedPlayerCount = playerCount;
    if (options) this.selectedOptions = { ...this.selectedOptions, ...options };
    const targetChapter = chapter ?? this.sim.chapter ?? this.selectedChapter;
    this.resetSimulation('playing', this.selectedPlayerCount, targetChapter, this.selectedOptions);
  }

  public returnToTitle(): void {
    this.resetSimulation('title', this.selectedPlayerCount, this.selectedChapter, this.selectedOptions);
  }

  public setPhase(phase: GamePhase): void {
    this.sim.phase = phase;
    document.body.dataset.state = phase;
    this.keys.clear();
    this.isDraggingLook = false;
    this.isRightDraggingHands = false;
    this.clearHandDeltas();
    if (phase !== 'playing') {
      this.audio.setChaseAudioActive(false);
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }
    this.onPhaseChange(phase);
    this.emitHud(true);
  }

  public completeTask(taskId: string): boolean {
    this.audio.unlock();
    const res = simCompleteShipTask(this.sim, taskId);
    if (res.events.length > 0) {
      this.handleSimEvents(res.events);
    }
    this.emitHud(true);
    return res.ok;
  }

  public closeTaskModal(): void {
    simCloseTaskModal(this.sim);
    this.emitHud(true);
  }

  public reloadBattery(playerIdx = 0): void {
    this.audio.unlock();
    if (playerIdx >= 0 && playerIdx < MAX_PLAYERS) {
      this.pendingReloadBattery[playerIdx] = true;
    }
  }

  public skipCutscene(): void {
    finishCutscene(this.sim);
    this.audio.setChaseAudioActive(false);
    document.body.dataset.state = 'gameover';
    this.onPhaseChange('gameover');
    this.emitHud(true);
  }

  public toggleLights(): void {
    this.audio.unlock();
    this.pendingToggleLights = true;
  }

  public toggleFlashlight(playerIdx = 0): void {
    this.audio.unlock();
    if (playerIdx >= 0 && playerIdx < MAX_PLAYERS) {
      this.pendingToggleFlashlight[playerIdx] = true;
    }
  }

  public selectSlot(slot: 1 | 2 | 3 | 4 | 5, playerIdx = 0): void {
    this.audio.unlock();
    if (playerIdx >= 0 && playerIdx < MAX_PLAYERS) {
      this.pendingEquipSlot[playerIdx] = slot;
    }
  }

  public triggerInteract(playerIdx = 0): void {
    this.audio.unlock();
    if (playerIdx >= 0 && playerIdx < MAX_PLAYERS) {
      this.pendingInteract[playerIdx] = true;
    }
  }

  public toggleSneak(playerIdx = 0): void {
    this.audio.unlock();
    if (playerIdx >= 0 && playerIdx < MAX_PLAYERS) {
      this.pendingSneakToggle[playerIdx] = true;
    }
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public setVolumes(next: Partial<VolumeSettings>): void {
    this.audio.setVolumes(next);
  }

  public getVolumes(): VolumeSettings {
    return this.audio.getVolumes();
  }

  public triggerHandAction(playerIdx = 0, hand: 'left' | 'right' = 'right'): void {
    this.audio.unlock();
    if (playerIdx >= 0 && playerIdx < MAX_PLAYERS) {
      if (hand === 'left') this.pendingGrab[playerIdx] = true;
      else this.pendingRedHand[playerIdx] = true;
    }
  }

  public setTouchMove(forward: number, strafe: number, sprintHeld = false, sneakHeld = false): void {
    this.touchForward = Math.max(-1, Math.min(1, forward));
    this.touchStrafe = Math.max(-1, Math.min(1, strafe));
    this.touchSprintHeld = sprintHeld;
    this.touchSneakHeld = sneakHeld;
  }

  public addTouchLookDelta(turnDelta: number, pitchDelta: number): void {
    const sens = this.settings.lookSensitivity;
    this.accumTurnDelta += turnDelta * sens;
    this.accumPitchDelta += pitchDelta * sens;
  }

  public triggerPrimaryAction(playerIdx = 0): void {
    this.audio.unlock();
    const p = this.sim.players[playerIdx];
    if (!p) return;
    if (p.isKeyHunter || (p.hasGun && p.activeSlot >= 2)) {
      this.pendingShoot[playerIdx] = true;
    } else {
      this.pendingGrab[playerIdx] = true;
    }
  }

  public triggerReloadBattery(playerIdx = 0): void {
    this.audio.unlock();
    if (playerIdx >= 0 && playerIdx < MAX_PLAYERS) {
      this.pendingReloadBattery[playerIdx] = true;
    }
  }

  public triggerUseMedkit(playerIdx = 0): void {
    this.audio.unlock();
    if (playerIdx >= 0 && playerIdx < MAX_PLAYERS) {
      this.pendingUseMedkit[playerIdx] = true;
    }
  }

  public cycleWeaponSlot(playerIdx = 0, delta = 1): void {
    this.audio.unlock();
    const p = this.sim.players[playerIdx];
    if (!p) return;
    const slots: (1 | 2 | 3 | 4 | 5)[] = [1];
    for (const wk of p.weaponsUnlocked) slots.push(WEAPON_DEFS[wk].slot);
    const cur = slots.indexOf(p.activeSlot);
    this.pendingEquipSlot[playerIdx] = slots[(cur + delta + slots.length) % slots.length];
  }

  public setRemotePeers(peers: RemotePeerView[]): void {
    this.remotePeers = peers;
  }

  public getWorldSyncState(): WorldSyncPayload {
    return {
      chapter: this.sim.chapter,
      completedTaskIds: this.sim.tasks.filter((t) => t.completed).map((t) => t.id),
      unlockedDoorIds: this.sim.doors.filter((d) => !d.locked).map((d) => d.id),
      collectedFuseRigIds: this.sim.climbRigs.filter((r) => r.fuseCollected).map((r) => r.id),
      activatedPlateIds: this.sim.pressurePlates.filter((p) => p.activated).map((p) => p.id),
      propPositions: this.sim.movableProps.map((m) => ({ id: m.id, x: m.x, y: m.y, z: m.z })),
    };
  }

  public applyWorldSyncState(patch: Partial<WorldSyncPayload>): void {
    if (patch.completedTaskIds) {
      for (const id of patch.completedTaskIds) {
        const task = this.sim.tasks.find((t) => t.id === id);
        if (task) task.completed = true;
      }
      this.sim.tasksCompleted = this.sim.tasks.filter((t) => t.completed).length;
    }
    if (patch.unlockedDoorIds) {
      for (const id of patch.unlockedDoorIds) {
        const door = this.sim.doors.find((d) => d.id === id);
        if (door) {
          door.locked = false;
          door.fuseInserted = true;
        }
      }
    }
    if (patch.collectedFuseRigIds) {
      for (const id of patch.collectedFuseRigIds) {
        const rig = this.sim.climbRigs.find((r) => r.id === id);
        if (rig) rig.fuseCollected = true;
      }
    }
    if (patch.activatedPlateIds) {
      for (const id of patch.activatedPlateIds) {
        const plate = this.sim.pressurePlates.find((p) => p.id === id);
        if (plate) plate.activated = true;
      }
    }
    if (patch.propPositions) {
      for (const pp of patch.propPositions) {
        const mp = this.sim.movableProps.find((m) => m.id === pp.id);
        if (mp && mp.heldByPlayerId === null) {
          mp.x = pp.x;
          mp.y = pp.y;
          mp.z = pp.z;
        }
      }
    }
    this.emitHud(false);
  }

  private rebuildSimIndexes(): void {
    this.drawerById.clear();
    for (const d of this.sim.drawers) {
      this.drawerById.set(d.id, d);
    }
    this.doorLastLocked.clear();
    this.plateLastActivated.clear();
    this.switchLastOn.clear();
    this.logLastPlayed.clear();
    this.taskLastCompleted.clear();
    this.lastExitUnlocked = null;
    this.chaserRigs.forEach((rig) => {
      rig.lastMode = null;
    });
  }

  private syncPlayerRigLightActivity(): void {
    const split = this.sim.localSplitCount;
    for (let i = 0; i < MAX_PLAYERS; i++) {
      const rig = this.playerRigs[i];
      if (!rig) continue;
      const active = i < split;
      rig.flashlightSpot.visible = active;
      rig.viewModelFillLight.visible = active;
      rig.muzzleLight.visible = active;
    }
  }

  private resetSimulation(
    phase: GamePhase,
    playerCount: PlayerCount,
    chapter: ChapterId = 1,
    options: SimulationOptions = this.selectedOptions,
  ): void {
    this.audio.stopClips();
    this.sim = createInitialSimulation(phase, playerCount, chapter, options);
    this.rebuildSimIndexes();
    this.syncPlayerRigLightActivity();
    this.prevTaskModalOpen = false;
    this.keys.clear();
    for (let i = 0; i < MAX_PLAYERS; i++) {
      this.pendingInteract[i] = false;
      this.pendingShoot[i] = false;
      this.pendingGrab[i] = false;
      this.pendingLeftGrab[i] = false;
      this.pendingRedHand[i] = false;
      this.pendingReloadBattery[i] = false;
      this.pendingUseMedkit[i] = false;
      this.pendingToggleFlashlight[i] = false;
      this.pendingSneakToggle[i] = false;
      this.pendingEquipSlot[i] = null;
    }
    this.pendingToggleLights = false;
    this.pendingLightsOn = false;
    this.pendingLightsOff = false;
    this.accumTurnDelta = 0;
    this.accumPitchDelta = 0;

    this.lootMeshes.forEach((mesh) => {
      mesh.visible = true;
    });
    for (const chaser of this.sim.chasers) {
      const rig = this.chaserRigs.get(chaser.id);
      if (rig) {
        rig.group.visible = this.sim.matchVariant !== 'become_key';
        rig.group.rotation.set(0, chaser.yaw, 0);
        rig.group.scale.setScalar(chaser.scale);
      }
    }

    document.body.dataset.state = phase;
    this.syncThreeScene(0, 1.0);
    this.renderFrame();
    this.onPhaseChange(phase);
    this.emitHud(true);
  }

  private gatherPlayerInputs(frameDt: number): SimInput[] {
    const splitCount = this.sim.localSplitCount;
    const isSingle = splitCount === 1;
    const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
    const inputs: SimInput[] = [];

    for (let i = 0; i < splitCount; i++) {
      let forward = 0;
      let strafe = 0;
      let turnDelta = 0;
      let pitchDelta = 0;
      let sprintHeld = false;
      let sneakHeld = false;
      const sneakTogglePressed = this.pendingSneakToggle[i];
      let interactPressed = this.pendingInteract[i];
      let shootPressed = this.pendingShoot[i];
      const reloadBatteryPressed = this.pendingReloadBattery[i];
      const useMedkitPressed = this.pendingUseMedkit[i];
      let toggleFlashlightPressed = this.pendingToggleFlashlight[i];
      let equipSlot = this.pendingEquipSlot[i];

      if (i === 0) {
        if (isSingle) {
          forward =
            (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
            (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
          strafe = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
          sprintHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
          sneakHeld = this.keys.has('ControlLeft');
          turnDelta =
            ((this.keys.has('ArrowLeft') ? 1 : 0) - (this.keys.has('ArrowRight') ? 1 : 0)) *
              2.1 *
              this.settings.lookSensitivity *
              frameDt +
            this.accumTurnDelta;
          pitchDelta = this.accumPitchDelta;
        } else {
          forward = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
          strafe = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
          sprintHeld = this.keys.has('ShiftLeft');
          turnDelta =
            ((this.keys.has('KeyQ') ? 1 : 0) - (this.keys.has('KeyR') ? 1 : 0)) *
              2.1 *
              this.settings.lookSensitivity *
              frameDt +
            this.accumTurnDelta;
          pitchDelta = this.accumPitchDelta;
        }
        forward = Math.max(-1, Math.min(1, forward + this.touchForward));
        strafe = Math.max(-1, Math.min(1, strafe + this.touchStrafe));
        if (this.touchSprintHeld) sprintHeld = true;
        if (this.touchSneakHeld) sneakHeld = true;
      } else if (i === 1) {
        forward = (this.keys.has('KeyI') ? 1 : 0) - (this.keys.has('KeyK') ? 1 : 0);
        strafe = (this.keys.has('KeyL') ? 1 : 0) - (this.keys.has('KeyJ') ? 1 : 0);
        turnDelta = ((this.keys.has('KeyU') ? 1 : 0) - (this.keys.has('KeyO') ? 1 : 0)) * 2.1 * frameDt;
      } else if (i === 2) {
        forward = (this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('ArrowDown') ? 1 : 0);
        strafe = (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0);
        turnDelta =
          ((this.keys.has('Comma') ? 1 : 0) - (this.keys.has('Period') ? 1 : 0)) * 2.1 * frameDt;
      } else if (i === 3) {
        forward = (this.keys.has('Numpad8') ? 1 : 0) - (this.keys.has('Numpad5') ? 1 : 0);
        strafe = (this.keys.has('Numpad6') ? 1 : 0) - (this.keys.has('Numpad4') ? 1 : 0);
        turnDelta =
          ((this.keys.has('Numpad7') ? 1 : 0) - (this.keys.has('Numpad9') ? 1 : 0)) * 2.1 * frameDt;
      }

      let vrLeftGrip = 0;
      let vrRightGrip = 0;
      let vrSteeringHands = this.vrFreeHandMode || this.isRightDraggingHands;
      this.pendingLeftGrabRelease = false;
      this.pendingRightGrabRelease = false;

      // Dedicated Left-Hand keyboard steering in 1P (I/K up/down, J/O left/right)
      if (i === 0 && isSingle) {
        const keyLx = (this.keys.has('KeyO') ? 1 : 0) - (this.keys.has('KeyJ') ? 1 : 0);
        const keyLy = (this.keys.has('KeyI') ? 1 : 0) - (this.keys.has('KeyK') ? 1 : 0);
        if (keyLx !== 0 || keyLy !== 0) {
          this.vrLeftHandDeltaX += keyLx * frameDt * 1.15;
          this.vrLeftHandDeltaY += keyLy * frameDt * 1.15;
          vrSteeringHands = true;
        }
      }

      // 1) WebXR Active Session Controllers + XRHand Finger Tracking
      if (i === 0 && this.renderer.xr.isPresenting) {
        const xrSession = this.renderer.xr.getSession();
        const xrFrame = this.renderer.xr.getFrame?.() ?? null;
        const xrRefSpace = this.renderer.xr.getReferenceSpace?.() ?? null;
        let leftXr: VrControllerSnapshot | null = null;
        let rightXr: VrControllerSnapshot | null = null;
        this.vrHandState.leftTrackedPos = null;
        this.vrHandState.leftTrackedQuat = null;
        this.vrHandState.rightTrackedPos = null;
        this.vrHandState.rightTrackedQuat = null;

        if (xrSession) {
          for (const source of xrSession.inputSources) {
            let pinchStrength = 0;
            if (source.hand && xrFrame && xrRefSpace && typeof xrFrame.getJointPose === 'function') {
              const wristJoint = source.hand.get('wrist');
              const thumbJoint = source.hand.get('thumb-tip');
              const indexJoint = source.hand.get('index-finger-tip');
              const wristPose = wristJoint ? xrFrame.getJointPose(wristJoint, xrRefSpace) : null;
              const thumbPose = thumbJoint ? xrFrame.getJointPose(thumbJoint, xrRefSpace) : null;
              const indexPose = indexJoint ? xrFrame.getJointPose(indexJoint, xrRefSpace) : null;
              pinchStrength = computeXrHandPinch(
                thumbPose ? thumbPose.transform.position : null,
                indexPose ? indexPose.transform.position : null,
              );
              if (wristPose) {
                const pos = {
                  x: wristPose.transform.position.x,
                  y: wristPose.transform.position.y,
                  z: wristPose.transform.position.z,
                };
                const quat = {
                  x: wristPose.transform.orientation.x,
                  y: wristPose.transform.orientation.y,
                  z: wristPose.transform.orientation.z,
                  w: wristPose.transform.orientation.w,
                };
                if (source.handedness === 'left') {
                  this.vrHandState.leftTrackedPos = pos;
                  this.vrHandState.leftTrackedQuat = quat;
                  this.vrHandState.left.pinchStrength = pinchStrength;
                } else if (source.handedness === 'right') {
                  this.vrHandState.rightTrackedPos = pos;
                  this.vrHandState.rightTrackedQuat = quat;
                  this.vrHandState.right.pinchStrength = pinchStrength;
                }
              }
            }

            if (source.gamepad || source.hand) {
              const snap: VrControllerSnapshot = {
                handedness: source.handedness === 'left' ? 'left' : 'right',
                axes: source.gamepad ? source.gamepad.axes : [],
                buttons: source.gamepad ? source.gamepad.buttons : [],
                handPinch: pinchStrength,
              };
              if (source.handedness === 'left') leftXr = snap;
              else if (source.handedness === 'right') rightXr = snap;
            }
          }
        }

        for (const ctrl of this.xrControllers) {
          if (ctrl.handedness === 'left' && !this.vrHandState.leftTrackedPos) {
            this.vrHandState.leftTrackedPos = {
              x: ctrl.group.position.x,
              y: ctrl.group.position.y,
              z: ctrl.group.position.z,
            };
            this.vrHandState.leftTrackedQuat = {
              x: ctrl.group.quaternion.x,
              y: ctrl.group.quaternion.y,
              z: ctrl.group.quaternion.z,
              w: ctrl.group.quaternion.w,
            };
          } else if (ctrl.handedness === 'right' && !this.vrHandState.rightTrackedPos) {
            this.vrHandState.rightTrackedPos = {
              x: ctrl.group.position.x,
              y: ctrl.group.position.y,
              z: ctrl.group.position.z,
            };
            this.vrHandState.rightTrackedQuat = {
              x: ctrl.group.quaternion.x,
              y: ctrl.group.quaternion.y,
              z: ctrl.group.quaternion.z,
              w: ctrl.group.quaternion.w,
            };
          }
        }

        if (leftXr || rightXr) {
          const p0 = this.sim.players[0];
          const xrInput = mapXrControllersToInput({
            left: leftXr,
            right: rightXr,
            prevLeftButtons: this.prevXrLeftButtons,
            prevRightButtons: this.prevXrRightButtons,
            frameDt,
            hasGunEquipped: Boolean(p0 && p0.hasGun && p0.activeSlot >= 2),
            isKeyHunter: Boolean(p0?.isKeyHunter),
            freeHandMode: this.vrFreeHandMode,
            allowStickPitch: false,
            turnMode: this.settings.vrTurnMode,
            prevSnapDir: this.prevXrSnapDir,
          });
          this.prevXrSnapDir = xrInput.nextSnapDir;
          forward = Math.max(-1, Math.min(1, forward + xrInput.forward));
          strafe = Math.max(-1, Math.min(1, strafe + xrInput.strafe));
          const vrTurnScale = this.settings.vrTurnMode === 'smooth' ? this.settings.lookSensitivity : 1;
          turnDelta += xrInput.turnDelta * vrTurnScale;
          pitchDelta += xrInput.pitchDelta * this.settings.lookSensitivity;
          if (xrInput.sprintHeld) sprintHeld = true;
          if (xrInput.sneakHeld) sneakHeld = true;
          if (xrInput.sneakTogglePressed) this.pendingSneakToggle[0] = true;
          if (xrInput.interactPressed) interactPressed = true;
          if (xrInput.shootPressed) shootPressed = true;
          if (xrInput.leftGrabPressed) this.pendingLeftGrab[0] = true;
          if (xrInput.rightGrabPressed) this.pendingGrab[0] = true;
          if (xrInput.leftGrabReleased) this.pendingLeftGrabRelease = true;
          if (xrInput.rightGrabReleased) this.pendingRightGrabRelease = true;
          if (xrInput.toggleFlashlightPressed) toggleFlashlightPressed = true;
          if (xrInput.cycleWeaponDelta !== 0 && p0) {
            const slots: (1 | 2 | 3 | 4 | 5)[] = [1];
            for (const wk of p0.weaponsUnlocked) slots.push(WEAPON_DEFS[wk].slot);
            const cur = slots.indexOf(p0.activeSlot);
            equipSlot = slots[(cur + xrInput.cycleWeaponDelta + slots.length) % slots.length];
          }
          vrLeftGrip = Math.max(vrLeftGrip, xrInput.leftGripValue);
          vrRightGrip = Math.max(vrRightGrip, xrInput.rightGripValue);
          this.vrLeftHandDeltaX += xrInput.leftHandMoveDeltaX;
          this.vrLeftHandDeltaY += xrInput.leftHandMoveDeltaY;
          this.vrRightHandDeltaX += xrInput.rightHandMoveDeltaX;
          this.vrRightHandDeltaY += xrInput.rightHandMoveDeltaY;
          this.prevXrLeftButtons = xrInput.nextLeftButtons;
          this.prevXrRightButtons = xrInput.nextRightButtons;
        }
      }

      // 2) Standard Gamepad (VR Stereo Mode vs PS/Console/PC Mode)
      const gp = gamepads[i];
      if (gp && gp.connected) {
        if (i === 0 && this.settings.platformMode === 'vr') {
          const pl = this.sim.players[0];
          const vrPad = mapStandardGamepadVrToInput({
            axes: gp.axes,
            buttons: gp.buttons,
            prevButtons: this.prevGamepadButtons[0] || [],
            frameDt,
            hasGunEquipped: Boolean(pl && pl.hasGun && pl.activeSlot >= 2),
            isKeyHunter: Boolean(pl?.isKeyHunter),
            freeHandMode: this.vrFreeHandMode,
            turnMode: this.settings.vrTurnMode,
            prevSnapDir: this.prevGamepadSnapDir,
          });
          this.prevGamepadSnapDir = vrPad.nextSnapDir;
          strafe = Math.max(-1, Math.min(1, strafe + vrPad.strafe));
          forward = Math.max(-1, Math.min(1, forward + vrPad.forward));
          const vrTurnScale = this.settings.vrTurnMode === 'smooth' ? this.settings.lookSensitivity : 1;
          turnDelta += vrPad.turnDelta * vrTurnScale;
          pitchDelta += vrPad.pitchDelta * this.settings.lookSensitivity;
          if (vrPad.sprintHeld) sprintHeld = true;
          if (vrPad.sneakHeld) sneakHeld = true;
          if (vrPad.sneakTogglePressed) this.pendingSneakToggle[0] = true;
          if (vrPad.interactPressed) interactPressed = true;
          if (vrPad.shootPressed) shootPressed = true;
          if (vrPad.leftGrabPressed) this.pendingLeftGrab[0] = true;
          if (vrPad.rightGrabPressed) this.pendingGrab[0] = true;
          if (vrPad.leftGrabReleased) this.pendingLeftGrabRelease = true;
          if (vrPad.rightGrabReleased) this.pendingRightGrabRelease = true;
          if (vrPad.toggleFlashlightPressed) toggleFlashlightPressed = true;
          if (vrPad.toggleLightsPressed) this.pendingToggleLights = true;
          if (vrPad.hailGuidePressed) this.hailGuide();
          if (vrPad.reloadBatteryPressed) this.pendingReloadBattery[0] = true;
          if (vrPad.cycleWeaponDelta !== 0 && pl) {
            const slots: (1 | 2 | 3 | 4 | 5)[] = [1];
            for (const wk of pl.weaponsUnlocked) slots.push(WEAPON_DEFS[wk].slot);
            const cur = slots.indexOf(pl.activeSlot);
            equipSlot = slots[(cur + vrPad.cycleWeaponDelta + slots.length) % slots.length];
          }
          vrLeftGrip = Math.max(vrLeftGrip, vrPad.leftGripValue);
          vrRightGrip = Math.max(vrRightGrip, vrPad.rightGripValue);
          if (
            Math.abs(vrPad.leftHandMoveDeltaX) > 0 ||
            Math.abs(vrPad.leftHandMoveDeltaY) > 0 ||
            Math.abs(vrPad.rightHandMoveDeltaX) > 0 ||
            Math.abs(vrPad.rightHandMoveDeltaY) > 0
          ) {
            vrSteeringHands = true;
            this.vrLeftHandDeltaX += vrPad.leftHandMoveDeltaX;
            this.vrLeftHandDeltaY += vrPad.leftHandMoveDeltaY;
            this.vrRightHandDeltaX += vrPad.rightHandMoveDeltaX;
            this.vrRightHandDeltaY += vrPad.rightHandMoveDeltaY;
          }
          this.prevGamepadButtons[0] = vrPad.nextRightButtons;
        } else {
          const ax0 = Math.abs(gp.axes[0] ?? 0) > 0.16 ? gp.axes[0] : 0;
          const ax1 = Math.abs(gp.axes[1] ?? 0) > 0.16 ? gp.axes[1] : 0;
          const ax2 = Math.abs(gp.axes[2] ?? 0) > 0.16 ? gp.axes[2] : 0;
          const ax3 = Math.abs(gp.axes[3] ?? 0) > 0.16 ? gp.axes[3] : 0;

          strafe = Math.max(-1, Math.min(1, strafe + ax0));
          forward = Math.max(-1, Math.min(1, forward - ax1));
          const lookMult =
            (this.settings.platformMode === 'console' ? 2.65 : 2.3) * this.settings.lookSensitivity;
          turnDelta -= ax2 * lookMult * frameDt;
          pitchDelta -= ax3 * 1.65 * this.settings.lookSensitivity * frameDt;

          const prev = this.prevGamepadButtons[i] || [];
          const pressed = (idx: number) => Boolean(gp.buttons[idx]?.pressed);
          const edge = (idx: number) => pressed(idx) && !prev[idx];

          // DualSense / Console layout: Cross(0)=Interact, Circle(1)=Sneak, Square(2)=Reload/Interact, Triangle(3)=CycleWeapon
          // L1(4)=Hands[1], R1(5)=Grab/Throw, L2(6)=CrouchHold, R2(7)=Fire/Grab/Lunge, L3(10)=Sprint, D-Up(12)=Torch, D-Down(13)=Guide
          if (pressed(10)) sprintHeld = true;
          if (pressed(6)) sneakHeld = true;
          if (edge(0) || edge(2)) interactPressed = true;
          if (edge(1)) this.pendingSneakToggle[i] = true;
          if (edge(7)) {
            const pl = this.sim.players[i];
            if (pl && !pl.isKeyHunter && (!pl.hasGun || pl.activeSlot === 1)) {
              this.pendingGrab[i] = true;
            } else {
              shootPressed = true;
            }
          }
          if (edge(5)) this.pendingGrab[i] = true;
          if (edge(4)) equipSlot = 1;
          if (edge(3) || edge(15)) {
            const pl = this.sim.players[i];
            if (pl) {
              const slots: (1 | 2 | 3 | 4 | 5)[] = [1];
              for (const wk of pl.weaponsUnlocked) slots.push(WEAPON_DEFS[wk].slot);
              const cur = slots.indexOf(pl.activeSlot);
              equipSlot = slots[(cur + 1) % slots.length];
            }
          }
          if (edge(14)) {
            const pl = this.sim.players[i];
            if (pl) {
              const slots: (1 | 2 | 3 | 4 | 5)[] = [1];
              for (const wk of pl.weaponsUnlocked) slots.push(WEAPON_DEFS[wk].slot);
              const cur = slots.indexOf(pl.activeSlot);
              equipSlot = slots[(cur - 1 + slots.length) % slots.length];
            }
          }
          if (edge(12)) toggleFlashlightPressed = true;
          if (edge(13) && i === 0) this.hailGuide();

          // Console subtle aim magnetism toward visible Sentinels within ~8 deg cone
          if (this.settings.platformMode === 'console') {
            const pl = this.sim.players[i];
            if (pl && pl.alive && !pl.isKeyHunter && pl.activeSlot >= 2) {
              const fwdX = -Math.sin(pl.yaw);
              const fwdZ = -Math.cos(pl.yaw);
              for (const ch of this.sim.chasers) {
                if (ch.state === 'ko') continue;
                const dx = ch.x - pl.x;
                const dz = ch.z - pl.z;
                const dist = Math.hypot(dx, dz);
                if (dist > 1.2 && dist < 24) {
                  const dot = (dx * fwdX + dz * fwdZ) / dist;
                  if (dot > 0.985) {
                    const targetYaw = Math.atan2(-dx, -dz);
                    let diff = targetYaw - pl.yaw;
                    while (diff > Math.PI) diff -= Math.PI * 2;
                    while (diff < -Math.PI) diff += Math.PI * 2;
                    turnDelta += diff * Math.min(1, 5.5 * frameDt);
                    break;
                  }
                }
              }
            }
          }

          this.prevGamepadButtons[i] = gp.buttons.map((b) => b.pressed);
        }
      }

      let leftHandPosPayload: { x: number; y: number; z: number } | null = null;
      let rightHandPosPayload: { x: number; y: number; z: number } | null = null;
      let leftHandDirPayload: { x: number; y: number; z: number } | null = null;
      let rightHandDirPayload: { x: number; y: number; z: number } | null = null;
      let leftHandVelPayload: { x: number; y: number; z: number } | null = null;
      let rightHandVelPayload: { x: number; y: number; z: number } | null = null;

      if (i === 0) {
        const pl0 = this.sim.players[0];
        const vrActiveOrMoved =
          this.vrFreeHandMode ||
          this.settings.platformMode === 'vr' ||
          this.renderer.xr.isPresenting ||
          Math.abs(this.vrHandState.left.x) > 0.01 ||
          Math.abs(this.vrHandState.left.y) > 0.01 ||
          this.vrHandState.left.z > 0.01 ||
          Math.abs(this.vrHandState.right.x) > 0.01 ||
          Math.abs(this.vrHandState.right.y) > 0.01 ||
          this.vrHandState.right.z > 0.01;

        this.vrHandState = stepDualVrHandKinematics(this.vrHandState, frameDt, {
          leftDeltaX: this.vrLeftHandDeltaX,
          leftDeltaY: this.vrLeftHandDeltaY,
          leftDeltaZ: this.vrLeftHandDeltaZ,
          rightDeltaX: this.vrRightHandDeltaX,
          rightDeltaY: this.vrRightHandDeltaY,
          rightDeltaZ: this.vrRightHandDeltaZ,
          leftReachHeld: Boolean(pl0?.leftGrabbedPropId || this.pendingLeftGrab[0]),
          rightReachHeld: Boolean(pl0?.grabbedPropId || this.pendingGrab[0] || this.pendingRedHand[0]),
          leftGrip: vrLeftGrip,
          rightGrip: vrRightGrip,
          returnLeftToCenter: !vrSteeringHands && !this.renderer.xr.isPresenting && this.settings.platformMode !== 'vr',
          returnRightToCenter: !vrSteeringHands && !this.renderer.xr.isPresenting && this.settings.platformMode !== 'vr',
        });
        this.clearHandDeltas();

        if (pl0 && this.playerRigs[0]) {
          const rig = this.playerRigs[0];
          const lx = this.vrHandState.left.x;
          const ly = this.vrHandState.left.y;
          const lz = this.vrHandState.left.z;
          const rx = this.vrHandState.right.x;
          const ry = this.vrHandState.right.y;
          const rz = this.vrHandState.right.z;

          if (this.renderer.xr.isPresenting && this.vrHandState.leftTrackedPos && this.vrHandState.leftTrackedQuat) {
            rig.xrRig.updateMatrixWorld();
            _lHandWorldPos
              .set(
                this.vrHandState.leftTrackedPos.x,
                this.vrHandState.leftTrackedPos.y,
                this.vrHandState.leftTrackedPos.z,
              )
              .applyMatrix4(rig.xrRig.matrixWorld);
            _vrQuat.set(
              this.vrHandState.leftTrackedQuat.x,
              this.vrHandState.leftTrackedQuat.y,
              this.vrHandState.leftTrackedQuat.z,
              this.vrHandState.leftTrackedQuat.w,
            );
            rig.xrRig.getWorldQuaternion(_vrCamQuat);
            _vrCamQuat.multiply(_vrQuat);
            _lHandWorldDir.copy(_negZ).applyQuaternion(_vrCamQuat).normalize();
          } else {
            const reachScale = this.settings.vrReachScale;
            rig.camera.position.set(pl0.x, pl0.y, pl0.z);
            rig.camera.rotation.set(pl0.pitch, pl0.yaw, 0, 'YXZ');
            rig.camera.updateMatrixWorld();
            _lHandWorldPos
              .set(-0.235 + lx * 0.72 * reachScale, -0.21 + ly * 0.68 * reachScale, -0.44 - lz * 0.85 * reachScale)
              .applyMatrix4(rig.camera.matrixWorld);
            _lHandWorldDir
              .set(lx * 0.9, ly * 0.8, -1)
              .normalize()
              .applyQuaternion(rig.camera.quaternion)
              .normalize();
          }

          if (this.renderer.xr.isPresenting && this.vrHandState.rightTrackedPos && this.vrHandState.rightTrackedQuat) {
            rig.xrRig.updateMatrixWorld();
            _rHandWorldPos
              .set(
                this.vrHandState.rightTrackedPos.x,
                this.vrHandState.rightTrackedPos.y,
                this.vrHandState.rightTrackedPos.z,
              )
              .applyMatrix4(rig.xrRig.matrixWorld);
            _vrQuat.set(
              this.vrHandState.rightTrackedQuat.x,
              this.vrHandState.rightTrackedQuat.y,
              this.vrHandState.rightTrackedQuat.z,
              this.vrHandState.rightTrackedQuat.w,
            );
            rig.xrRig.getWorldQuaternion(_vrCamQuat);
            _vrCamQuat.multiply(_vrQuat);
            _rHandWorldDir.copy(_negZ).applyQuaternion(_vrCamQuat).normalize();
          } else {
            const reachScale = this.settings.vrReachScale;
            _rHandWorldPos
              .set(0.255 + rx * 0.72 * reachScale, -0.21 + ry * 0.68 * reachScale, -0.44 - rz * 0.85 * reachScale)
              .applyMatrix4(rig.camera.matrixWorld);
            _rHandWorldDir
              .set(rx * 0.9, ry * 0.8, -1)
              .normalize()
              .applyQuaternion(rig.camera.quaternion)
              .normalize();
          }

          const safeDt = Math.max(0.008, frameDt);
          if (this.hasPrevWorldHands) {
            _lHandWorldVel.copy(_lHandWorldPos).sub(_prevLHandWorld).divideScalar(safeDt);
            _rHandWorldVel.copy(_rHandWorldPos).sub(_prevRHandWorld).divideScalar(safeDt);
          } else {
            _lHandWorldVel.set(0, 0, 0);
            _rHandWorldVel.set(0, 0, 0);
            this.hasPrevWorldHands = true;
          }
          _prevLHandWorld.copy(_lHandWorldPos);
          _prevRHandWorld.copy(_rHandWorldPos);

          if (vrActiveOrMoved || pl0.leftGrabbedPropId || pl0.grabbedPropId) {
            leftHandPosPayload = { x: _lHandWorldPos.x, y: _lHandWorldPos.y, z: _lHandWorldPos.z };
            leftHandDirPayload = { x: _lHandWorldDir.x, y: _lHandWorldDir.y, z: _lHandWorldDir.z };
            leftHandVelPayload = { x: _lHandWorldVel.x, y: _lHandWorldVel.y, z: _lHandWorldVel.z };
            rightHandPosPayload = { x: _rHandWorldPos.x, y: _rHandWorldPos.y, z: _rHandWorldPos.z };
            rightHandDirPayload = { x: _rHandWorldDir.x, y: _rHandWorldDir.y, z: _rHandWorldDir.z };
            rightHandVelPayload = { x: _rHandWorldVel.x, y: _rHandWorldVel.y, z: _rHandWorldVel.z };
          }
        }
      }

      inputs.push({
        forward,
        strafe,
        turnDelta,
        pitchDelta,
        sprintHeld,
        sneakHeld,
        sneakTogglePressed,
        interactPressed,
        shootPressed,
        grabPressed: this.pendingGrab[i],
        leftGrabPressed: this.pendingLeftGrab[i],
        leftGrabReleased: i === 0 ? this.pendingLeftGrabRelease : false,
        rightGrabReleased: i === 0 ? this.pendingRightGrabRelease : false,
        redHandPressed: this.pendingRedHand[i],
        leftHandPos: leftHandPosPayload,
        rightHandPos: rightHandPosPayload,
        leftHandDir: leftHandDirPayload,
        rightHandDir: rightHandDirPayload,
        leftHandVel: leftHandVelPayload,
        rightHandVel: rightHandVelPayload,
        reloadBatteryPressed,
        useMedkitPressed,
        toggleLightsPressed: i === 0 ? this.pendingToggleLights : false,
        lightsOnShortcut: i === 0 ? this.pendingLightsOn : false,
        lightsOffShortcut: i === 0 ? this.pendingLightsOff : false,
        toggleFlashlightPressed,
        equipSlot,
      });
    }

    return inputs;
  }

  private scheduleNextTick(): void {
    if (this.disposed || this.renderer.xr.isPresenting) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.frameId = requestAnimationFrame(this.tick);
      });
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 24);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (now: number): void => {
    if (this.disposed) return;
    if (this.settings.fpsLimit > 0 && !this.renderer.xr.isPresenting) {
      const minIntervalMs = 1000 / this.settings.fpsLimit - 1.5;
      if (now - this.lastRenderTime < minIntervalMs) {
        this.scheduleNextTick();
        return;
      }
    }
    this.lastRenderTime = now;
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const frameDt = Math.min(Math.max(rawDt, 0.001), 0.16);

    if (this.sim.phase === 'playing') {
      const gathered = this.gatherPlayerInputs(frameDt);
      const substeps = Math.min(3, Math.max(1, Math.ceil(frameDt / 0.045)));
      const subDt = frameDt / substeps;
      const allEvents: SimEvent[] = [];

      while (this.reusableStepInputs.length < gathered.length) {
        this.reusableStepInputs.push({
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
          leftGrabPressed: false,
          leftGrabReleased: false,
          rightGrabReleased: false,
          redHandPressed: false,
          leftHandPos: null,
          rightHandPos: null,
          leftHandDir: null,
          rightHandDir: null,
          leftHandVel: null,
          rightHandVel: null,
          reloadBatteryPressed: false,
          useMedkitPressed: false,
          toggleLightsPressed: false,
          lightsOnShortcut: false,
          lightsOffShortcut: false,
          toggleFlashlightPressed: false,
          equipSlot: null,
        });
      }
      this.reusableStepInputs.length = gathered.length;

      for (let s = 0; s < substeps; s++) {
        const isFirst = s === 0;
        for (let gi = 0; gi < gathered.length; gi++) {
          const g = gathered[gi];
          const dst = this.reusableStepInputs[gi];
          dst.forward = g.forward;
          dst.strafe = g.strafe;
          dst.turnDelta = isFirst ? g.turnDelta : 0;
          dst.pitchDelta = isFirst ? g.pitchDelta : 0;
          dst.sprintHeld = g.sprintHeld;
          dst.sneakHeld = g.sneakHeld;
          dst.sneakTogglePressed = isFirst && g.sneakTogglePressed;
          dst.interactPressed = isFirst && g.interactPressed;
          dst.shootPressed = isFirst && g.shootPressed;
          dst.grabPressed = isFirst && g.grabPressed;
          dst.leftGrabPressed = isFirst && g.leftGrabPressed;
          dst.leftGrabReleased = isFirst && g.leftGrabReleased;
          dst.rightGrabReleased = isFirst && g.rightGrabReleased;
          dst.redHandPressed = isFirst && g.redHandPressed;
          dst.leftHandPos = g.leftHandPos;
          dst.rightHandPos = g.rightHandPos;
          dst.leftHandDir = g.leftHandDir;
          dst.rightHandDir = g.rightHandDir;
          dst.leftHandVel = isFirst ? g.leftHandVel : null;
          dst.rightHandVel = isFirst ? g.rightHandVel : null;
          dst.reloadBatteryPressed = isFirst && g.reloadBatteryPressed;
          dst.useMedkitPressed = isFirst && g.useMedkitPressed;
          dst.toggleLightsPressed = isFirst && g.toggleLightsPressed;
          dst.lightsOnShortcut = isFirst && g.lightsOnShortcut;
          dst.lightsOffShortcut = isFirst && g.lightsOffShortcut;
          dst.toggleFlashlightPressed = isFirst && g.toggleFlashlightPressed;
          dst.equipSlot = isFirst ? g.equipSlot : null;
        }
        const events = stepSimulationMulti(this.sim, this.reusableStepInputs, subDt);
        if (events.length > 0) allEvents.push(...events);
      }

      this.accumTurnDelta = 0;
      this.accumPitchDelta = 0;
      for (let i = 0; i < MAX_PLAYERS; i++) {
        this.pendingInteract[i] = false;
        this.pendingShoot[i] = false;
        this.pendingGrab[i] = false;
        this.pendingLeftGrab[i] = false;
        this.pendingRedHand[i] = false;
        this.pendingReloadBattery[i] = false;
        this.pendingUseMedkit[i] = false;
        this.pendingToggleFlashlight[i] = false;
        this.pendingSneakToggle[i] = false;
        this.pendingEquipSlot[i] = null;
      }
      this.pendingLeftGrabRelease = false;
      this.pendingRightGrabRelease = false;
      this.pendingToggleLights = false;
      this.pendingLightsOn = false;
      this.pendingLightsOff = false;

      if (allEvents.length > 0) this.handleSimEvents(allEvents);

      const isChased =
        this.sim.phase === 'playing' &&
        this.sim.chasers.some((c) => c.state === 'chase' || c.state === 'windup');
      this.audio.setChaseAudioActive(isChased);

      let nearestDist = 999;
      for (const c of this.sim.chasers) {
        if (c.state === 'ko') continue;
        const d = Math.hypot(c.x - this.sim.players[0].x, c.z - this.sim.players[0].z);
        if (d < nearestDist) nearestDist = d;
      }
      const nearRedAlert = this.sim.chasers.some((c) => c.state !== 'ko' && c.nearAlert);
      const isHunting = this.sim.chasers.some(
        (c) =>
          c.state !== 'ko' &&
          c.state !== 'stunned' &&
          ((c.investigateTimer ?? 0) > 0 || (c.noiseTimer ?? 0) > 0),
      );
      const curRoom = getRoomAtPosition(this.sim.players[0].x, this.sim.players[0].z);
      this.audio.updateHorrorTension(
        frameDt,
        nearestDist,
        nearRedAlert,
        isChased,
        isHunting,
        Boolean(curRoom.isDark),
      );

      const taskModalOpen = this.sim.activeTaskId !== null;
      if (taskModalOpen && !this.prevTaskModalOpen) {
        this.keys.clear();
        this.isDraggingLook = false;
        if (document.pointerLockElement === this.renderer.domElement) {
          document.exitPointerLock?.();
        }
        this.emitHud(true);
      }
      this.prevTaskModalOpen = taskModalOpen;
    } else if (this.sim.phase === 'cutscene' || this.sim.phase === 'intro_cutscene') {
      this.audio.setChaseAudioActive(false);
      const substeps = Math.max(1, Math.ceil(frameDt / 0.04));
      const subDt = frameDt / substeps;
      const allEvents: SimEvent[] = [];
      for (let s = 0; s < substeps; s++) {
        const events = stepSimulationMulti(this.sim, [], subDt);
        if (events.length > 0) allEvents.push(...events);
      }
      if (allEvents.length > 0) this.handleSimEvents(allEvents);
    } else if (this.sim.phase === 'gameover' && this.sim.jumpscareTimer > 0) {
      this.audio.setChaseAudioActive(false);
      stepSimulationMulti(this.sim, [], frameDt);
    } else {
      this.audio.setChaseAudioActive(false);
    }

    this.syncThreeScene(now * 0.001, frameDt);
    this.renderFrame();

    if (this.sim.phase !== 'title' && this.sim.phase !== 'paused' && now - this.lastHudEmit > 100) {
      this.emitHud(false);
      this.lastHudEmit = now;
    }

    this.scheduleNextTick();
  };

  private renderFrame(): void {
    this.renderer.getSize(_renderSize);
    const width = Math.max(_renderSize.x, 1);
    const height = Math.max(_renderSize.y, 1);

    if (
      this.sim.phase === 'title' ||
      this.sim.phase === 'intro_cutscene' ||
      this.sim.phase === 'cutscene' ||
      this.sim.localSplitCount === 1
    ) {
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, width, height);

      for (let i = 0; i < MAX_PLAYERS; i++) {
        this.playerRigs[i].avatar.visible = false;
        this.playerRigs[i].keyAvatar.visible = false;
        this.playerRigs[i].viewModelGroup.visible =
          i === 0 &&
          this.sim.phase !== 'title' &&
          this.sim.phase !== 'cutscene' &&
          this.sim.phase !== 'intro_cutscene';
      }

      const rig0 = this.playerRigs[0];
      const cam = rig0.camera;
      const nextAspect = width / height;
      if (Math.abs(cam.fov - rig0.lastFov) > 0.02 || Math.abs(nextAspect - rig0.lastAspect) > 0.001) {
        cam.aspect = nextAspect;
        cam.updateProjectionMatrix();
        rig0.lastFov = cam.fov;
        rig0.lastAspect = nextAspect;
      }

      // Ray-Tracing dynamic CubeCamera environment probe + bounce GI when enabled on hardware GPU
      if (
        this.settings.rayTracing &&
        !this.isSoftwareGl &&
        !this.renderer.xr.isPresenting &&
        this.cubeCamera &&
        this.cubeRt
      ) {
        this.rtProbeFrame += 1;
        if (this.rtProbeFrame % 12 === 0) {
          this.cubeCamera.position.set(cam.position.x, Math.max(1.2, cam.position.y), cam.position.z);
          this.rtReflectors.forEach((r) => { r.visible = false; });
          this.playerRigs[0].viewModelGroup.visible = false;
          this.cubeCamera.update(this.renderer, this.scene);
          this.playerRigs[0].viewModelGroup.visible =
            this.sim.phase !== 'title' &&
            this.sim.phase !== 'cutscene' &&
            this.sim.phase !== 'intro_cutscene';
          this.rtReflectors.forEach((r) => { r.visible = true; });
          this.scene.environment = this.cubeRt.texture;
        }
      }

      const useComposer =
        this.composer &&
        this.renderPass &&
        !this.isSoftwareGl &&
        this.settings.graphicsQuality === 'high' &&
        !this.renderer.xr.isPresenting;
      if (useComposer && this.composer && this.renderPass) {
        this.renderPass.camera = cam;
        this.composer.render();
      } else {
        this.renderer.render(this.scene, cam);
      }
      return;
    }

    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, width, height);
    this.renderer.clear();

    this.renderer.setScissorTest(true);
    const count = this.sim.localSplitCount;

    for (let i = 0; i < count; i++) {
      const rect = getViewportRect(i, count, width, height);
      for (let j = 0; j < MAX_PLAYERS; j++) {
        const rig = this.playerRigs[j];
        const pj = this.sim.players[j];
        const isActivePlayer = j < count && Boolean(pj);
        rig.avatar.visible = isActivePlayer && j !== i && !pj?.isKeyHunter;
        rig.keyAvatar.visible = isActivePlayer && j !== i && Boolean(pj?.isKeyHunter);
        rig.viewModelGroup.visible = j === i;
      }

      const rig = this.playerRigs[i];
      const cam = rig.camera;
      const nextAspect = Math.max(0.2, rect.w / rect.h);
      if (Math.abs(cam.fov - rig.lastFov) > 0.02 || Math.abs(nextAspect - rig.lastAspect) > 0.001) {
        cam.aspect = nextAspect;
        cam.updateProjectionMatrix();
        rig.lastFov = cam.fov;
        rig.lastAspect = nextAspect;
      }
      this.renderer.setViewport(rect.x, rect.y, rect.w, rect.h);
      this.renderer.setScissor(rect.x, rect.y, rect.w, rect.h);
      this.renderer.render(this.scene, cam);
    }

    this.renderer.setScissorTest(false);
  }

  private syncThreeScene(tSec: number, dt: number): void {
    const sim = this.sim;
    const isEndingCutscene = sim.phase === 'cutscene';
    const isIntroCutscene = sim.phase === 'intro_cutscene';
    const inSpaceStage = isEndingCutscene || isIntroCutscene;

    this.cutsceneGroup.visible = inSpaceStage;
    if (isIntroCutscene) {
      this.scene.fog = null;
      (this.scene.background as THREE.Color).setHex(0x03040b);
      this.scene.environmentIntensity = 1.1;
      this.hemiLight.intensity = 1.15;

      for (let i = 0; i < MAX_PLAYERS; i++) {
        this.playerRigs[i].flashlightSpot.intensity = 0;
        this.playerRigs[i].muzzleLight.intensity = 0;
      }

      const p = Math.min(1, sim.introTime / INTRO_CUTSCENE_DURATION);
      const eased = p * p * (3 - 2 * p);
      const ship = this.spaceshipRig.group;
      const cam = this.playerRigs[0].camera;
      cam.up.set(0, 1, 0);
      cam.fov = 76;

      // Jupiter-orbit amber atmosphere tint for opening arrival
      const pMat = this.earthLandingRig.planet.material as THREE.MeshStandardMaterial;
      pMat.color.setHex(0xd99b5e);
      this.earthLandingRig.planet.visible = true;
      this.earthLandingRig.atmo.visible = true;
      (this.earthLandingRig.atmo.material as THREE.MeshBasicMaterial).color.setHex(0xf59e0b);
      this.earthLandingRig.planet.position.set(14, -10, -52);
      this.earthLandingRig.planet.rotation.y = sim.introTime * 0.1;
      this.earthLandingRig.atmo.position.copy(this.earthLandingRig.planet.position);
      this.earthLandingRig.padGroup.visible = false;

      ship.position.set(-14 + eased * 14, 3.2 - eased * 1.4, 18 - eased * 24);
      ship.rotation.set(-0.08 + eased * 0.08, -0.35 + eased * 0.35, Math.sin(tSec * 1.5) * 0.05);

      const flicker = 0.85 + Math.sin(tSec * 40) * 0.25;
      this.spaceshipRig.leftFlame.visible = true;
      this.spaceshipRig.rightFlame.visible = true;
      this.spaceshipRig.leftFlame.scale.set(1, 1, flicker);
      this.spaceshipRig.rightFlame.scale.set(1, 1, flicker);
      this.spaceshipRig.thrusterLight.intensity = 10 * flicker;

      cam.position.set(8 - eased * 6, CUTSCENE_STAGE_Y + 5.5 - eased * 2.2, 24 - eased * 22);
      cam.lookAt(ship.position.x, CUTSCENE_STAGE_Y + ship.position.y + 1.0, ship.position.z - 2);
      return;
    }

    if (isEndingCutscene) {
      this.scene.fog = null;
      const isSpaceAct = sim.cutsceneAct === 'launch';
      (this.scene.background as THREE.Color).setHex(isSpaceAct ? 0x02040a : 0x081530);
      this.scene.environmentIntensity = 1.15;
      this.hemiLight.intensity = 1.2;

      // Reset Earth planet tint
      const pMat = this.earthLandingRig.planet.material as THREE.MeshStandardMaterial;
      pMat.color.setHex(0xffffff);
      (this.earthLandingRig.atmo.material as THREE.MeshBasicMaterial).color.setHex(0x38bdf8);

      for (let i = 0; i < MAX_PLAYERS; i++) {
        this.playerRigs[i].flashlightSpot.intensity = 0;
        this.playerRigs[i].muzzleLight.intensity = 0;
      }

      const t = sim.cutsceneTime;
      const ship = this.spaceshipRig.group;
      const cam = this.playerRigs[0].camera;
      cam.up.set(0, 1, 0);
      cam.fov = 76;

      this.earthLandingRig.planet.rotation.y = t * 0.14;

      if (t < CUTSCENE_LAUNCH_END) {
        const p = Math.min(1, t / CUTSCENE_LAUNCH_END);
        const eased = p * p * (3 - 2 * p);
        ship.position.set(0, 2.2 + eased * 18, 12 - eased * 32);
        ship.rotation.set(0.28 + eased * 0.12, 0, Math.sin(t * 2.5) * 0.04);

        const flicker = 0.85 + Math.sin(tSec * 42) * 0.25;
        this.spaceshipRig.leftFlame.visible = true;
        this.spaceshipRig.rightFlame.visible = true;
        this.spaceshipRig.leftFlame.scale.set(1, 1, flicker * 1.35);
        this.spaceshipRig.rightFlame.scale.set(1, 1, flicker * 1.35);
        this.spaceshipRig.thrusterLight.intensity = 12 * flicker;

        this.earthLandingRig.planet.visible = true;
        this.earthLandingRig.atmo.visible = true;
        this.earthLandingRig.planet.position.set(0, -14 + eased * 6, -48 + eased * 10);
        this.earthLandingRig.atmo.position.copy(this.earthLandingRig.planet.position);
        this.earthLandingRig.padGroup.visible = false;

        cam.position.set(9.5 - eased * 3.5, CUTSCENE_STAGE_Y + 3.8 + eased * 13, 20 - eased * 24);
        cam.lookAt(ship.position.x, CUTSCENE_STAGE_Y + ship.position.y + 1.2, ship.position.z - 4);
      } else if (t < CUTSCENE_LAND_END) {
        const p = Math.min(1, (t - CUTSCENE_LAUNCH_END) / (CUTSCENE_LAND_END - CUTSCENE_LAUNCH_END));
        const desc = 1 - Math.pow(1 - p, 2.5);
        ship.position.set(0, (1 - desc) * 16 + 0.15, (1 - desc) * -18);
        ship.rotation.set((1 - desc) * -0.22, (1 - desc) * 0.2, (1 - desc) * -0.15);

        const throttle = Math.max(0.25, 1 - p * 0.85);
        const flicker = 0.8 + Math.sin(tSec * 38) * 0.2;
        this.spaceshipRig.leftFlame.visible = p < 0.94;
        this.spaceshipRig.rightFlame.visible = p < 0.94;
        this.spaceshipRig.leftFlame.scale.set(1, 1, throttle * flicker);
        this.spaceshipRig.rightFlame.scale.set(1, 1, throttle * flicker);
        this.spaceshipRig.thrusterLight.intensity = p < 0.94 ? 8 * throttle : 0;

        this.earthLandingRig.planet.visible = false;
        this.earthLandingRig.atmo.visible = false;
        this.earthLandingRig.padGroup.visible = true;

        cam.position.set(11 - p * 2, CUTSCENE_STAGE_Y + 5.2 - p * 1.4, 14 + p * 2);
        cam.lookAt(0, CUTSCENE_STAGE_Y + ship.position.y + 1.2, ship.position.z);
      } else {
        const post = t - CUTSCENE_LAND_END;
        ship.position.set(0, 0.15, 0);
        ship.rotation.set(0, 0.35, 0);
        this.spaceshipRig.leftFlame.visible = false;
        this.spaceshipRig.rightFlame.visible = false;
        this.spaceshipRig.thrusterLight.intensity = 0;

        this.earthLandingRig.planet.visible = false;
        this.earthLandingRig.atmo.visible = false;
        this.earthLandingRig.padGroup.visible = true;

        const orbit = post * 0.22;
        cam.position.set(
          Math.sin(orbit + 0.6) * 13.5,
          CUTSCENE_STAGE_Y + 4.4 + Math.sin(post * 0.6) * 0.4,
          Math.cos(orbit + 0.6) * 13.5,
        );
        cam.lookAt(0, CUTSCENE_STAGE_Y + 1.6, 0);
      }
      return;
    }

    this.scene.fog = this.shipFog;
    const p1x = sim.players[0]?.x ?? 0;
    const p1z = sim.players[0]?.z ?? 0;
    const currentRoom = getRoomAtPosition(p1x, p1z);
    const isTitle = sim.phase === 'title';
    const lightsTarget = sim.roomLightsOn ? 1 : 0;

    // Consistent pitch-dark horror atmosphere across the whole ship; [L] supplies restrained dim emergency fill
    _roomAccentColor.set(currentRoom.accentColor);
    _baseBgColor.copy(_darkVoidColor).lerp(_roomAccentColor, 0.025);
    (this.scene.background as THREE.Color).copy(_baseBgColor);
    this.shipFog.color.copy(_baseBgColor);
    this.hemiLight.color.setHex(lightsTarget ? 0x94a3b8 : 0x475569).lerp(_roomAccentColor, 0.15);

    const isHighFx = this.settings.graphicsQuality === 'high' && !this.isSoftwareGl;
    const targetEnv = lightsTarget ? (isHighFx ? 0.16 : 0.13) : isTitle ? 0.095 : isHighFx ? 0.052 : 0.032;
    this.scene.environmentIntensity += (targetEnv - this.scene.environmentIntensity) * (1 - Math.exp(-8 * dt));

    const currentHemi = this.hemiLight.intensity;
    const targetHemi = lightsTarget ? 0.24 : isTitle ? 0.12 : 0.055;
    this.hemiLight.intensity = currentHemi + (targetHemi - currentHemi) * (1 - Math.exp(-8 * dt));

    const targetDir = lightsTarget ? 0.2 : isTitle ? 0.1 : 0.03;
    this.roomDirLight.intensity += (targetDir - this.roomDirLight.intensity) * (1 - Math.exp(-8 * dt));
    const shadowsEnabled = isHighFx;
    if (shadowsEnabled) {
      this.roomDirLight.castShadow = Boolean(lightsTarget || isTitle);
      if (this.roomDirLight.castShadow) {
        const sx = snapShadowAnchor(p1x, 12);
        const sz = snapShadowAnchor(p1z, 12);
        this.roomDirLight.target.position.set(sx, 0, sz);
        this.roomDirLight.target.updateMatrixWorld();
        this.roomDirLight.position.set(sx + 16, 48, sz + 12);
      }
    } else {
      this.roomDirLight.castShadow = false;
    }

    if (this.rtBounceLight) {
      const rtOn = this.settings.rayTracing && !this.isSoftwareGl;
      this.rtBounceLight.visible = rtOn;
      if (rtOn) {
        this.rtBounceLight.position.set(p1x, 2.2, p1z);
        this.rtBounceLight.color.set(currentRoom.accentColor).lerp(_whiteColor, 0.55);
        this.rtBounceLight.intensity = sim.players[0]?.flashlightOn ? 1.45 : 0.65;
      }
    }

    this.ceilingEmissiveMat.emissiveIntensity = lightsTarget ? 0.48 : isTitle ? 0.24 : 0.10;
    this.shipFog.density = lightsTarget ? 0.014 : isTitle ? 0.015 : 0.019;

    if (this.gradePass) {
      this.gradePass.uniforms.uTime.value = tSec;
      const anyNearRed = sim.chasers.some((c) => c.state !== 'ko' && (c.nearAlert || c.state === 'chase' || c.state === 'windup'));
      const targetDanger = sim.jumpscareTimer > 0 ? 1.0 : anyNearRed ? 0.65 : 0.0;
      const curDanger = this.gradePass.uniforms.uDanger.value as number;
      this.gradePass.uniforms.uDanger.value = curDanger + (targetDanger - curDanger) * (1 - Math.exp(-9 * dt));
    }

    this.envParticleAccum += dt;
    if (this.envParticleAccum >= 0.042) {
      this.envParticleAccum = 0;
      if (this.dustPoints && this.dustBasePos && this.dustPoints.visible) {
        const posAttr = this.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        for (let di = 0; di < arr.length; di += 3) {
          const bx = this.dustBasePos[di];
          const by = this.dustBasePos[di + 1];
          const bz = this.dustBasePos[di + 2];
          const phase = di * 0.13;
          arr[di] = bx + Math.sin(tSec * 0.35 + phase) * 0.45;
          arr[di + 1] = by + Math.cos(tSec * 0.42 + phase) * 0.25;
          arr[di + 2] = bz + Math.sin(tSec * 0.28 + phase * 1.4) * 0.45;
        }
        posAttr.needsUpdate = true;
      }

      if (this.steamPoints && this.steamBasePos && this.steamPoints.visible) {
        const posAttr = this.steamPoints.geometry.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        for (let si = 0; si < arr.length; si += 3) {
          const bx = this.steamBasePos[si];
          const by = this.steamBasePos[si + 1];
          const bz = this.steamBasePos[si + 2];
          const cycle = (tSec * 0.55 + si * 0.19) % 3.6;
          arr[si] = bx + Math.sin(tSec * 0.9 + si) * 0.22 * cycle;
          arr[si + 1] = ((by + cycle) % 3.8) + 0.12;
          arr[si + 2] = bz + Math.cos(tSec * 0.8 + si) * 0.22 * cycle;
        }
        posAttr.needsUpdate = true;
      }
    }

    // 2. Player Cameras, Volumetric Flashlight Cones, Articulated Real Hands, Sneak/Climb Y, & Jumpscare Lunge
    if (isTitle) {
      const orbitAngle = tSec * 0.16;
      const cam = this.playerRigs[0].camera;
      cam.up.set(0, 1, 0);
      cam.fov = 72;
      cam.position.set(
        4.6 + Math.cos(orbitAngle) * 1.4,
        2.32 + Math.sin(tSec * 0.48) * 0.1,
        4.2 + Math.sin(orbitAngle) * 1.6,
      );
      cam.lookAt(19.5, 2.45, -2.8);
      this.jumpscareSpot.intensity = 0;
      for (let i = 0; i < MAX_PLAYERS; i++) {
        this.playerRigs[i].flashlightSpot.intensity = 0;
        this.playerRigs[i].flashlightSpot.castShadow = false;
        this.playerRigs[i].flashlightCone.visible = false;
        this.playerRigs[i].flashlightDust.visible = false;
        if (this.playerRigs[i].flashlightFlare) this.playerRigs[i].flashlightFlare!.visible = false;
        this.playerRigs[i].muzzleLight.intensity = 0;
      }
    } else {
      for (let i = 0; i < MAX_PLAYERS; i++) {
        const rig = this.playerRigs[i];
        const p = i < sim.localSplitCount ? sim.players[i] : undefined;
        if (!p) {
          rig.flashlightSpot.intensity = 0;
          rig.flashlightSpot.castShadow = false;
          rig.flashlightCone.visible = false;
          rig.flashlightDust.visible = false;
          if (rig.flashlightFlare) rig.flashlightFlare.visible = false;
          rig.muzzleLight.intensity = 0;
          rig.avatar.visible = false;
          rig.keyAvatar.visible = false;
          continue;
        }

        const flashActive = sim.phase === 'playing' && p.alive && p.flashlightOn && p.battery > 0;
        const lowFlicker = p.battery < 18 ? 0.65 + Math.sin(tSec * 36) * 0.35 : 1;
        rig.flashlightSpot.intensity = flashActive
          ? (p.isKeyHunter ? 26 : lightsTarget ? 22 : 32) * lowFlicker
          : 0;
        rig.flashlightSpot.color.setHex(p.isKeyHunter ? 0xff4444 : 0xffffff);
        if (shadowsEnabled && i === 0) {
          rig.flashlightSpot.castShadow = flashActive;
        } else {
          rig.flashlightSpot.castShadow = false;
        }
        const beamVisible = flashActive && !p.hidingSpotId && !p.isKeyHunter;
        rig.flashlightCone.visible = beamVisible;
        rig.flashlightDust.visible = beamVisible && this.settings.graphicsQuality === 'high';
        if (beamVisible && rig.flashlightDust.visible) {
          const dPos = rig.flashlightDust.geometry.attributes.position as THREE.BufferAttribute;
          const dArr = dPos.array as Float32Array;
          for (let di = 0; di < dArr.length; di += 3) {
            dArr[di] = rig.flashlightDustBase[di] + Math.sin(tSec * 1.6 + di) * 0.04;
            dArr[di + 1] = rig.flashlightDustBase[di + 1] + Math.cos(tSec * 1.4 + di) * 0.04;
            dArr[di + 2] = rig.flashlightDustBase[di + 2];
          }
          dPos.needsUpdate = true;
        }
        rig.flashlightConeMat.uniforms.uOpacity.value = (lightsTarget ? 0.015 : 0.026) * lowFlicker;
        rig.flashlightConeMat.uniforms.uTime.value = tSec;
        if (rig.flashlightLensMat) {
          rig.flashlightLensMat.emissiveIntensity = flashActive ? 2.6 * lowFlicker : 0.08;
        }
        if (rig.flashlightLedMat) {
          const ledHex = p.battery <= 20 ? 0xef4444 : flashActive ? 0x10b981 : 0x475569;
          rig.flashlightLedMat.color.setHex(ledHex);
          rig.flashlightLedMat.emissive.setHex(ledHex);
          rig.flashlightLedMat.emissiveIntensity = flashActive ? 1.65 : 0.25;
        }
        if (rig.flashlightFlare) {
          rig.flashlightFlare.visible = beamVisible;
          rig.flashlightFlare.material.opacity = 0.36 * lowFlicker;
        }

        const isSteady = !p.alive || p.hidingSpotId !== null || p.climbingRigId !== null;
        const bobY = !isSteady ? Math.sin(p.bobDistance * 3.1) * (p.isSprinting ? 0.048 : 0.028) : 0;
        const bobX = !isSteady ? Math.cos(p.bobDistance * 1.55) * 0.018 : 0;
        const shakeAmt = p.trauma * p.trauma * 0.05;
        const shakeYaw = (Math.sin(tSec * 53 + i) * 0.5 + Math.cos(tSec * 37) * 0.5) * shakeAmt;
        const shakePitch = (Math.cos(tSec * 47 + i) * 0.5 + Math.sin(tSec * 29) * 0.5) * shakeAmt;

        const baseEyeY = Number.isFinite(p.y) ? p.y : p.isKeyHunter ? KEY_EYE_HEIGHT : PLAYER_EYE_HEIGHT;
        const eyeY = p.alive ? baseEyeY + bobY : 0.48;
        const roll = p.alive ? 0 : 0.35;
        if (i === 0 && this.renderer.xr.isPresenting) {
          rig.xrRig.position.set(p.x, Math.max(0, eyeY - PLAYER_EYE_HEIGHT), p.z);
          rig.xrRig.rotation.set(0, p.yaw, 0);
        } else {
          rig.xrRig.position.set(0, 0, 0);
          rig.xrRig.rotation.set(0, 0, 0);
          rig.camera.position.set(p.x, eyeY, p.z);
          rig.camera.rotation.set(p.pitch + shakePitch, p.yaw + shakeYaw, roll, 'YXZ');
        }

        const baseFov = this.settings.platformMode === 'vr' && this.settings.fov === 85 ? 96 : this.settings.fov;
        const targetFov = p.isKeyHunter ? baseFov + 6 : p.isSprinting ? baseFov + 7 : p.isSneaking ? baseFov - 4 : baseFov;
        rig.camera.fov += (targetFov - rig.camera.fov) * (1 - Math.exp(-8 * dt));

        const showGun = p.alive && !p.isKeyHunter && p.hasGun && p.activeSlot >= 2 && !p.hidingSpotId;
        for (const wk of Object.keys(rig.weaponMeshes) as WeaponKind[]) {
          rig.weaponMeshes[wk].visible = showGun && p.activeWeapon === wk;
        }
        rig.keyClawRig.visible = p.alive && p.isKeyHunter;
        if (rig.keyClawRig.visible) {
          rig.keyClawRig.position.z = -p.recoil * 0.38;
        }
        rig.handFlashlight.visible = p.alive && !p.isKeyHunter && !showGun && !p.hidingSpotId;
        rig.handsRig.group.visible = p.alive && !p.isKeyHunter && !showGun && !p.hidingSpotId;

        // Animate articulated real left & right hands independently (WebXR 6-DOF controllers/XRHand & VR Free-Hand)
        const heldPropRight = p.grabbedPropId
          ? sim.movableProps.find((m) => m.id === p.grabbedPropId) ?? null
          : null;
        const heldPropLeft = p.leftGrabbedPropId
          ? sim.movableProps.find((m) => m.id === p.leftGrabbedPropId) ?? null
          : null;
        const vrLX = i === 0 ? this.vrHandState.left.x : 0;
        const vrLY = i === 0 ? this.vrHandState.left.y : 0;
        const vrLZ = i === 0 ? this.vrHandState.left.z : 0;
        const vrRX = i === 0 ? this.vrHandState.right.x : 0;
        const vrRY = i === 0 ? this.vrHandState.right.y : 0;
        const vrRZ = i === 0 ? this.vrHandState.right.z : 0;
        const leftTracked = i === 0 && this.renderer.xr.isPresenting ? this.vrHandState.leftTrackedPos : null;
        const rightTracked = i === 0 && this.renderer.xr.isPresenting ? this.vrHandState.rightTrackedPos : null;
        const wristTorchMode =
          i === 0 &&
          (this.vrFreeHandMode ||
            this.settings.platformMode === 'vr' ||
            this.renderer.xr.isPresenting ||
            Boolean(heldPropLeft) ||
            Math.abs(vrLX) > 0.02 ||
            Math.abs(vrLY) > 0.02 ||
            vrLZ > 0.02);

        if (rig.handsRig.group.visible) {
          const handBreath = Math.sin(tSec * 2.5 + i) * 0.006;
          const reachFracR = heldPropRight ? 0.65 : Math.min(1, p.handReachTimer * 3.8);
          const reachFracL = heldPropLeft ? 0.65 : Math.min(1, p.leftHandReachTimer * 3.8);

          const reachScale = i === 0 ? this.settings.vrReachScale : 1.0;
          const vrLXScaled = vrLX * reachScale;
          const vrLYScaled = vrLY * reachScale;
          const vrLZScaled = vrLZ * reachScale;
          const vrRXScaled = vrRX * reachScale;
          const vrRYScaled = vrRY * reachScale;
          const vrRZScaled = vrRZ * reachScale;
          if (leftTracked && this.vrHandState.leftTrackedQuat) {
            rig.camera.updateMatrix();
            _vrInvMat4.copy(rig.camera.matrix).invert();
            _vrVec.set(leftTracked.x, leftTracked.y, leftTracked.z);
            _vrQuat.set(
              this.vrHandState.leftTrackedQuat.x,
              this.vrHandState.leftTrackedQuat.y,
              this.vrHandState.leftTrackedQuat.z,
              this.vrHandState.leftTrackedQuat.w,
            );
            _vrMat4.compose(_vrVec, _vrQuat, _scale);
            _vrLocalMat4.multiplyMatrices(_vrInvMat4, _vrMat4);
            _vrLocalMat4.decompose(_vrVec, _vrQuat, _scale);
            rig.handsRig.leftArm.position.copy(_vrVec);
            rig.handsRig.leftArm.quaternion.copy(_vrQuat);
            rig.handFlashlight.position.copy(_vrVec);
            rig.handFlashlight.quaternion.copy(_vrQuat);
          } else {
            rig.handsRig.leftArm.position.set(
              -0.235 + reachFracL * 0.05 + vrLXScaled * 0.72,
              -0.21 + handBreath + reachFracL * 0.04 + vrLYScaled * 0.68,
              -0.34 - reachFracL * 0.24 - vrLZScaled * 0.85,
            );
            rig.handsRig.leftArm.rotation.set(
              0.14 - reachFracL * 0.22 + vrLY * 0.95,
              -0.02 - vrLX * 1.15,
              0.2 - reachFracL * 0.1 - vrLX * 0.26,
            );
            if (wristTorchMode) {
              // Mount torch cleanly onto left outer forearm cuff so palm & fingers stay completely free to pick objects
              rig.handFlashlight.position.set(
                -0.285 + vrLXScaled * 0.72,
                -0.145 + handBreath + vrLYScaled * 0.68,
                -0.29 - vrLZScaled * 0.85,
              );
              rig.handFlashlight.rotation.set(0.08 + vrLY * 0.85, -0.1 - vrLX * 1.05, 0);
            } else {
              rig.handFlashlight.position.set(
                -0.235 + vrLXScaled * 0.72,
                -0.185 + handBreath + vrLYScaled * 0.68,
                -0.405 - vrLZScaled * 0.85,
              );
              rig.handFlashlight.rotation.set(0.08 + vrLY * 0.9, -0.12 - vrLX * 1.1, 0);
            }
          }

          if (rightTracked && this.vrHandState.rightTrackedQuat) {
            rig.camera.updateMatrix();
            _vrInvMat4.copy(rig.camera.matrix).invert();
            _vrVec.set(rightTracked.x, rightTracked.y, rightTracked.z);
            _vrQuat.set(
              this.vrHandState.rightTrackedQuat.x,
              this.vrHandState.rightTrackedQuat.y,
              this.vrHandState.rightTrackedQuat.z,
              this.vrHandState.rightTrackedQuat.w,
            );
            _vrMat4.compose(_vrVec, _vrQuat, _scale);
            _vrLocalMat4.multiplyMatrices(_vrInvMat4, _vrMat4);
            _vrLocalMat4.decompose(_vrVec, _vrQuat, _scale);
            rig.handsRig.rightArm.position.copy(_vrVec);
            rig.handsRig.rightArm.quaternion.copy(_vrQuat);
          } else {
            rig.handsRig.rightArm.position.set(
              0.255 - reachFracR * 0.08 + vrRXScaled * 0.72,
              -0.21 - handBreath + reachFracR * 0.05 + vrRYScaled * 0.68,
              -0.36 - reachFracR * 0.26 - vrRZScaled * 0.85,
            );
            rig.handsRig.rightArm.rotation.set(
              0.12 - reachFracR * 0.24 + vrRY * 0.95,
              0.02 - vrRX * 1.15,
              -0.22 + reachFracR * 0.14 - vrRX * 0.28,
            );
          }

          const lCurl = heldPropLeft
            ? 1.08
            : reachFracL > 0.1
              ? 0.72
              : i === 0
                ? wristTorchMode
                  ? this.vrHandState.left.curl
                  : 0.95
                : 0.95;
          for (let fi = 0; fi < rig.handsRig.leftFingers.length; fi++) {
            const f = rig.handsRig.leftFingers[fi];
            f.rotation.x = -lCurl * 0.65;
            const mid = f.children[2] as THREE.Group | undefined;
            if (mid) mid.rotation.x = -lCurl * 0.9;
          }
          rig.handsRig.leftThumb.rotation.x = -lCurl * 0.45;

          const curl = heldPropRight ? 1.08 : reachFracR > 0.1 ? 0.72 : i === 0 ? this.vrHandState.right.curl : 0.32;
          for (let fi = 0; fi < rig.handsRig.rightFingers.length; fi++) {
            const f = rig.handsRig.rightFingers[fi];
            f.rotation.x = -curl * 0.65;
            const mid = f.children[2] as THREE.Group | undefined;
            if (mid) mid.rotation.x = -curl * 0.9;
          }
          rig.handsRig.rightThumb.rotation.x = -curl * 0.45;
        } else if (showGun && i === 0) {
          const activeGunMesh = rig.weaponMeshes[p.activeWeapon];
          if (rightTracked && this.vrHandState.rightTrackedQuat) {
            rig.camera.updateMatrix();
            _vrInvMat4.copy(rig.camera.matrix).invert();
            _vrVec.set(rightTracked.x, rightTracked.y, rightTracked.z);
            _vrQuat.set(
              this.vrHandState.rightTrackedQuat.x,
              this.vrHandState.rightTrackedQuat.y,
              this.vrHandState.rightTrackedQuat.z,
              this.vrHandState.rightTrackedQuat.w,
            );
            _vrMat4.compose(_vrVec, _vrQuat, _scale);
            _vrLocalMat4.multiplyMatrices(_vrInvMat4, _vrMat4);
            _vrLocalMat4.decompose(_vrVec, _vrQuat, _scale);
            activeGunMesh.position.copy(_vrVec);
            activeGunMesh.quaternion.copy(_vrQuat);
          } else {
            activeGunMesh.position.set(0.23 + vrRX * 0.55, -0.22 + vrRY * 0.5, -0.38 - vrRZ * 0.35);
            activeGunMesh.rotation.set(0.02 + vrRY * 0.8, 0.05 - vrRX * 0.95, 0);
          }
        }

        // Aim Flashlight Beam dynamically from Left Hand pose in VR / Free-Hand mode
        if (i === 0) {
          if (leftTracked && this.vrHandState.leftTrackedQuat) {
            _vrVec.copy(rig.handFlashlight.position);
            _vrTargetVec.set(0, 0, -14).applyQuaternion(rig.handFlashlight.quaternion).add(_vrVec);
            rig.flashlightSpot.position.copy(_vrVec);
            rig.flashlightTarget.position.copy(_vrTargetVec);
            rig.flashlightCone.position.copy(_vrVec);
            rig.flashlightCone.quaternion.copy(rig.handFlashlight.quaternion);
            rig.flashlightDust.position.copy(_vrVec);
            rig.flashlightDust.quaternion.copy(rig.handFlashlight.quaternion);
          } else {
            const aimSpotX = (wristTorchMode ? -0.265 : -0.21) + vrLX * 0.68;
            const aimSpotY = (wristTorchMode ? -0.145 : -0.165) + vrLY * 0.65;
            const aimSpotZ = (wristTorchMode ? -0.45 : -0.545) - vrLZ * 0.85;
            _vrTargetVec.set(vrLX * 9.5, -0.04 + vrLY * 8.5, -14.0);
            rig.flashlightSpot.position.set(aimSpotX, aimSpotY, aimSpotZ);
            rig.flashlightTarget.position.copy(_vrTargetVec);
            _vrVec.set(aimSpotX, aimSpotY, aimSpotZ);
            _vrTargetVec.sub(_vrVec).normalize();
            _vrQuat.setFromUnitVectors(_negZ, _vrTargetVec);
            rig.flashlightCone.position.set(aimSpotX, aimSpotY, aimSpotZ);
            rig.flashlightCone.quaternion.copy(_vrQuat);
            rig.flashlightDust.position.set(aimSpotX, aimSpotY, aimSpotZ);
            rig.flashlightDust.quaternion.copy(_vrQuat);
          }

          // Update subtle VR Hand Aim Rays & Reticles when VR / Free-Hand Mode is active
          const showVrRays =
            this.settings.vrShowRays &&
            sim.phase === 'playing' &&
            rig.handsRig.group.visible &&
            (this.settings.platformMode === 'vr' ||
              this.vrFreeHandMode ||
              this.renderer.xr.isPresenting ||
              Math.abs(vrLX) > 0.02 ||
              Math.abs(vrLY) > 0.02 ||
              vrLZ > 0.02 ||
              Math.abs(vrRX) > 0.02 ||
              Math.abs(vrRY) > 0.02 ||
              vrRZ > 0.02);

          if (showVrRays) {
            rig.camera.updateMatrixWorld();
            rig.handsRig.group.updateMatrixWorld(true);
            const updateRayAndReticle = (
              hand: 'left' | 'right',
              armGroup: THREE.Group,
              ray: THREE.Line,
              reticle: THREE.Mesh,
              held: boolean,
              baseColor: number,
            ) => {
              if (held) {
                ray.visible = false;
                reticle.visible = false;
                return null;
              }
              _vrVec.set(0, 0, -0.1).applyMatrix4(armGroup.matrixWorld);
              armGroup.getWorldQuaternion(_vrQuat);
              _vrTargetVec.copy(_negZ).applyQuaternion(_vrQuat).normalize();
              const pick = findHandPickTarget(
                sim,
                p,
                { x: _vrVec.x, y: _vrVec.y, z: _vrVec.z },
                { x: _vrTargetVec.x, y: _vrTargetVec.y, z: _vrTargetVec.z },
              );
              const beamDist = pick ? Math.min(3.8, Math.max(0.25, pick.dist)) : 1.5;
              if (pick) {
                _rayTargetPos.set(pick.x, pick.y, pick.z);
              } else {
                _rayTargetPos.copy(_vrVec).addScaledVector(_vrTargetVec, beamDist);
              }
              const posAttr = ray.geometry.getAttribute('position') as THREE.BufferAttribute;
              posAttr.setXYZ(0, _vrVec.x, _vrVec.y, _vrVec.z);
              posAttr.setXYZ(1, _rayTargetPos.x, _rayTargetPos.y, _rayTargetPos.z);
              posAttr.needsUpdate = true;
              ray.visible = true;
              const rayMat = ray.material as THREE.LineBasicMaterial;
              const retMat = reticle.material as THREE.MeshBasicMaterial;
              rayMat.color.setHex(pick ? 0x34d399 : baseColor);
              rayMat.opacity = pick ? 0.78 : 0.36;
              retMat.color.setHex(pick ? 0x34d399 : baseColor);
              reticle.position.copy(_rayTargetPos);
              reticle.lookAt(rig.camera.getWorldPosition(_vrVec));
              reticle.scale.setScalar(pick ? 1.45 + Math.sin(tSec * 8) * 0.15 : 0.85);
              reticle.visible = true;
              return pick ? pick.label : null;
            };

            this.leftHandHoverLabel = updateRayAndReticle(
              'left',
              rig.handsRig.leftArm,
              rig.leftHandRay,
              rig.leftHandReticle,
              Boolean(heldPropLeft),
              0x38bdf8,
            );
            this.rightHandHoverLabel = updateRayAndReticle(
              'right',
              rig.handsRig.rightArm,
              rig.rightHandRay,
              rig.rightHandReticle,
              Boolean(heldPropRight),
              0xfbbf24,
            );
          } else {
            rig.leftHandRay.visible = false;
            rig.leftHandReticle.visible = false;
            rig.rightHandRay.visible = false;
            rig.rightHandReticle.visible = false;
            this.leftHandHoverLabel = null;
            this.rightHandHoverLabel = null;
          }
        }

        rig.viewModelGroup.position.set(bobX * 0.55, -Math.abs(bobY) * 0.35, p.recoil * 0.09);
        rig.viewModelGroup.rotation.x = p.recoil * 0.22;

        const flashVisible = p.muzzleFlashTimer > 0 && !p.isKeyHunter;
        const wColor = WEAPON_DEFS[p.activeWeapon]?.colorHex ?? 0x38bdf8;
        (rig.muzzleFlashMesh.material as THREE.MeshBasicMaterial).color.setHex(wColor);
        rig.muzzleLight.color.setHex(wColor);
        rig.muzzleFlashMesh.visible = flashVisible;
        rig.muzzleFlashMesh.rotation.z = tSec * 30;
        rig.muzzleLight.intensity = flashVisible ? 9 : 0;

        rig.avatar.visible = sim.localSplitCount > 1 && !p.hidingSpotId && !p.isKeyHunter;
        rig.avatar.position.set(p.x, p.alive ? Math.max(0, baseEyeY - PLAYER_EYE_HEIGHT) : 0.18, p.z);
        rig.avatar.rotation.set(p.alive ? 0 : -Math.PI * 0.46, p.yaw, 0);
        rig.avatar.scale.y = p.isSneaking ? 0.68 : 1.0;

        rig.keyAvatar.visible = sim.localSplitCount > 1 && p.isKeyHunter;
        rig.keyAvatar.position.set(p.x, 0.14 + Math.sin(tSec * 2.8) * 0.08, p.z);
        rig.keyAvatar.rotation.y = p.yaw;
      }

      // Sync Autonomous Bot / Squadmate Avatars (Players 5..10 + extra slots beyond local split-screen)
      this.botAvatars.forEach((bRig, bi) => {
        const bp = sim.players[bi];
        if (!bp || bi >= sim.playerCount) {
          bRig.group.visible = false;
          return;
        }
        bRig.group.visible = !bp.hidingSpotId;
        bRig.crewGroup.visible = !bp.isKeyHunter;
        bRig.keyGroup.visible = bp.isKeyHunter;
        bRig.group.position.set(bp.x, bp.alive ? 0 : 0.18, bp.z);
        bRig.group.rotation.set(bp.alive ? 0 : -Math.PI * 0.46, bp.yaw, 0);
        bRig.crewGroup.scale.y = bp.isSneaking ? 0.68 : 1.0;
      });

      // 3D Camera-Lock Jumpscare Lunge onto screaming Key-Face
      const jsChaser =
        sim.jumpscareTimer > 0 && sim.jumpscareChaserId && sim.jumpscareChaserId !== 'key-player'
          ? sim.chasers.find((c) => c.id === sim.jumpscareChaserId) ?? null
          : null;
      const jsKeyPlayer =
        sim.jumpscareTimer > 0 && sim.jumpscareChaserId === 'key-player'
          ? sim.players.find((pl) => pl.isKeyHunter) ?? null
          : null;
      if (jsChaser) {
        const cam = this.playerRigs[0].camera;
        const faceY = 1.62 * jsChaser.scale;
        const dirX = -Math.sin(jsChaser.yaw);
        const dirZ = -Math.cos(jsChaser.yaw);
        const camDist = 1.62;
        const jx = Math.sin(tSec * 72) * 0.11;
        const jy = Math.cos(tSec * 58) * 0.095;
        cam.position.set(jsChaser.x + dirX * camDist + jx, faceY - 0.12 + jy, jsChaser.z + dirZ * camDist);
        cam.lookAt(jsChaser.x, faceY - 0.04, jsChaser.z);
        cam.fov = 48;
        this.jumpscareSpot.position.set(jsChaser.x + dirX * 1.15, faceY + 0.15, jsChaser.z + dirZ * 1.15);
        this.jumpscareSpot.intensity = 34 + Math.sin(tSec * 55) * 14;
        const jsRig = this.chaserRigs.get(jsChaser.id);
        if (jsRig) {
          jsRig.jawGroup.rotation.x = 0.88 + Math.sin(tSec * 38) * 0.08;
          jsRig.headGroup.rotation.z = Math.sin(tSec * 28) * 0.14;
        }
      } else if (jsKeyPlayer && !sim.players[0].isKeyHunter) {
        const cam = this.playerRigs[0].camera;
        const faceY = 3.7;
        const dirX = -Math.sin(jsKeyPlayer.yaw);
        const dirZ = -Math.cos(jsKeyPlayer.yaw);
        cam.position.set(jsKeyPlayer.x + dirX * 1.7, faceY - 0.12, jsKeyPlayer.z + dirZ * 1.7);
        cam.lookAt(jsKeyPlayer.x, faceY, jsKeyPlayer.z);
        cam.fov = 48;
        this.jumpscareSpot.position.set(jsKeyPlayer.x + dirX * 1.1, faceY, jsKeyPlayer.z + dirZ * 1.1);
        this.jumpscareSpot.intensity = 34 + Math.sin(tSec * 55) * 14;
      } else {
        this.jumpscareSpot.intensity = 0;
      }
    }

    // 2b. Sync Escape Guide NPC, Waypoint Beacon, Movable Props, Pressure Plates & Online Crewmates
    this.guideRig.guideArm.rotation.x = Math.sin(tSec * 2.4) * 0.18;
    this.guideRig.haloRing.rotation.z = tSec * 1.5;

    this.waypointRig.group.visible = !isTitle;
    this.waypointRig.group.position.set(sim.guide.waypointX, 0, sim.guide.waypointZ);
    this.waypointRig.diamond.rotation.y = tSec * 2.4;
    this.waypointRig.diamond.position.y = 2.6 + Math.sin(tSec * 3.0) * 0.18;
    this.waypointRig.ring.scale.setScalar(1 + Math.sin(tSec * 3.5) * 0.08);

    for (const mp of sim.movableProps) {
      const mesh = this.movablePropMeshes.get(mp.id);
      if (!mesh) continue;
      mesh.position.set(mp.x, mp.y, mp.z);
      mesh.rotation.y = mp.rotationY;
    }

    for (const plate of sim.pressurePlates) {
      const rig = this.pressurePlateRigs.get(plate.id);
      if (!rig) continue;
      if (this.plateLastActivated.get(plate.id) !== plate.activated) {
        this.plateLastActivated.set(plate.id, plate.activated);
        const hex = plate.activated ? 0x10b981 : 0xf59e0b;
        rig.padMat.color.setHex(hex);
        rig.padMat.emissive.setHex(hex);
        rig.padMat.emissiveIntensity = plate.activated ? 1.85 : 0.75;
        rig.ringMat.color.setHex(plate.activated ? 0x34d399 : 0xfacc15);
        rig.ringMat.emissive.setHex(hex);
        rig.padMesh.position.y = plate.activated ? 0.08 : 0.15;
      }
    }

    // Online & LAN Remote Crewmates / Key Hunter Sync
    this.activePeerIdsScratch.clear();
    for (const peer of this.remotePeers) {
      this.activePeerIdsScratch.add(peer.id);
      let rig = this.remotePeerRigs.get(peer.id);
      if (!rig) {
        rig = buildRemoteCrewmateAvatar('#38bdf8', this.textures.contactShadow);
        this.scene.add(rig.group);
        this.remotePeerRigs.set(peer.id, rig);
      }
      const distToLocal = Math.hypot(peer.x - p1x, peer.z - p1z);
      rig.group.visible = !isTitle && distToLocal > 0.75;
      rig.crewGroup.visible = !peer.isKeyHunter;
      rig.keyGroup.visible = Boolean(peer.isKeyHunter);
      rig.group.position.set(
        peer.x,
        peer.isKeyHunter ? 0.14 : peer.alive ? Math.max(0, peer.y - PLAYER_EYE_HEIGHT) : 0.18,
        peer.z,
      );
      rig.group.rotation.set(peer.alive ? 0 : -Math.PI * 0.46, peer.yaw, 0);
      rig.speakingHalo.visible = peer.speaking;
      rig.torchLight.intensity = peer.flashlightOn && peer.alive && !peer.isKeyHunter ? 48 : 0;
    }
    this.remotePeerRigs.forEach((rig, id) => {
      if (!this.activePeerIdsScratch.has(id)) {
        rig.group.visible = false;
      }
    });

    // 3. Drawers, Locked Blast Doors, Climbing Fuses, and Story Tape Reels
    for (const drawer of sim.drawers) {
      const rig = this.drawerGroups.get(drawer.id);
      if (rig) {
        rig.group.position.z = rig.baseLocalZ + drawer.openProgress * 0.48;
      }
    }

    for (const door of sim.doors) {
      const rig = this.doorRigs.get(door.id);
      if (!rig) continue;
      const slideDist = door.openProgress * (rig.halfWidth * 0.94);
      rig.leftLeaf.position.x = -rig.halfWidth * 0.5 - slideDist;
      rig.rightLeaf.position.x = rig.halfWidth * 0.5 + slideDist;
      if (this.doorLastLocked.get(door.id) !== door.locked) {
        this.doorLastLocked.set(door.id, door.locked);
        const statusHex = door.locked ? 0xef4444 : 0x10b981;
        rig.statusMat.color.setHex(statusHex);
        rig.statusMat.emissive.setHex(statusHex);
      }
    }

    for (const cRig of sim.climbRigs) {
      const vis = this.climbVisuals.get(cRig.id);
      if (!vis) continue;
      vis.fuseGroup.visible = !cRig.fuseCollected;
      if (!cRig.fuseCollected) {
        vis.fuseGroup.rotation.y = tSec * 2.2;
        vis.fuseGroup.position.y = cRig.topY + 1.05 + Math.sin(tSec * 3.0) * 0.09;
      }
    }

    for (const log of sim.storyLogs) {
      const rig = this.storyLogRigs.get(log.id);
      if (!rig) continue;
      if (log.played) {
        rig.reelLeft.rotation.y = tSec * 3.5;
        rig.reelRight.rotation.y = tSec * 3.5;
      }
      if (this.logLastPlayed.get(log.id) !== log.played) {
        this.logLastPlayed.set(log.id, log.played);
        const ledHex = log.played ? 0x10b981 : 0xef4444;
        rig.ledMat.color.setHex(ledHex);
        rig.ledMat.emissive.setHex(ledHex);
      }
    }

    // 4. Ship Task Consoles, Power Room Charger Ring, Interactive Wall Switches, Swaying Wires & Turbines
    for (const task of sim.tasks) {
      const rig = this.taskRigs.get(task.id);
      if (!rig) continue;
      rig.holoOrb.rotation.y = tSec * 1.6;
      rig.holoOrb.position.y = 2.86 + Math.sin(tSec * 2.5) * 0.08;
      if (this.taskLastCompleted.get(task.id) !== task.completed) {
        this.taskLastCompleted.set(task.id, task.completed);
        const beaconHex = task.completed ? 0x10b981 : task.accentHex;
        rig.beaconMat.color.setHex(beaconHex);
        rig.beaconMat.emissive.setHex(beaconHex);
        rig.beaconMat.emissiveIntensity = task.completed ? 2.2 : 1.5;
      }
    }
    this.chargerRig.ringMesh.position.y = 2.32 + Math.sin(tSec * 2.2) * 0.06;

    for (const sw of sim.switches) {
      const rig = this.switchRigs.get(sw.id);
      if (!rig) continue;
      if (this.switchLastOn.get(sw.id) !== sw.isOn) {
        this.switchLastOn.set(sw.id, sw.isOn);
        const leverRot = sw.isOn ? -0.58 : 0.58;
        const ledHex = sw.isOn ? 0x10b981 : 0xef4444;
        for (const lever of rig.levers) {
          lever.rotation.x = leverRot;
        }
        for (const mat of rig.ledMats) {
          mat.color.setHex(ledHex);
          mat.emissive.setHex(ledHex);
          mat.emissiveIntensity = sw.isOn ? 2.1 : 1.3;
        }
      }
    }

    for (let wi = 0; wi < this.swayingWireGroups.length; wi++) {
      const wg = this.swayingWireGroups[wi];
      const phase = (wg.userData.swayPhase as number) || 0;
      const amp = (wg.userData.swayAmp as number) || 0.05;
      wg.rotation.z = Math.sin(tSec * 1.45 + phase) * amp;
      wg.rotation.x = Math.cos(tSec * 1.15 + phase * 1.3) * amp * 0.68;
    }

    for (let ti = 0; ti < this.spinningTurbineHubs.length; ti++) {
      this.spinningTurbineHubs[ti].rotation.z = tSec * 2.8 + ti;
    }

    for (let bi = 0; bi < this.blinkingLedNodes.length; bi++) {
      const node = this.blinkingLedNodes[bi];
      node.mat.emissiveIntensity = Math.sin(tSec * 4.5 + node.phase) > -0.15 ? 1.85 : 0.22;
    }

    if (tSec > this.nextSparkTime && this.wireSparkTips.length > 0 && sim.phase === 'playing') {
      this.nextSparkTime = tSec + 0.55;
      const tip = this.wireSparkTips[Math.floor((tSec * 13) % this.wireSparkTips.length)];
      tip.getWorldPosition(_vec3);
      this.spawnBurst(_vec3.x, _vec3.y, _vec3.z, 0xfacc15, 5);
    }

    // 5. Loot visibility & gentle pedestal spin for open-world Armory guns
    for (const item of sim.loot) {
      const mesh = this.lootMeshes.get(item.id);
      if (!mesh) continue;
      let containerOpen = true;
      if (item.drawerId) {
        const parentDrawer = this.drawerById.get(item.drawerId);
        containerOpen = Boolean(parentDrawer && parentDrawer.openProgress > 0.02);
      } else {
        mesh.rotation.y = tSec * 1.35;
      }
      mesh.visible = !item.collected && containerOpen;
    }

    // 6. SUPER-BIG Key-Face Chasers animation (distance culled + state-cached + 4-light pool)
    const hideAllChasers = sim.matchVariant === 'become_key';
    const checkCull = !isTitle && sim.localSplitCount === 1;
    for (let idx = 0; idx < sim.chasers.length; idx++) {
      const chaser = sim.chasers[idx];
      const rig = this.chaserRigs.get(chaser.id);
      if (!rig) continue;
      if (hideAllChasers) {
        rig.group.visible = false;
        continue;
      }

      if (chaser.state === 'ko') {
        rig.lastMode = 'ko';
        if (chaser.koTimer <= 0) {
          rig.group.visible = false;
          continue;
        }
        rig.group.visible = true;
        const p = chaser.koTimer / 0.45;
        rig.group.scale.setScalar(Math.max(0.05, p * chaser.scale));
        rig.group.rotation.x = (1 - p) * 1.2;
        continue;
      }

      const isJumpscareTarget = sim.jumpscareTimer > 0 && sim.jumpscareChaserId === chaser.id;
      if (checkCull && !isJumpscareTarget && !isWithinCullRadiusSq(chaser.x, chaser.z, p1x, p1z, 84 * 84)) {
        rig.group.visible = false;
        continue;
      }

      rig.group.visible = true;
      rig.group.scale.setScalar(chaser.scale);

      const hoverBob = 0.14 + Math.sin(tSec * 2.6 + idx * 1.4) * 0.11;
      rig.group.position.set(chaser.x, hoverBob, chaser.z);
      rig.group.rotation.y = chaser.yaw;
      rig.group.rotation.z = Math.sin(tSec * 2.1 + idx) * (chaser.state === 'chase' ? 0.065 : 0.025);
      rig.group.rotation.x = chaser.state === 'windup' ? -0.18 : chaser.state === 'chase' ? -0.06 : 0;

      // Articulated horror head tilt/twitch & gaping jaw kinematics
      if (!isJumpscareTarget) {
        rig.headGroup.rotation.z = chaser.headTwitch ?? 0;
        rig.headGroup.rotation.x =
          chaser.state === 'windup' ? -0.22 : chaser.state === 'chase' ? -0.08 : 0;
        rig.jawGroup.rotation.x = (chaser.jawOpen ?? 0) * 0.82;
      }

      const mode = computeChaserVisualMode(chaser);
      const modeChanged = rig.lastMode !== mode;
      if (modeChanged) {
        rig.lastMode = mode;
        if (mode === 'hit') {
          rig.visorMat.emissive.setHex(0xffffff);
          rig.visorMat.emissiveIntensity = 4.2;
          rig.coreMat.emissive.setHex(0xffffff);
          rig.coreMat.emissiveIntensity = 2.0;
          for (const fl of rig.eyeFlares) {
            fl.material.color.setHex(0xffffff);
            fl.material.opacity = 0.95;
            fl.scale.set(0.32, 0.24, 1);
          }
          for (const bm of rig.brassMats) {
            bm.emissive.setHex(0xffffff);
            bm.emissiveIntensity = 0.55;
          }
        } else if (mode === 'windup') {
          rig.visorMat.emissive.setHex(0xff1e1e);
          rig.visorMat.emissiveIntensity = 4.5;
          rig.coreMat.emissive.setHex(0xef4444);
          rig.coreMat.emissiveIntensity = 2.4;
          for (const fl of rig.eyeFlares) {
            fl.material.color.setHex(0xff2222);
            fl.material.opacity = 1.0;
            fl.scale.set(0.36, 0.26, 1);
          }
          for (const bm of rig.brassMats) {
            bm.color.setHex(0xef4444);
            bm.emissive.setHex(0x991b1b);
            bm.emissiveIntensity = 0.9;
          }
        } else if (mode === 'alert') {
          rig.visorMat.emissive.setHex(0xff1a1a);
          rig.visorMat.emissiveIntensity = 3.5;
          rig.coreMat.emissive.setHex(0xef4444);
          rig.coreMat.emissiveIntensity = 1.75;
          for (const fl of rig.eyeFlares) {
            fl.material.color.setHex(0xff1a1a);
            fl.material.opacity = 0.92;
            fl.scale.set(0.32, 0.24, 1);
          }
          for (let bi = 0; bi < rig.brassMats.length; bi++) {
            const bm = rig.brassMats[bi];
            bm.color.setHex(bi === 2 ? 0x991b1b : 0xdc2626);
            bm.emissive.setHex(0x991b1b);
          }
        } else if (mode === 'stun') {
          rig.visorMat.emissive.setHex(0x38bdf8);
          rig.visorMat.emissiveIntensity = 1.6;
          rig.coreMat.emissive.setHex(0x38bdf8);
          rig.coreMat.emissiveIntensity = 1.1;
          for (const fl of rig.eyeFlares) {
            fl.material.color.setHex(0x38bdf8);
            fl.material.opacity = 0.55;
            fl.scale.set(0.2, 0.14, 1);
          }
          for (let bi = 0; bi < rig.brassMats.length; bi++) {
            const bm = rig.brassMats[bi];
            bm.color.setHex(bi === 2 ? rig.trimBrassHex : rig.baseBrassHex);
            bm.emissive.setHex(0x000000);
            bm.emissiveIntensity = 0;
          }
        } else if (mode === 'hunt') {
          rig.visorMat.emissive.setHex(0xff6b00);
          rig.coreMat.emissive.setHex(0xf97316);
          rig.coreMat.emissiveIntensity = 0.85;
          for (const fl of rig.eyeFlares) {
            fl.material.color.setHex(0xff7b00);
            fl.material.opacity = 0.85;
            fl.scale.set(0.27, 0.2, 1);
          }
          for (let bi = 0; bi < rig.brassMats.length; bi++) {
            const bm = rig.brassMats[bi];
            bm.color.setHex(bi === 2 ? rig.trimBrassHex : rig.baseBrassHex);
            bm.emissive.setHex(0x7c2d12);
            bm.emissiveIntensity = 0.25;
          }
        } else {
          rig.visorMat.emissive.setHex(rig.baseEmissiveHex);
          rig.visorMat.emissiveIntensity = 0.95;
          rig.coreMat.emissive.setHex(rig.baseEmissiveHex);
          rig.coreMat.emissiveIntensity = 0.36;
          for (const fl of rig.eyeFlares) {
            fl.material.color.setHex(rig.baseEmissiveHex);
            fl.material.opacity = 0.68;
            fl.scale.set(0.22, 0.16, 1);
          }
          for (let bi = 0; bi < rig.brassMats.length; bi++) {
            const bm = rig.brassMats[bi];
            bm.color.setHex(bi === 2 ? rig.trimBrassHex : rig.baseBrassHex);
            bm.emissive.setHex(0x000000);
            bm.emissiveIntensity = 0;
          }
        }
      }

      if (mode === 'alert') {
        const pulse = 0.72 + Math.sin(tSec * 12) * 0.25;
        for (let bi = 0; bi < rig.brassMats.length; bi++) {
          rig.brassMats[bi].emissiveIntensity = pulse;
        }
      } else if (mode === 'hunt') {
        rig.visorMat.emissiveIntensity = 2.1 + Math.sin(tSec * 8) * 0.45;
      }
    }

    // Update fixed 4-light pool onto the nearest Key-Faces within 46m (intensity=0 keeps light count static)
    const lightAssignments = hideAllChasers
      ? []
      : assignNearestChaserLights(
          sim.chasers,
          this.chaserBaseEmissiveById,
          p1x,
          p1z,
          tSec,
          this.chaserLightPool.length,
          46 * 46,
        );
    for (let li = 0; li < this.chaserLightPool.length; li++) {
      const pl = this.chaserLightPool[li];
      const assign = lightAssignments[li];
      if (assign) {
        pl.position.set(assign.x, assign.y, assign.z);
        pl.color.setHex(assign.colorHex);
        pl.intensity = assign.intensity;
      } else {
        pl.intensity = 0;
      }
    }

    // 7. Escape Pod Airlock & 6 Ship Task Beacons
    const slideDist = sim.exitDoor.openProgress * (sim.exitDoor.width * 0.46);
    this.exitDoorRig.leftLeaf.position.x = -sim.exitDoor.width * 0.25 - slideDist;
    this.exitDoorRig.rightLeaf.position.x = sim.exitDoor.width * 0.25 + slideDist;
    if (this.lastExitUnlocked !== sim.exitDoor.unlocked) {
      this.lastExitUnlocked = sim.exitDoor.unlocked;
      this.exitDoorRig.beaconLight.color.setHex(sim.exitDoor.unlocked ? 0x10b981 : 0x38bdf8);
    }

    for (let i = 0; i < 6; i++) {
      const mat = this.exitDoorRig.taskBeacons[i];
      if (!mat) continue;
      const lit = i < sim.tasksCompleted;
      mat.color.setHex(lit ? 0x10b981 : 0xf59e0b);
      mat.emissive.setHex(lit ? 0x10b981 : 0xf59e0b);
      mat.emissiveIntensity = lit ? 2.2 : 0.35;
    }

    // 8. Pooled particles
    let anyParticle = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyParticle = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeTranslation(0, -50, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 7.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = 1 - p.life / p.maxLife;
      _vec3.set(p.x, p.y, p.z);
      _scale.setScalar(Math.max(0.05, s));
      _mat4.compose(_vec3, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
    }
    if (anyParticle) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private emitHud(force: boolean): void {
    if (force || !this.disposed) {
      const snap = buildHudSnapshot(this.sim);
      snap.leftHandHoverLabel = this.leftHandHoverLabel;
      snap.rightHandHoverLabel = this.rightHandHoverLabel;
      this.onHudChange(snap);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.audio.setChaseAudioActive(false);
    this.audio.stopClips();
    this.renderer.setAnimationLoop(null);
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.cubeRt?.dispose();
    this.staticEnvTex?.dispose();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
    Object.values(this.textures).forEach((t) => t.dispose());
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
