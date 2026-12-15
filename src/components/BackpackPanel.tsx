import React from 'react';
import {
  Backpack,
  BatteryCharging,
  Crosshair,
  Flashlight,
  HeartPulse,
  Lightbulb,
  Skull,
  X,
} from 'lucide-react';
import { buildBackpackSummary } from '../game/backpack';
import { WEAPON_DEFS } from '../game/simulation';
import type { HudSnapshot, WeaponKind } from '../game/types';
import {
  CarbineIcon,
  HandsIcon,
  RailgunIcon,
  ShotgunIcon,
  SidearmIcon,
} from './HudIcons';

interface BackpackPanelProps {
  hud: HudSnapshot;
  open: boolean;
  mobileControlsVisible: boolean;
  onClose: () => void;
  onSelectSlot: (slot: 1 | 2 | 3 | 4 | 5) => void;
  onUseMedkit: () => void;
  onReloadBattery: () => void;
  onToggleFlashlight: () => void;
  onToggleLights: () => void;
  onTriggerKeySense: () => void;
}

function renderWeaponIcon(kind: WeaponKind, active: boolean) {
  if (kind === 'shotgun') return <ShotgunIcon active={active} />;
  if (kind === 'carbine') return <CarbineIcon active={active} />;
  if (kind === 'railgun') return <RailgunIcon active={active} />;
  return <SidearmIcon active={active} />;
}

export function BackpackPanel({
  hud,
  open,
  mobileControlsVisible,
  onClose,
  onSelectSlot,
  onUseMedkit,
  onReloadBattery,
  onToggleFlashlight,
  onToggleLights,
  onTriggerKeySense,
}: BackpackPanelProps) {
  if (!open) return null;

  const summary = buildBackpackSummary(hud);

  return (
    <div
      data-testid="backpack-panel"
      className={`fixed z-30 right-3 pointer-events-auto w-[min(92vw,340px)] flex flex-col rounded-lg bg-[#060c18]/95 border border-sky-500/45 shadow-2xl overflow-hidden ${
        mobileControlsVisible
          ? 'bottom-[276px] max-h-[calc(100dvh-436px)] sm:bottom-52 sm:max-h-[62vh]'
          : 'bottom-16 max-h-[72vh]'
      }`}
    >
      {/* Header */}
      <div className="shrink-0 flex items-center justify-between px-3.5 py-2 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <Backpack className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="font-display text-sm font-bold text-white tracking-wide">
            Backpack
          </span>
        </div>
        <button
          type="button"
          tabIndex={-1}
          data-testid="backpack-close-btn"
          aria-label="Close Backpack"
          onClick={(e) => {
            e.currentTarget.blur();
            onClose();
          }}
          className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Quiet Unboxed Telemetry Summary */}
      <div className="shrink-0 px-3.5 py-1.5 sm:py-2 border-b border-slate-800/80 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono-tabular text-slate-300 tabular-nums">
        <span data-testid="hud-hp" className={hud.hp <= 45 ? 'text-rose-400 font-bold' : 'text-emerald-300 font-bold'}>
          HP {hud.hp}/{hud.maxHp}
        </span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span data-testid="hud-battery" className={hud.battery <= 20 ? 'text-rose-400 font-bold' : 'text-sky-300 font-bold'}>
          Torch {hud.battery}%
        </span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span data-testid="hud-fuses" className="text-amber-300 font-bold">
          Fuses {hud.fuses}
        </span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span data-testid="hud-ammo-counter" className="text-slate-200 font-bold">
          Ammo {hud.ammo}/{hud.maxAmmo}
        </span>
      </div>

      <div className="p-2.5 sm:p-3 space-y-2.5 overflow-y-auto flex-1 min-h-0">
        {hud.isPlayerKey ? (
          <div className="space-y-2">
            <div className="text-[11px] font-mono-tabular text-rose-300 font-bold">
              Giant Key Hunter · Caught {hud.catchesCount} · Left {hud.survivorsRemaining}/{hud.survivorsTotal}
            </div>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTriggerKeySense();
              }}
              className="w-full flex items-center justify-between px-3 py-1.5 sm:py-2 rounded border bg-[#1a0810] border-rose-500/70 text-rose-100 text-xs font-mono-tabular font-bold cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Crosshair className="w-4 h-4 text-amber-300" />
                Heat-Sense [E]
              </span>
              <span className="text-amber-300">
                {hud.keySenseCooldown > 0 ? `${Math.ceil(hud.keySenseCooldown)}s` : 'Ready'}
              </span>
            </button>
            <div className="flex items-center gap-2 px-3 py-1.5 sm:py-2 rounded border bg-rose-950/70 border-rose-500/40 text-rose-100 text-xs font-mono-tabular">
              <Skull className="w-4 h-4 text-rose-300 shrink-0" />
              <span>Lunge Catch [Click / Space]</span>
            </div>
          </div>
        ) : (
          <>
            {/* Hands & Weapon Slots */}
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-mono-tabular uppercase tracking-wider text-slate-400 font-bold">
                Hands &amp; Weapons
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {summary.slots.map((slot) => {
                  if (slot.kind === 'hands') {
                    return (
                      <button
                        key={slot.slot}
                        type="button"
                        tabIndex={-1}
                        data-testid="hud-hands-slot"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onSelectSlot(1);
                        }}
                        className={`flex items-center justify-between px-2.5 py-1.5 sm:py-2 rounded border text-xs font-medium cursor-pointer transition-colors ${
                          slot.active
                            ? 'bg-amber-500/18 border-amber-400 text-white'
                            : 'bg-[#091224] border-slate-700/80 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          <HandsIcon hand="right" active={slot.active} />
                          <span className="truncate">[1] {slot.label}</span>
                        </span>
                        <span className="text-[10px] font-mono-tabular text-amber-300 shrink-0">
                          {slot.active ? 'EQUIPPED' : 'USE'}
                        </span>
                      </button>
                    );
                  }

                  const def = WEAPON_DEFS[slot.kind];
                  return (
                    <button
                      key={slot.kind}
                      type="button"
                      tabIndex={-1}
                      disabled={!slot.unlocked}
                      data-testid={`hud-gun-slot-${def.slot}`}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onSelectSlot(def.slot);
                      }}
                      className={`flex items-center justify-between px-2.5 py-1.5 sm:py-2 rounded border text-xs font-mono-tabular transition-colors ${
                        !slot.unlocked
                          ? 'bg-[#050912] border-slate-800/70 text-slate-600 cursor-not-allowed'
                          : slot.active
                            ? 'bg-sky-500/20 border-sky-400 text-white cursor-pointer'
                            : 'bg-[#091224] border-slate-700/80 text-slate-300 hover:border-slate-500 cursor-pointer'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        {renderWeaponIcon(slot.kind, slot.unlocked && slot.active)}
                        <span className="truncate">
                          [{def.slot}] {def.shortName}
                        </span>
                      </span>
                      <span className="text-[10px] shrink-0">
                        {!slot.unlocked ? 'LOCKED' : slot.active ? 'EQUIPPED' : 'EQUIP'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Supplies & Gear Actions */}
            <div className="space-y-1.5 pt-1 border-t border-slate-800">
              <div className="text-[10.5px] font-mono-tabular uppercase tracking-wider text-slate-400 font-bold">
                Supplies &amp; Tools
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="backpack-medkit-btn"
                  disabled={hud.medkits <= 0}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onUseMedkit();
                  }}
                  className={`flex items-center justify-between px-2.5 py-1.5 sm:py-2 rounded border text-[11px] font-mono-tabular font-bold transition-colors ${
                    hud.medkitShieldSeconds > 0
                      ? 'bg-emerald-500/22 border-emerald-400 text-emerald-200 cursor-pointer'
                      : hud.medkits > 0
                        ? 'bg-rose-950/75 border-rose-400/75 text-rose-100 hover:bg-rose-900/80 cursor-pointer'
                        : 'bg-[#070d19] border-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <HeartPulse className="w-3.5 h-3.5 shrink-0" />
                    <span>Medkit</span>
                  </span>
                  <span>
                    {hud.medkitShieldSeconds > 0 ? `${hud.medkitShieldSeconds}s` : `×${hud.medkits}`}
                  </span>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="backpack-battery-btn"
                  disabled={!summary.canReloadBattery}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onReloadBattery();
                  }}
                  className={`flex items-center justify-between px-2.5 py-1.5 sm:py-2 rounded border text-[11px] font-mono-tabular font-bold transition-colors ${
                    summary.canReloadBattery
                      ? 'bg-emerald-950/70 border-emerald-400/70 text-emerald-100 hover:bg-emerald-900/70 cursor-pointer'
                      : 'bg-[#070d19] border-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <BatteryCharging className="w-3.5 h-3.5 shrink-0" />
                    <span>Battery</span>
                  </span>
                  <span>×{hud.batteries}</span>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="backpack-torch-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleFlashlight();
                  }}
                  className={`flex items-center justify-between px-2.5 py-1.5 sm:py-2 rounded border text-[11px] font-mono-tabular font-bold cursor-pointer transition-colors ${
                    hud.flashlightOn
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-[#091224] border-slate-700 text-slate-300'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Flashlight className="w-3.5 h-3.5 shrink-0" />
                    <span>Torch [F]</span>
                  </span>
                  <span>{hud.flashlightOn ? 'ON' : 'OFF'}</span>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="backpack-lights-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleLights();
                  }}
                  className={`flex items-center justify-between px-2.5 py-1.5 sm:py-2 rounded border text-[11px] font-mono-tabular font-bold cursor-pointer transition-colors ${
                    hud.roomLightsOn
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-[#091224] border-slate-700 text-slate-300'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                    <span>Lights [L]</span>
                  </span>
                  <span>{hud.roomLightsOn ? 'ON' : 'OFF'}</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
