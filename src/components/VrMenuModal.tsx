import React, { useEffect, useState } from 'react';
import {
  Compass,
  Flashlight,
  Gamepad2,
  Glasses,
  Hand,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { ActiveVrHandSelection } from '../game/vrControls';
import type { GamePhase, GameSettings, HudSnapshot, VrReachScale, VrTurnMode } from '../game/types';

export type VrMenuTab = 'headset' | 'comfort' | 'controls';

interface VrMenuModalProps {
  open: boolean;
  phase: GamePhase;
  settings: GameSettings;
  hud: HudSnapshot;
  vrSupported: boolean;
  vrFreeHand: boolean;
  vrActiveHand: ActiveVrHandSelection;
  gamepadCount: number;
  vrMessage: string | null;
  onClose: () => void;
  onLaunchVr: () => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onToggleFreeHand: () => void;
  onCycleActiveHand: () => void;
  onRecenterHands: () => void;
  onToggleTorch: () => void;
  onTriggerGrab: (hand: 'left' | 'right') => void;
}

const REACH_OPTIONS: { value: VrReachScale; label: string; hint: string }[] = [
  { value: 0.85, label: '0.85x', hint: 'Compact' },
  { value: 1.0, label: '1.0x', hint: 'Standard' },
  { value: 1.25, label: '1.25x', hint: 'Long' },
];

export function VrMenuModal({
  open,
  phase,
  settings,
  hud,
  vrSupported,
  vrFreeHand,
  vrActiveHand,
  gamepadCount,
  vrMessage,
  onClose,
  onLaunchVr,
  onUpdateSettings,
  onToggleFreeHand,
  onCycleActiveHand,
  onRecenterHands,
  onToggleTorch,
  onTriggerGrab,
}: VrMenuModalProps) {
  const [tab, setTab] = useState<VrMenuTab>('headset');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  const isVrMode = settings.platformMode === 'vr';
  const effectiveFov = isVrMode && settings.fov === 85 ? 96 : settings.fov;
  const activeHandLabel =
    vrActiveHand === 'both' ? 'Both (L+R)' : vrActiveHand === 'left' ? 'Left Only' : 'Right Only';

  return (
    <div
      data-testid="vr-menu-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vr-menu-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#03060f]/88 p-3 sm:p-4 pointer-events-auto"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-lg bg-[#080e1c] border border-sky-500/45 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start sm:items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-md bg-sky-500/15 border border-sky-400/40 shrink-0">
              <Glasses className="w-5 h-5 text-sky-300" />
            </div>
            <div className="min-w-0">
              <h2 id="vr-menu-title" className="font-display text-base sm:text-lg font-bold text-white leading-tight">
                VR Headset &amp; Hand Menu
              </h2>
              <p className="text-[11px] font-mono-tabular text-slate-300 leading-snug">
                {isVrMode ? 'VR Visor ON' : 'Desktop View'}
                {' · '}
                {vrSupported ? 'WebXR Ready' : 'Stereo VR'}
                {' · '}
                {gamepadCount} {gamepadCount === 1 ? 'Pad' : 'Pads'}
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="vr-menu-close-btn"
            onClick={onClose}
            aria-label="Close VR Menu"
            className="p-1.5 rounded border border-slate-700 text-slate-300 hover:text-white hover:border-sky-400 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 sm:flex sm:items-center gap-1.5 px-4 sm:px-5 py-2 border-b border-slate-800 bg-[#060a14]">
          <button
            type="button"
            data-testid="vr-menu-tab-headset"
            onClick={() => setTab('headset')}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded text-[11px] sm:text-xs font-display font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              tab === 'headset'
                ? 'bg-sky-500 text-slate-950'
                : 'bg-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            <Glasses className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Headset</span>
            <span className="hidden sm:inline">Headset &amp; Hands</span>
          </button>
          <button
            type="button"
            data-testid="vr-menu-tab-comfort"
            onClick={() => setTab('comfort')}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded text-[11px] sm:text-xs font-display font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              tab === 'comfort'
                ? 'bg-sky-500 text-slate-950'
                : 'bg-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Comfort</span>
            <span className="hidden sm:inline">Comfort &amp; Reach</span>
          </button>
          <button
            type="button"
            data-testid="vr-menu-tab-controls"
            onClick={() => setTab('controls')}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded text-[11px] sm:text-xs font-display font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              tab === 'controls'
                ? 'bg-sky-500 text-slate-950'
                : 'bg-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Controls</span>
            <span className="hidden sm:inline">VR Controls</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {tab === 'headset' && (
            <div className="space-y-4">
              {/* Primary Headset & Mode Strip */}
              <div className="p-3.5 rounded-md border border-sky-500/35 bg-[#0b1326] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-display font-bold text-sm text-white">
                    Immersive WebXR &amp; Stereo Visor
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Binds Meta Quest / OpenXR headset tracking or activates 96° wide stereo visor on monitor.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="vr-menu-toggle-mode"
                    onClick={() =>
                      onUpdateSettings({
                        platformMode: isVrMode ? 'pc' : 'vr',
                      })
                    }
                    className={`px-3 py-2 rounded font-display font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                      isVrMode
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 hover:bg-emerald-500/30'
                        : 'bg-slate-800 border-slate-600 text-slate-200 hover:border-sky-400'
                    }`}
                  >
                    {isVrMode ? 'VR Visor: ON' : 'VR Visor: OFF'}
                  </button>
                  <button
                    type="button"
                    data-testid="vr-menu-enter-xr"
                    onClick={onLaunchVr}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Glasses className="w-3.5 h-3.5" />
                    Enter WebXR Headset
                  </button>
                </div>
                {vrMessage && (
                  <div
                    data-testid="vr-menu-status-msg"
                    className="w-full pt-2 border-t border-sky-500/20 text-[11px] font-mono-tabular text-amber-200"
                  >
                    {vrMessage}
                  </div>
                )}
              </div>

              {/* Quick Dual-Hand Actions */}
              <div>
                <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-slate-400 mb-2">
                  Hand Calibration &amp; Quick Toggles
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    data-testid="vr-menu-freehand-btn"
                    onClick={onToggleFreeHand}
                    className={`flex flex-col items-start gap-0.5 p-2.5 rounded border text-left cursor-pointer transition-colors ${
                      vrFreeHand
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                        : 'bg-[#0b1326] border-slate-700 text-slate-200 hover:border-sky-400'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-display font-bold text-xs">
                      <Hand className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span>Free Hands</span>
                    </div>
                    <span className="text-[11px] font-mono-tabular text-slate-300">
                      {vrFreeHand ? 'Active [Z]' : 'Off [Z]'}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="vr-menu-cycle-hand-btn"
                    onClick={onCycleActiveHand}
                    className="flex flex-col items-start gap-0.5 p-2.5 rounded border bg-[#0b1326] border-slate-700 hover:border-sky-400 text-left text-slate-200 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-1.5 font-display font-bold text-xs">
                      <Compass className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      <span>Steer Hand</span>
                    </div>
                    <span className="text-[11px] font-mono-tabular text-sky-200">
                      {activeHandLabel} [X]
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="vr-menu-recenter-btn"
                    onClick={onRecenterHands}
                    className="flex flex-col items-start gap-0.5 p-2.5 rounded border bg-[#0b1326] border-slate-700 hover:border-sky-400 text-left text-slate-200 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-1.5 font-display font-bold text-xs">
                      <RotateCcw className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>Recenter</span>
                    </div>
                    <span className="text-[11px] font-mono-tabular text-slate-300">Reset L+R Pose</span>
                  </button>

                  <button
                    type="button"
                    data-testid="vr-menu-torch-btn"
                    onClick={onToggleTorch}
                    className={`flex flex-col items-start gap-0.5 p-2.5 rounded border text-left cursor-pointer transition-colors ${
                      hud.flashlightOn
                        ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                        : 'bg-[#0b1326] border-slate-700 text-slate-200 hover:border-amber-400'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-display font-bold text-xs">
                      <Flashlight className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>Wrist Torch</span>
                    </div>
                    <span className="text-[11px] font-mono-tabular text-slate-300">
                      {hud.flashlightOn ? 'ON [Y]' : 'OFF [Y]'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Live Left & Right Hand Status Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-md border border-cyan-500/35 bg-[#071222] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-xs text-cyan-200">
                      Left Hand (LT / U)
                    </span>
                    <span className="text-[11px] font-mono-tabular text-slate-400">
                      {vrActiveHand === 'left' || vrActiveHand === 'both' ? 'Steered' : 'Idle'}
                    </span>
                  </div>
                  <div className="text-xs font-mono-tabular text-slate-200 truncate">
                    {hud.leftGrabbedPropLabel
                      ? `Holding: ${hud.leftGrabbedPropLabel}`
                      : hud.leftHandHoverLabel
                        ? `Target: ${hud.leftHandHoverLabel}`
                        : 'Open palm · Aim at props to pick up'}
                  </div>
                  {phase === 'playing' && (
                    <button
                      type="button"
                      data-testid="vr-menu-left-pick-btn"
                      onClick={() => onTriggerGrab('left')}
                      className={`w-full px-3 py-1.5 rounded font-display font-bold text-xs cursor-pointer transition-colors ${
                        hud.leftGrabbedPropLabel
                          ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                          : 'bg-cyan-500/20 border border-cyan-400/60 text-cyan-100 hover:bg-cyan-500/30'
                      }`}
                    >
                      {hud.leftGrabbedPropLabel ? `Throw / Drop ${hud.leftGrabbedPropLabel}` : 'Pick Left [U]'}
                    </button>
                  )}
                </div>

                <div className="p-3 rounded-md border border-amber-500/35 bg-[#120f07] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-xs text-amber-200">
                      Right Hand (RT / G)
                    </span>
                    <span className="text-[11px] font-mono-tabular text-slate-400">
                      {vrActiveHand === 'right' || vrActiveHand === 'both' ? 'Steered' : 'Idle'}
                    </span>
                  </div>
                  <div className="text-xs font-mono-tabular text-slate-200 truncate">
                    {hud.grabbedPropLabel
                      ? `Holding: ${hud.grabbedPropLabel}`
                      : hud.rightHandHoverLabel
                        ? `Target: ${hud.rightHandHoverLabel}`
                        : 'Open palm · Aim at props or use tool'}
                  </div>
                  {phase === 'playing' && (
                    <button
                      type="button"
                      data-testid="vr-menu-right-pick-btn"
                      onClick={() => onTriggerGrab('right')}
                      className={`w-full px-3 py-1.5 rounded font-display font-bold text-xs cursor-pointer transition-colors ${
                        hud.grabbedPropLabel
                          ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                          : 'bg-amber-500/20 border border-amber-400/60 text-amber-100 hover:bg-amber-500/30'
                      }`}
                    >
                      {hud.grabbedPropLabel ? `Throw / Drop ${hud.grabbedPropLabel}` : 'Pick Right [G]'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'comfort' && (
            <div className="space-y-4">
              {/* Turning Mode */}
              <div className="p-3.5 rounded-md border border-slate-800 bg-[#0b1326] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-display font-bold text-xs sm:text-sm text-white">
                    Headset &amp; Stick Turning
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Choose continuous camera turning or 45° snap increments for VR motion comfort.
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {(['smooth', 'snap'] as VrTurnMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      data-testid={`vr-turn-${mode}-btn`}
                      onClick={() => onUpdateSettings({ vrTurnMode: mode })}
                      className={`px-3 py-1.5 rounded font-display font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        settings.vrTurnMode === mode
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-slate-800 border border-slate-700 text-slate-300 hover:border-sky-400'
                      }`}
                    >
                      {mode === 'smooth' ? 'Smooth Turn' : '45° Snap Turn'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Arm Reach Scale */}
              <div className="p-3.5 rounded-md border border-slate-800 bg-[#0b1326] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-display font-bold text-xs sm:text-sm text-white">
                    VR Arm Reach Scale
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Scales how far both 3D hands extend forward and grab objects across consoles.
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {REACH_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      data-testid={`vr-reach-${opt.value}-btn`}
                      onClick={() => onUpdateSettings({ vrReachScale: opt.value })}
                      className={`px-3 py-1.5 rounded font-mono-tabular font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        settings.vrReachScale === opt.value
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 border border-slate-700 text-slate-300 hover:border-emerald-400'
                      }`}
                    >
                      {opt.label} {opt.hint}
                    </button>
                  ))}
                </div>
              </div>

              {/* Hand Laser Rays & Visor Vignette Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-md border border-slate-800 bg-[#0b1326] flex items-center justify-between gap-3">
                  <div>
                    <div className="font-display font-bold text-xs text-white">Hand Laser Pointers</div>
                    <div className="text-[11px] text-slate-400">Show dual cyan/amber grab beams</div>
                  </div>
                  <button
                    type="button"
                    data-testid="vr-rays-toggle-btn"
                    onClick={() => onUpdateSettings({ vrShowRays: !settings.vrShowRays })}
                    className={`px-3 py-1.5 rounded font-display font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                      settings.vrShowRays
                        ? 'bg-cyan-500 text-slate-950'
                        : 'bg-slate-800 border border-slate-700 text-slate-300'
                    }`}
                  >
                    {settings.vrShowRays ? 'Rays ON' : 'Rays OFF'}
                  </button>
                </div>

                <div className="p-3.5 rounded-md border border-slate-800 bg-[#0b1326] flex items-center justify-between gap-3">
                  <div>
                    <div className="font-display font-bold text-xs text-white">VR Visor Vignette</div>
                    <div className="text-[11px] text-slate-400">Peripheral visor comfort bezel</div>
                  </div>
                  <button
                    type="button"
                    data-testid="vr-vignette-toggle-btn"
                    onClick={() => onUpdateSettings({ vrVignette: !settings.vrVignette })}
                    className={`px-3 py-1.5 rounded font-display font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                      settings.vrVignette
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 border border-slate-700 text-slate-300'
                    }`}
                  >
                    {settings.vrVignette ? 'Visor ON' : 'Visor OFF'}
                  </button>
                </div>
              </div>

              {/* VR FOV Slider */}
              <div className="p-3.5 rounded-md border border-slate-800 bg-[#0b1326] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="vr-fov-range" className="font-display font-bold text-xs sm:text-sm text-white">
                    Visor Field of View (FOV)
                  </label>
                  <span className="font-mono-tabular text-xs font-bold text-sky-300">
                    {effectiveFov}°
                  </span>
                </div>
                <input
                  id="vr-fov-range"
                  data-testid="vr-fov-slider"
                  type="range"
                  min={65}
                  max={115}
                  step={1}
                  value={effectiveFov}
                  onChange={(e) => onUpdateSettings({ fov: Number(e.target.value) })}
                  className="w-full accent-sky-400 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] font-mono-tabular text-slate-400">
                  <span>65° Narrow</span>
                  <span>96° VR Wide</span>
                  <span>115° Ultra-Wide</span>
                </div>
              </div>

              {/* VR Turn & Look Sensitivity */}
              <div className="p-3.5 rounded-md border border-slate-800 bg-[#0b1326] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="vr-sensitivity-range" className="font-display font-bold text-xs sm:text-sm text-white">
                    Look &amp; Smooth Turn Sensitivity
                  </label>
                  <span className="font-mono-tabular text-xs font-bold text-sky-300">
                    {settings.lookSensitivity.toFixed(2)}x
                  </span>
                </div>
                <input
                  id="vr-sensitivity-range"
                  data-testid="vr-sensitivity-slider"
                  type="range"
                  min={0.25}
                  max={2.5}
                  step={0.05}
                  value={settings.lookSensitivity}
                  onChange={(e) => onUpdateSettings({ lookSensitivity: Number(e.target.value) })}
                  className="w-full accent-sky-400 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] font-mono-tabular text-slate-400">
                  <span>0.25x Steady</span>
                  <span>1.00x Default</span>
                  <span>2.50x Fast</span>
                </div>
              </div>
            </div>
          )}

          {tab === 'controls' && (
            <div className="space-y-3" data-testid="vr-controls-guide">
              <div className="p-3.5 rounded-md border border-sky-500/35 bg-[#0b1326] space-y-2">
                <div className="font-display font-bold text-xs uppercase tracking-wider text-sky-300">
                  Meta Quest / WebXR Touch Controllers &amp; Hand Tracking
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs font-mono-tabular text-slate-200">
                  <span>Left Thumbstick · Move Player</span>
                  <span>Right Thumbstick · Smooth / 45° Snap Turn</span>
                  <span>Left Stick Click · Sprint</span>
                  <span>Left Trigger / Pinch · Left Hand Pick &amp; Throw</span>
                  <span>Right Trigger / Pinch · Right Hand Pick &amp; Fire</span>
                  <span>Grip Squeeze (L / R) · Extend Arm Forward</span>
                  <span>Y Button (Left) · Toggle Wrist Flashlight</span>
                  <span>X / A Button · Interact, Doors &amp; Climb</span>
                  <span>B Button (Right) · Cycle Weapons</span>
                  <span>Native XR Hands · Thumb-Index Pinch to Grab</span>
                </div>
              </div>

              <div className="p-3.5 rounded-md border border-emerald-500/35 bg-[#071412] space-y-2">
                <div className="font-display font-bold text-xs uppercase tracking-wider text-emerald-300">
                  Desktop Mouse / Keyboard &amp; Gamepad VR Simulation
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs font-mono-tabular text-slate-200">
                  <span>WASD · Move · Mouse · Look</span>
                  <span>Z or Hold Alt+Mouse · Move Both 3D Hands</span>
                  <span>I / J / K / O · Move Steered Hand Up/Left/Down/Right</span>
                  <span>X / Mouse Wheel · Cycle Hand (L+R/L/R) &amp; Reach</span>
                  <span>U / Right-Click · Left Hand Pick &amp; Throw</span>
                  <span>G / Left-Click · Right Hand Pick &amp; Fire</span>
                  <span>LB+RightStick / RB+RightStick · Steer L / R Hand (Pad)</span>
                  <span>Y / F · Wrist Flashlight · E · Use / Climb</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 sm:gap-3 px-4 sm:px-5 py-3 border-t border-slate-800 bg-[#060a14]">
          <span className="text-[11px] font-mono-tabular text-slate-400">
            <span className="sm:hidden">Z Hands · X Hand · Y Torch</span>
            <span className="hidden sm:inline">ESC Close · Z Free Hands · X Switch Hand · Y Torch</span>
          </span>
          <button
            type="button"
            data-testid="vr-menu-resume-btn"
            onClick={onClose}
            className="px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            {phase === 'playing' || phase === 'paused' ? 'Resume Mission' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
