import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Eye,
  Flashlight,
  Footprints,
  Hand,
  HeartPulse,
  RefreshCw,
  Repeat,
  Zap,
} from 'lucide-react';
import { computeTouchLookDelta, computeVirtualStickVector } from '../game/mobileControls';

interface MobileTouchControlsProps {
  hasGunActive: boolean;
  isKeyHunter: boolean;
  hasHoverPrompt: boolean;
  hoverLabel?: string;
  torchOn: boolean;
  sneaking: boolean;
  holdingProp: boolean;
  medkits: number;
  medkitShieldSeconds: number;
  onMoveInput: (forward: number, strafe: number, sprintHeld: boolean, sneakHeld: boolean) => void;
  onLookDelta: (turnDelta: number, pitchDelta: number) => void;
  onPrimaryAction: () => void;
  onInteract: () => void;
  onToggleTorch: () => void;
  onToggleSneak: () => void;
  onCycleWeapon: () => void;
  onReload: () => void;
  onUseMedkit: () => void;
}

const STICK_MAX_RADIUS = 44;

export function MobileTouchControls({
  hasGunActive,
  isKeyHunter,
  hasHoverPrompt,
  hoverLabel,
  torchOn,
  sneaking,
  holdingProp,
  medkits,
  medkitShieldSeconds,
  onMoveInput,
  onLookDelta,
  onPrimaryAction,
  onInteract,
  onToggleTorch,
  onToggleSneak,
  onCycleWeapon,
  onReload,
  onUseMedkit,
}: MobileTouchControlsProps) {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const stickVecRef = useRef<{ forward: number; strafe: number; outerSprint: boolean }>({
    forward: 0,
    strafe: 0,
    outerSprint: false,
  });

  const [knobPos, setKnobPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [outerSprintActive, setOuterSprintActive] = useState(false);
  const [sprintLocked, setSprintLocked] = useState(false);

  const pushMove = useCallback(
    (fwd: number, str: number, outerSprint: boolean, lockedSprint: boolean) => {
      onMoveInput(fwd, str, lockedSprint || outerSprint, false);
    },
    [onMoveInput],
  );

  useEffect(() => {
    pushMove(
      stickVecRef.current.forward,
      stickVecRef.current.strafe,
      stickVecRef.current.outerSprint,
      sprintLocked,
    );
  }, [sprintLocked, pushMove]);

  useEffect(() => {
    return () => {
      onMoveInput(0, 0, false, false);
    };
  }, [onMoveInput]);

  const updateStickFromPoint = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const res = computeVirtualStickVector(clientX - cx, clientY - cy, STICK_MAX_RADIUS, 0.16);
    stickVecRef.current = {
      forward: res.forward,
      strafe: res.strafe,
      outerSprint: res.outerSprint,
    };
    setKnobPos({ x: res.knobX, y: res.knobY });
    setOuterSprintActive(res.outerSprint);
    pushMove(res.forward, res.strafe, res.outerSprint, sprintLocked);
  };

  const resetStick = () => {
    stickPointerId.current = null;
    stickVecRef.current = { forward: 0, strafe: 0, outerSprint: false };
    setKnobPos({ x: 0, y: 0 });
    setOuterSprintActive(false);
    pushMove(0, 0, false, sprintLocked);
  };

  return (
    <div
      data-testid="mobile-touch-controls"
      className="fixed inset-0 z-20 pointer-events-none select-none"
    >
      {/* Right-Half Touch Camera Look Surface (transparent, multi-touch safe) */}
      <div
        data-testid="mobile-look-pad"
        aria-label="Touch Look Pad"
        className="pointer-events-auto fixed right-0 top-16 bottom-24 w-[48vw] sm:w-[44vw] touch-none"
        onPointerDown={(e) => {
          if (lookPointerId.current !== null) return;
          lookPointerId.current = e.pointerId;
          lastLookPos.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (lookPointerId.current !== e.pointerId) return;
          const dx = e.clientX - lastLookPos.current.x;
          const dy = e.clientY - lastLookPos.current.y;
          lastLookPos.current = { x: e.clientX, y: e.clientY };
          const delta = computeTouchLookDelta(dx, dy);
          onLookDelta(delta.turnDelta, delta.pitchDelta);
        }}
        onPointerUp={(e) => {
          if (lookPointerId.current === e.pointerId) {
            lookPointerId.current = null;
          }
        }}
        onPointerCancel={(e) => {
          if (lookPointerId.current === e.pointerId) {
            lookPointerId.current = null;
          }
        }}
      />

      {/* Left Virtual Analog Movement Thumbstick */}
      <div className="pointer-events-auto fixed bottom-16 left-2.5 sm:bottom-20 sm:left-6 flex flex-col items-center gap-2 touch-none">
        <div
          ref={stickRef}
          data-testid="mobile-move-stick"
          role="application"
          aria-label="Virtual Move Joystick"
          onPointerDown={(e) => {
            e.stopPropagation();
            stickPointerId.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateStickFromPoint(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (stickPointerId.current !== e.pointerId) return;
            updateStickFromPoint(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (stickPointerId.current === e.pointerId) resetStick();
          }}
          onPointerCancel={(e) => {
            if (stickPointerId.current === e.pointerId) resetStick();
          }}
          className={`relative w-24 h-24 sm:w-32 sm:h-32 rounded-full border-2 flex items-center justify-center touch-none transition-colors ${
            outerSprintActive || sprintLocked
              ? 'bg-[#071122]/85 border-amber-400/80'
              : 'bg-[#060c1a]/75 border-sky-400/55'
          }`}
        >
          <span className="absolute top-1.5 text-[8.5px] sm:text-[9px] font-mono-tabular uppercase tracking-wider text-sky-300/75">
            {outerSprintActive ? 'SPRINT' : 'MOVE'}
          </span>
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border border-sky-400/25 pointer-events-none" />
          <div
            data-testid="mobile-move-knob"
            style={{ transform: `translate(${knobPos.x}px, ${knobPos.y}px)` }}
            className={`absolute w-9 h-9 sm:w-11 sm:h-11 rounded-full border-2 shadow-lg pointer-events-none ${
              outerSprintActive || sprintLocked
                ? 'bg-amber-400/90 border-amber-100'
                : 'bg-sky-400/85 border-sky-100'
            }`}
          />
        </div>
      </div>

      {/* Right Thumb Action & Combat Cluster */}
      <div
        data-testid="mobile-action-pad"
        className="pointer-events-auto fixed bottom-16 right-2.5 sm:bottom-20 sm:right-6 z-20 flex flex-col items-end gap-1.5 sm:gap-2 touch-none"
      >
        {/* Top utility row: Torch, Sneak, Sprint, Reload */}
        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            data-testid="mobile-btn-torch"
            aria-label="Toggle Flashlight"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onToggleTorch();
            }}
            className={`min-w-[42px] sm:min-w-[48px] h-10 sm:h-11 px-1.5 sm:px-2.5 rounded-md border text-[9.5px] sm:text-[10px] font-mono-tabular font-bold flex flex-col items-center justify-center cursor-pointer ${
              torchOn
                ? 'bg-sky-500 border-sky-200 text-slate-950'
                : 'bg-[#080f20]/90 border-slate-600 text-slate-200'
            }`}
          >
            <Flashlight className="w-3.5 h-3.5" />
            <span>Torch</span>
          </button>

          <button
            type="button"
            data-testid="mobile-btn-sneak"
            aria-label="Toggle Sneak"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onToggleSneak();
            }}
            className={`min-w-[42px] sm:min-w-[48px] h-10 sm:h-11 px-1.5 sm:px-2.5 rounded-md border text-[9.5px] sm:text-[10px] font-mono-tabular font-bold flex flex-col items-center justify-center cursor-pointer ${
              sneaking
                ? 'bg-emerald-500 border-emerald-200 text-slate-950'
                : 'bg-[#080f20]/90 border-slate-600 text-slate-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Sneak</span>
          </button>

          <button
            type="button"
            data-testid="mobile-btn-sprint"
            aria-label="Toggle Sprint Lock"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              setSprintLocked((prev) => !prev);
            }}
            className={`min-w-[42px] sm:min-w-[48px] h-10 sm:h-11 px-1.5 sm:px-2.5 rounded-md border text-[9.5px] sm:text-[10px] font-mono-tabular font-bold flex flex-col items-center justify-center cursor-pointer ${
              sprintLocked
                ? 'bg-amber-400 border-amber-100 text-slate-950'
                : 'bg-[#080f20]/90 border-slate-600 text-slate-200'
            }`}
          >
            <Footprints className="w-3.5 h-3.5" />
            <span>Sprint</span>
          </button>

          <button
            type="button"
            data-testid="mobile-btn-reload"
            aria-label="Swap Battery or Reload"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onReload();
            }}
            className="min-w-[42px] sm:min-w-[48px] h-10 sm:h-11 px-1.5 sm:px-2.5 rounded-md border bg-[#080f20]/90 border-slate-600 text-slate-200 active:bg-slate-700 text-[9.5px] sm:text-[10px] font-mono-tabular font-bold flex flex-col items-center justify-center cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reload</span>
          </button>
        </div>

        {/* Lower primary combat/interaction buttons */}
        <div className="flex items-end gap-1.5 sm:gap-2">
          {!isKeyHunter && (
            <button
              type="button"
              data-testid="mobile-btn-medkit"
              aria-label="Use Bio-Medkit"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                onUseMedkit();
              }}
              className={`w-11 h-12 sm:w-14 sm:h-14 rounded-lg border text-[9.5px] sm:text-[10px] font-mono-tabular font-bold flex flex-col items-center justify-center cursor-pointer ${
                medkitShieldSeconds > 0
                  ? 'bg-emerald-500 border-emerald-200 text-slate-950'
                  : medkits > 0
                    ? 'bg-rose-950/92 border-rose-400 text-rose-100'
                    : 'bg-[#091224]/92 border-rose-500/45 text-rose-200/80'
              }`}
            >
              <HeartPulse className="w-3.5 h-3.5 sm:w-4 sm:h-4 mb-0.5" />
              <span>{medkitShieldSeconds > 0 ? `Shd ${medkitShieldSeconds}s` : `Kit×${medkits}`}</span>
            </button>
          )}

          <button
            type="button"
            data-testid="mobile-btn-weapon"
            aria-label="Cycle Bare Hands or Weapons"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onCycleWeapon();
            }}
            className="w-11 h-12 sm:w-14 sm:h-14 rounded-lg border bg-[#091224]/92 border-indigo-400/65 text-indigo-100 active:bg-indigo-600 text-[9.5px] sm:text-[10px] font-mono-tabular font-bold flex flex-col items-center justify-center cursor-pointer"
          >
            <Repeat className="w-3.5 h-3.5 sm:w-4 sm:h-4 mb-0.5" />
            <span>Swap</span>
          </button>

          <button
            type="button"
            data-testid="mobile-btn-interact"
            aria-label={hoverLabel ? `Interact: ${hoverLabel}` : 'Interact or Climb'}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onInteract();
            }}
            className={`w-12 h-13 sm:w-15 sm:h-15 rounded-lg border text-[10.5px] sm:text-[11px] font-display font-bold flex flex-col items-center justify-center cursor-pointer transition-colors ${
              hasHoverPrompt
                ? 'bg-amber-400 border-amber-100 text-slate-950 shadow-lg'
                : 'bg-[#091224]/92 border-amber-400/60 text-amber-200 active:bg-amber-500/30'
            }`}
          >
            <Zap className="w-4 h-4 mb-0.5" />
            <span>Act</span>
          </button>

          <button
            type="button"
            data-testid="mobile-btn-action"
            aria-label={isKeyHunter ? 'Lunge Catch' : hasGunActive ? 'Fire Weapon' : holdingProp ? 'Throw Crate' : 'Grab with Hands'}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onPrimaryAction();
            }}
            className={`w-14 h-14 sm:w-18 sm:h-18 rounded-xl border-2 text-[11px] sm:text-xs font-display font-bold flex flex-col items-center justify-center cursor-pointer shadow-lg ${
              isKeyHunter || hasGunActive
                ? 'bg-rose-600/95 border-rose-200 text-white active:bg-rose-500'
                : 'bg-sky-500/95 border-sky-200 text-slate-950 active:bg-sky-400'
            }`}
          >
            {isKeyHunter || hasGunActive ? (
              <Crosshair className="w-4 h-4 sm:w-5 sm:h-5 mb-0.5" />
            ) : (
              <Hand className="w-4 h-4 sm:w-5 sm:h-5 mb-0.5" />
            )}
            <span>{isKeyHunter ? 'Lunge' : hasGunActive ? 'Fire' : holdingProp ? 'Throw' : 'Grab'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
