import type { GameSettings, HudSnapshot, WeaponKind } from './types';

export interface BackpackGearSlot {
  slot: 1 | 2 | 3 | 4 | 5;
  kind: 'hands' | WeaponKind;
  label: string;
  unlocked: boolean;
  active: boolean;
}

export interface BackpackSummary {
  totalItems: number;
  activeSlotLabel: string;
  canUseMedkit: boolean;
  canReloadBattery: boolean;
  slots: BackpackGearSlot[];
}

const WEAPON_LABELS: Record<WeaponKind, { slot: 2 | 3 | 4 | 5; label: string }> = {
  sidearm: { slot: 2, label: 'Pulse Sidearm' },
  shotgun: { slot: 3, label: 'Riot Scattergun' },
  carbine: { slot: 4, label: 'Auto-Carbine' },
  railgun: { slot: 5, label: 'Ion Railcannon' },
};

const WEAPON_ORDER: WeaponKind[] = ['sidearm', 'shotgun', 'carbine', 'railgun'];

export function buildBackpackSummary(hud: Pick<
  HudSnapshot,
  | 'activeSlot'
  | 'weaponsUnlocked'
  | 'grabbedPropLabel'
  | 'medkits'
  | 'medkitShieldSeconds'
  | 'batteries'
  | 'battery'
  | 'fuses'
  | 'hp'
  | 'maxHp'
>): BackpackSummary {
  const slots: BackpackGearSlot[] = [
    {
      slot: 1,
      kind: 'hands',
      label: hud.grabbedPropLabel ? `Throw ${hud.grabbedPropLabel}` : 'Bare Hands',
      unlocked: true,
      active: hud.activeSlot === 1,
    },
    ...WEAPON_ORDER.map((wk) => {
      const meta = WEAPON_LABELS[wk];
      const unlocked = hud.weaponsUnlocked.includes(wk);
      return {
        slot: meta.slot,
        kind: wk,
        label: meta.label,
        unlocked,
        active: unlocked && hud.activeSlot === meta.slot,
      };
    }),
  ];

  const activeSlot = slots.find((s) => s.active) ?? slots[0];
  const totalItems =
    hud.medkits +
    hud.batteries +
    hud.fuses +
    hud.weaponsUnlocked.length;

  return {
    totalItems,
    activeSlotLabel: activeSlot.label,
    canUseMedkit: hud.medkits > 0 && (hud.hp < hud.maxHp || hud.medkitShieldSeconds <= 0),
    canReloadBattery: hud.batteries > 0 && hud.battery < 98,
    slots,
  };
}

export function shouldShowMobileControls(
  settings: Pick<GameSettings, 'platformMode' | 'touchControls'>,
  viewportWidth: number,
  isCoarseTouch = false,
): boolean {
  if (settings.platformMode === 'mobile') return true;
  if (settings.touchControls) return true;
  if (settings.platformMode === 'pc' && (isCoarseTouch || viewportWidth <= 820)) {
    return true;
  }
  return false;
}
