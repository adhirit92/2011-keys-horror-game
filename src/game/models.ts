import * as THREE from 'three';
import { ROOM_HALF_D, ROOM_HALF_W } from './levelData';
import type {
  BoxCollider,
  BulkheadDoorState,
  CabinetDef,
  ChargerStationState,
  ChaserArchetype,
  ClimbRigState,
  DrawerState,
  HidingSpotState,
  LootItem,
  LootType,
  MovablePropState,
  PressurePlateState,
  ShipSwitchState,
  ShipTaskState,
  StoryLogState,
  StoryPropDef,
} from './types';

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

const WIRE_PALETTE = [0xdc2626, 0xfacc15, 0x2563eb, 0x16a34a, 0xf97316, 0x334155];
const _shellVec = new THREE.Vector3();
const _shellQuat = new THREE.Quaternion();
const _shellScale = new THREE.Vector3(1, 1, 1);
const _shellMat4 = new THREE.Matrix4();
const _shellEuler = new THREE.Euler();

function createWireMatCache(): THREE.MeshStandardMaterial[] {
  return WIRE_PALETTE.map(
    (hex) =>
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.52,
        metalness: 0.12,
      }),
  );
}

function addDanglingWireBundle(
  parent: THREE.Group,
  seedStr: string,
  wireCount: number,
  spreadX: number,
  spreadZ: number,
  minLen: number,
  maxLen: number,
  originY: number,
  wireMats: THREE.MeshStandardMaterial[],
  copperMat: THREE.MeshStandardMaterial,
  sparkMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const bundle = new THREE.Group();
  bundle.position.y = originY;
  bundle.userData.swayPhase = hashStr(seedStr) * Math.PI * 2;
  bundle.userData.swayAmp = 0.045 + hashStr(`${seedStr}-amp`) * 0.045;

  for (let w = 0; w < wireCount; w++) {
    const r0 = hashStr(`${seedStr}-x-${w}`);
    const r1 = hashStr(`${seedStr}-z-${w}`);
    const r2 = hashStr(`${seedStr}-len-${w}`);
    const r3 = hashStr(`${seedStr}-kink-${w}`);

    const sx = (r0 - 0.5) * spreadX;
    const sz = (r1 - 0.5) * spreadZ;
    const len = minLen + r2 * (maxLen - minLen);
    const kinkX = sx + (r3 - 0.5) * 0.48;
    const kinkZ = sz + (hashStr(`${seedStr}-kz-${w}`) - 0.5) * 0.46;
    const tipX = sx + (hashStr(`${seedStr}-tx-${w}`) - 0.5) * 0.36;
    const tipZ = sz + (hashStr(`${seedStr}-tz-${w}`) - 0.5) * 0.38;

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0, sz),
      new THREE.Vector3(sx * 0.6 + kinkX * 0.4, -len * 0.32, sz * 0.6 + kinkZ * 0.4),
      new THREE.Vector3(kinkX, -len * 0.68, kinkZ),
      new THREE.Vector3(tipX, -len, tipZ),
    ]);
    const radius = 0.025 + (w % 3) * 0.011;
    const wireMesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 10, radius, 6, false),
      wireMats[(Math.floor(r0 * 17) + w) % wireMats.length],
    );
    bundle.add(wireMesh);

    const tipCopper = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.65, radius * 0.35, 0.08, 6), copperMat);
    tipCopper.position.set(tipX, -len - 0.03, tipZ);
    tipCopper.rotation.z = (r3 - 0.5) * 0.5;
    bundle.add(tipCopper);

    if (w % 2 === 0) {
      const spark = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), sparkMat);
      spark.position.set(tipX, -len - 0.06, tipZ);
      spark.userData.isSparkTip = true;
      bundle.add(spark);
    }
  }

  parent.add(bundle);
  return bundle;
}

export function buildGunModel(): THREE.Group {
  const group = new THREE.Group();

  const polymerMat = new THREE.MeshStandardMaterial({
    color: 0x1a2232,
    roughness: 0.62,
    metalness: 0.22,
  });
  const slideMat = new THREE.MeshPhysicalMaterial({
    color: 0x8b9bb6,
    roughness: 0.18,
    metalness: 0.92,
    clearcoat: 0.55,
    clearcoatRoughness: 0.14,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.75,
    roughness: 0.2,
    metalness: 0.25,
  });

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.24), polymerMat);
  frame.position.set(0, 0.02, -0.02);
  group.add(frame);

  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.05, 0.25), slideMat);
  slide.position.set(0, 0.062, -0.025);
  group.add(slide);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.07, 12), slideMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.06, -0.16);
  group.add(barrel);

  const muzzleRing = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.005, 8, 16), accentMat);
  muzzleRing.position.set(0, 0.06, -0.145);
  group.add(muzzleRing);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.13, 0.065), polymerMat);
  grip.position.set(0, -0.048, 0.065);
  grip.rotation.x = 0.24;
  group.add(grip);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.036, 0.055), polymerMat);
  guard.position.set(0, -0.018, 0.005);
  group.add(guard);

  const sight = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.014, 0.018), accentMat);
  sight.position.set(0, 0.092, 0.085);
  group.add(sight);

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return group;
}

export function buildShotgunModel(): THREE.Group {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x1a2232, roughness: 0.52, metalness: 0.42 });
  const barrelMat = new THREE.MeshPhysicalMaterial({
    color: 0x7c8ca3,
    roughness: 0.2,
    metalness: 0.92,
    clearcoat: 0.48,
    clearcoatRoughness: 0.16,
  });
  const pumpMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.42, metalness: 0.34 });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 1.85,
    roughness: 0.18,
  });

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.075, 0.28), hullMat);
  receiver.position.set(0, 0.04, 0.02);
  group.add(receiver);

  const upperBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 12), barrelMat);
  upperBarrel.rotation.x = Math.PI / 2;
  upperBarrel.position.set(0, 0.062, -0.22);
  group.add(upperBarrel);

  const underTube = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.3, 12), barrelMat);
  underTube.rotation.x = Math.PI / 2;
  underTube.position.set(0, 0.025, -0.2);
  group.add(underTube);

  const pump = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.048, 0.14), pumpMat);
  pump.position.set(0, 0.022, -0.17);
  group.add(pump);

  const plasmaStrip = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.018, 0.16), coreMat);
  plasmaStrip.position.set(0, 0.065, -0.02);
  group.add(plasmaStrip);

  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.09, 0.16), hullMat);
  stock.position.set(0, 0.005, 0.19);
  stock.rotation.x = 0.18;
  group.add(stock);

  return group;
}

export function buildCarbineModel(): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x171d2c, roughness: 0.45, metalness: 0.6 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.28, metalness: 0.86 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xa855f7,
    emissive: 0x9333ea,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.076, 0.34), bodyMat);
  receiver.position.set(0, 0.045, -0.02);
  group.add(receiver);

  const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.054, 0.22), railMat);
  shroud.position.set(0, 0.055, -0.26);
  group.add(shroud);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 12), railMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.055, -0.39);
  group.add(barrel);

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.052, 16), bodyMat);
  drum.rotation.z = Math.PI / 2;
  drum.position.set(0, -0.032, -0.04);
  group.add(drum);

  const holoFrame = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.04, 0.056), railMat);
  holoFrame.position.set(0, 0.102, 0.01);
  group.add(holoFrame);

  const coilGlow = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.014, 0.26), accentMat);
  coilGlow.position.set(0, 0.062, -0.08);
  group.add(coilGlow);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.12, 0.058), bodyMat);
  grip.position.set(0, -0.042, 0.09);
  grip.rotation.x = 0.22;
  group.add(grip);

  return group;
}

export function buildRailgunModel(): THREE.Group {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.32, metalness: 0.8 });
  const titaniumMat = new THREE.MeshPhysicalMaterial({
    color: 0xa2b3cc,
    roughness: 0.16,
    metalness: 0.94,
    clearcoat: 0.65,
    clearcoatRoughness: 0.12,
  });
  const coilMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 2.3,
    roughness: 0.14,
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.084, 0.36), frameMat);
  chassis.position.set(0, 0.04, 0.02);
  group.add(chassis);

  for (const ry of [0.076, 0.022]) {
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.022, 0.34), titaniumMat);
    prong.position.set(0, ry, -0.31);
    group.add(prong);
  }

  const plasmaCore = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 12), coilMat);
  plasmaCore.rotation.x = Math.PI / 2;
  plasmaCore.position.set(0, 0.05, -0.25);
  group.add(plasmaCore);

  for (const rz of [-0.15, -0.25, -0.35]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.006, 8, 16), coilMat);
    ring.position.set(0, 0.05, rz);
    group.add(ring);
  }

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.125, 0.062), frameMat);
  grip.position.set(0, -0.045, 0.1);
  grip.rotation.x = 0.2;
  group.add(grip);

  return group;
}

export function buildKeyClawViewModel(): THREE.Group {
  const group = new THREE.Group();
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.65,
    roughness: 0.32,
    metalness: 0.88,
  });
  const toothMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xef4444,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.72,
  });
  const eyeGemMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xef4444,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });

  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.28, -0.23, -0.36);
    arm.rotation.set(0.18, side * -0.18, side * 0.14);

    const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.085, 0.28), brassMat);
    arm.add(gauntlet);

    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), eyeGemMat);
    gem.position.set(0, 0.052, -0.05);
    arm.add(gem);

    for (const cx of [-0.032, 0, 0.032]) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.18, 5), toothMat);
      claw.rotation.x = -Math.PI * 0.56;
      claw.position.set(cx, 0.015, -0.2);
      arm.add(claw);
    }
    group.add(arm);
  }
  return group;
}

export function buildMedkitPickupModel(): THREE.Group {
  const group = new THREE.Group();

  const caseMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f5f9,
    roughness: 0.24,
    metalness: 0.14,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.68,
  });
  const latchMat = new THREE.MeshPhysicalMaterial({
    color: 0x94a3b8,
    roughness: 0.18,
    metalness: 0.92,
    clearcoat: 0.45,
  });
  const crossMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.95,
    roughness: 0.22,
  });
  const serumMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.65,
    roughness: 0.14,
  });

  // Main sterile medical composite shell
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.26), caseMat);
  body.position.set(0, 0.08, 0);
  group.add(body);

  // Protective corner bumper band
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.022, 0.27), trimMat);
  seam.position.set(0, 0.085, 0);
  group.add(seam);

  // Top carry handle
  const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.022, 0.026), trimMat);
  handleBar.position.set(0, 0.178, 0);
  group.add(handleBar);
  for (const hx of [-0.058, 0.058]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.036, 0.026), latchMat);
    post.position.set(hx, 0.16, 0);
    group.add(post);
  }

  // Front chrome clasps
  for (const lx of [-0.1, 0.1]) {
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.048, 0.018), latchMat);
    clasp.position.set(lx, 0.085, 0.136);
    group.add(clasp);
  }

  // Top glowing Red Cross emblem
  const crossTopH = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.014, 0.036), crossMat);
  crossTopH.position.set(0, 0.152, 0.015);
  group.add(crossTopH);
  const crossTopV = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.014, 0.11), crossMat);
  crossTopV.position.set(0, 0.152, 0.015);
  group.add(crossTopV);

  // Front badge Red Cross + green bio-gel gauge strip
  const crossFrontH = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.022, 0.012), crossMat);
  crossFrontH.position.set(0, 0.09, 0.135);
  group.add(crossFrontH);
  const crossFrontV = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.068, 0.012), crossMat);
  crossFrontV.position.set(0, 0.09, 0.135);
  group.add(crossFrontV);

  const serumBar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 10), serumMat);
  serumBar.rotation.z = Math.PI / 2;
  serumBar.position.set(0, 0.154, -0.078);
  group.add(serumBar);

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return group;
}

export function buildWeaponPickupModel(type: LootType): THREE.Group {
  if (type === 'gun') {
    const g = buildGunModel();
    g.scale.setScalar(1.35);
    return g;
  }
  if (type === 'shotgun') {
    const g = buildShotgunModel();
    g.scale.setScalar(1.22);
    return g;
  }
  if (type === 'carbine') {
    const g = buildCarbineModel();
    g.scale.setScalar(1.18);
    return g;
  }
  if (type === 'railgun') {
    const g = buildRailgunModel();
    g.scale.setScalar(1.18);
    return g;
  }
  if (type === 'medkit') {
    const g = buildMedkitPickupModel();
    g.scale.setScalar(1.25);
    return g;
  }
  if (type === 'battery') {
    const g = buildBatteryModel();
    g.scale.setScalar(1.22);
    return g;
  }
  const g = buildAmmoPackModel();
  g.scale.setScalar(1.2);
  return g;
}

export function buildFlashlightModel(eyeGlowTex?: THREE.CanvasTexture): THREE.Group {
  const group = new THREE.Group();

  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x161d29,
    roughness: 0.62,
    metalness: 0.45,
  });
  const alloyMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b4963,
    roughness: 0.26,
    metalness: 0.88,
    clearcoat: 0.35,
  });
  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.2,
    metalness: 0.94,
  });
  const copperCoilMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.24,
    metalness: 0.88,
  });
  const reflectorMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.08,
    metalness: 0.98,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfde68a,
    emissiveIntensity: 2.2,
    roughness: 0.08,
  });
  const ledStripMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.85,
    roughness: 0.2,
  });

  // Main knurled body barrel (compact wrist-mounted tactical light module)
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.023, 0.13, 16), gripMat);
  handle.rotation.x = Math.PI / 2;
  handle.position.z = -0.02;
  group.add(handle);

  // Integrated Picatinny rail mount clamp underneath barrel
  const railClamp = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.075), alloyMat);
  railClamp.position.set(0, -0.026, -0.015);
  group.add(railClamp);

  // Tail-cap & grip ribs
  const tailCap = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.023, 0.028, 16), alloyMat);
  tailCap.rotation.x = Math.PI / 2;
  tailCap.position.z = 0.055;
  group.add(tailCap);

  for (const rz of [-0.05, -0.02, 0.01]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.0255, 0.003, 6, 16), alloyMat);
    rib.position.z = rz;
    group.add(rib);
  }

  // Heatsink cooling fins & copper collar behind head
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.0042, 8, 18), copperCoilMat);
  collar.position.z = -0.078;
  group.add(collar);

  for (const fz of [-0.092, -0.105]) {
    const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.006, 18), alloyMat);
    fin.rotation.x = Math.PI / 2;
    fin.position.z = fz;
    group.add(fin);
  }

  // Flared bezel head + crenellated tactical rim teeth
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.03, 0.056, 20), alloyMat);
  head.rotation.x = Math.PI / 2;
  head.position.z = -0.128;
  group.add(head);

  const bezelRing = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.0044, 8, 20), bezelMat);
  bezelRing.position.z = -0.156;
  group.add(bezelRing);

  // Deep parabolic chrome reflector + glowing warm LED core
  const reflector = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.015, 0.022, 20, 1, true), reflectorMat);
  reflector.rotation.x = Math.PI / 2;
  reflector.position.z = -0.146;
  group.add(reflector);

  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.008, 16), lensMat);
  lens.rotation.x = Math.PI / 2;
  lens.position.z = -0.152;
  lens.userData.isFlashlightLens = true;
  group.add(lens);

  // Subtle top dorsal power switch + glowing battery status strip
  const switchBtn = new THREE.Mesh(
    new THREE.BoxGeometry(0.014, 0.011, 0.022),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.4 }),
  );
  switchBtn.position.set(0, 0.027, -0.055);
  group.add(switchBtn);

  const batteryBar = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.006, 0.038), ledStripMat);
  batteryBar.position.set(0, 0.026, -0.015);
  batteryBar.userData.isFlashlightLed = true;
  group.add(batteryBar);

  if (eyeGlowTex) {
    const flareMat = new THREE.SpriteMaterial({
      map: eyeGlowTex,
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flare = new THREE.Sprite(flareMat);
    flare.position.set(0, 0, -0.162);
    flare.scale.set(0.055, 0.048, 1);
    flare.userData.isFlashlightFlare = true;
    group.add(flare);
  }

  return group;
}

export function buildBatteryModel(): THREE.Group {
  const group = new THREE.Group();

  const capMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.38,
    metalness: 0.78,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.25,
    metalness: 0.9,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.7,
    roughness: 0.2,
    metalness: 0.15,
  });

  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.16, 16), coreMat);
  group.add(core);

  const bottomCap = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.045, 8), capMat);
  bottomCap.position.y = -0.095;
  group.add(bottomCap);

  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.045, 8), capMat);
  topCap.position.y = 0.095;
  group.add(topCap);

  const terminal = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.032, 12), copperMat);
  terminal.position.y = 0.13;
  group.add(terminal);

  const rib = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.01, 8, 16), copperMat);
  rib.rotation.x = Math.PI / 2;
  group.add(rib);

  group.rotation.z = Math.PI / 2;
  group.scale.setScalar(0.95);
  return group;
}

export function buildAmmoPackModel(): THREE.Group {
  const group = new THREE.Group();

  const casingMat = new THREE.MeshStandardMaterial({
    color: 0x263145,
    roughness: 0.55,
    metalness: 0.55,
  });
  const stripMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.25,
    metalness: 0.85,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.19), casingMat);
  group.add(body);

  const chargeWindow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.066, 0.13), stripMat);
  group.add(chargeWindow);

  const baseplate = new THREE.Mesh(new THREE.BoxGeometry(0.124, 0.022, 0.205), baseMat);
  baseplate.position.y = -0.032;
  group.add(baseplate);

  return group;
}

export function buildFuseModel(): THREE.Group {
  const group = new THREE.Group();
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.22,
    metalness: 0.9,
  });
  const plasmaMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });

  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 16), plasmaMat);
  group.add(core);

  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 16), capMat);
  topCap.position.y = 0.21;
  group.add(topCap);

  const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 16), capMat);
  botCap.position.y = -0.21;
  group.add(botCap);

  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.02, 8, 20), capMat);
  coil.rotation.x = Math.PI / 2;
  group.add(coil);

  return group;
}

export interface CabinetRig {
  group: THREE.Group;
  drawerGroups: Map<string, { group: THREE.Group; baseLocalZ: number; lootGroup: THREE.Group | null }>;
  lootMeshes: Map<string, THREE.Group>;
}

export function buildCabinetWithDrawers(
  cab: CabinetDef,
  drawers: DrawerState[],
  loot: LootItem[],
  metalTex: THREE.CanvasTexture,
  shadowTex: THREE.Texture,
  metalBumpTex?: THREE.CanvasTexture,
  metalRoughTex?: THREE.CanvasTexture,
): CabinetRig {
  const group = new THREE.Group();
  group.position.set(cab.x, 0, cab.z);
  group.rotation.y = cab.rotationY;

  const chassisMat = new THREE.MeshStandardMaterial({
    map: metalTex,
    bumpMap: metalBumpTex,
    bumpScale: 0.028,
    roughnessMap: metalRoughTex,
    color: 0xaab9ce,
    roughness: 0.84,
    metalness: 0.24,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x0b1220,
    roughness: 0.68,
    metalness: 0.35,
  });
  const topMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.64,
    metalness: 0.38,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.48,
    metalness: 0.62,
  });
  const trayMat = new THREE.MeshStandardMaterial({
    color: 0x161b26,
    roughness: 0.8,
    metalness: 0.25,
  });

  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(cab.width, cab.height - 0.1, 0.12), chassisMat);
  backPanel.position.set(0, cab.height * 0.5, -cab.depth * 0.5 + 0.06);
  backPanel.castShadow = true;
  backPanel.receiveShadow = true;
  group.add(backPanel);

  const sideGeo = new THREE.BoxGeometry(0.12, cab.height - 0.1, cab.depth);
  const leftSide = new THREE.Mesh(sideGeo, chassisMat);
  leftSide.position.set(-cab.width * 0.5 + 0.06, cab.height * 0.5, 0);
  leftSide.castShadow = true;
  leftSide.receiveShadow = true;
  group.add(leftSide);

  const rightSide = new THREE.Mesh(sideGeo, chassisMat);
  rightSide.position.set(cab.width * 0.5 - 0.06, cab.height * 0.5, 0);
  rightSide.castShadow = true;
  rightSide.receiveShadow = true;
  group.add(rightSide);

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(cab.width + 0.08, 0.08, cab.depth + 0.08), topMat);
  counterTop.position.set(0, cab.height - 0.04, 0);
  counterTop.castShadow = true;
  counterTop.receiveShadow = true;
  group.add(counterTop);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(cab.width - 0.04, 0.08, cab.depth - 0.06), topMat);
  plinth.position.set(0, 0.04, -0.01);
  group.add(plinth);

  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(cab.width - 0.2, 0.02, 0.02),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    }),
  );
  strip.position.set(0, cab.height - 0.09, cab.depth * 0.5 + 0.01);
  group.add(strip);

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(cab.width + 0.7, cab.depth + 0.7),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  const drawerGroups = new Map<string, { group: THREE.Group; baseLocalZ: number; lootGroup: THREE.Group | null }>();
  const lootMeshes = new Map<string, THREE.Group>();
  const cabDrawers = drawers.filter((d) => d.cabinetId === cab.id);

  for (const d of cabDrawers) {
    const dGroup = new THREE.Group();
    const baseLocalZ = 0;
    dGroup.position.set(0, d.worldY, baseLocalZ);

    const innerW = cab.width - 0.28;
    const innerD = cab.depth - 0.2;

    const trayBottom = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.03, innerD), trayMat);
    trayBottom.position.set(0, -0.075, 0.02);
    trayBottom.receiveShadow = true;
    dGroup.add(trayBottom);

    const railGeo = new THREE.BoxGeometry(0.03, 0.14, innerD);
    const leftRail = new THREE.Mesh(railGeo, trayMat);
    leftRail.position.set(-innerW * 0.5 + 0.015, -0.01, 0.02);
    dGroup.add(leftRail);

    const rightRail = new THREE.Mesh(railGeo, trayMat);
    rightRail.position.set(innerW * 0.5 - 0.015, -0.01, 0.02);
    dGroup.add(rightRail);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.14, 0.03), trayMat);
    backWall.position.set(0, -0.01, -innerD * 0.5 + 0.035);
    dGroup.add(backWall);

    const frontFace = new THREE.Mesh(new THREE.BoxGeometry(cab.width - 0.24, 0.285, 0.052), chassisMat);
    frontFace.position.set(0, 0, cab.depth * 0.5 - 0.025);
    frontFace.castShadow = true;
    frontFace.receiveShadow = true;
    dGroup.add(frontFace);

    const seamTrim = new THREE.Mesh(new THREE.BoxGeometry(cab.width - 0.21, 0.315, 0.032), trimMat);
    seamTrim.position.set(0, 0, cab.depth * 0.5 - 0.042);
    dGroup.add(seamTrim);

    const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.026, 0.045), handleMat);
    handleBar.position.set(0, 0.02, cab.depth * 0.5 + 0.02);
    dGroup.add(handleBar);

    const tagColor = d.lootId ? 0x38bdf8 : 0x64748b;
    const tagMat = new THREE.MeshStandardMaterial({
      color: tagColor,
      emissive: tagColor,
      emissiveIntensity: d.lootId ? 1.0 : 0.2,
      roughness: 0.3,
    });
    const tagMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.016, 0.015), tagMat);
    tagMesh.position.set(-0.62, 0.08, cab.depth * 0.5 + 0.005);
    dGroup.add(tagMesh);

    let lootGroup: THREE.Group | null = null;
    if (d.lootId) {
      const item = loot.find((l) => l.id === d.lootId);
      if (item) {
        lootGroup = buildWeaponPickupModel(item.type);
        if (item.type === 'gun' || item.type === 'shotgun' || item.type === 'carbine' || item.type === 'railgun') {
          lootGroup.rotation.z = Math.PI / 2;
          lootGroup.rotation.x = 0.25;
        }
        lootGroup.position.set(0, -0.02, 0.1);
        dGroup.add(lootGroup);
        lootMeshes.set(item.id, lootGroup);
      }
    }

    group.add(dGroup);
    drawerGroups.set(d.id, { group: dGroup, baseLocalZ, lootGroup });
  }

  return { group, drawerGroups, lootMeshes };
}

export interface BulkheadDoorRig {
  group: THREE.Group;
  leftLeaf: THREE.Mesh;
  rightLeaf: THREE.Mesh;
  statusMat: THREE.MeshStandardMaterial;
  halfWidth: number;
}

export function buildBulkheadDoorModel(
  door: BulkheadDoorState,
  hazardTex: THREE.CanvasTexture,
  metalTex: THREE.CanvasTexture,
): BulkheadDoorRig {
  const group = new THREE.Group();
  group.position.set(door.x, 0, door.z);
  group.rotation.y = door.orientation === 'z' ? Math.PI / 2 : 0;

  const frameMat = new THREE.MeshStandardMaterial({
    map: metalTex,
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.78,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    roughness: 0.5,
    metalness: 0.3,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    map: metalTex,
    color: 0x3b4963,
    roughness: 0.34,
    metalness: 0.72,
  });
  const statusMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.85,
    roughness: 0.2,
  });

  const jambGeo = new THREE.BoxGeometry(0.55, 4.6, 1.35);
  const leftJamb = new THREE.Mesh(jambGeo, frameMat);
  leftJamb.position.set(-door.width * 0.5 - 0.12, 2.3, 0);
  group.add(leftJamb);

  const rightJamb = new THREE.Mesh(jambGeo, frameMat);
  rightJamb.position.set(door.width * 0.5 + 0.12, 2.3, 0);
  group.add(rightJamb);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(door.width + 1.0, 0.85, 1.4), hazardMat);
  lintel.position.set(0, 4.55, 0);
  group.add(lintel);

  const leafGeo = new THREE.BoxGeometry(door.width * 0.5, 4.1, 0.42);
  const leftLeaf = new THREE.Mesh(leafGeo, leafMat);
  leftLeaf.position.set(-door.width * 0.25, 2.05, 0);
  group.add(leftLeaf);

  const rightLeaf = new THREE.Mesh(leafGeo, leafMat);
  rightLeaf.position.set(door.width * 0.25, 2.05, 0);
  group.add(rightLeaf);

  // Dual-sided Fuse Socket Light Boxes so players see lock status from either side
  for (const sz of [-0.75, 0.75]) {
    const socket = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.48, 0.16), frameMat);
    socket.position.set(0, 3.65, sz);
    group.add(socket);

    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.08), statusMat);
    bulb.position.set(0, 3.65, sz + Math.sign(sz) * 0.06);
    group.add(bulb);
  }

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return { group, leftLeaf, rightLeaf, statusMat, halfWidth: door.width * 0.5 };
}

export interface ClimbRigVisual {
  group: THREE.Group;
  fuseGroup: THREE.Group;
}

export function buildClimbScaffoldingModel(
  rig: ClimbRigState,
  hazardTex: THREE.CanvasTexture,
  metalTex: THREE.CanvasTexture,
  shadowTex: THREE.Texture,
): ClimbRigVisual {
  const group = new THREE.Group();
  group.position.set(rig.x, 0, rig.z);
  group.rotation.y = rig.rotationY;

  const steelMat = new THREE.MeshStandardMaterial({
    map: metalTex,
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.72,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    roughness: 0.48,
    metalness: 0.35,
  });
  const rungMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 1.15,
    roughness: 0.3,
    metalness: 0.65,
  });

  const topH = rig.topY;

  // 4 Vertical Steel Corner Posts
  const postGeo = new THREE.CylinderGeometry(0.11, 0.13, topH + 1.0, 10);
  for (const px of [-1.4, 1.4]) {
    for (const pz of [-1.4, 1.4]) {
      const post = new THREE.Mesh(postGeo, steelMat);
      post.position.set(px, (topH + 1.0) * 0.5, pz);
      group.add(post);
    }
  }

  // Upper Catwalk Deck & Hazard Fascia
  const catwalk = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.22, 3.15), hazardMat);
  catwalk.position.set(0, topH, 0);
  group.add(catwalk);

  // Mid-height cross-braces
  const braceH = topH * 0.5;
  for (const pz of [-1.4, 1.4]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 0.12), steelMat);
    brace.position.set(0, braceH, pz);
    group.add(brace);
  }
  for (const px of [-1.4, 1.4]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2.8), steelMat);
    brace.position.set(px, braceH, 0);
    group.add(brace);
  }

  // Top Safety Handrails (open on +Z ladder entrance side)
  const railH = topH + 0.85;
  const backRail = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.1, 0.1), hazardMat);
  backRail.position.set(0, railH, -1.4);
  group.add(backRail);
  for (const px of [-1.4, 1.4]) {
    const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 2.85), hazardMat);
    sideRail.position.set(px, railH, 0);
    group.add(sideRail);
  }

  // Front Glowing Yellow Climb Ladder on +Z face (aligns with ladderX / ladderZ)
  const railGeo = new THREE.BoxGeometry(0.09, topH + 0.2, 0.09);
  for (const rx of [-0.42, 0.42]) {
    const rail = new THREE.Mesh(railGeo, steelMat);
    rail.position.set(rx, (topH + 0.2) * 0.5, 1.62);
    group.add(rail);
  }
  for (let y = 0.42; y <= topH + 0.05; y += 0.44) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.84, 8), rungMat);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(0, y, 1.62);
    group.add(rung);
  }

  // Pedestal + Spinning High-Voltage Fuse at top center
  const fuseStand = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 0.72, 12), steelMat);
  fuseStand.position.set(0, topH + 0.46, 0);
  group.add(fuseStand);

  const fuseGroup = buildFuseModel();
  fuseGroup.position.set(0, topH + 1.05, 0);
  fuseGroup.scale.setScalar(1.35);
  group.add(fuseGroup);

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(3.9, 3.9),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  return { group, fuseGroup };
}

export interface HidingSpotRig {
  group: THREE.Group;
  doorMesh: THREE.Mesh;
}

export function buildHidingSpotModel(
  spot: HidingSpotState,
  metalTex: THREE.CanvasTexture,
  hazardTex: THREE.CanvasTexture,
  shadowTex: THREE.Texture,
): HidingSpotRig {
  const group = new THREE.Group();
  group.position.set(spot.x, 0, spot.z);
  group.rotation.y = spot.rotationY;

  const isCryo = spot.kind === 'cryopod';
  const bodyMat = new THREE.MeshStandardMaterial({
    map: metalTex,
    color: isCryo ? 0x164e63 : 0x334155,
    roughness: 0.45,
    metalness: 0.68,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: isCryo ? 0x06b6d4 : 0x475569,
    emissive: isCryo ? 0x0891b2 : 0x0f172a,
    emissiveIntensity: isCryo ? 0.55 : 0.1,
    roughness: 0.32,
    metalness: 0.62,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    roughness: 0.45,
    metalness: 0.3,
  });

  // 3-wall enclosed locker / cryo cabinet (opening on local -Z so yaw = rotationY peeks forward!)
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.32, 0.14), bodyMat);
  back.position.set(0, 1.16, 0.64);
  group.add(back);

  for (const sx of [-0.66, 0.66]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.32, 1.4), bodyMat);
    side.position.set(sx, 1.16, 0);
    group.add(side);
  }

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 1.48), stripeMat);
  roof.position.set(0, 2.34, 0);
  group.add(roof);

  // Louvered Door with top & bottom gap slits
  const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(1.24, 1.98, 0.1), doorMat);
  doorMesh.position.set(0, 1.05, -0.64);
  group.add(doorMesh);

  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.28, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.25 }),
  );
  handle.position.set(0.45, 1.1, -0.72);
  group.add(handle);

  const beacon = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.1, 0.1),
    new THREE.MeshStandardMaterial({
      color: isCryo ? 0x22d3ee : 0x38bdf8,
      emissive: isCryo ? 0x22d3ee : 0x38bdf8,
      emissiveIntensity: 1.6,
    }),
  );
  beacon.position.set(0, 2.18, -0.68);
  group.add(beacon);

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 2.0),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  return { group, doorMesh };
}

export interface StoryLogRig {
  group: THREE.Group;
  reelLeft: THREE.Mesh;
  reelRight: THREE.Mesh;
  ledMat: THREE.MeshStandardMaterial;
}

export function buildStoryLogModel(
  log: StoryLogState,
  metalTex: THREE.CanvasTexture,
  shadowTex: THREE.Texture,
): StoryLogRig {
  const group = new THREE.Group();
  group.position.set(log.x, 0, log.z);
  group.rotation.y = log.rotationY;

  const baseMat = new THREE.MeshStandardMaterial({
    map: metalTex,
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.7,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.38,
    metalness: 0.65,
  });
  const reelMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.3,
    metalness: 0.8,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.8,
  });

  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 0.96, 12), baseMat);
  stand.position.y = 0.48;
  group.add(stand);

  const playerBox = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.24, 0.56), deckMat);
  playerBox.position.set(0, 1.04, 0);
  playerBox.rotation.x = 0.22;
  group.add(playerBox);

  const reelGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.05, 14);
  const reelLeft = new THREE.Mesh(reelGeo, reelMat);
  reelLeft.position.set(-0.18, 1.18, -0.02);
  reelLeft.rotation.x = 0.22;
  group.add(reelLeft);

  const reelRight = new THREE.Mesh(reelGeo, reelMat);
  reelRight.position.set(0.18, 1.18, -0.02);
  reelRight.rotation.x = 0.22;
  group.add(reelRight);

  const led = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), ledMat);
  led.position.set(0, 1.16, 0.2);
  group.add(led);

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.4, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  return { group, reelLeft, reelRight, ledMat };
}

export function buildStoryPropModel(
  prop: StoryPropDef,
  metalTex: THREE.CanvasTexture,
  hazardTex: THREE.CanvasTexture,
  muralTex: THREE.CanvasTexture,
  brassTex: THREE.CanvasTexture,
  shadowTex: THREE.Texture,
  monitorTex?: THREE.CanvasTexture,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(prop.x, prop.y, prop.z);
  group.rotation.y = prop.rotationY;
  if (prop.scale) group.scale.setScalar(prop.scale);

  const accent = prop.accentHex ?? 0xf59e0b;
  const darkMetal = new THREE.MeshStandardMaterial({
    map: metalTex,
    color: 0x243044,
    roughness: 0.48,
    metalness: 0.65,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    roughness: 0.45,
    metalness: 0.35,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 1.2,
    roughness: 0.25,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    map: brassTex,
    color: 0xd9b058,
    roughness: 0.28,
    metalness: 0.88,
  });

  if (prop.kind === 'crate_stack') {
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.95, 1.45), darkMetal);
    c1.position.set(-0.35, 0.475, 0.15);
    group.add(c1);

    const c2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.78, 1.1), hazardMat);
    c2.position.set(0.45, 0.39, -0.35);
    group.add(c2);

    const c3 = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.68, 0.92), darkMetal);
    c3.position.set(-0.22, 1.29, 0.08);
    c3.rotation.y = 0.22;
    group.add(c3);

    const tag = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.05), accentMat);
    tag.position.set(-0.35, 0.62, 0.89);
    group.add(tag);
  } else if (prop.kind === 'conveyor') {
    // Poppy Playtime Toy-Foundry Key Assembly Belt!
    const beltFrame = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.85, 1.9), darkMetal);
    beltFrame.position.y = 0.425;
    group.add(beltFrame);

    const beltTop = new THREE.Mesh(
      new THREE.BoxGeometry(8.0, 0.08, 1.55),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 }),
    );
    beltTop.position.y = 0.89;
    group.add(beltTop);

    for (const sideZ of [-0.88, 0.88]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.18, 0.14), hazardMat);
      rail.position.set(0, 0.98, sideZ);
      group.add(rail);
    }

    // Mini brass Key molds moving along conveyor
    for (const kx of [-2.8, -0.8, 1.2, 3.0]) {
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.09, 16), brassMat);
      head.position.set(kx, 0.97, -0.15);
      group.add(head);

      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.46), brassMat);
      blade.position.set(kx, 0.97, 0.22);
      group.add(blade);
    }

    // Overhead Foundry Scanner Arch
    const arch = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.3, 2.1), darkMetal);
    arch.position.set(0.3, 1.45, 0);
    group.add(arch);
    const scanGlow = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 1.7), accentMat);
    scanGlow.position.set(0.3, 1.38, 0);
    group.add(scanGlow);
  } else if (prop.kind === 'pipe_arch') {
    for (const px of [-5.2, 5.2]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 5.2, 14), darkMetal);
      col.position.set(px, 2.6, 0);
      group.add(col);
    }
    const header = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 11.2, 16), darkMetal);
    header.rotation.z = Math.PI / 2;
    header.position.set(0, 5.1, 0);
    group.add(header);

    const stripeRing = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.32, 0.85), hazardMat);
    stripeRing.position.set(0, 5.1, 0);
    group.add(stripeRing);

    for (const lx of [-2.8, 2.8]) {
      const lightNode = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.16, 0.9), accentMat);
      lightNode.position.set(lx, 4.92, 0);
      group.add(lightNode);
    }
  } else if (prop.kind === 'cryo_bed') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.62, 1.25), darkMetal);
    base.position.y = 0.31;
    group.add(base);

    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 0.16, 1.02),
      new THREE.MeshStandardMaterial({ color: 0x164e63, roughness: 0.45 }),
    );
    mattress.position.y = 0.7;
    group.add(mattress);

    const glassCanopy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.52, 2.2, 16, 1, false, 0, Math.PI),
      new THREE.MeshStandardMaterial({
        color: 0x2dd4bf,
        emissive: 0x0d9488,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.45,
        roughness: 0.12,
      }),
    );
    glassCanopy.rotation.z = Math.PI / 2;
    glassCanopy.position.y = 0.76;
    group.add(glassCanopy);
  } else if (prop.kind === 'holo_table') {
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.05, 0.76, 16), darkMetal);
    pedestal.position.y = 0.38;
    group.add(pedestal);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 1.8), darkMetal);
    deck.position.y = 0.84;
    group.add(deck);

    const mapPlate = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.05, 1.45), accentMat);
    mapPlate.position.y = 0.94;
    group.add(mapPlate);

    const holoRing = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.04, 10, 24), accentMat);
    holoRing.rotation.x = Math.PI / 2;
    holoRing.position.y = 1.28;
    group.add(holoRing);
  } else if (prop.kind === 'toy_mural') {
    const backing = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 0.12), darkMetal);
    group.add(backing);

    const canvasPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(4.1, 2.0),
      new THREE.MeshStandardMaterial({ map: muralTex, roughness: 0.45 }),
    );
    canvasPlane.position.z = 0.07;
    group.add(canvasPlane);
  } else if (prop.kind === 'hazard_barrel') {
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.42,
      metalness: 0.55,
    });
    const bandMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.45 });
    const specs: [number, number, number][] = [
      [-0.36, 0.55, -0.22],
      [0.36, 0.55, -0.18],
      [0.02, 0.55, 0.38],
    ];
    for (const [bx, by, bz] of specs) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.08, 14), barrelMat);
      drum.position.set(bx, by, bz);
      group.add(drum);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.24, 14), bandMat);
      band.position.set(bx, by + 0.18, bz);
      group.add(band);
    }
  } else if (prop.kind === 'hanging_cable') {
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.72 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.85 });
    const wireMats = createWireMatCache();
    const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.24, 12), darkMetal);
    mount.position.y = -0.12;
    group.add(mount);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12), hazardMat);
    collar.position.y = -0.04;
    group.add(collar);

    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.35, 8), cableMat);
    cord.position.set(-0.14, -0.82, 0.06);
    group.add(cord);

    addDanglingWireBundle(group, prop.id, 5, 0.45, 0.45, 1.25, 2.35, -0.2, wireMats, copperMat, accentMat);
    return group;
  } else if (prop.kind === 'dangling_wires') {
    const wireMats = createWireMatCache();
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.85 });
    const sparkMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.0,
      roughness: 0.15,
    });

    const boxHousing = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 0.68), darkMetal);
    boxHousing.position.y = -0.12;
    group.add(boxHousing);

    const flange = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.06, 0.84), hazardMat);
    flange.position.y = -0.03;
    group.add(flange);

    const conduitPipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 1.8, 8),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.78 }),
    );
    conduitPipe.rotation.z = Math.PI / 2;
    conduitPipe.position.y = -0.1;
    group.add(conduitPipe);

    const scorched = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, 0.08, 0.5),
      new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.85 }),
    );
    scorched.position.y = -0.22;
    group.add(scorched);

    const brokenCover = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.46), hazardMat);
    brokenCover.position.set(0.38, -0.25, 0.02);
    brokenCover.rotation.set(0.14, 0.08, -1.02);
    group.add(brokenCover);

    addDanglingWireBundle(group, prop.id, 6, 0.48, 0.36, 1.15, 2.35, -0.2, wireMats, copperMat, sparkMat);
    return group;
  } else if (prop.kind === 'switch_bank') {
    const wireMats = createWireMatCache();
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.85 });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.32, 0.24), darkMetal);
    group.add(chassis);

    const header = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.16, 0.26), hazardMat);
    header.position.y = 0.66;
    group.add(header);

    const recess = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.96, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x090f1d, roughness: 0.72 }),
    );
    recess.position.z = 0.11;
    group.add(recess);

    // Hinged half-open cabinet door exposing switches & relays
    const openDoor = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.94, 0.04), darkMetal);
    openDoor.position.set(-0.48, 0, 0.38);
    openDoor.rotation.y = -0.78;
    group.add(openDoor);

    const ledColors = [0x10b981, 0xef4444, 0xfacc15, 0x38bdf8];
    const hSeed = hashStr(prop.id);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 4; col++) {
        const sx = -0.27 + col * 0.18;
        const sy = 0.24 - row * 0.34;
        const isUp = ((Math.floor(hSeed * 100) + row * 4 + col) % 2) === 0;
        const lever = new THREE.Mesh(
          new THREE.BoxGeometry(0.055, 0.16, 0.08),
          new THREE.MeshStandardMaterial({ color: col === 0 ? 0xef4444 : 0xcbd5e1, roughness: 0.3, metalness: 0.6 }),
        );
        lever.position.set(sx, sy, 0.16);
        lever.rotation.x = isUp ? -0.52 : 0.52;
        group.add(lever);

        const ledHex = ledColors[(col + row) % ledColors.length];
        const led = new THREE.Mesh(
          new THREE.SphereGeometry(0.032, 8, 8),
          new THREE.MeshStandardMaterial({
            color: ledHex,
            emissive: ledHex,
            emissiveIntensity: 1.8,
            roughness: 0.2,
          }),
        );
        led.position.set(sx, sy + 0.13, 0.15);
        group.add(led);
      }
    }

    // Dangling wires spilling out of the bottom conduit knockout
    addDanglingWireBundle(group, `${prop.id}-wires`, 4, 0.56, 0.16, 0.72, 1.35, -0.58, wireMats, copperMat, accentMat);
    return group;
  } else if (prop.kind === 'server_rack') {
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.55 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.28, metalness: 0.85 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.52, 0.92), darkMetal);
    body.position.y = 1.26;
    group.add(body);

    const topCap = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.14, 0.98), hazardMat);
    topCap.position.y = 2.55;
    group.add(topCap);

    for (const cx of [-0.57, 0.57]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.56, 0.96), trimMat);
      post.position.set(cx, 1.28, 0);
      group.add(post);
    }

    const bladePalette = [0x38bdf8, 0x10b981, 0xf59e0b, 0xef4444];
    for (let b = 0; b < 6; b++) {
      const by = 0.42 + b * 0.34;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 0.08), frameMat);
      blade.position.set(0, by, 0.45);
      group.add(blade);

      for (let lx = -0.32; lx <= 0.32; lx += 0.21) {
        const hex = bladePalette[(b + Math.round((lx + 0.4) * 3)) % bladePalette.length];
        const ledMat = new THREE.MeshStandardMaterial({
          color: hex,
          emissive: hex,
          emissiveIntensity: 1.7,
          roughness: 0.2,
        });
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.04), ledMat);
        led.position.set(lx, by, 0.5);
        led.userData.blinkPhase = hashStr(`${prop.id}-${b}-${lx}`) * 6.28;
        led.userData.blinkBaseHex = hex;
        group.add(led);
      }
    }
  } else if (prop.kind === 'command_chair') {
    const padMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.54, 0.12, 8), darkMetal);
    base.position.y = 0.06;
    group.add(base);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.42, 10), darkMetal);
    stem.position.y = 0.32;
    group.add(stem);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.64), padMat);
    seat.position.set(0, 0.56, 0);
    group.add(seat);

    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.88, 0.14), padMat);
    backrest.position.set(0, 1.02, 0.26);
    backrest.rotation.x = -0.1;
    group.add(backrest);

    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.16), accentMat);
    headrest.position.set(0, 1.48, 0.3);
    group.add(headrest);

    for (const ax of [-0.38, 0.38]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.46), darkMetal);
      arm.position.set(ax, 0.74, 0.02);
      group.add(arm);

      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.14, 8), accentMat);
      stick.position.set(ax, 0.82, -0.14);
      group.add(stick);
    }
  } else if (prop.kind === 'wall_console') {
    const screenMat = new THREE.MeshStandardMaterial({
      map: monitorTex ?? null,
      emissiveMap: monitorTex ?? null,
      color: monitorTex ? 0xe0f2fe : accent,
      emissive: accent,
      emissiveIntensity: monitorTex ? 1.45 : 1.35,
      roughness: 0.14,
      metalness: 0.1,
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.92, 0.88), darkMetal);
    base.position.y = 0.46;
    group.add(base);

    const trimStrip = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.05, 0.05), accentMat);
    trimStrip.position.set(0, 0.84, 0.44);
    group.add(trimStrip);

    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.12, 0.96), hazardMat);
    desk.position.set(0, 0.96, 0.02);
    desk.rotation.x = 0.14;
    group.add(desk);

    // Dual slanted telemetry screens with glowing monitors
    for (const sx of [-0.56, 0.56]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.7, 0.09), darkMetal);
      frame.position.set(sx, 1.38, -0.24);
      frame.rotation.x = -0.22;
      group.add(frame);

      const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.56), screenMat);
      glass.position.set(sx, 1.38, -0.185);
      glass.rotation.x = -0.22;
      group.add(glass);
    }

    // Mini switch & throttle bank on desk surface
    for (let t = -0.8; t <= 0.8; t += 0.32) {
      const toggle = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.12, 0.06),
        t > 0 ? accentMat : darkMetal,
      );
      toggle.position.set(t, 1.06, 0.24);
      toggle.rotation.x = t % 0.64 === 0 ? -0.4 : 0.4;
      group.add(toggle);
    }
  } else if (prop.kind === 'airlock_arch') {
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.78 });
    for (const sx of [-5.2, 5.2]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.85, 5.6, 1.1), darkMetal);
      jamb.position.set(sx, 2.8, 0);
      group.add(jamb);

      const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.8, 0.8), hazardMat);
      gusset.position.set(sx > 0 ? sx - 0.55 : sx + 0.55, 4.7, 0);
      gusset.rotation.z = sx > 0 ? 0.65 : -0.65;
      group.add(gusset);

      const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.9, 0.24), accentMat);
      sconce.position.set(sx > 0 ? sx - 0.48 : sx + 0.48, 2.7, 0);
      group.add(sconce);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.78, 1.15), beamMat);
    lintel.position.set(0, 5.5, 0);
    group.add(lintel);

    const headerLight = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.14, 0.32), accentMat);
    headerLight.position.set(0, 5.06, 0);
    group.add(headerLight);
  } else if (prop.kind === 'floor_grate') {
    const wellMat = new THREE.MeshStandardMaterial({ color: 0x050811, roughness: 0.9 });
    const pipeMat = new THREE.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: 1.15,
      roughness: 0.25,
    });
    const rim = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.04, 1.8), darkMetal);
    rim.position.y = 0.02;
    group.add(rim);

    const well = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.5), wellMat);
    well.rotation.x = -Math.PI / 2;
    well.position.y = 0.042;
    group.add(well);

    for (const pz of [-0.36, 0.36]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.85, 10), pipeMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(0, 0.048, pz);
      group.add(pipe);
    }

    for (let gx = -1.2; gx <= 1.2; gx += 0.4) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 1.56), darkMetal);
      bar.position.set(gx, 0.062, 0);
      group.add(bar);
    }
    return group;
  } else if (prop.kind === 'reactor_turbine') {
    const coilMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.82 });
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 2.4), darkMetal);
    cradle.position.y = 0.21;
    group.add(cradle);

    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 2.1, 18), darkMetal);
    drum.rotation.x = Math.PI / 2;
    drum.position.y = 1.32;
    group.add(drum);

    for (const cz of [-0.65, 0, 0.65]) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.08, 8, 22), cz === 0 ? accentMat : coilMat);
      coil.position.set(0, 1.32, cz);
      group.add(coil);
    }

    const fanHub = new THREE.Group();
    fanHub.position.set(0, 1.32, 1.08);
    fanHub.userData.spinAxis = 'z';
    const spinner = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 12), hazardMat);
    spinner.rotation.x = Math.PI / 2;
    fanHub.add(spinner);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 0.05), darkMetal);
      blade.rotation.z = (b * Math.PI) / 4;
      fanHub.add(blade);
    }
    group.add(fanHub);
  } else if (prop.kind === 'med_scanner') {
    const armMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.55 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.32, 14), darkMetal);
    base.position.y = 0.16;
    group.add(base);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.95, 12), armMat);
    mast.position.set(0, 1.2, -0.25);
    group.add(mast);

    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 1.15), armMat);
    boom.position.set(0, 2.12, 0.24);
    group.add(boom);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 22), accentMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 1.92, 0.65);
    group.add(ring);

    const medScreenMat = new THREE.MeshStandardMaterial({
      map: monitorTex ?? null,
      emissiveMap: monitorTex ?? null,
      color: monitorTex ? 0xe0f2fe : accent,
      emissive: accent,
      emissiveIntensity: 1.4,
      roughness: 0.16,
    });
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.48, 0.08), medScreenMat);
    monitor.position.set(0.45, 1.48, 0.1);
    monitor.rotation.y = -0.35;
    group.add(monitor);
  } else if (prop.kind === 'valve_manifold') {
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.32, metalness: 0.45 });
    const manifoldBar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 0.34), darkMetal);
    manifoldBar.position.set(0, 1.25, 0);
    group.add(manifoldBar);

    for (const px of [-0.72, 0, 0.72]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.5, 10), px === 0 ? accentMat : brassMat);
      pipe.position.set(px, 1.25, 0);
      group.add(pipe);

      const coupler = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.18, 10), hazardMat);
      coupler.position.set(px, 1.25, 0);
      group.add(coupler);
    }

    for (const wx of [-0.46, 0.46]) {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.038, 8, 16), wheelMat);
      wheel.position.set(wx, 1.48, 0.22);
      group.add(wheel);

      const spokeA = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.04), wheelMat);
      spokeA.position.set(wx, 1.48, 0.22);
      group.add(spokeA);

      const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.04), wheelMat);
      spokeB.position.set(wx, 1.48, 0.22);
      group.add(spokeB);
    }

    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 14), accentMat);
    gauge.rotation.x = Math.PI / 2;
    gauge.position.set(0, 1.72, 0.15);
    group.add(gauge);
  }

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.4, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj !== shadowDisc) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return group;
}

export interface TaskConsoleRig {
  group: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshStandardMaterial;
  holoOrb: THREE.Mesh;
}

export function buildTaskConsoleModel(
  task: ShipTaskState,
  metalTex: THREE.CanvasTexture,
  shadowTex: THREE.Texture,
  monitorTex?: THREE.CanvasTexture,
): TaskConsoleRig {
  const group = new THREE.Group();
  group.position.set(task.x, 0, task.z);
  group.rotation.y = task.rotationY;

  const hullMat = new THREE.MeshStandardMaterial({
    map: metalTex,
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.72,
  });
  const darkDeckMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.68,
    metalness: 0.3,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    map: monitorTex ?? null,
    emissiveMap: monitorTex ?? null,
    color: monitorTex ? 0xffffff : task.accentHex,
    emissive: task.accentHex,
    emissiveIntensity: monitorTex ? 1.55 : 1.5,
    roughness: 0.14,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.95, 1.15), hullMat);
  base.position.set(0, 0.475, 0);
  group.add(base);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 1.25), darkDeckMat);
  deck.position.set(0, 0.98, 0.05);
  deck.rotation.x = 0.22;
  group.add(deck);

  const monitorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.88, 0.14), hullMat);
  monitorFrame.position.set(0, 1.52, -0.18);
  monitorFrame.rotation.x = -0.18;
  group.add(monitorFrame);

  const screen = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.7, 0.04), screenMat);
  screen.position.set(0, 1.52, -0.11);
  screen.rotation.x = -0.18;
  group.add(screen);

  const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 2.75, 12), hullMat);
  pylon.position.set(0, 1.38, -0.45);
  group.add(pylon);

  const holoOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), beaconMat);
  holoOrb.position.set(0, 2.86, -0.45);
  group.add(holoOrb);

  if (task.taskKind === 'o2') {
    const tankGlassMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 1.1,
      roughness: 0.18,
      metalness: 0.3,
    });
    for (const ox of [-1.05, 1.05]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.85, 14), tankGlassMat);
      tank.position.set(ox, 0.95, -0.25);
      group.add(tank);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.14, 14), hullMat);
      cap.position.set(ox, 1.88, -0.25);
      group.add(cap);
    }
  }

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 2.0),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj !== shadowDisc) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return { group, screenMat, beaconMat, holoOrb };
}

export interface ChargerStationRig {
  group: THREE.Group;
  ringMesh: THREE.Mesh;
}

export function buildChargerStationModel(
  charger: ChargerStationState,
  metalTex: THREE.CanvasTexture,
  shadowTex: THREE.Texture,
): ChargerStationRig {
  const group = new THREE.Group();
  group.position.set(charger.x, 0, charger.z);
  group.rotation.y = charger.rotationY;

  const hullMat = new THREE.MeshStandardMaterial({
    map: metalTex,
    color: 0x1e293b,
    roughness: 0.4,
    metalness: 0.8,
  });
  const coilMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 1.85,
    roughness: 0.2,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.25,
    metalness: 0.9,
  });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.22, 16), hullMat);
  plinth.position.y = 0.11;
  group.add(plinth);

  const tower = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.72), hullMat);
  tower.position.set(0, 1.15, -0.12);
  group.add(tower);

  const plasmaCore = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.25, 16), coilMat);
  plasmaCore.position.set(0, 1.18, 0.22);
  group.add(plasmaCore);

  const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.42), trimMat);
  cradle.position.set(0, 0.95, 0.34);
  group.add(cradle);

  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.045, 10, 24), coilMat);
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.position.set(0, 2.32, 0);
  group.add(ringMesh);

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 2.3),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  return { group, ringMesh };
}

export function buildStarfieldWindowModel(starTex: THREE.CanvasTexture): THREE.Group {
  const group = new THREE.Group();

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x162033,
    roughness: 0.3,
    metalness: 0.86,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.24,
    metalness: 0.9,
  });
  const rimGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.25,
    roughness: 0.2,
  });
  const viewMat = new THREE.MeshBasicMaterial({
    map: starTex,
  });

  const glass = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.8), viewMat);
  glass.position.z = -0.05;
  group.add(glass);

  // Subtle translucent glass sheen in front of deep space backdrop
  const pane = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 2.8),
    new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.08,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
    }),
  );
  pane.position.z = 0.04;
  group.add(pane);

  const topBar = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.34, 0.42), frameMat);
  topBar.position.set(0, 1.54, 0.06);
  group.add(topBar);

  const botBar = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.34, 0.48), frameMat);
  botBar.position.set(0, -1.54, 0.08);
  group.add(botBar);

  const sillLip = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.12, 0.56), trimMat);
  sillLip.position.set(0, -1.38, 0.12);
  group.add(sillLip);

  const sillLight = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.055, 0.08), rimGlowMat);
  sillLight.position.set(0, -1.32, 0.36);
  group.add(sillLight);

  for (const mx of [-3.74, -1.24, 1.24, 3.74]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.36, 0.38), frameMat);
    mullion.position.set(mx, 0, 0.06);
    group.add(mullion);
  }

  return group;
}

export function buildChaserModel(
  archetype: ChaserArchetype,
  shadowTex: THREE.Texture,
  brassTex?: THREE.CanvasTexture,
  brassBumpTex?: THREE.CanvasTexture,
  brassRoughTex?: THREE.CanvasTexture,
  eyeGlowTex?: THREE.CanvasTexture,
  includeLight = false,
): {
  group: THREE.Group;
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  visorMat: THREE.MeshStandardMaterial;
  coreMat: THREE.MeshStandardMaterial;
  brassMats: THREE.MeshStandardMaterial[];
  eyeFlares: THREE.Sprite[];
  faceLight: THREE.PointLight | null;
} {
  const group = new THREE.Group();

  const baseBrassHex =
    archetype === 'stalker' ? 0xd9b058 : archetype === 'charger' ? 0xcc9644 : 0xc2a462;
  const trimBrassHex =
    archetype === 'stalker' ? 0x9b742c : archetype === 'charger' ? 0x8a5d22 : 0x86703d;

  const brassMat = new THREE.MeshStandardMaterial({
    map: brassTex ?? null,
    bumpMap: brassBumpTex ?? null,
    bumpScale: 0.036,
    roughnessMap: brassRoughTex ?? null,
    color: baseBrassHex,
    roughness: 0.42,
    metalness: 0.9,
  });
  const sculptedFaceMat = new THREE.MeshPhysicalMaterial({
    map: brassTex ?? null,
    bumpMap: brassBumpTex ?? null,
    bumpScale: 0.032,
    roughnessMap: brassRoughTex ?? null,
    color: baseBrassHex,
    roughness: 0.3,
    metalness: 0.93,
    clearcoat: 0.44,
    clearcoatRoughness: 0.22,
  });
  const tarnishedMat = new THREE.MeshStandardMaterial({
    bumpMap: brassBumpTex ?? null,
    bumpScale: 0.026,
    color: trimBrassHex,
    roughness: 0.5,
    metalness: 0.8,
  });
  const creaseMat = new THREE.MeshStandardMaterial({
    color: 0x160b04,
    roughness: 0.88,
    metalness: 0.2,
  });
  const mawMat = new THREE.MeshStandardMaterial({
    color: 0x090102,
    roughness: 0.96,
    metalness: 0.08,
  });
  const fangMat = new THREE.MeshPhysicalMaterial({
    color: 0xe7d2a8,
    roughness: 0.18,
    metalness: 0.88,
    clearcoat: 0.52,
    clearcoatRoughness: 0.16,
  });

  const glowHex = archetype === 'stalker' ? 0xf59e0b : archetype === 'charger' ? 0xef4444 : 0xeab308;
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x291808,
    emissive: glowHex,
    emissiveIntensity: 1.15,
    roughness: 0.24,
    metalness: 0.4,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x6b4c1b,
    emissive: glowHex,
    emissiveIntensity: 0.56,
    roughness: 0.28,
    metalness: 0.82,
  });

  // Articulated Horror Head Group (pivots at y=1.25 for uncanny sideways head-cock & twitch)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.25, 0);
  group.add(headGroup);

  // 1. Top Keyring Loop & Antique Side Scrollwork Finials
  const topLoop = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.048, 12, 24), brassMat);
  topLoop.position.set(0, 0.89, 0);
  headGroup.add(topLoop);

  const loopNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.14, 14), tarnishedMat);
  loopNeck.position.set(0, 0.73, 0);
  headGroup.add(loopNeck);

  for (const sx of [-0.46, 0.46]) {
    const scrollRing = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.028, 10, 18), sculptedFaceMat);
    scrollRing.position.set(sx, 0.42, 0);
    headGroup.add(scrollRing);
  }

  // 2. Round Key Bow Medallion
  const bowDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.15, 28), brassMat);
  bowDisc.rotation.x = Math.PI / 2;
  bowDisc.position.set(0, 0.35, 0);
  headGroup.add(bowDisc);

  const bowRim = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.056, 12, 28), sculptedFaceMat);
  bowRim.position.set(0, 0.35, -0.02);
  headGroup.add(bowRim);

  const backBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.08, 20), tarnishedMat);
  backBoss.rotation.x = Math.PI / 2;
  backBoss.position.set(0, 0.35, 0.06);
  headGroup.add(backBoss);

  // 3. Sculpted Horror Face on the -Z Front Face (hollowed sockets, fractures, glaring pupils + flares)
  const browL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.048, 0.078), sculptedFaceMat);
  browL.position.set(-0.145, 0.505, -0.09);
  browL.rotation.z = 0.24;
  headGroup.add(browL);

  const browR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.048, 0.078), sculptedFaceMat);
  browR.position.set(0.145, 0.505, -0.09);
  browR.rotation.z = -0.24;
  headGroup.add(browR);

  // Deep Obsidian Eye Sockets
  const socketGeo = new THREE.SphereGeometry(0.084, 14, 12);
  const socketL = new THREE.Mesh(socketGeo, mawMat);
  socketL.scale.set(1.22, 0.86, 0.55);
  socketL.position.set(-0.14, 0.435, -0.076);
  headGroup.add(socketL);

  const socketR = new THREE.Mesh(socketGeo, mawMat);
  socketR.scale.set(1.22, 0.86, 0.55);
  socketR.position.set(0.14, 0.435, -0.076);
  headGroup.add(socketR);

  // Hollow Eyebrow Hoods + Pinprick Blazing Eyes
  const eyelidGeo = new THREE.SphereGeometry(0.066, 12, 10);
  const eyeL = new THREE.Mesh(eyelidGeo, sculptedFaceMat);
  eyeL.scale.set(1.36, 0.36, 0.52);
  eyeL.position.set(-0.14, 0.475, -0.096);
  headGroup.add(eyeL);

  const eyeR = new THREE.Mesh(eyelidGeo, sculptedFaceMat);
  eyeR.scale.set(1.36, 0.36, 0.52);
  eyeR.position.set(0.14, 0.475, -0.096);
  headGroup.add(eyeR);

  const slitGeo = new THREE.BoxGeometry(0.125, 0.02, 0.045);
  const slitL = new THREE.Mesh(slitGeo, visorMat);
  slitL.position.set(-0.14, 0.432, -0.104);
  headGroup.add(slitL);

  const slitR = new THREE.Mesh(slitGeo, visorMat);
  slitR.position.set(0.14, 0.432, -0.104);
  headGroup.add(slitR);

  const pupilGeo = new THREE.SphereGeometry(0.024, 10, 8);
  const pupilL = new THREE.Mesh(pupilGeo, visorMat);
  pupilL.position.set(-0.14, 0.432, -0.124);
  headGroup.add(pupilL);

  const pupilR = new THREE.Mesh(pupilGeo, visorMat);
  pupilR.position.set(0.14, 0.432, -0.124);
  headGroup.add(pupilR);

  const eyeFlares: THREE.Sprite[] = [];
  if (eyeGlowTex) {
    for (const ex of [-0.14, 0.14]) {
      const flareMat = new THREE.SpriteMaterial({
        map: eyeGlowTex,
        color: glowHex,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const flare = new THREE.Sprite(flareMat);
      flare.position.set(ex, 0.432, -0.148);
      flare.scale.set(0.24, 0.18, 1);
      headGroup.add(flare);
      eyeFlares.push(flare);
    }
  }

  // Forehead & Cheek Fracture Creases
  const crack1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.03), creaseMat);
  crack1.position.set(-0.08, 0.57, -0.085);
  crack1.rotation.z = 0.55;
  headGroup.add(crack1);

  const crack2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.011, 0.03), creaseMat);
  crack2.position.set(0.17, 0.34, -0.092);
  crack2.rotation.z = -0.68;
  headGroup.add(crack2);

  // Gaunt Nose & Sharp Cheekbones
  const noseBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.046, 0.135, 10), sculptedFaceMat);
  noseBridge.position.set(0, 0.365, -0.114);
  noseBridge.rotation.x = -0.26;
  headGroup.add(noseBridge);

  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), sculptedFaceMat);
  noseTip.scale.set(1.32, 0.72, 0.88);
  noseTip.position.set(0, 0.312, -0.136);
  headGroup.add(noseTip);

  const upperLip = new THREE.Mesh(new THREE.SphereGeometry(0.148, 14, 10), sculptedFaceMat);
  upperLip.scale.set(1.42, 0.34, 0.66);
  upperLip.position.set(0, 0.24, -0.106);
  headGroup.add(upperLip);

  // Abyssal Maw Cavity behind jaws
  const mawCavity = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.14), mawMat);
  mawCavity.position.set(0, 0.19, -0.055);
  headGroup.add(mawCavity);

  // 5 Upper Jagged Brass Fangs
  const fangGeo = new THREE.ConeGeometry(0.021, 0.068, 5);
  const upperFangOffsets = [-0.11, -0.055, 0, 0.055, 0.11];
  for (let i = 0; i < upperFangOffsets.length; i++) {
    const f = new THREE.Mesh(fangGeo, fangMat);
    f.rotation.x = Math.PI;
    f.scale.y = i % 2 === 0 ? 1.15 : 0.86;
    f.position.set(upperFangOffsets[i], 0.208, -0.116);
    headGroup.add(f);
  }

  // Articulated Lower Jaw Group (hinges open wide during chase & jumpscare!)
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, 0.21, -0.04);
  headGroup.add(jawGroup);

  const lowerLip = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), sculptedFaceMat);
  lowerLip.scale.set(1.34, 0.42, 0.72);
  lowerLip.position.set(0, -0.024, -0.068);
  jawGroup.add(lowerLip);

  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), tarnishedMat);
  chin.scale.set(1.36, 0.58, 0.54);
  chin.position.set(0, -0.108, -0.038);
  jawGroup.add(chin);

  const lowerFangOffsets = [-0.085, -0.028, 0.028, 0.085];
  for (let i = 0; i < lowerFangOffsets.length; i++) {
    const lf = new THREE.Mesh(fangGeo, fangMat);
    lf.scale.y = 0.88;
    lf.position.set(lowerFangOffsets[i], 0.008, -0.072);
    jawGroup.add(lf);
  }

  let faceLight: THREE.PointLight | null = null;
  if (includeLight) {
    faceLight = new THREE.PointLight(glowHex, 1.05, 11.5, 1.8);
    faceLight.position.set(0, 0.34, -0.45);
    headGroup.add(faceLight);
  }

  // 4. Flared Shoulder Prongs
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.12, 12), tarnishedMat);
  collar.position.set(0, 1.15, 0);
  group.add(collar);

  const prongGeo = new THREE.ConeGeometry(0.055, 0.25, 6);
  const prongL = new THREE.Mesh(prongGeo, brassMat);
  prongL.rotation.z = Math.PI - 0.14;
  prongL.position.set(-0.21, 1.07, 0);
  group.add(prongL);

  const prongR = new THREE.Mesh(prongGeo, brassMat);
  prongR.rotation.z = Math.PI + 0.14;
  prongR.position.set(0.21, 1.07, 0);
  group.add(prongR);

  // 5. Grooved Key Blade Shaft + Bitting Teeth
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.88, 0.085), brassMat);
  shaft.position.set(0, 0.7, 0);
  group.add(shaft);

  const centerFlute = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.86, 0.115), tarnishedMat);
  centerFlute.position.set(0, 0.7, 0);
  group.add(centerFlute);

  const teethSpecs: [number, number, number, number][] = [
    [0.095, 1.0, 0.11, 0.095],
    [0.082, 0.84, 0.085, 0.09],
    [0.105, 0.68, 0.125, 0.1],
    [0.078, 0.52, 0.08, 0.085],
    [0.095, 0.37, 0.1, 0.09],
    [-0.082, 0.92, 0.075, 0.085],
    [-0.075, 0.6, 0.065, 0.08],
  ];
  for (const [tx, ty, tw, th] of teethSpecs) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(tw, th, 0.072), coreMat);
    tooth.position.set(tx, ty, 0);
    group.add(tooth);
  }

  const bladeTip = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.14, 4), brassMat);
  bladeTip.rotation.x = Math.PI;
  bladeTip.rotation.y = Math.PI / 4;
  bladeTip.position.set(0, 0.21, 0);
  group.add(bladeTip);

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 1.75),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.48, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj !== shadowDisc) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return {
    group,
    headGroup,
    jawGroup,
    visorMat,
    coreMat,
    brassMats: [brassMat, sculptedFaceMat, tarnishedMat],
    eyeFlares,
    faceLight,
  };
}

export interface ExitDoorRig {
  group: THREE.Group;
  leftLeaf: THREE.Mesh;
  rightLeaf: THREE.Mesh;
  taskBeacons: THREE.MeshStandardMaterial[];
  beaconLight: THREE.PointLight;
}

export function buildExitDoorModel(x: number, z: number, width: number): ExitDoorRig {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.78,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    emissive: 0x0284c7,
    emissiveIntensity: 0.5,
    roughness: 0.28,
    metalness: 0.55,
  });

  const jambGeo = new THREE.BoxGeometry(0.45, 4.0, 0.85);
  const leftJamb = new THREE.Mesh(jambGeo, frameMat);
  leftJamb.position.set(-width * 0.5 - 0.18, 2.0, 0);
  group.add(leftJamb);

  const rightJamb = new THREE.Mesh(jambGeo, frameMat);
  rightJamb.position.set(width * 0.5 + 0.18, 2.0, 0);
  group.add(rightJamb);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.85, 0.7, 0.85), frameMat);
  lintel.position.set(0, 3.9, 0);
  group.add(lintel);

  const leafGeo = new THREE.BoxGeometry(width * 0.5, 3.5, 0.24);
  const leftLeaf = new THREE.Mesh(leafGeo, leafMat);
  leftLeaf.position.set(-width * 0.25, 1.75, 0);
  group.add(leftLeaf);

  const rightLeaf = new THREE.Mesh(leafGeo, leafMat);
  rightLeaf.position.set(width * 0.25, 1.75, 0);
  group.add(rightLeaf);

  const taskBeacons: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 6; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const orb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.14), mat);
    orb.position.set((i - 2.5) * 0.62, 3.85, -0.44);
    group.add(orb);
    taskBeacons.push(mat);
  }

  const beaconLight = new THREE.PointLight(0x38bdf8, 2.0, 12, 2);
  beaconLight.position.set(0, 3.2, -0.9);
  group.add(beaconLight);

  return { group, leftLeaf, rightLeaf, taskBeacons, beaconLight };
}

export function buildPlayerAvatarModel(accentHex: string, shadowTex: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x1e2536,
    roughness: 0.65,
    metalness: 0.35,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.9,
    roughness: 0.3,
    metalness: 0.4,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.6,
    roughness: 0.15,
  });

  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.72, 10), suitMat);
  legs.position.y = 0.36;
  group.add(legs);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.3), suitMat);
  torso.position.y = 1.02;
  group.add(torso);

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.16), accentMat);
  pack.position.set(0, 1.05, 0.2);
  group.add(pack);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), suitMat);
  helmet.position.y = 1.52;
  group.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.06), visorMat);
  visor.position.set(0, 1.54, -0.16);
  group.add(visor);

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  return group;
}

export interface SpaceshipRig {
  group: THREE.Group;
  leftFlame: THREE.Mesh;
  rightFlame: THREE.Mesh;
  thrusterLight: THREE.PointLight;
}

export function buildSpaceshipModel(): SpaceshipRig {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.28,
    metalness: 0.78,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.48,
    metalness: 0.65,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.24,
    metalness: 0.9,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.9,
    roughness: 0.12,
    metalness: 0.35,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.9,
  });

  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 5.2, 16), hullMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.y = 1.4;
  group.add(fuselage);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.2, 16), hullMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 1.4, -3.7);
  group.add(nose);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 12), canopyMat);
  canopy.scale.set(0.95, 0.65, 1.85);
  canopy.position.set(0, 1.92, -1.35);
  group.add(canopy);

  const wingGeo = new THREE.BoxGeometry(6.4, 0.16, 2.3);
  const wings = new THREE.Mesh(wingGeo, wingMat);
  wings.position.set(0, 1.25, 0.7);
  group.add(wings);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.08, 0.32), goldMat);
  stripe.position.set(0, 1.33, 1.2);
  group.add(stripe);

  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.45, 1.6), wingMat);
  fin.position.set(0, 2.35, 1.75);
  group.add(fin);

  const bellGeo = new THREE.CylinderGeometry(0.42, 0.56, 0.9, 14);
  const leftBell = new THREE.Mesh(bellGeo, wingMat);
  leftBell.rotation.x = Math.PI / 2;
  leftBell.position.set(-0.95, 1.3, 2.7);
  group.add(leftBell);

  const rightBell = new THREE.Mesh(bellGeo, wingMat);
  rightBell.rotation.x = Math.PI / 2;
  rightBell.position.set(0.95, 1.3, 2.7);
  group.add(rightBell);

  const flameGeo = new THREE.ConeGeometry(0.42, 2.8, 12);
  flameGeo.rotateX(Math.PI / 2);
  const leftFlame = new THREE.Mesh(flameGeo, flameMat);
  leftFlame.position.set(-0.95, 1.3, 4.4);
  group.add(leftFlame);

  const rightFlame = new THREE.Mesh(flameGeo, flameMat);
  rightFlame.position.set(0.95, 1.3, 4.4);
  group.add(rightFlame);

  const thrusterLight = new THREE.PointLight(0x38bdf8, 8, 28, 1.4);
  thrusterLight.position.set(0, 1.3, 3.8);
  group.add(thrusterLight);

  return { group, leftFlame, rightFlame, thrusterLight };
}

export interface EarthLandingRig {
  group: THREE.Group;
  planet: THREE.Mesh;
  atmo: THREE.Mesh;
  padGroup: THREE.Group;
  padRing: THREE.Mesh;
}

export function buildEarthAndLandingPad(earthTex: THREE.CanvasTexture): EarthLandingRig {
  const group = new THREE.Group();

  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(26, 36, 28),
    new THREE.MeshStandardMaterial({
      map: earthTex,
      color: 0xffffff,
      roughness: 0.68,
      metalness: 0.06,
    }),
  );
  planet.position.set(0, -14, -45);
  group.add(planet);

  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(26.7, 32, 24),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      side: THREE.BackSide,
    }),
  );
  atmo.position.copy(planet.position);
  group.add(atmo);

  const padGroup = new THREE.Group();
  const padBase = new THREE.Mesh(
    new THREE.CylinderGeometry(11, 13, 1.1, 32),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.5 }),
  );
  padBase.position.set(0, -0.55, 0);
  padGroup.add(padBase);

  const padRing = new THREE.Mesh(
    new THREE.TorusGeometry(8.5, 0.22, 10, 36),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    }),
  );
  padRing.rotation.x = Math.PI / 2;
  padRing.position.set(0, 0.06, 0);
  padGroup.add(padRing);
  group.add(padGroup);

  return { group, planet, atmo, padGroup, padRing };
}

export interface EscapeGuideRig {
  group: THREE.Group;
  guideArm: THREE.Group;
  haloRing: THREE.Mesh;
}

export function buildGuideNpcModel(shadowTex: THREE.Texture): EscapeGuideRig {
  const group = new THREE.Group();

  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a5f,
    roughness: 0.55,
    metalness: 0.35,
  });
  const harnessMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xb45309,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.4,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe6b89c,
    roughness: 0.65,
    metalness: 0.05,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x262626,
    roughness: 0.85,
  });
  const holoMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.9,
    roughness: 0.15,
  });

  // Boots & Legs
  for (const lx of [-0.14, 0.14]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.78, 10), suitMat);
    leg.position.set(lx, 0.39, 0);
    group.add(leg);
  }

  // Torso & Tactical Harness
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.66, 0.3), suitMat);
  torso.position.set(0, 1.11, 0);
  group.add(torso);

  const harness = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.24, 0.33), harnessMat);
  harness.position.set(0, 1.18, 0);
  group.add(harness);

  // Left resting arm
  const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.075, 0.58, 10), suitMat);
  leftArm.position.set(-0.35, 1.12, 0.04);
  leftArm.rotation.z = 0.14;
  group.add(leftArm);

  // Right animated guiding arm + Holographic Wrist Beacon
  const guideArm = new THREE.Group();
  guideArm.position.set(0.35, 1.35, 0);
  const rightArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.075, 0.56, 10), suitMat);
  rightArmMesh.position.set(0.06, -0.22, -0.14);
  rightArmMesh.rotation.x = 0.75;
  guideArm.add(rightArmMesh);

  const wristPad = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.18), holoMat);
  wristPad.position.set(0.08, -0.36, -0.32);
  guideArm.add(wristPad);
  group.add(guideArm);

  // Open-visor Human Face (Officer Marcus Vance)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 14), skinMat);
  head.position.set(0, 1.64, 0);
  group.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.198, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.set(0, 1.66, 0.01);
  group.add(hair);

  // Eyes & Friendly Headset Mic
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (const ex of [-0.06, 0.06]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
    eye.position.set(ex, 1.66, -0.17);
    group.add(eye);
  }
  const headset = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.12), harnessMat);
  headset.position.set(0.19, 1.64, -0.02);
  group.add(headset);

  // Overhead Glowing Guide Halo
  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 8, 24), holoMat);
  haloRing.rotation.x = Math.PI / 2;
  haloRing.position.set(0, 2.08, 0);
  group.add(haloRing);

  const beaconLight = new THREE.PointLight(0x38bdf8, 1.4, 6.2, 2);
  beaconLight.position.set(0, 1.9, -0.4);
  group.add(beaconLight);

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 1.4),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  return { group, guideArm, haloRing };
}

export interface WaypointBeaconRig {
  group: THREE.Group;
  ring: THREE.Mesh;
  diamond: THREE.Mesh;
}

export function buildWaypointBeaconModel(): WaypointBeaconRig {
  const group = new THREE.Group();
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.2,
    transparent: true,
    opacity: 0.78,
    roughness: 0.2,
  });

  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.06, 8, 32), beaconMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.12;
  group.add(ring);

  const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), beaconMat);
  diamond.position.y = 2.6;
  group.add(diamond);

  return { group, ring, diamond };
}

export interface RemoteAvatarRig {
  group: THREE.Group;
  crewGroup: THREE.Group;
  keyGroup: THREE.Group;
  speakingHalo: THREE.Mesh;
  torchLight: THREE.SpotLight;
  torchTarget: THREE.Object3D;
}

export function buildRemoteCrewmateAvatar(accentHex: string, shadowTex: THREE.Texture): RemoteAvatarRig {
  const group = new THREE.Group();
  const crewGroup = buildPlayerAvatarModel(accentHex, shadowTex);
  group.add(crewGroup);

  const keyRig = buildChaserModel('charger', shadowTex);
  const keyGroup = keyRig.group;
  keyGroup.scale.setScalar(2.35);
  keyGroup.visible = false;
  group.add(keyGroup);

  const speakingHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.032, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0x10b981 }),
  );
  speakingHalo.rotation.x = Math.PI / 2;
  speakingHalo.position.set(0, 1.85, 0);
  speakingHalo.visible = false;
  group.add(speakingHalo);

  const torchLight = new THREE.SpotLight(0xe0f2fe, 0, 32, Math.PI / 4, 0.52, 1.15);
  torchLight.position.set(0.2, 1.35, -0.2);
  const torchTarget = new THREE.Object3D();
  torchTarget.position.set(0, 1.2, -5.5);
  group.add(torchLight);
  group.add(torchTarget);
  torchLight.target = torchTarget;

  return { group, crewGroup, keyGroup, speakingHalo, torchLight, torchTarget };
}

export interface RealHandsRig {
  group: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftHandGroup: THREE.Group;
  rightHandGroup: THREE.Group;
  leftFingers: THREE.Group[];
  rightFingers: THREE.Group[];
  leftThumb: THREE.Group;
  rightThumb: THREE.Group;
}

export function buildRealHandsViewModel(): RealHandsRig {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8a386,
    roughness: 0.48,
    metalness: 0.02,
    clearcoat: 0.1,
    clearcoatRoughness: 0.55,
  });
  const palmShadeMat = new THREE.MeshPhysicalMaterial({
    color: 0xc58d71,
    roughness: 0.54,
    metalness: 0.02,
  });
  const nailMat = new THREE.MeshStandardMaterial({
    color: 0xf1d6c8,
    roughness: 0.3,
    metalness: 0.04,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0x162030,
    roughness: 0.72,
    metalness: 0.24,
  });
  const cuffRingMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.34,
    metalness: 0.78,
  });
  const bioLedMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  const makeArmAndHand = (isRight: boolean, curlAmount: number) => {
    const armGroup = new THREE.Group();

    // Tactical EVA forearm sleeve & ribbed wrist seal
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.052, 0.36, 14), sleeveMat);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(0, -0.018, 0.22);
    armGroup.add(forearm);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.065, 16), cuffRingMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, -0.008, 0.065);
    armGroup.add(cuff);

    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.039, 0.005, 8, 18), cuffRingMat);
    strap.position.set(0, -0.008, 0.045);
    armGroup.add(strap);

    if (!isRight) {
      // Tactical wrist-watch / vitals strip on left cuff
      const watch = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.012, 0.038), cuffRingMat);
      watch.position.set(0, 0.038, 0.065);
      armGroup.add(watch);
      const screen = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.004, 0.026), bioLedMat);
      screen.position.set(0, 0.044, 0.065);
      armGroup.add(screen);
    }

    const handGroup = new THREE.Group();
    handGroup.position.set(0, 0, 0.02);
    armGroup.add(handGroup);

    // Sculpted anatomical wrist + metacarpal palm
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.045, 12), skinMat);
    wrist.rotation.x = Math.PI / 2;
    wrist.position.set(0, 0, 0.012);
    handGroup.add(wrist);

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.026, 0.088), skinMat);
    palm.position.set(0, 0, -0.036);
    handGroup.add(palm);

    const palmHollow = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.01, 0.064), palmShadeMat);
    palmHollow.position.set(0, -0.012, -0.038);
    handGroup.add(palmHollow);

    // 4 Articulated 3-Phalanx Human Fingers with knuckles and fingernails
    const fingers: THREE.Group[] = [];
    const fingerSpecs = [
      { x: isRight ? -0.027 : 0.027, len: 0.068, radius: 0.0086 }, // index
      { x: isRight ? -0.009 : 0.009, len: 0.074, radius: 0.0088 }, // middle
      { x: isRight ? 0.009 : -0.009, len: 0.068, radius: 0.0082 }, // ring
      { x: isRight ? 0.026 : -0.026, len: 0.054, radius: 0.0072 }, // pinky
    ];

    for (const fs of fingerSpecs) {
      const fPivot = new THREE.Group();
      fPivot.position.set(fs.x, 0.004, -0.078);
      fPivot.rotation.x = -curlAmount * 0.65;

      const knuck = new THREE.Mesh(new THREE.SphereGeometry(fs.radius * 1.15, 8, 8), skinMat);
      fPivot.add(knuck);

      const seg1Len = fs.len * 0.48;
      const prox = new THREE.Mesh(new THREE.CylinderGeometry(fs.radius * 0.92, fs.radius, seg1Len, 8), skinMat);
      prox.rotation.x = Math.PI / 2;
      prox.position.set(0, 0, -seg1Len * 0.5);
      fPivot.add(prox);

      const midPivot = new THREE.Group();
      midPivot.position.set(0, 0, -seg1Len);
      midPivot.rotation.x = -curlAmount * 0.9;
      fPivot.add(midPivot);

      const joint = new THREE.Mesh(new THREE.SphereGeometry(fs.radius * 0.96, 8, 8), palmShadeMat);
      midPivot.add(joint);

      const seg2Len = fs.len * 0.52;
      const dist = new THREE.Mesh(new THREE.CylinderGeometry(fs.radius * 0.72, fs.radius * 0.9, seg2Len, 8), skinMat);
      dist.rotation.x = Math.PI / 2;
      dist.position.set(0, 0, -seg2Len * 0.5);
      midPivot.add(dist);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(fs.radius * 0.76, 8, 8), skinMat);
      tip.position.set(0, 0, -seg2Len);
      midPivot.add(tip);

      const nail = new THREE.Mesh(new THREE.BoxGeometry(fs.radius * 1.1, 0.003, fs.radius * 1.3), nailMat);
      nail.position.set(0, fs.radius * 0.72, -seg2Len + fs.radius * 0.5);
      midPivot.add(nail);

      handGroup.add(fPivot);
      fingers.push(fPivot);
    }

    // Opposable Anatomical Thumb + Thenar Muscle Pad
    const thumbBase = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), palmShadeMat);
    thumbBase.position.set(isRight ? -0.032 : 0.032, -0.005, -0.022);
    handGroup.add(thumbBase);

    const thumbPivot = new THREE.Group();
    thumbPivot.position.set(isRight ? -0.042 : 0.042, 0.0, -0.034);
    thumbPivot.rotation.y = isRight ? 0.58 : -0.58;
    thumbPivot.rotation.x = -curlAmount * 0.4;

    const thumbProx = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0115, 0.034, 8), skinMat);
    thumbProx.rotation.x = Math.PI / 2;
    thumbProx.position.set(0, 0, -0.017);
    thumbPivot.add(thumbProx);

    const thumbDist = new THREE.Mesh(new THREE.CylinderGeometry(0.0082, 0.0095, 0.028, 8), skinMat);
    thumbDist.rotation.x = Math.PI / 2;
    thumbDist.rotation.z = isRight ? -0.25 : 0.25;
    thumbDist.position.set(0, -0.004, -0.045);
    thumbPivot.add(thumbDist);

    const thumbTip = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 8), skinMat);
    thumbTip.position.set(0, -0.005, -0.059);
    thumbPivot.add(thumbTip);

    handGroup.add(thumbPivot);

    return { armGroup, handGroup, fingers, thumbPivot };
  };

  // Left hand sits ready to grab crates/items (flashlight mounts cleanly to left wrist/forearm cuff)
  const left = makeArmAndHand(false, 0.36);
  left.armGroup.position.set(-0.235, -0.21, -0.34);
  left.armGroup.rotation.set(0.16, -0.18, 0.36);
  group.add(left.armGroup);

  // Right hand sits ready in open/tactical posture and extends forward to grab/throw crates
  const right = makeArmAndHand(true, 0.36);
  right.armGroup.position.set(0.255, -0.21, -0.36);
  right.armGroup.rotation.set(0.14, 0.16, -0.26);
  group.add(right.armGroup);

  return {
    group,
    leftArm: left.armGroup,
    rightArm: right.armGroup,
    leftHandGroup: left.handGroup,
    rightHandGroup: right.handGroup,
    leftFingers: left.fingers,
    rightFingers: right.fingers,
    leftThumb: left.thumbPivot,
    rightThumb: right.thumbPivot,
  };
}

export function buildMovablePropModel(
  prop: MovablePropState,
  metalTex: THREE.CanvasTexture,
  hazardTex: THREE.CanvasTexture,
  toyTex: THREE.CanvasTexture,
  shadowTex: THREE.Texture,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(prop.x, prop.y, prop.z);
  group.rotation.y = prop.rotationY;

  const mainMat = new THREE.MeshStandardMaterial({
    map: prop.kind === 'toy_block' || prop.kind === 'toy_crate' ? toyTex : metalTex,
    color: prop.colorHex,
    roughness: 0.36,
    metalness: prop.kind === 'fuel_barrel' || prop.kind === 'power_cube' ? 0.55 : 0.25,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: prop.accentHex,
    emissive: prop.accentHex,
    emissiveIntensity: prop.kind === 'power_cube' ? 1.55 : 0.4,
    roughness: 0.25,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    roughness: 0.45,
  });

  const s = prop.halfSize * 2;
  const h = prop.height;

  if (prop.kind === 'fuel_barrel') {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(prop.radius, prop.radius, h, 16), mainMat);
    drum.position.y = h * 0.5;
    group.add(drum);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(prop.radius + 0.025, prop.radius + 0.025, h * 0.28, 16), hazardMat);
    band.position.y = h * 0.55;
    group.add(band);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(prop.radius * 0.8, prop.radius * 0.8, 0.08, 14), accentMat);
    cap.position.y = h + 0.02;
    group.add(cap);
  } else if (prop.kind === 'power_cube') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(s, h, s), mainMat);
    box.position.y = h * 0.5;
    group.add(box);

    const core = new THREE.Mesh(new THREE.BoxGeometry(s * 0.62, h * 0.62, s * 1.04), accentMat);
    core.position.y = h * 0.5;
    group.add(core);

    const core2 = new THREE.Mesh(new THREE.BoxGeometry(s * 1.04, h * 0.62, s * 0.62), accentMat);
    core2.position.y = h * 0.5;
    group.add(core2);
  } else if (prop.kind === 'debris_crate') {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(s, h, s), hazardMat);
    crate.position.y = h * 0.5;
    group.add(crate);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(s * 0.86, h * 0.86, s * 1.03), mainMat);
    frame.position.y = h * 0.5;
    group.add(frame);
  } else {
    // Colorful Poppy Playtime Toy Block / Toy Crate
    const block = new THREE.Mesh(new THREE.BoxGeometry(s, h, s), mainMat);
    block.position.y = h * 0.5;
    group.add(block);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(s * 0.72, h * 1.02, s * 0.72), accentMat);
    trim.position.y = h * 0.5;
    group.add(trim);

    const sideEmblem = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.24, s * 0.24, s * 1.03, 14), accentMat);
    sideEmblem.rotation.x = Math.PI / 2;
    sideEmblem.position.y = h * 0.5;
    group.add(sideEmblem);
  }

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(s * 1.55, s * 1.55),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.42, depthWrite: false }),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj !== shadowDisc) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return group;
}

export interface PressurePlateRig {
  group: THREE.Group;
  padMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshStandardMaterial;
  padMesh: THREE.Mesh;
}

export function buildPressurePlateModel(
  plate: PressurePlateState,
  hazardTex: THREE.CanvasTexture,
): PressurePlateRig {
  const group = new THREE.Group();
  group.position.set(plate.x, 0, plate.z);

  const rimMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    roughness: 0.45,
    metalness: 0.35,
  });
  const padMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.5,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(plate.radius + 0.24, plate.radius + 0.36, 0.14, 24), rimMat);
  base.position.y = 0.07;
  group.add(base);

  const padMesh = new THREE.Mesh(new THREE.CylinderGeometry(plate.radius * 0.86, plate.radius * 0.86, 0.16, 24), padMat);
  padMesh.position.y = 0.15;
  group.add(padMesh);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(plate.radius + 0.12, 0.055, 8, 28), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.16;
  group.add(ring);

  return { group, padMat, ringMat, padMesh };
}

export interface InteractiveSwitchRig {
  group: THREE.Group;
  levers: THREE.Mesh[];
  ledMats: THREE.MeshStandardMaterial[];
  wiresBundle: THREE.Group;
}

export function buildInteractiveSwitchPanelModel(
  sw: ShipSwitchState,
  metalTex: THREE.CanvasTexture,
  hazardTex: THREE.CanvasTexture,
): InteractiveSwitchRig {
  const group = new THREE.Group();
  group.position.set(sw.x, sw.y, sw.z);
  group.rotation.y = sw.rotationY;

  const boxMat = new THREE.MeshStandardMaterial({
    map: metalTex,
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.65,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x0b1220,
    roughness: 0.65,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    color: 0xffffff,
    roughness: 0.45,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.25,
    metalness: 0.72,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.25,
    metalness: 0.85,
  });
  const sparkMat = new THREE.MeshStandardMaterial({
    color: sw.accentHex,
    emissive: sw.accentHex,
    emissiveIntensity: 1.9,
    roughness: 0.2,
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.18, 0.26), boxMat);
  group.add(chassis);

  const header = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 0.28), hazardMat);
  header.position.y = 0.62;
  group.add(header);

  const facePlate = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.86, 0.05), plateMat);
  facePlate.position.z = 0.13;
  group.add(facePlate);

  const levers: THREE.Mesh[] = [];
  const ledMats: THREE.MeshStandardMaterial[] = [];
  const count = Math.max(3, Math.min(6, sw.switchCount));
  const span = 0.72;

  for (let i = 0; i < count; i++) {
    const lx = count === 1 ? 0 : -span * 0.5 + (i / (count - 1)) * span;
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.24, 0.09), handleMat);
    lever.position.set(lx, -0.04, 0.18);
    lever.rotation.x = sw.isOn ? -0.58 : 0.58;
    group.add(lever);
    levers.push(lever);

    const activeHex = sw.isOn ? 0x10b981 : 0xef4444;
    const ledMat = new THREE.MeshStandardMaterial({
      color: activeHex,
      emissive: activeHex,
      emissiveIntensity: sw.isOn ? 2.1 : 1.35,
      roughness: 0.2,
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), ledMat);
    led.position.set(lx, 0.26, 0.17);
    group.add(led);
    ledMats.push(ledMat);
  }

  const wireMats = createWireMatCache();
  const wiresBundle = addDanglingWireBundle(
    group,
    `${sw.id}-w`,
    4,
    0.58,
    0.16,
    0.65,
    1.35,
    -0.56,
    wireMats,
    copperMat,
    sparkMat,
  );

  return { group, levers, ledMats, wiresBundle };
}

export interface SpaceshipArchitectureEffects {
  swayingGroups: THREE.Group[];
  blinkingNodes: { mat: THREE.MeshStandardMaterial; phase: number; baseHex: number }[];
  wireSparkTips: THREE.Mesh[];
}

export function buildSpaceshipArchitectureShell(
  scene: THREE.Scene,
  boxes: BoxCollider[],
  metalTex: THREE.CanvasTexture,
  hazardTex: THREE.CanvasTexture,
  metalBumpTex?: THREE.CanvasTexture,
  metalRoughTex?: THREE.CanvasTexture,
): SpaceshipArchitectureEffects {
  const wallHeight = 6.0;
  const swayingGroups: THREE.Group[] = [];
  const wireSparkTips: THREE.Mesh[] = [];
  const blinkingNodes: { mat: THREE.MeshStandardMaterial; phase: number; baseHex: number }[] = [];

  const ribMat = new THREE.MeshStandardMaterial({
    map: metalTex,
    bumpMap: metalBumpTex ?? null,
    bumpScale: 0.024,
    roughnessMap: metalRoughTex ?? null,
    color: 0xdbeafe,
    roughness: 0.44,
    metalness: 0.72,
  });
  const gussetMat = new THREE.MeshStandardMaterial({
    map: hazardTex,
    color: 0xffffff,
    roughness: 0.45,
    metalness: 0.35,
  });
  const sconceMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.95,
    roughness: 0.18,
  });

  // 1. Instanced Wall Stanchion Bulkhead Ribs, 45° Octagonal Hull Knee-Braces & Glowing Vertical Wall Sconces
  const ribPositions: { x: number; z: number; rotY: number }[] = [];
  for (const box of boxes) {
    if (box.kind !== 'wall' && box.kind !== 'divider') continue;
    const w = box.maxX - box.minX;
    const d = box.maxZ - box.minZ;
    const cx = (box.minX + box.maxX) * 0.5;
    const cz = (box.minZ + box.maxZ) * 0.5;
    if (w >= 7 && w >= d) {
      const steps = Math.max(1, Math.floor(w / 7.5));
      for (let i = 1; i < steps; i++) {
        const px = box.minX + (i / steps) * w;
        ribPositions.push({ x: px, z: cz, rotY: 0 });
      }
    } else if (d >= 7 && d > w) {
      const steps = Math.max(1, Math.floor(d / 7.5));
      for (let i = 1; i < steps; i++) {
        const pz = box.minZ + (i / steps) * d;
        ribPositions.push({ x: cx, z: pz, rotY: Math.PI / 2 });
      }
    }
  }

  if (ribPositions.length > 0) {
    const colGeo = new THREE.BoxGeometry(0.56, wallHeight, 2.06);
    const colInst = new THREE.InstancedMesh(colGeo, ribMat, ribPositions.length);
    const braceGeo = new THREE.BoxGeometry(0.46, 0.72, 2.28);
    const braceInst = new THREE.InstancedMesh(braceGeo, gussetMat, ribPositions.length);
    const sconceGeo = new THREE.BoxGeometry(0.18, 2.25, 2.22);
    const sconceInst = new THREE.InstancedMesh(sconceGeo, sconceMat, ribPositions.length);
    const strutGeo = new THREE.BoxGeometry(0.38, 1.65, 0.34);
    const strutInst = new THREE.InstancedMesh(strutGeo, ribMat, ribPositions.length * 2);

    const offsetVec = new THREE.Vector3();
    const localRot = new THREE.Quaternion();
    const worldRot = new THREE.Quaternion();
    const tiltAxis = new THREE.Vector3(1, 0, 0);

    for (let i = 0; i < ribPositions.length; i++) {
      const rp = ribPositions[i];
      _shellEuler.set(0, rp.rotY, 0);
      _shellQuat.setFromEuler(_shellEuler);
      _shellVec.set(rp.x, wallHeight * 0.5, rp.z);
      _shellScale.set(1, 1, 1);
      _shellMat4.compose(_shellVec, _shellQuat, _shellScale);
      colInst.setMatrixAt(i, _shellMat4);

      _shellVec.set(rp.x, wallHeight - 0.36, rp.z);
      _shellMat4.compose(_shellVec, _shellQuat, _shellScale);
      braceInst.setMatrixAt(i, _shellMat4);

      _shellVec.set(rp.x, 2.65, rp.z);
      _shellMat4.compose(_shellVec, _shellQuat, _shellScale);
      sconceInst.setMatrixAt(i, _shellMat4);

      // Pair of 45-degree octagonal hull struts flaring out to ceiling on both wall faces
      for (let side = 0; side < 2; side++) {
        const sign = side === 0 ? 1 : -1;
        offsetVec.set(0, 0, sign * 1.24).applyQuaternion(_shellQuat);
        _shellVec.set(rp.x + offsetVec.x, wallHeight - 0.56, rp.z + offsetVec.z);
        localRot.setFromAxisAngle(tiltAxis, sign * (Math.PI / 4));
        worldRot.multiplyQuaternions(_shellQuat, localRot);
        _shellMat4.compose(_shellVec, worldRot, _shellScale);
        strutInst.setMatrixAt(i * 2 + side, _shellMat4);
      }
    }
    colInst.instanceMatrix.needsUpdate = true;
    braceInst.instanceMatrix.needsUpdate = true;
    sconceInst.instanceMatrix.needsUpdate = true;
    strutInst.instanceMatrix.needsUpdate = true;
    colInst.computeBoundingSphere();
    braceInst.computeBoundingSphere();
    sconceInst.computeBoundingSphere();
    strutInst.computeBoundingSphere();
    colInst.matrixAutoUpdate = false;
    braceInst.matrixAutoUpdate = false;
    sconceInst.matrixAutoUpdate = false;
    strutInst.matrixAutoUpdate = false;
    scene.add(colInst);
    scene.add(braceInst);
    scene.add(sconceInst);
    scene.add(strutInst);
  }

  // 2. Overhead Starship Ceiling Cable Trays & Cross-Hull Conduit Pipe Network (360m x 280m)
  const deckSpanW = ROOM_HALF_W * 2 - 4;
  const deckSpanD = ROOM_HALF_D * 2 - 4;
  const trayMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.68, metalness: 0.38 });
  const trayXs = [-142, -96, -54, -22, 0, 22, 54, 96, 142];
  const trayGeo = new THREE.BoxGeometry(1.15, 0.16, deckSpanD);
  const trayInst = new THREE.InstancedMesh(trayGeo, trayMat, trayXs.length);
  for (let i = 0; i < trayXs.length; i++) {
    _shellQuat.identity();
    _shellVec.set(trayXs[i], wallHeight - 0.34, 0);
    _shellScale.set(1, 1, 1);
    _shellMat4.compose(_shellVec, _shellQuat, _shellScale);
    trayInst.setMatrixAt(i, _shellMat4);
  }
  trayInst.instanceMatrix.needsUpdate = true;
  trayInst.computeBoundingSphere();
  trayInst.matrixAutoUpdate = false;
  scene.add(trayInst);

  // Colored Coolant, O2, Fuel & Power Overhead Pipe Runs (span full 360m x 280m ship corridors)
  const pipeSpecs: { x: number; y: number; hex: number; radius: number }[] = [
    { x: -141.4, y: wallHeight - 0.54, hex: 0x06b6d4, radius: 0.13 },
    { x: -95.4, y: wallHeight - 0.54, hex: 0x06b6d4, radius: 0.13 },
    { x: -54.7, y: wallHeight - 0.54, hex: 0x3b82f6, radius: 0.11 },
    { x: -22.3, y: wallHeight - 0.52, hex: 0xf59e0b, radius: 0.12 },
    { x: -0.45, y: wallHeight - 0.56, hex: 0xef4444, radius: 0.13 },
    { x: 0.45, y: wallHeight - 0.56, hex: 0x38bdf8, radius: 0.13 },
    { x: 22.3, y: wallHeight - 0.52, hex: 0x10b981, radius: 0.12 },
    { x: 54.4, y: wallHeight - 0.54, hex: 0xf97316, radius: 0.13 },
    { x: 96.2, y: wallHeight - 0.54, hex: 0x10b981, radius: 0.11 },
    { x: 141.4, y: wallHeight - 0.54, hex: 0xf59e0b, radius: 0.12 },
  ];
  const pipeGeo = new THREE.CylinderGeometry(1, 1, deckSpanD - 2, 10);
  pipeGeo.rotateX(Math.PI / 2);
  for (const ps of pipeSpecs) {
    const pipeMat = new THREE.MeshStandardMaterial({
      color: ps.hex,
      roughness: 0.62,
      metalness: 0.36,
    });
    const mesh = new THREE.Mesh(pipeGeo, pipeMat);
    mesh.position.set(ps.x, ps.y, 0);
    mesh.scale.set(ps.radius, ps.radius, 1);
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
  }

  // Cross-axis transverse overhead pipes every 24m across 360m x 280m hull
  const crossPipeZs = [-120, -96, -72, -48, -24, 0, 24, 48, 72, 96, 120];
  const crossGeo = new THREE.CylinderGeometry(0.13, 0.13, deckSpanW, 10);
  crossGeo.rotateZ(Math.PI / 2);
  const crossInst = new THREE.InstancedMesh(
    crossGeo,
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.62, metalness: 0.42 }),
    crossPipeZs.length,
  );
  for (let i = 0; i < crossPipeZs.length; i++) {
    _shellQuat.identity();
    _shellVec.set(0, wallHeight - 0.74, crossPipeZs[i]);
    _shellScale.set(1, 1, 1);
    _shellMat4.compose(_shellVec, _shellQuat, _shellScale);
    crossInst.setMatrixAt(i, _shellMat4);
  }
  crossInst.instanceMatrix.needsUpdate = true;
  crossInst.computeBoundingSphere();
  crossInst.matrixAutoUpdate = false;
  scene.add(crossInst);

  // 3. Torn Overhead Junction Boxes with Random Dangling Colored Wire Bundles across every wing
  const wireMats = createWireMatCache();
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.36, metalness: 0.75 });
  const sparkMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0x38bdf8,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const jBoxGeo = new THREE.BoxGeometry(0.78, 0.22, 0.62);
  const jFlangeGeo = new THREE.BoxGeometry(0.94, 0.06, 0.78);
  const jPipeGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.5, 8);
  jPipeGeo.rotateZ(Math.PI / 2);
  const jBoxMat = new THREE.MeshStandardMaterial({ color: 0x3b4963, roughness: 0.64, metalness: 0.42 });

  const danglingPoints: [number, number][] = [
    [-12, 4],
    [-6, -8],
    [8, 4],
    [16, -6],
    [-20, -14],
    [20, 12],
    [48, -10],
    [58, 10],
    [-48, 8],
    [-108, 28],
    [-144, 62],
    [-92, 92],
    [-54, 112],
    [-108, -36],
    [-148, -64],
    [-76, -86],
    [-138, -112],
    [92, -18],
    [138, -38],
    [96, -84],
    [146, -108],
    [-18, -54],
    [26, -62],
    [-10, -108],
    [44, -104],
    [-16, 54],
    [24, 62],
    [-14, 104],
    [32, 108],
    [86, 52],
    [134, 58],
    [88, 108],
    [138, 116],
  ];

  for (let idx = 0; idx < danglingPoints.length; idx++) {
    const [dx, dz] = danglingPoints[idx];
    const cluster = new THREE.Group();
    cluster.position.set(dx, wallHeight, dz);

    const jFlange = new THREE.Mesh(jFlangeGeo, trayMat);
    jFlange.position.y = -0.03;
    cluster.add(jFlange);

    const jBox = new THREE.Mesh(jBoxGeo, jBoxMat);
    jBox.position.y = -0.12;
    cluster.add(jBox);

    const jPipe = new THREE.Mesh(jPipeGeo, jBoxMat);
    jPipe.position.y = -0.1;
    cluster.add(jPipe);

    const panelLid = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 0.44), gussetMat);
    panelLid.position.set(0.36, -0.24, 0);
    panelLid.rotation.set(0.1, idx * 0.25, -1.04);
    cluster.add(panelLid);

    const bundle = addDanglingWireBundle(
      cluster,
      `ceil-wire-${idx}`,
      4 + (idx % 3),
      0.46,
      0.38,
      1.15,
      2.35,
      -0.18,
      wireMats,
      copperMat,
      sparkMat,
    );
    swayingGroups.push(bundle);
    bundle.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj.userData.isSparkTip) {
        wireSparkTips.push(obj as THREE.Mesh);
      }
    });

    scene.add(cluster);
  }

  return { swayingGroups, blinkingNodes, wireSparkTips };
}



