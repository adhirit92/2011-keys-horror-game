import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDeadzone,
  createDefaultVrHandState,
  extractStickAxes,
  mapStandardGamepadVrToInput,
  mapXrControllersToInput,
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
