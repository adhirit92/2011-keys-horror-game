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
}

export interface VrHandPoseState {
  freeHandMode: boolean;
  activeHand: 'both' | 'left' | 'right';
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
  toggleFlashlightPressed: boolean;
  cycleWeaponDelta: -1 | 0 | 1;
  reloadBatteryPressed: boolean;
  toggleLightsPressed: boolean;
  hailGuidePressed: boolean;
  leftGripValue: number;
  rightGripValue: number;
  handMoveDeltaX: number;
  handMoveDeltaY: number;
  nextLeftButtons: boolean[];
  nextRightButtons: boolean[];
}

export function createDefaultVrHandState(): VrHandPoseState {
  return {
    freeHandMode: false,
    activeHand: 'both',
    aimX: 0,
    aimY: 0,
    reachZ: 0,
    leftCurl: 0.92,
    rightCurl: 0.34,
    leftTrackedPos: null,
    leftTrackedQuat: null,
    rightTrackedPos: null,
    rightTrackedQuat: null,
  };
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
  } = params;

  let forward = 0;
  let strafe = 0;
  let turnDelta = 0;
  let pitchDelta = 0;
  let sprintHeld = false;
  let sneakHeld = false;
  let sneakTogglePressed = false;
  let interactPressed = false;
  let shootPressed = false;
  let grabPressed = false;
  let toggleFlashlightPressed = false;
  let cycleWeaponDelta: -1 | 0 | 1 = 0;
  let leftGripValue = 0;
  let rightGripValue = 0;
  let handMoveDeltaX = 0;
  let handMoveDeltaY = 0;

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

    // Left Trigger (0) / Left Grip (1) -> Curl left hand & Grab/Throw
    const lTrigVal = left.buttons[0]?.value ?? (lPressed(0) ? 1 : 0);
    const lGripVal = left.buttons[1]?.value ?? (lPressed(1) ? 1 : 0);
    leftGripValue = clamp(Math.max(lTrigVal, lGripVal), 0, 1);
    if (lEdge(0) || lEdge(1)) {
      grabPressed = true;
    }

    for (let i = 0; i < left.buttons.length; i++) {
      nextLeftButtons.push(Boolean(left.buttons[i]?.pressed));
    }
  }

  if (right) {
    const rPressed = (i: number) => Boolean(right.buttons[i]?.pressed);
    const rEdge = (i: number) => rPressed(i) && !prevRightButtons[i];

    const rStick = extractStickAxes(right.axes);
    if (freeHandMode) {
      handMoveDeltaX += rStick.x * frameDt * 0.9;
      handMoveDeltaY -= rStick.y * frameDt * 0.9;
    } else {
      turnDelta -= rStick.x * 2.35 * frameDt;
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

    // Right Trigger (0) -> Shoot / Key Lunge / Grab with Bare Hands
    const rTrigVal = right.buttons[0]?.value ?? (rPressed(0) ? 1 : 0);
    const rGripVal = right.buttons[1]?.value ?? (rPressed(1) ? 1 : 0);
    rightGripValue = clamp(Math.max(rTrigVal, rGripVal), 0, 1);

    if (rEdge(0)) {
      if (isKeyHunter || hasGunEquipped) {
        shootPressed = true;
      } else {
        grabPressed = true;
      }
    }

    // Right Grip (1) -> Hand Grab / Throw Prop
    if (rEdge(1)) {
      grabPressed = true;
    }

    for (let i = 0; i < right.buttons.length; i++) {
      nextRightButtons.push(Boolean(right.buttons[i]?.pressed));
    }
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
    toggleFlashlightPressed,
    cycleWeaponDelta,
    reloadBatteryPressed: false,
    toggleLightsPressed: false,
    hailGuidePressed: false,
    leftGripValue,
    rightGripValue,
    handMoveDeltaX,
    handMoveDeltaY,
    nextLeftButtons,
    nextRightButtons,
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
}): VrInputResult {
  const { axes, buttons, prevButtons, frameDt, hasGunEquipped, isKeyHunter, freeHandMode } = params;
  const pressed = (idx: number) => Boolean(buttons[idx]?.pressed);
  const edge = (idx: number) => pressed(idx) && !prevButtons[idx];

  const lx = applyDeadzone(axes[0] ?? 0);
  const ly = applyDeadzone(axes[1] ?? 0);
  const rx = applyDeadzone(axes[2] ?? 0);
  const ry = applyDeadzone(axes[3] ?? 0);

  // Hold LB (4) or active freeHandMode to steer 3D hands directly with Right Stick
  const steeringHands = freeHandMode || pressed(4);

  let handMoveDeltaX = 0;
  let handMoveDeltaY = 0;
  let turnDelta = 0;
  let pitchDelta = 0;

  if (steeringHands) {
    handMoveDeltaX = rx * frameDt * 0.9;
    handMoveDeltaY = -ry * frameDt * 0.9;
  } else {
    turnDelta = -rx * 2.4 * frameDt;
    pitchDelta = -ry * 1.55 * frameDt;
  }

  const ltVal = buttons[6]?.value ?? (pressed(6) ? 1 : 0);
  const rtVal = buttons[7]?.value ?? (pressed(7) ? 1 : 0);

  let shootPressed = false;
  let grabPressed = false;
  if (edge(7)) {
    if (isKeyHunter || hasGunEquipped) shootPressed = true;
    else grabPressed = true;
  }
  if (edge(2)) grabPressed = true; // X = Grab/Throw with bare hands

  let cycleWeaponDelta: -1 | 0 | 1 = 0;
  if (edge(5) || edge(15)) cycleWeaponDelta = 1; // RB or D-Right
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
    toggleFlashlightPressed: edge(3), // Y button ("y for fash")
    cycleWeaponDelta,
    reloadBatteryPressed: edge(9) || edge(8), // Start/Select or X secondary
    toggleLightsPressed: edge(12), // D-Up
    hailGuidePressed: edge(13), // D-Down
    leftGripValue: clamp(ltVal, 0, 1),
    rightGripValue: clamp(rtVal, 0, 1),
    handMoveDeltaX,
    handMoveDeltaY,
    nextLeftButtons: [],
    nextRightButtons: buttons.map((b) => Boolean(b.pressed)),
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
  },
): VrHandPoseState {
  const damp = 1 - Math.exp(-12 * Math.max(0.001, dt));

  let aimX = clamp(state.aimX + deltaX, -0.36, 0.36);
  let aimY = clamp(state.aimY + deltaY, -0.26, 0.34);

  if (opts.returnToCenter && Math.abs(deltaX) < 1e-5 && Math.abs(deltaY) < 1e-5) {
    aimX += (0 - aimX) * damp * 0.55;
    aimY += (0 - aimY) * damp * 0.55;
  }

  const targetReach = opts.reachHeld || opts.leftGrip > 0.25 || opts.rightGrip > 0.25 ? 0.26 : 0;
  const reachZ = state.reachZ + (targetReach - state.reachZ) * damp;
  const targetLeftCurl = clamp(0.88 + opts.leftGrip * 0.32, 0.4, 1.25);
  const targetRightCurl = clamp(0.32 + opts.rightGrip * 0.85, 0.25, 1.22);
  const leftCurl = state.leftCurl + (targetLeftCurl - state.leftCurl) * damp;
  const rightCurl = state.rightCurl + (targetRightCurl - state.rightCurl) * damp;

  return {
    ...state,
    aimX,
    aimY,
    reachZ,
    leftCurl,
    rightCurl,
  };
}
