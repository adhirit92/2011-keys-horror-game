import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Cpu, Flame, Navigation, Radio, ShieldCheck, Wind, Zap } from 'lucide-react';
import type { TaskHudInfo } from '../game/types';

interface AmongUsTaskModalProps {
  task: TaskHudInfo;
  onComplete: () => void;
  onClose: () => void;
}

const WIRE_COLORS = [
  { id: 'red', label: 'RED', hex: '#ef4444' },
  { id: 'blue', label: 'BLUE', hex: '#3b82f6' },
  { id: 'yellow', label: 'GOLD', hex: '#facc15' },
  { id: 'pink', label: 'PINK', hex: '#ec4899' },
] as const;

const RIGHT_WIRE_ORDER = [2, 0, 3, 1]; // shuffled right terminal targets

const O2_LEAVES = [
  { id: 0, x: 24, y: 28, rot: 18 },
  { id: 1, x: 64, y: 24, rot: -32 },
  { id: 2, x: 46, y: 50, rot: 45 },
  { id: 3, x: 22, y: 70, rot: -15 },
  { id: 4, x: 72, y: 66, rot: 62 },
  { id: 5, x: 48, y: 78, rot: -48 },
];

export function AmongUsTaskModal({ task, onComplete, onClose }: AmongUsTaskModalProps) {
  // 1. Bridge: Fix Wiring
  const [selectedLeft, setSelectedLeft] = useState<number | null>(null);
  const [wiredPairs, setWiredPairs] = useState<Record<number, boolean>>({});

  // 2. O2: Clean O2 Filter
  const [cleanedLeaves, setCleanedLeaves] = useState<Record<number, boolean>>({});

  // 3. Medbay: Bio-Scan Hold
  const [scanProgress, setScanProgress] = useState(0);
  const [scanning, setScanning] = useState(false);

  // 4. Power: Calibrate Distributor (3 rotating dials)
  const [dialAngles, setDialAngles] = useState<[number, number, number]>([40, 145, 250]);
  const [dialLocked, setDialLocked] = useState<[boolean, boolean, boolean]>([false, false, false]);

  // 5. Nav: Chart Course (4 nodes)
  const [navStep, setNavStep] = useState(0);

  // 6. Engine: Fuel Twin Thrusters
  const [fuelChamber, setFuelChamber] = useState<0 | 1>(0);
  const [fuelLevels, setFuelLevels] = useState<[number, number]>([0, 0]);
  const [fueling, setFueling] = useState(false);

  const completedTriggeredRef = useRef(false);

  const wireDone = WIRE_COLORS.every((_, idx) => wiredPairs[idx]);
  const o2Done = O2_LEAVES.every((l) => cleanedLeaves[l.id]);
  const medbayDone = scanProgress >= 100;
  const powerDone = dialLocked[0] && dialLocked[1] && dialLocked[2];
  const navDone = navStep >= 4;
  const engineDone = fuelLevels[0] >= 100 && fuelLevels[1] >= 100;

  const isTaskReady =
    (task.taskKind === 'bridge' && wireDone) ||
    (task.taskKind === 'o2' && o2Done) ||
    (task.taskKind === 'medbay' && medbayDone) ||
    (task.taskKind === 'power' && powerDone) ||
    (task.taskKind === 'nav' && navDone) ||
    (task.taskKind === 'engine' && engineDone);

  useEffect(() => {
    setSelectedLeft(null);
    setWiredPairs({});
    setCleanedLeaves({});
    setScanProgress(0);
    setScanning(false);
    setDialAngles([35, 160, 265]);
    setDialLocked([false, false, false]);
    setNavStep(0);
    setFuelChamber(0);
    setFuelLevels([0, 0]);
    setFueling(false);
    completedTriggeredRef.current = false;
  }, [task.id]);

  // Medbay scan progress loop
  useEffect(() => {
    if (task.taskKind !== 'medbay' || !scanning || scanProgress >= 100) return;
    const id = window.setInterval(() => {
      setScanProgress((prev) => Math.min(100, prev + 4));
    }, 55);
    return () => window.clearInterval(id);
  }, [task.taskKind, scanning, scanProgress]);

  // Power distributor spinning dials
  useEffect(() => {
    if (task.taskKind !== 'power') return;
    const id = window.setInterval(() => {
      setDialAngles((prev) => [
        dialLocked[0] ? 0 : (prev[0] + 6) % 360,
        dialLocked[1] ? 0 : (prev[1] + 8) % 360,
        dialLocked[2] ? 0 : (prev[2] + 10) % 360,
      ]);
    }, 30);
    return () => window.clearInterval(id);
  }, [task.taskKind, dialLocked]);

  // Engine fueling hold loop
  useEffect(() => {
    if (task.taskKind !== 'engine' || !fueling) return;
    const id = window.setInterval(() => {
      setFuelLevels((prev) => {
        const next: [number, number] = [...prev] as [number, number];
        next[fuelChamber] = Math.min(100, next[fuelChamber] + 5);
        return next;
      });
    }, 45);
    return () => window.clearInterval(id);
  }, [task.taskKind, fueling, fuelChamber]);

  // Keyboard accessibility shortcuts inside task modal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if ((e.code === 'Enter' || e.code === 'Space') && isTaskReady && !completedTriggeredRef.current) {
        e.preventDefault();
        completedTriggeredRef.current = true;
        onComplete();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isTaskReady, onClose, onComplete]);

  const handleRightWireClick = (rightColorIdx: number) => {
    if (selectedLeft === null) return;
    if (selectedLeft === rightColorIdx) {
      setWiredPairs((prev) => ({ ...prev, [rightColorIdx]: true }));
      setSelectedLeft(null);
    } else {
      setSelectedLeft(null);
    }
  };

  const lockDial = (idx: 0 | 1 | 2) => {
    const angle = dialAngles[idx];
    const dist = Math.min(angle, 360 - angle);
    if (dist <= 52) {
      setDialLocked((prev) => {
        const next: [boolean, boolean, boolean] = [...prev] as [boolean, boolean, boolean];
        next[idx] = true;
        return next;
      });
    }
  };

  return (
    <div
      data-testid="ship-task-modal"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#040712]/86 p-4"
    >
      <div className="w-full max-w-lg rounded-lg bg-[#0b1326] border-2 border-cyan-500/60 p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-cyan-300">
            <Cpu className="w-4 h-4" />
            <span className="text-xs font-mono-tabular uppercase tracking-wider font-bold">
              {task.roomName} · Among Us Crew Task
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-mono-tabular text-slate-400 hover:text-white cursor-pointer"
          >
            [ESC] Cancel
          </button>
        </div>

        <h2 className="mt-1 font-display text-2xl font-bold text-white">{task.name}</h2>
        <p className="mt-1 text-xs text-slate-300">{task.description}</p>

        {/* 1. FIX WIRING */}
        {task.taskKind === 'bridge' && (
          <div className="mt-4 rounded-md bg-[#060a14] border border-slate-700 p-4 relative">
            <div className="text-[11px] font-mono-tabular text-amber-300 mb-3">
              Click a LEFT wire color, then click its matching RIGHT socket:
            </div>
            <div className="relative grid grid-cols-[96px_1fr_96px] items-center gap-2 min-h-[210px]">
              <div className="space-y-3 z-10">
                {WIRE_COLORS.map((w, idx) => (
                  <button
                    key={w.id}
                    type="button"
                    data-testid={`wire-left-${idx}`}
                    onClick={() => !wiredPairs[idx] && setSelectedLeft(idx)}
                    className={`w-full py-2 px-2 rounded border-2 text-xs font-mono-tabular font-bold cursor-pointer transition-transform ${
                      wiredPairs[idx]
                        ? 'opacity-65 border-emerald-400 text-white'
                        : selectedLeft === idx
                          ? 'scale-105 border-white text-white shadow-lg'
                          : 'border-slate-700 text-white hover:border-slate-400'
                    }`}
                    style={{ backgroundColor: w.hex }}
                  >
                    {w.label}
                  </button>
                ))}
              </div>

              <svg viewBox="0 0 200 200" className="w-full h-[196px] pointer-events-none">
                {WIRE_COLORS.map((w, leftIdx) => {
                  if (!wiredPairs[leftIdx]) return null;
                  const rightRow = RIGHT_WIRE_ORDER.indexOf(leftIdx);
                  const y1 = 22 + leftIdx * 52;
                  const y2 = 22 + rightRow * 52;
                  return (
                    <path
                      key={w.id}
                      d={`M 4 ${y1} C 90 ${y1}, 110 ${y2}, 196 ${y2}`}
                      fill="none"
                      stroke={w.hex}
                      strokeWidth="9"
                      strokeLinecap="round"
                    />
                  );
                })}
              </svg>

              <div className="space-y-3 z-10">
                {RIGHT_WIRE_ORDER.map((colorIdx) => {
                  const w = WIRE_COLORS[colorIdx];
                  const matched = Boolean(wiredPairs[colorIdx]);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      data-testid={`wire-right-${colorIdx}`}
                      onClick={() => handleRightWireClick(colorIdx)}
                      className={`w-full py-2 px-2 rounded border-2 text-xs font-mono-tabular font-bold cursor-pointer ${
                        matched ? 'border-emerald-400 text-white' : 'border-slate-600 text-white hover:border-amber-300'
                      }`}
                      style={{ backgroundColor: w.hex }}
                    >
                      {matched ? 'LINKED' : w.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* 2. CLEAN O2 FILTER */}
        {task.taskKind === 'o2' && (
          <div className="mt-4 rounded-md bg-[#05101b] border border-cyan-500/40 p-4">
            <div className="flex items-center justify-between text-xs font-mono-tabular text-cyan-300 mb-2">
              <span className="inline-flex items-center gap-1.5">
                <Wind className="w-4 h-4" /> Click all 6 clogged spores to clear O2 Chute:
              </span>
              <span>
                {Object.values(cleanedLeaves).filter(Boolean).length}/6 Cleared
              </span>
            </div>
            <div className="relative h-52 rounded bg-[#030712] border border-slate-700 overflow-hidden">
              {/* Vent Grille */}
              <div className="absolute inset-4 rounded border-2 border-dashed border-cyan-500/30 flex items-center justify-center">
                <span className="text-xs font-mono-tabular text-cyan-500/45 uppercase tracking-widest">
                  {o2Done ? 'O2 INTAKE CLEAR' : 'VACUUM CHUTE'}
                </span>
              </div>
              {O2_LEAVES.map((leaf) => {
                const cleared = Boolean(cleanedLeaves[leaf.id]);
                if (cleared) return null;
                return (
                  <button
                    key={leaf.id}
                    type="button"
                    data-testid={`o2-leaf-${leaf.id}`}
                    onClick={() => setCleanedLeaves((prev) => ({ ...prev, [leaf.id]: true }))}
                    style={{
                      left: `${leaf.x}%`,
                      top: `${leaf.y}%`,
                      transform: `translate(-50%, -50%) rotate(${leaf.rot}deg)`,
                    }}
                    className="absolute px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-400 border-2 border-lime-300 text-[11px] font-mono-tabular font-bold text-slate-950 shadow-lg cursor-pointer"
                  >
                    SPORE
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. MEDBAY BIO-SCAN */}
        {task.taskKind === 'medbay' && (
          <div className="mt-4 rounded-md bg-[#05121e] border border-teal-500/40 p-4 text-center">
            <div className="text-xs font-mono-tabular text-teal-300 mb-3">
              Press &amp; HOLD Bio-Scanner Pad until DNA Calibration reaches 100%
            </div>
            <div className="h-5 w-full rounded bg-slate-900 border border-slate-700 overflow-hidden mb-4">
              <div
                className="h-full bg-gradient-to-r from-teal-500 to-emerald-400 transition-[width] duration-75"
                style={{ width: `${scanProgress}%` }}
              />
            </div>
            <div className="font-mono-tabular text-lg font-bold text-white mb-3">
              {scanProgress >= 100 ? 'ID CONFIRMED · CREW CLEAR' : `SCANNING DNA... ${scanProgress}%`}
            </div>
            <button
              type="button"
              data-testid="medbay-scan-hold"
              onMouseDown={() => setScanning(true)}
              onMouseUp={() => setScanning(false)}
              onMouseLeave={() => setScanning(false)}
              onTouchStart={() => setScanning(true)}
              onTouchEnd={() => setScanning(false)}
              onClick={() => {
                // Single click fallback increments +25% for fast mouse/accessibility testing
                setScanProgress((prev) => Math.min(100, prev + 25));
              }}
              className="px-6 py-3 rounded-md bg-teal-500 hover:bg-teal-400 active:bg-teal-300 text-slate-950 font-display font-bold text-sm cursor-pointer inline-flex items-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              {scanProgress >= 100 ? 'SCAN COMPLETE' : 'HOLD TO SUBMIT SCAN'}
            </button>
          </div>
        )}

        {/* 4. POWER: CALIBRATE DISTRIBUTOR */}
        {task.taskKind === 'power' && (
          <div className="mt-4 rounded-md bg-[#060a14] border border-emerald-500/40 p-4">
            <div className="text-xs font-mono-tabular text-amber-300 mb-3">
              Hit LOCK when each rotating needle enters the top GREEN zone:
            </div>
            <div className="grid grid-cols-3 gap-3">
              {([0, 1, 2] as const).map((idx) => {
                const locked = dialLocked[idx];
                const angle = dialAngles[idx];
                const colors = ['#facc15', '#38bdf8', '#ec4899'];
                return (
                  <div key={idx} className="flex flex-col items-center gap-2 p-3 rounded bg-slate-950 border border-slate-800">
                    <div className="relative w-20 h-20 rounded-full border-4 border-slate-700 flex items-center justify-center">
                      <div className="absolute top-0 w-7 h-2 rounded bg-emerald-400 -translate-y-1" />
                      <div
                        className="w-1 h-8 origin-bottom rounded"
                        style={{
                          backgroundColor: locked ? '#10b981' : colors[idx],
                          transform: `translateY(-14px) rotate(${angle}deg)`,
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      data-testid={`power-lock-${idx}`}
                      disabled={locked}
                      onClick={() => lockDial(idx)}
                      className={`w-full py-1.5 rounded text-xs font-mono-tabular font-bold cursor-pointer ${
                        locked
                          ? 'bg-emerald-500/25 border border-emerald-400 text-emerald-300'
                          : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                      }`}
                    >
                      {locked ? 'LOCKED' : `LOCK #${idx + 1}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 5. NAV: CHART COURSE */}
        {task.taskKind === 'nav' && (
          <div className="mt-4 rounded-md bg-[#04091a] border border-indigo-500/45 p-4">
            <div className="flex items-center justify-between text-xs font-mono-tabular text-indigo-300 mb-3">
              <span className="inline-flex items-center gap-1.5">
                <Navigation className="w-4 h-4" /> Tap Hyperlane Beacons 1 → 4 in sequence:
              </span>
              <span>{navStep}/4 Plotted</span>
            </div>
            <div className="grid grid-cols-4 gap-2.5">
              {['AEGIS-09', 'LUNA GATE', 'ORBIT RING', 'EARTH'].map((label, idx) => {
                const done = idx < navStep;
                const next = idx === navStep;
                return (
                  <button
                    key={label}
                    type="button"
                    data-testid={`nav-node-${idx}`}
                    disabled={!next}
                    onClick={() => next && setNavStep((s) => s + 1)}
                    className={`py-4 px-2 rounded-md border text-center font-mono-tabular text-[11px] font-bold transition-colors ${
                      done
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300'
                        : next
                          ? 'bg-indigo-600 hover:bg-indigo-500 border-indigo-300 text-white cursor-pointer'
                          : 'bg-slate-900 border-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <div>#{idx + 1}</div>
                    <div className="mt-1">{label}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 6. ENGINE: FUEL WARP THRUSTERS */}
        {task.taskKind === 'engine' && (
          <div className="mt-4 rounded-md bg-[#120905] border border-orange-500/45 p-4">
            <div className="grid grid-cols-2 gap-4 mb-4">
              {([0, 1] as const).map((tankIdx) => (
                <div key={tankIdx} className="p-3 rounded bg-[#070a12] border border-slate-700">
                  <div className="flex items-center justify-between text-xs font-mono-tabular text-orange-300 mb-1.5">
                    <span>THRUSTER {tankIdx === 0 ? 'PORT' : 'STARBOARD'}</span>
                    <span>{fuelLevels[tankIdx]}%</span>
                  </div>
                  <div className="h-4 w-full rounded bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-orange-500 to-amber-300 transition-[width] duration-75"
                      style={{ width: `${fuelLevels[tankIdx]}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFuelChamber((c) => (c === 0 ? 1 : 0))}
                className="px-3 py-2.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-mono-tabular text-slate-200 cursor-pointer"
              >
                Active: {fuelChamber === 0 ? 'PORT' : 'STARBOARD'} (Switch)
              </button>
              <button
                type="button"
                data-testid="engine-fuel-hold"
                onMouseDown={() => setFueling(true)}
                onMouseUp={() => setFueling(false)}
                onMouseLeave={() => setFueling(false)}
                onClick={() => {
                  setFuelLevels((prev) => {
                    const next: [number, number] = [...prev] as [number, number];
                    next[fuelChamber] = Math.min(100, next[fuelChamber] + 35);
                    return next;
                  });
                }}
                className="flex-1 py-2.5 rounded bg-orange-500 hover:bg-orange-400 text-slate-950 font-display font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Flame className="w-4 h-4" />
                HOLD / PUMP FUEL
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          data-testid="task-complete-btn"
          disabled={!isTaskReady}
          onClick={onComplete}
          className={`mt-5 w-full py-3 rounded-md font-display font-bold text-sm tracking-wide transition-colors inline-flex items-center justify-center gap-2 ${
            isTaskReady
              ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
          }`}
        >
          {isTaskReady ? <CheckCircle2 className="w-4 h-4" /> : <Radio className="w-4 h-4" />}
          {isTaskReady ? 'COMPLETE & SYNC TASK [ENTER]' : 'FINISH INTERACTIVE TASK ABOVE'}
        </button>
      </div>
    </div>
  );
}
