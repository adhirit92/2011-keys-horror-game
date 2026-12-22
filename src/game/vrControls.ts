export interface VrButtonSnapshot {
  pressed: boolean;
  value?: number;
}

export interface VrControllerSnapshot {
  handedness: 'left' | 'right';
  axes: readonly number[];
  buttons: readonly VrButtonSnapshot[];
  pos?: { x: number; y: number; z: number };
  quat?: { x: number; y: number; z: number; w: number };
  handPinch?: number;
}

export type ActiveVrHandSelection = 'both' | 'left' | 'right';

export interface SingleVrHandPose {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  curl: number;
  gripValue: number;
  trackedPos: { x: number; y: number; z: number } | null;
  trackedQuat: { x: number; y: number; z: number; w: number } | null;
  pinchStrength: number;
}

export interface VrHandPoseState {
  freeHandMode: boolean;
  activeHand: ActiveVrHandSelection;
  left: SingleVrHandPose;
  right: SingleVrHandPose;
  aimX: number;
  aimY: number;
  reachZ: number;
  leftCurl: number;
  rightCurl: number;
  leftTrackedPos: { x: number; y: number; z: number } | null;
  leftTrackedQuat: { x: number; y: number; z: number; w: number } | null;
  rightTrackedPos: { x: number; y: number; z: number } | null;
  rightTrackedQuat: { x: number; y: number; z: number; w: number } | null;
}

export interface VrInputResult {
  forward: number;
  strafe: number;
  turnDelta: number;
  pitchDelta: number;
  sprintHeld: boolean;
  sneakHeld: boolean;
  sneakTogglePressed: boolean;
  interactPressed: boolean;
  shootPressed: boolean;
  grabPressed: boolean;
  leftGrabPressed: boolean;
  rightGrabPressed: boolean;
  leftGrabHeld: boolean;
  rightGrabHeld: boolean;
  leftGrabReleased: boolean;
  rightGrabReleased: boolean;
  toggleFlashlightPressed: boolean;
  cycleWeaponDelta: -1 | 0 | 1;
  reloadBatteryPressed: boolean;
  toggleLightsPressed: boolean;
  hailGuidePressed: boolean;
  leftGripValue: number;
  rightGripValue: number;
  handMoveDeltaX: number;
  handMoveDeltaY: number;
  leftHandMoveDeltaX: number;
  leftHandMoveDeltaY: number;
  leftHandMoveDeltaZ: number;
  rightHandMoveDeltaX: number;
  rightHandMoveDeltaY: number;
  rightHandMoveDeltaZ: number;
  nextLeftButtons: boolean[];
  nextRightButtons: boolean[];
  nextSnapDir: -1 | 0 | 1;
}

function createSingleHand(curl: number): SingleVrHandPose {
  return {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    curl,
    gripValue: 0,
    trackedPos: null,
    trackedQuat: null,
    pinchStrength: 0,
  };
}

export function createDefaultVrHandState(): VrHandPoseState {
  return {
    freeHandMode: false,
    activeHand: 'both',
    left: createSingleHand(0.32),
    right: createSingleHand(0.32),
    aimX: 0,
    aimY: 0,
    reachZ: 0,
    leftCurl: 0.32,
    rightCurl: 0.32,
    leftTrackedPos: null,
    leftTrackedQuat: null,
    rightTrackedPos: null,
    rightTrackedQuat: null,
  };
}

export function cycleActiveVrHand(current: ActiveVrHandSelection): ActiveVrHandSelection {
  if (current === 'both') return 'left';
  if (current === 'left') return 'right';
  return 'both';
}

export function computeXrHandPinch(
  thumbTip: { x: number; y: number; z: number } | null,
  indexTip: { x: number; y: number; z: number } | null,
): number {
  if (!thumbTip || !indexTip) return 0;
  const dist = Math.hypot(
    thumbTip.x - indexTip.x,
    thumbTip.y - indexTip.y,
    thumbTip.z - indexTip.z,
  );
  // Under 2.4cm = full pinch (1.0); over 7.5cm = relaxed (0.0)
  return clamp((0.075 - dist) / (0.075 - 0.024), 0, 1);
}

export function applyDeadzone(val: number, deadzone = 0.16): number {
  if (!Number.isFinite(val)) return 0;
  const abs = Math.abs(val);
  if (abs <= deadzone) return 0;
  const scaled = (abs - deadzone) / (1 - deadzone);
  return Math.sign(val) * Math.min(1, scaled);
}

/**
 * WebXR 'xr-standard' thumbsticks sit on axes[2], axes[3], while some headsets
 * or emulated VR controllers expose thumbstick on axes[0], axes[1].
 */
export function extractStickAxes(
  axes: readonly number[],
  deadzone = 0.16,
): { x: number; y: number } {
  const xPrimary = applyDeadzone(axes[2] ?? 0, deadzone);
  const yPrimary = applyDeadzone(axes[3] ?? 0, deadzone);
  if (xPrimary !== 0 || yPrimary !== 0) {
    return { x: xPrimary, y: yPrimary };
  }
  return {
    x: applyDeadzone(axes[0] ?? 0, deadzone),
    y: applyDeadzone(axes[1] ?? 0, deadzone),
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function computeVrSnapTurnStep(
  stickX: number,
  prevSnapDir: -1 | 0 | 1,
  snapAngleRad = Math.PI / 4,
): { turnDelta: number; nextSnapDir: -1 | 0 | 1 } {
  const dir: -1 | 0 | 1 =
    stickX >= 0.62 ? 1 : stickX <= -0.62 ? -1 : Math.abs(stickX) < 0.28 ? 0 : prevSnapDir;
  if (dir !== 0 && dir !== prevSnapDir) {
    return {
      turnDelta: -dir * snapAngleRad,
      nextSnapDir: dir,
    };
  }
  return { turnDelta: 0, nextSnapDir: dir };
}

export function mapXrControllersToInput(params: {
  left: VrControllerSnapshot | null;
  right: VrControllerSnapshot | null;
  prevLeftButtons: readonly boolean[];
  prevRightButtons: readonly boolean[];
  frameDt: number;
  hasGunEquipped: boolean;
  isKeyHunter: boolean;
  freeHandMode: boolean;
  allowStickPitch: boolean;
  turnMode?: 'smooth' | 'snap';
  prevSnapDir?: -1 | 0 | 1;
}): VrInputResult {
  const {
    left,
    right,
    prevLeftButtons,
    prevRightButtons,
    frameDt,
    hasGunEquipped,
    isKeyHunter,
    freeHandMode,
    allowStickPitch,
    turnMode = 'smooth',
    prevSnapDir = 0,
  } = params;
  let nextSnapDir: -1 | 0 | 1 = prevSnapDir;

  let forward = 0;
  let strafe = 0;
  let turnDelta = 0;
  let pitchDelta = 0;
  let sprintHeld = false;
  const sneakHeld = false;
  let sneakTogglePressed = false;
  let interactPressed = false;
  let shootPressed = false;
  let grabPressed = false;
  let leftGrabPressed = false;
  let rightGrabPressed = false;
  let leftGrabHeld = false;
  let rightGrabHeld = false;
  let leftGrabReleased = false;
  let rightGrabReleased = false;
  let toggleFlashlightPressed = false;
  let cycleWeaponDelta: -1 | 0 | 1 = 0;
  let leftGripValue = 0;
  let rightGripValue = 0;
  let handMoveDeltaX = 0;
  let handMoveDeltaY = 0;
  let rightHandMoveDeltaX = 0;
  let rightHandMoveDeltaY = 0;

  const nextLeftButtons: boolean[] = [];
  const nextRightButtons: boolean[] = [];

  if (left) {
    const lPressed = (i: number) => Boolean(left.buttons[i]?.pressed);
    const lEdge = (i: number) => lPressed(i) && !prevLeftButtons[i];

    // Left stick: smooth 360-degree movement
    const lStick = extractStickAxes(left.axes);
    strafe = clamp(lStick.x, -1, 1);
    forward = clamp(-lStick.y, -1, 1);

    // Left stick click (3) -> Sprint
    if (lPressed(3)) sprintHeld = true;

    // Left X (4) -> Interact
    if (lEdge(4)) interactPressed = true;

    // Left Y (5) -> Toggle Flashlight ("y for fash")
    if (lEdge(5)) toggleFlashlightPressed = true;

    // Left Trigger (0) / Left Grip (1) / XRHand Pinch -> Left Hand Grab/Hold/Throw
    const lTrigVal = left.buttons[0]?.value ?? (lPressed(0) ? 1 : 0);
    const lGripVal = left.buttons[1]?.value ?? (lPressed(1) ? 1 : 0);
    const lPinch = left.handPinch ?? 0;
    leftGripValue = clamp(Math.max(lTrigVal, lGripVal, lPinch), 0, 1);

    const prevLHeld = Boolean(prevLeftButtons[0] || prevLeftButtons[1] || prevLeftButtons[6]);
    const nowPinchL = lPinch >= 0.72;
    leftGrabHeld = lPressed(0) || lPressed(1) || nowPinchL;
    if (lEdge(0) || lEdge(1) || (nowPinchL && !prevLHeld)) {
      leftGrabPressed = true;
      grabPressed = true;
    } else if (prevLHeld && !leftGrabHeld) {
      leftGrabReleased = true;
    }

    for (let i = 0; i < left.buttons.length; i++) {
      nextLeftButtons.push(Boolean(left.buttons[i]?.pressed));
    }
    while (nextLeftButtons.length < 7) nextLeftButtons.push(false);
    nextLeftButtons[6] = nowPinchL;
  }

  if (right) {
    const rPressed = (i: number) => Boolean(right.buttons[i]?.pressed);
    const rEdge = (i: number) => rPressed(i) && !prevRightButtons[i];

    const rStick = extractStickAxes(right.axes);
    if (freeHandMode) {
      const dx = rStick.x * frameDt * 0.9;
      const dy = -rStick.y * frameDt * 0.9;
      handMoveDeltaX += dx;
      handMoveDeltaY += dy;
      rightHandMoveDeltaX += dx;
      rightHandMoveDeltaY += dy;
    } else if (turnMode === 'snap') {
      const snap = computeVrSnapTurnStep(rStick.x, nextSnapDir);
      turnDelta += snap.turnDelta;
      nextSnapDir = snap.nextSnapDir;
      if (allowStickPitch) {
        pitchDelta -= rStick.y * 1.45 * frameDt;
      }
    } else {
      turnDelta -= rStick.x * 2.35 * frameDt;
      nextSnapDir = 0;
      if (allowStickPitch) {
        pitchDelta -= rStick.y * 1.45 * frameDt;
      }
    }

    // Right stick click (3) -> Sneak toggle
    if (rEdge(3)) sneakTogglePressed = true;

    // Right A (4) -> Interact
    if (rEdge(4)) interactPressed = true;

    // Right B (5) -> Cycle weapon / Bare Hands
    if (rEdge(5)) cycleWeaponDelta = 1;

    // Right Trigger (0) / Grip (1) / XRHand Pinch -> Right Hand Grab/Hold/Throw or Shoot
    const rTrigVal = right.buttons[0]?.value ?? (rPressed(0) ? 1 : 0);
    const rGripVal = right.buttons[1]?.value ?? (rPressed(1) ? 1 : 0);
    const rPinch = right.handPinch ?? 0;
    rightGripValue = clamp(Math.max(rTrigVal, rGripVal, rPinch), 0, 1);

    const prevRHeld = Boolean(prevRightButtons[1] || (!hasGunEquipped && !isKeyHunter && prevRightButtons[0]) || prevRightButtons[6]);
    const nowPinchR = rPinch >= 0.72;
    rightGrabHeld = rPressed(1) || nowPinchR || (!hasGunEquipped && !isKeyHunter && rPressed(0));

    if (rEdge(0)) {
      if (isKeyHunter || hasGunEquipped) {
        shootPressed = true;
      } else {
        rightGrabPressed = true;
        grabPressed = true;
      }
    }
    if (rEdge(1) || (nowPinchR && !prevRHeld)) {
      rightGrabPressed = true;
      grabPressed = true;
    } else if (prevRHeld && !rightGrabHeld) {
      rightGrabReleased = true;
    }

    for (let i = 0; i < right.buttons.length; i++) {
      nextRightButtons.push(Boolean(right.buttons[i]?.pressed));
    }
    while (nextRightButtons.length < 7) nextRightButtons.push(false);
    nextRightButtons[6] = nowPinchR;
  }

  return {
    forward,
    strafe,
    turnDelta,
    pitchDelta,
    sprintHeld,
    sneakHeld,
    sneakTogglePressed,
    interactPressed,
    shootPressed,
    grabPressed,
    leftGrabPressed,
    rightGrabPressed,
    leftGrabHeld,
    rightGrabHeld,
    leftGrabReleased,
    rightGrabReleased,
    toggleFlashlightPressed,
    cycleWeaponDelta,
    reloadBatteryPressed: false,
    toggleLightsPressed: false,
    hailGuidePressed: false,
    leftGripValue,
    rightGripValue,
    handMoveDeltaX,
    handMoveDeltaY,
    leftHandMoveDeltaX: 0,
    leftHandMoveDeltaY: 0,
    leftHandMoveDeltaZ: 0,
    rightHandMoveDeltaX,
    rightHandMoveDeltaY,
    rightHandMoveDeltaZ: 0,
    nextLeftButtons,
    nextRightButtons,
    nextSnapDir,
  };
}

export function mapStandardGamepadVrToInput(params: {
  axes: readonly number[];
  buttons: readonly VrButtonSnapshot[];
  prevButtons: readonly boolean[];
  frameDt: number;
  hasGunEquipped: boolean;
  isKeyHunter: boolean;
  freeHandMode: boolean;
  turnMode?: 'smooth' | 'snap';
  prevSnapDir?: -1 | 0 | 1;
}): VrInputResult {
  const {
    axes,
    buttons,
    prevButtons,
    frameDt,
    hasGunEquipped,
    isKeyHunter,
    freeHandMode,
    turnMode = 'smooth',
    prevSnapDir = 0,
  } = params;
  const pressed = (idx: number) => Boolean(buttons[idx]?.pressed);
  const edge = (idx: number) => pressed(idx) && !prevButtons[idx];

  const lx = applyDeadzone(axes[0] ?? 0);
  const ly = applyDeadzone(axes[1] ?? 0);
  const rx = applyDeadzone(axes[2] ?? 0);
  const ry = applyDeadzone(axes[3] ?? 0);

  // Hold LB (4) -> steer Left Hand (or both when freeHandMode + no RB); Hold RB (5) -> steer Right Hand
  const lbHeld = pressed(4);
  const rbHeld = pressed(5);
  const steeringHands = freeHandMode || lbHeld || rbHeld;

  let handMoveDeltaX = 0;
  let handMoveDeltaY = 0;
  let leftHandMoveDeltaX = 0;
  let leftHandMoveDeltaY = 0;
  let rightHandMoveDeltaX = 0;
  let rightHandMoveDeltaY = 0;
  let turnDelta = 0;
  let pitchDelta = 0;

  let nextSnapDir: -1 | 0 | 1 = prevSnapDir;
  if (lbHeld && !rbHeld) {
    // Steer Left Hand directly with Right Stick (or Both if freeHandMode)
    const dx = rx * frameDt * 1.1;
    const dy = -ry * frameDt * 1.1;
    leftHandMoveDeltaX = dx;
    leftHandMoveDeltaY = dy;
    handMoveDeltaX = dx;
    handMoveDeltaY = dy;
  } else if (rbHeld && !lbHeld) {
    const dx = rx * frameDt * 1.1;
    const dy = -ry * frameDt * 1.1;
    rightHandMoveDeltaX = dx;
    rightHandMoveDeltaY = dy;
    handMoveDeltaX = dx;
    handMoveDeltaY = dy;
  } else if (steeringHands) {
    const dx = rx * frameDt * 0.95;
    const dy = -ry * frameDt * 0.95;
    handMoveDeltaX = dx;
    handMoveDeltaY = dy;
    leftHandMoveDeltaX = dx;
    leftHandMoveDeltaY = dy;
    rightHandMoveDeltaX = dx;
    rightHandMoveDeltaY = dy;
  } else if (turnMode === 'snap') {
    const snap = computeVrSnapTurnStep(rx, nextSnapDir);
    turnDelta = snap.turnDelta;
    nextSnapDir = snap.nextSnapDir;
    pitchDelta = -ry * 1.55 * frameDt;
  } else {
    turnDelta = -rx * 2.4 * frameDt;
    nextSnapDir = 0;
    pitchDelta = -ry * 1.55 * frameDt;
  }

  const ltVal = buttons[6]?.value ?? (pressed(6) ? 1 : 0);
  const rtVal = buttons[7]?.value ?? (pressed(7) ? 1 : 0);

  let shootPressed = false;
  let grabPressed = false;
  let leftGrabPressed = false;
  let rightGrabPressed = false;

  const leftHeld = pressed(6);
  const prevLeftHeld = Boolean(prevButtons[6]);
  if (edge(6)) {
    leftGrabPressed = true;
    grabPressed = true;
  }
  const leftGrabReleased = prevLeftHeld && !leftHeld;

  const rightHeld = pressed(7) && !hasGunEquipped && !isKeyHunter;
  const prevRightHeld = Boolean(prevButtons[7]) && !hasGunEquipped && !isKeyHunter;
  if (edge(7)) {
    if (isKeyHunter || hasGunEquipped) {
      shootPressed = true;
    } else {
      rightGrabPressed = true;
      grabPressed = true;
    }
  }
  const rightGrabReleased = prevRightHeld && !rightHeld;

  if (edge(2)) {
    // X = Grab/Throw with right hand
    rightGrabPressed = true;
    grabPressed = true;
  }

  let cycleWeaponDelta: -1 | 0 | 1 = 0;
  if (!steeringHands && edge(5)) cycleWeaponDelta = 1;
  else if (edge(15)) cycleWeaponDelta = 1;
  else if (edge(14)) cycleWeaponDelta = -1; // D-Left

  return {
    forward: clamp(-ly, -1, 1),
    strafe: clamp(lx, -1, 1),
    turnDelta,
    pitchDelta,
    sprintHeld: pressed(10), // L3 click
    sneakHeld: pressed(11), // R3 click hold
    sneakTogglePressed: edge(1), // B button
    interactPressed: edge(0), // A button
    shootPressed,
    grabPressed,
    leftGrabPressed,
    rightGrabPressed,
    leftGrabHeld: leftHeld,
    rightGrabHeld: rightHeld,
    leftGrabReleased,
    rightGrabReleased,
    toggleFlashlightPressed: edge(3), // Y button ("y for fash")
    cycleWeaponDelta,
    reloadBatteryPressed: edge(9) || edge(8), // Start/Select
    toggleLightsPressed: edge(12), // D-Up
    hailGuidePressed: edge(13), // D-Down
    leftGripValue: clamp(ltVal, 0, 1),
    rightGripValue: clamp(rtVal, 0, 1),
    handMoveDeltaX,
    handMoveDeltaY,
    leftHandMoveDeltaX,
    leftHandMoveDeltaY,
    leftHandMoveDeltaZ: 0,
    rightHandMoveDeltaX,
    rightHandMoveDeltaY,
    rightHandMoveDeltaZ: 0,
    nextLeftButtons: [],
    nextRightButtons: buttons.map((b) => Boolean(b.pressed)),
    nextSnapDir,
  };
}

export interface DualVrHandStepInput {
  leftDeltaX: number;
  leftDeltaY: number;
  leftDeltaZ: number;
  rightDeltaX: number;
  rightDeltaY: number;
  rightDeltaZ: number;
  leftReachHeld: boolean;
  rightReachHeld: boolean;
  leftGrip: number;
  rightGrip: number;
  returnLeftToCenter: boolean;
  returnRightToCenter: boolean;
}

function stepSingleHand(
  hand: SingleVrHandPose,
  dx: number,
  dy: number,
  dz: number,
  reachHeld: boolean,
  grip: number,
  returnToCenter: boolean,
  dt: number,
  damp: number,
): SingleVrHandPose {
  const safeDt = Math.max(0.005, dt);
  const nextX = clamp(hand.x + dx, -0.52, 0.52);
  const nextY = clamp(hand.y + dy, -0.34, 0.42);
  let targetZ = clamp(hand.z + dz, 0, 0.52);
  if (reachHeld) {
    targetZ = Math.max(targetZ, 0.24);
  }

  let finalX = nextX;
  let finalY = nextY;
  if (returnToCenter && Math.abs(dx) < 1e-5 && Math.abs(dy) < 1e-5) {
    finalX += (0 - finalX) * damp * 0.55;
    finalY += (0 - finalY) * damp * 0.55;
  }

  let finalZ = targetZ;
  if (returnToCenter && !reachHeld && grip < 0.2 && Math.abs(dz) < 1e-5) {
    finalZ += (0 - finalZ) * damp * 0.55;
  }

  const targetCurl = clamp(0.28 + Math.max(grip, hand.pinchStrength) * 0.88 + (reachHeld ? 0.24 : 0), 0.16, 1.24);
  const curl = hand.curl + (targetCurl - hand.curl) * damp;

  const rawVx = (finalX - hand.x) / safeDt;
  const rawVy = (finalY - hand.y) / safeDt;
  const rawVz = (finalZ - hand.z) / safeDt;
  const vx = hand.vx + (rawVx - hand.vx) * damp;
  const vy = hand.vy + (rawVy - hand.vy) * damp;
  const vz = hand.vz + (rawVz - hand.vz) * damp;

  return {
    ...hand,
    x: finalX,
    y: finalY,
    z: finalZ,
    vx,
    vy,
    vz,
    curl,
    gripValue: clamp(grip, 0, 1),
  };
}

export function stepDualVrHandKinematics(
  state: VrHandPoseState,
  dt: number,
  opts: DualVrHandStepInput,
): VrHandPoseState {
  const damp = 1 - Math.exp(-12 * Math.max(0.001, dt));
  const left = stepSingleHand(
    state.left,
    opts.leftDeltaX,
    opts.leftDeltaY,
    opts.leftDeltaZ,
    opts.leftReachHeld,
    opts.leftGrip,
    opts.returnLeftToCenter,
    dt,
    damp,
  );
  const right = stepSingleHand(
    state.right,
    opts.rightDeltaX,
    opts.rightDeltaY,
    opts.rightDeltaZ,
    opts.rightReachHeld,
    opts.rightGrip,
    opts.returnRightToCenter,
    dt,
    damp,
  );

  const summaryHand = state.activeHand === 'left' ? left : right;
  return {
    ...state,
    left,
    right,
    aimX: clamp(summaryHand.x, -0.36, 0.36),
    aimY: clamp(summaryHand.y, -0.26, 0.34),
    reachZ: Math.max(left.z, right.z),
    leftCurl: left.curl,
    rightCurl: right.curl,
  };
}

export function stepVrHandKinematics(
  state: VrHandPoseState,
  deltaX: number,
  deltaY: number,
  dt: number,
  opts: {
    reachHeld: boolean;
    leftGrip: number;
    rightGrip: number;
    returnToCenter: boolean;
    deltaZ?: number;
  },
): VrHandPoseState {
  const moveLeft = state.activeHand === 'left' || state.activeHand === 'both';
  const moveRight = state.activeHand === 'right' || state.activeHand === 'both';
  const dz = opts.deltaZ ?? 0;

  const stepped = stepDualVrHandKinematics(state, dt, {
    leftDeltaX: moveLeft ? deltaX : 0,
    leftDeltaY: moveLeft ? deltaY : 0,
    leftDeltaZ: moveLeft ? dz : 0,
    rightDeltaX: moveRight ? deltaX : 0,
    rightDeltaY: moveRight ? deltaY : 0,
    rightDeltaZ: moveRight ? dz : 0,
    leftReachHeld: opts.reachHeld && moveLeft,
    rightReachHeld: opts.reachHeld && moveRight,
    leftGrip: opts.leftGrip,
    rightGrip: opts.rightGrip,
    returnLeftToCenter: opts.returnToCenter,
    returnRightToCenter: opts.returnToCenter,
  });

  // Preserve exact expected clamp values on summary aimX / aimY when deltaX/deltaY exceed bounds
  const damp = 1 - Math.exp(-12 * Math.max(0.001, dt));
  let legacyAimX = clamp(state.aimX + deltaX, -0.36, 0.36);
  let legacyAimY = clamp(state.aimY + deltaY, -0.26, 0.34);
  if (opts.returnToCenter && Math.abs(deltaX) < 1e-5 && Math.abs(deltaY) < 1e-5) {
    legacyAimX += (0 - legacyAimX) * damp * 0.55;
    legacyAimY += (0 - legacyAimY) * damp * 0.55;
  }

  return {
    ...stepped,
    aimX: legacyAimX,
    aimY: legacyAimY,
  };
}
