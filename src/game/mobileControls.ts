export interface VirtualStickResult {
  forward: number;
  strafe: number;
  knobX: number;
  knobY: number;
  magnitude: number;
  outerSprint: boolean;
}

export interface TouchLookDeltaResult {
  turnDelta: number;
  pitchDelta: number;
}

export interface ControlTableRow {
  action: string;
  pc: string;
  mobile: string;
  vr: string;
  console: string;
}

export const PLATFORM_CONTROL_TABLE: ControlTableRow[] = [
  {
    action: 'Move',
    pc: 'W A S D / Arrows',
    mobile: 'Left Virtual Stick',
    vr: 'Left Stick / WASD',
    console: 'Left Stick',
  },
  {
    action: 'Look & Aim',
    pc: 'Mouse',
    mobile: 'Drag Right Screen',
    vr: 'Headset / Right Stick',
    console: 'Right Stick',
  },
  {
    action: 'Pick / Throw / Fire',
    pc: 'L-Click / G (R) · U (L)',
    mobile: 'Grab / Fire Button',
    vr: 'RT (R) / LT (L) / Pinch',
    console: 'R2 / L2',
  },
  {
    action: 'Move Both 3D Hands',
    pc: 'Z Free-Hand · I J K O (L) · X Cycle',
    mobile: 'Auto Reach / Act',
    vr: 'XR Hands / LB+Stick (L) · RB+Stick (R)',
    console: 'L1 / R1',
  },
  {
    action: 'Interact / Climb',
    pc: 'E',
    mobile: 'Act Button',
    vr: 'A / X / E',
    console: 'Cross / Square',
  },
  {
    action: 'Flashlight',
    pc: 'F / Y',
    mobile: 'Torch Button',
    vr: 'Y Button / Y Key',
    console: 'D-Pad Up',
  },
  {
    action: 'Sprint / Sneak',
    pc: 'Shift / C',
    mobile: 'Sprint / Sneak Pads',
    vr: 'L3 / R3',
    console: 'L3 / Circle',
  },
  {
    action: 'Weapons & Hands',
    pc: '[1–5] / Q Cycle',
    mobile: 'Swap / Tap Slot',
    vr: 'B / Q / [1–5]',
    console: 'Triangle / L1',
  },
  {
    action: 'Reload / Vance',
    pc: 'R / H',
    mobile: 'Reload / Talk Tap',
    vr: 'X Hold / H',
    console: 'Square / D-Down',
  },
  {
    action: 'Medkit / Shield',
    pc: 'T / Backpack Tap',
    mobile: 'Bag / Kit Button',
    vr: 'T / Backpack Tap',
    console: 'Backpack / T',
  },
  {
    action: 'Backpack',
    pc: 'B / Backpack Btn',
    mobile: 'Bag Button',
    vr: 'B / Backpack Btn',
    console: 'Backpack / B',
  },
];

/**
 * Maps raw pointer offset (dx, dy) from a virtual thumbstick center into normalized
 * movement inputs (-1..1), clamped visual knob offsets, and outer-rim sprint intent.
 */
export function computeVirtualStickVector(
  dx: number,
  dy: number,
  maxRadius = 48,
  deadzone = 0.16,
): VirtualStickResult {
  const safeRadius = Math.max(12, maxRadius);
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-4) {
    return {
      forward: 0,
      strafe: 0,
      knobX: 0,
      knobY: 0,
      magnitude: 0,
      outerSprint: false,
    };
  }

  const clampedDist = Math.min(safeRadius, dist);
  const scale = clampedDist / dist;
  const knobX = dx * scale;
  const knobY = dy * scale;

  const rawMag = clampedDist / safeRadius;
  if (rawMag <= deadzone) {
    return {
      forward: 0,
      strafe: 0,
      knobX,
      knobY,
      magnitude: 0,
      outerSprint: false,
    };
  }

  const normMag = (rawMag - deadzone) / (1 - deadzone);
  const unitX = dx / dist;
  const unitY = dy / dist;

  return {
    strafe: Math.max(-1, Math.min(1, unitX * normMag)) || 0,
    forward: Math.max(-1, Math.min(1, -unitY * normMag)) || 0,
    knobX: knobX || 0,
    knobY: knobY || 0,
    magnitude: Math.min(1, normMag),
    outerSprint: rawMag >= 0.9,
  };
}

/**
 * Converts finger swipe pixels on the touch look pad into smooth camera turn/pitch deltas
 * with per-event spike clamping so multi-touch re-anchors never snap the camera.
 */
export function computeTouchLookDelta(
  dx: number,
  dy: number,
  sensitivity = 0.0046,
): TouchLookDeltaResult {
  const clampedDx = Math.max(-110, Math.min(110, dx));
  const clampedDy = Math.max(-110, Math.min(110, dy));
  return {
    turnDelta: -clampedDx * sensitivity,
    pitchDelta: -clampedDy * sensitivity * 0.78,
  };
}

export function isCoarseTouchDevice(
  hasOntouchstart: boolean,
  maxTouchPoints: number,
  coarsePointerMatches: boolean,
): boolean {
  return coarsePointerMatches || (hasOntouchstart && maxTouchPoints > 0);
}
