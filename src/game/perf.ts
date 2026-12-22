import type { ChaserBehaviorState } from './types';

export type ChaserVisualMode = 'ko' | 'hit' | 'windup' | 'alert' | 'stun' | 'hunt' | 'patrol';

export interface ChaserLightAssignment {
  chaserId: string;
  x: number;
  y: number;
  z: number;
  colorHex: number;
  intensity: number;
}

export function isWithinCullRadiusSq(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  maxDistSq: number,
): boolean {
  const dx = ax - bx;
  const dz = az - bz;
  return dx * dx + dz * dz <= maxDistSq;
}

export function computeChaserVisualMode(chaser: {
  state: ChaserBehaviorState;
  hitFlashTimer: number;
  nearAlert?: boolean;
  investigateTimer?: number;
  noiseTimer?: number;
}): ChaserVisualMode {
  if (chaser.state === 'ko') return 'ko';
  if (chaser.hitFlashTimer > 0) return 'hit';
  if (chaser.state === 'windup') return 'windup';
  if (chaser.nearAlert || chaser.state === 'chase') return 'alert';
  if (chaser.state === 'stunned') return 'stun';
  if ((chaser.investigateTimer ?? 0) > 0 || (chaser.noiseTimer ?? 0) > 0) return 'hunt';
  return 'patrol';
}

export function snapShadowAnchor(pos: number, gridStep = 10): number {
  return Math.round(pos / gridStep) * gridStep;
}

export function assignNearestChaserLights(
  chasers: readonly {
    id: string;
    x: number;
    z: number;
    yaw: number;
    scale: number;
    state: ChaserBehaviorState;
    hitFlashTimer: number;
    nearAlert?: boolean;
    investigateTimer?: number;
    noiseTimer?: number;
  }[],
  baseEmissiveById: ReadonlyMap<string, number>,
  refX: number,
  refZ: number,
  tSec: number,
  maxLights = 4,
  maxDistSq = 46 * 46,
): ChaserLightAssignment[] {
  const candidates: { distSq: number; item: ChaserLightAssignment }[] = [];

  for (let i = 0; i < chasers.length; i++) {
    const c = chasers[i];
    if (c.state === 'ko') continue;
    const dx = c.x - refX;
    const dz = c.z - refZ;
    const distSq = dx * dx + dz * dz;
    if (distSq > maxDistSq) continue;

    const mode = computeChaserVisualMode(c);
    let colorHex = baseEmissiveById.get(c.id) ?? 0xf59e0b;
    let intensity = 1.05;
    if (mode === 'hit') {
      colorHex = 0xffffff;
      intensity = 4.5;
    } else if (mode === 'windup') {
      colorHex = 0xff1e1e;
      intensity = 5.6;
    } else if (mode === 'alert') {
      colorHex = 0xef4444;
      intensity = 3.8 + Math.sin(tSec * 12) * 1.1;
    } else if (mode === 'stun') {
      colorHex = 0x38bdf8;
      intensity = 1.6;
    } else if (mode === 'hunt') {
      colorHex = 0xf97316;
      intensity = 1.85;
    }

    const fwdX = -Math.sin(c.yaw);
    const fwdZ = -Math.cos(c.yaw);
    const assignment: ChaserLightAssignment = {
      chaserId: c.id,
      x: c.x + fwdX * 0.45 * c.scale,
      y: 1.92 * c.scale,
      z: c.z + fwdZ * 0.45 * c.scale,
      colorHex,
      intensity,
    };

    // Insertion-keep top N closest lights without sorting entire array when few candidates
    if (candidates.length < maxLights) {
      candidates.push({ distSq, item: assignment });
    } else {
      let worstIdx = 0;
      for (let k = 1; k < candidates.length; k++) {
        if (candidates[k].distSq > candidates[worstIdx].distSq) worstIdx = k;
      }
      if (distSq < candidates[worstIdx].distSq) {
        candidates[worstIdx] = { distSq, item: assignment };
      }
    }
  }

  candidates.sort((a, b) => a.distSq - b.distSq);
  return candidates.map((entry) => entry.item);
}
