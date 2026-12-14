import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeVirtualStickVector,
  computeTouchLookDelta,
  isCoarseTouchDevice,
  PLATFORM_CONTROL_TABLE,
} from './mobileControls';

test('computeVirtualStickVector filters deadzone and outputs normalized forward/strafe + outer sprint', () => {
  // Inside deadzone -> zero movement
  const dead = computeVirtualStickVector(4, -3, 50, 0.16);
  assert.equal(dead.forward, 0);
  assert.equal(dead.strafe, 0);
  assert.equal(dead.outerSprint, false);

  // Full forward (upward = negative dy)
  const up = computeVirtualStickVector(0, -60, 50, 0.16);
  assert.ok(up.forward > 0.99);
  assert.equal(up.strafe, 0);
  assert.equal(up.knobY, -50);
  assert.equal(up.outerSprint, true);

  // Right strafe half-pull (no outer sprint)
  const rightHalf = computeVirtualStickVector(29, 0, 50, 0.16);
  assert.ok(rightHalf.strafe > 0.45 && rightHalf.strafe < 0.6);
  assert.equal(rightHalf.forward, 0);
  assert.equal(rightHalf.outerSprint, false);
});

test('computeTouchLookDelta clamps huge touch jumps and converts drag into yaw/pitch deltas', () => {
  const gentle = computeTouchLookDelta(20, -10, 0.005);
  assert.ok(Math.abs(gentle.turnDelta + 0.1) < 1e-6);
  assert.ok(gentle.pitchDelta > 0);

  const spike = computeTouchLookDelta(900, -900, 0.005);
  assert.ok(Math.abs(spike.turnDelta + 0.55) < 1e-6);
  assert.ok(Math.abs(spike.pitchDelta - 0.429) < 1e-6);
});

test('isCoarseTouchDevice detects phones and tablets without desktop false positives', () => {
  assert.equal(isCoarseTouchDevice(true, 5, true), true);
  assert.equal(isCoarseTouchDevice(true, 2, false), true);
  assert.equal(isCoarseTouchDevice(false, 0, false), false);
});

test('PLATFORM_CONTROL_TABLE covers all 4 platforms across every core gameplay action', () => {
  assert.ok(PLATFORM_CONTROL_TABLE.length >= 8);
  for (const row of PLATFORM_CONTROL_TABLE) {
    assert.ok(row.action.length > 0);
    assert.ok(row.pc.length > 0);
    assert.ok(row.mobile.length > 0);
    assert.ok(row.vr.length > 0);
    assert.ok(row.console.length > 0);
  }
});
