import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDeadzone,
  computeVrSnapTurnStep,
  computeXrHandPinch,
  createDefaultVrHandState,
  cycleActiveVrHand,
  extractStickAxes,
  mapStandardGamepadVrToInput,
  mapXrControllersToInput,
  stepDualVrHandKinematics,
  stepVrHandKinematics,
} from './vrControls';

test('VR left thumbstick moves player forward/strafe while right stick turns smoothly', () => {
  const res = mapXrControllersToInput({
    left: {
      handedness: 'left',
      axes: [0, 0, 0.75, -0.9], // xr-standard stick at indices 2, 3 (push up = negative Y)
      buttons: [{ pressed: false }, { pressed: false }, { pressed: false }, { pressed: true }], // L3 sprint
    },
    right: {
      handedness: 'right',
      axes: [0, 0, 0.5, 0],
      buttons: [],
    },
    prevLeftButtons: [],
    prevRightButtons: [],
    frameDt: 0.1,
    hasGunEquipped: false,
    isKeyHunter: false,
    freeHandMode: false,
    allowStickPitch: false,
  });

  assert.ok(res.forward > 0.85, 'pushing left stick forward yields positive forward movement');
  assert.ok(res.strafe > 0.65, 'pushing left stick right yields positive strafe');
  assert.equal(res.sprintHeld, true, 'left stick click holds sprint');
  assert.ok(res.turnDelta < -0.05, 'pushing right stick right rotates yaw clockwise');
});

test('VR Y button toggles flashlight and X/A interact on edge press', () => {
  const first = mapXrControllersToInput({
    left: {
      handedness: 'left',
      axes: [],
      buttons: [
        { pressed: false },
        { pressed: false },
        { pressed: false },
        { pressed: false },
        { pressed: true }, // X interact
        { pressed: true }, // Y flashlight
      ],
    },
    right: {
      handedness: 'right',
      axes: [],
      buttons: [
        { pressed: true, value: 0.9 }, // Trigger grab (no gun)
        { pressed: false },
        { pressed: false },
        { pressed: false },
        { pressed: false },
        { pressed: true }, // B cycle weapon
      ],
    },
    prevLeftButtons: [],
    prevRightButtons: [],
    frameDt: 0.016,
    hasGunEquipped: false,
    isKeyHunter: false,
    freeHandMode: false,
    allowStickPitch: false,
  });

  assert.equal(first.toggleFlashlightPressed, true, 'Y button toggles flashlight');
  assert.equal(first.interactPressed, true, 'X button triggers interact');
  assert.equal(first.grabPressed, true, 'Right trigger grabs with bare hands');
  assert.equal(first.rightGrabPressed, true, 'Right grab edge fires independently');
  assert.equal(first.leftGrabPressed, false, 'Left grab stays false when left trigger is open');
  assert.equal(first.cycleWeaponDelta, 1, 'B button cycles weapon');

  // Holding Y on the next frame must NOT re-toggle flashlight
  const held = mapXrControllersToInput({
    left: {
      handedness: 'left',
      axes: [],
      buttons: [
        { pressed: false },
        { pressed: false },
        { pressed: false },
        { pressed: false },
        { pressed: true },
        { pressed: true },
      ],
    },
    right: null,
    prevLeftButtons: first.nextLeftButtons,
    prevRightButtons: first.nextRightButtons,
    frameDt: 0.016,
    hasGunEquipped: false,
    isKeyHunter: false,
    freeHandMode: false,
    allowStickPitch: false,
  });
  assert.equal(held.toggleFlashlightPressed, false);
  assert.equal(held.interactPressed, false);
});

test('VR Left and Right triggers & XR hand pinch fire independent grab press and release edges', () => {
  const pressed = mapXrControllersToInput({
    left: {
      handedness: 'left',
      axes: [],
      buttons: [{ pressed: false }],
      handPinch: 0.92,
    },
    right: {
      handedness: 'right',
      axes: [],
      buttons: [{ pressed: true, value: 0.95 }],
    },
    prevLeftButtons: [],
    prevRightButtons: [],
    frameDt: 0.016,
    hasGunEquipped: false,
    isKeyHunter: false,
    freeHandMode: true,
    allowStickPitch: false,
  });

  assert.equal(pressed.leftGrabPressed, true);
  assert.equal(pressed.leftGrabHeld, true);
  assert.equal(pressed.rightGrabPressed, true);
  assert.equal(pressed.rightGrabHeld, true);

  // Release left pinch while keeping right trigger held
  const releasedLeft = mapXrControllersToInput({
    left: {
      handedness: 'left',
      axes: [],
      buttons: [{ pressed: false }],
      handPinch: 0.1,
    },
    right: {
      handedness: 'right',
      axes: [],
      buttons: [{ pressed: true, value: 0.95 }],
    },
    prevLeftButtons: pressed.nextLeftButtons,
    prevRightButtons: pressed.nextRightButtons,
    frameDt: 0.016,
    hasGunEquipped: false,
    isKeyHunter: false,
    freeHandMode: true,
    allowStickPitch: false,
  });

  assert.equal(releasedLeft.leftGrabReleased, true);
  assert.equal(releasedLeft.rightGrabReleased, false);
  assert.equal(releasedLeft.rightGrabHeld, true);
});

test('Standard gamepad in VR mode maps Left Stick to move, Y to flashlight, and LB+RightStick to move hands', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  buttons[3] = { pressed: true, value: 1 }; // Y = Flashlight
  buttons[0] = { pressed: true, value: 1 }; // A = Interact
  buttons[4] = { pressed: true, value: 1 }; // LB = Steer 3D hands with right stick
  buttons[7] = { pressed: true, value: 1 }; // RT = Fire weapon

  const res = mapStandardGamepadVrToInput({
    axes: [-0.8, -0.8, 0.7, -0.6],
    buttons,
    prevButtons: [],
    frameDt: 0.1,
    hasGunEquipped: true,
    isKeyHunter: false,
    freeHandMode: false,
  });

  assert.ok(res.forward > 0.7);
  assert.ok(res.strafe < -0.7);
  assert.equal(res.toggleFlashlightPressed, true);
  assert.equal(res.interactPressed, true);
  assert.equal(res.shootPressed, true);
  assert.equal(res.turnDelta, 0, 'right stick steers 3D hands instead of turning camera while LB held');
  assert.ok(res.handMoveDeltaX > 0.02);
  assert.ok(res.handMoveDeltaY > 0.02);
  assert.ok(res.leftHandMoveDeltaX > 0.02);
  assert.equal(res.rightHandMoveDeltaX, 0, 'LB steers only Left Hand when RB is not held');
});

test('Dual-hand VR kinematics move Left and Right hands independently and compute swing velocity', () => {
  let state = createDefaultVrHandState();
  state = stepDualVrHandKinematics(state, 0.05, {
    leftDeltaX: -0.22,
    leftDeltaY: 0.14,
    leftDeltaZ: 0.25,
    rightDeltaX: 0.24,
    rightDeltaY: -0.08,
    rightDeltaZ: 0.35,
    leftReachHeld: true,
    rightReachHeld: false,
    leftGrip: 0.9,
    rightGrip: 0.1,
    returnLeftToCenter: false,
    returnRightToCenter: false,
  });

  assert.ok(state.left.x < -0.2, 'left hand moved left independently');
  assert.ok(state.right.x > 0.2, 'right hand moved right independently');
  assert.ok(state.left.y > 0.1 && state.right.y < -0.05, 'Y positions differ independently');
  assert.ok(state.left.vx < -1.5 && state.right.vx > 1.5, 'per-hand swing velocity tracked');
  assert.ok(state.left.curl > state.right.curl, 'gripping left hand curls fingers more than open right hand');
});

test('cycleActiveVrHand and computeXrHandPinch behave deterministically', () => {
  assert.equal(cycleActiveVrHand('both'), 'left');
  assert.equal(cycleActiveVrHand('left'), 'right');
  assert.equal(cycleActiveVrHand('right'), 'both');

  assert.equal(computeXrHandPinch({ x: 0, y: 1, z: 0 }, { x: 0.015, y: 1, z: 0 }), 1);
  assert.equal(computeXrHandPinch({ x: 0, y: 1, z: 0 }, { x: 0.15, y: 1, z: 0 }), 0);
});

test('VR hand kinematics clamp 3D offsets, curl fingers on grip, and smooth back when released', () => {
  let state = createDefaultVrHandState();
  state = stepVrHandKinematics(state, 0.5, 0.5, 0.1, {
    reachHeld: true,
    leftGrip: 0.8,
    rightGrip: 1.0,
    returnToCenter: false,
  });

  assert.equal(state.aimX, 0.36);
  assert.equal(state.aimY, 0.34);
  assert.ok(state.reachZ > 0.15);
  assert.ok(state.rightCurl > 0.6);

  const returned = stepVrHandKinematics(state, 0, 0, 0.5, {
    reachHeld: false,
    leftGrip: 0,
    rightGrip: 0,
    returnToCenter: true,
  });
  assert.ok(Math.abs(returned.aimX) < Math.abs(state.aimX));
  assert.ok(returned.reachZ < state.reachZ);
});

test('extractStickAxes falls back cleanly to axes[0..1] when xr-standard axes[2..3] are zero', () => {
  assert.equal(applyDeadzone(0.05), 0);
  assert.deepEqual(extractStickAxes([0, -1, 0, 0]), { x: 0, y: -1 });
});

test('computeVrSnapTurnStep snaps 45deg once per stick deflection and resets near center', () => {
  const first = computeVrSnapTurnStep(0.8, 0);
  assert.ok(Math.abs(first.turnDelta - -Math.PI / 4) < 1e-6, 'right stick push snaps -45deg');
  assert.equal(first.nextSnapDir, 1);

  const held = computeVrSnapTurnStep(0.85, first.nextSnapDir);
  assert.equal(held.turnDelta, 0, 'holding stick right does not spin continuously in snap mode');
  assert.equal(held.nextSnapDir, 1);

  const mid = computeVrSnapTurnStep(0.4, held.nextSnapDir);
  assert.equal(mid.turnDelta, 0);
  assert.equal(mid.nextSnapDir, 1, 'hysteresis prevents chatter until stick returns below 0.28');

  const released = computeVrSnapTurnStep(0.1, mid.nextSnapDir);
  assert.equal(released.turnDelta, 0);
  assert.equal(released.nextSnapDir, 0);

  const leftSnap = computeVrSnapTurnStep(-0.75, released.nextSnapDir);
  assert.ok(Math.abs(leftSnap.turnDelta - Math.PI / 4) < 1e-6, 'left stick push snaps +45deg');
  assert.equal(leftSnap.nextSnapDir, -1);
});

test('XR controllers and Standard Gamepad honor turnMode="snap" edge triggering', () => {
  const xr1 = mapXrControllersToInput({
    left: null,
    right: { handedness: 'right', axes: [0, 0, 0.9, 0], buttons: [] },
    prevLeftButtons: [],
    prevRightButtons: [],
    frameDt: 0.016,
    hasGunEquipped: false,
    isKeyHunter: false,
    freeHandMode: false,
    allowStickPitch: false,
    turnMode: 'snap',
    prevSnapDir: 0,
  });
  assert.ok(Math.abs(xr1.turnDelta - -Math.PI / 4) < 1e-6);
  assert.equal(xr1.nextSnapDir, 1);

  const xr2 = mapXrControllersToInput({
    left: null,
    right: { handedness: 'right', axes: [0, 0, 0.9, 0], buttons: [] },
    prevLeftButtons: xr1.nextLeftButtons,
    prevRightButtons: xr1.nextRightButtons,
    frameDt: 0.016,
    hasGunEquipped: false,
    isKeyHunter: false,
    freeHandMode: false,
    allowStickPitch: false,
    turnMode: 'snap',
    prevSnapDir: xr1.nextSnapDir,
  });
  assert.equal(xr2.turnDelta, 0);

  const gp = mapStandardGamepadVrToInput({
    axes: [0, 0, -0.85, 0],
    buttons: [],
    prevButtons: [],
    frameDt: 0.016,
    hasGunEquipped: false,
    isKeyHunter: false,
    freeHandMode: false,
    turnMode: 'snap',
    prevSnapDir: 0,
  });
  assert.ok(Math.abs(gp.turnDelta - Math.PI / 4) < 1e-6);
  assert.equal(gp.nextSnapDir, -1);
});
