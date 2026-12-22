import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignNearestChaserLights,
  computeChaserVisualMode,
  isWithinCullRadiusSq,
  snapShadowAnchor,
} from './perf';

test('assignNearestChaserLights picks closest N active non-KO chasers within radius', () => {
  const baseMap = new Map<string, number>([
    ['k1', 0xf59e0b],
    ['k2', 0xef4444],
    ['k3', 0xeab308],
    ['k4', 0xf59e0b],
    ['k5', 0xf59e0b],
    ['k6', 0xf59e0b],
  ]);

  const assignments = assignNearestChaserLights(
    [
      { id: 'k1', x: 100, z: 0, yaw: 0, scale: 2.5, state: 'patrol', hitFlashTimer: 0 }, // outside 46m
      { id: 'k2', x: 4, z: 0, yaw: 0, scale: 2.5, state: 'ko', hitFlashTimer: 0 }, // KO skipped
      { id: 'k3', x: 12, z: 0, yaw: 0, scale: 2.4, state: 'chase', hitFlashTimer: 0, nearAlert: true },
      { id: 'k4', x: 6, z: 0, yaw: 0, scale: 2.4, state: 'windup', hitFlashTimer: 0 },
      { id: 'k5', x: 20, z: 0, yaw: 0, scale: 2.4, state: 'stunned', hitFlashTimer: 0 },
      { id: 'k6', x: 30, z: 0, yaw: 0, scale: 2.4, state: 'patrol', hitFlashTimer: 0, investigateTimer: 2 },
    ],
    baseMap,
    0,
    0,
    0,
    3,
    46 * 46,
  );

  assert.equal(assignments.length, 3);
  assert.deepEqual(
    assignments.map((a) => a.chaserId),
    ['k4', 'k3', 'k5'],
  );
  assert.equal(assignments[0].colorHex, 0xff1e1e);
  assert.equal(assignments[1].colorHex, 0xef4444);
  assert.equal(assignments[2].colorHex, 0x38bdf8);
});

test('computeChaserVisualMode maps priority states deterministically', () => {
  assert.equal(computeChaserVisualMode({ state: 'ko', hitFlashTimer: 0.2 }), 'ko');
  assert.equal(computeChaserVisualMode({ state: 'chase', hitFlashTimer: 0.1 }), 'hit');
  assert.equal(computeChaserVisualMode({ state: 'windup', hitFlashTimer: 0 }), 'windup');
  assert.equal(computeChaserVisualMode({ state: 'patrol', hitFlashTimer: 0, nearAlert: true }), 'alert');
  assert.equal(computeChaserVisualMode({ state: 'stunned', hitFlashTimer: 0 }), 'stun');
  assert.equal(computeChaserVisualMode({ state: 'patrol', hitFlashTimer: 0, noiseTimer: 1.2 }), 'hunt');
  assert.equal(computeChaserVisualMode({ state: 'patrol', hitFlashTimer: 0 }), 'patrol');
});

test('isWithinCullRadiusSq and snapShadowAnchor behave deterministically', () => {
  assert.equal(isWithinCullRadiusSq(0, 0, 30, 40, 50 * 50), true);
  assert.equal(isWithinCullRadiusSq(0, 0, 31, 40, 50 * 50), false);
  assert.equal(snapShadowAnchor(14.2, 10), 10);
  assert.equal(snapShadowAnchor(16.8, 10), 20);
});
