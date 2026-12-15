import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBackpackSummary, shouldShowMobileControls } from './backpack';

test('buildBackpackSummary counts inventory items and tracks active hands/weapon slots', () => {
  const empty = buildBackpackSummary({
    activeSlot: 1,
    weaponsUnlocked: [],
    grabbedPropLabel: null,
    medkits: 0,
    medkitShieldSeconds: 0,
    batteries: 1,
    battery: 100,
    fuses: 0,
    hp: 100,
    maxHp: 100,
  });

  assert.equal(empty.totalItems, 1);
  assert.equal(empty.activeSlotLabel, 'Bare Hands');
  assert.equal(empty.canUseMedkit, false);
  assert.equal(empty.canReloadBattery, false);
  assert.equal(empty.slots.filter((s) => s.unlocked).length, 1);

  const geared = buildBackpackSummary({
    activeSlot: 3,
    weaponsUnlocked: ['sidearm', 'shotgun'],
    grabbedPropLabel: null,
    medkits: 2,
    medkitShieldSeconds: 0,
    batteries: 2,
    battery: 42,
    fuses: 1,
    hp: 75,
    maxHp: 100,
  });

  assert.equal(geared.totalItems, 7);
  assert.equal(geared.activeSlotLabel, 'Riot Scattergun');
  assert.equal(geared.canUseMedkit, true);
  assert.equal(geared.canReloadBattery, true);
  assert.equal(geared.slots.filter((s) => s.unlocked).length, 3);
});

test('shouldShowMobileControls enables touch pad on mobile, narrow screens, or explicit toggle', () => {
  assert.equal(
    shouldShowMobileControls({ platformMode: 'pc', touchControls: false }, 1440, false),
    false,
  );
  assert.equal(
    shouldShowMobileControls({ platformMode: 'pc', touchControls: true }, 1440, false),
    true,
  );
  assert.equal(
    shouldShowMobileControls({ platformMode: 'mobile', touchControls: false }, 1440, false),
    true,
  );
  assert.equal(
    shouldShowMobileControls({ platformMode: 'pc', touchControls: false }, 390, false),
    true,
  );
  assert.equal(
    shouldShowMobileControls({ platformMode: 'pc', touchControls: false }, 1024, true),
    true,
  );
});
