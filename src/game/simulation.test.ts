import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTER_DEFS, SHIP_ROOMS, getRoomAtPosition } from './levelData';
import {
  KEY_NEAR_RED_M,
  PLAYER_EYE_HEIGHT,
  PLAYER_SNEAK_EYE_HEIGHT,
  PLAYER_SPRINT_SPEED,
  advanceActiveDialog,
  advanceToNextChapter,
  buildHudSnapshot,
  closeTaskModal,
  completeShipTask,
  createInitialSimulation,
  finishCutscene,
  getForwardVector,
  hailGuideVance,
  skipIntroCutscene,
  stepIntroCutscene,
  stepSimulation,
  stepSimulationMulti,
} from './simulation';
import type { SimInput } from './types';

function neutralInput(overrides: Partial<SimInput> = {}): SimInput {
  return {
    forward: 0,
    strafe: 0,
    turnDelta: 0,
    pitchDelta: 0,
    sprintHeld: false,
    sneakHeld: false,
    sneakTogglePressed: false,
    interactPressed: false,
    shootPressed: false,
    grabPressed: false,
    redHandPressed: false,
    reloadBatteryPressed: false,
    toggleLightsPressed: false,
    lightsOnShortcut: false,
    lightsOffShortcut: false,
    toggleFlashlightPressed: false,
    equipSlot: null,
    ...overrides,
  };
}

test('starship campaign creates 6 chapters, 9 rooms (360x280m), 6 tasks, 6 doors, 6 climbing towers, 22 movable props, 6 weight plates, Escape Guide, 8 logs, and 16 super-big Key-Faces', () => {
  const sim = createInitialSimulation('playing');
  assert.equal(CHAPTER_DEFS.length, 6);
  assert.equal(SHIP_ROOMS.length, 9);
  assert.equal(sim.rooms.length, 9);
  assert.equal(sim.tasks.length, 6);
  assert.equal(sim.totalTasks, 6);
  assert.equal(sim.doors.length, 6);
  assert.equal(sim.climbRigs.length, 6);
  assert.equal(sim.hidingSpots.length, 16);
  assert.equal(sim.movableProps.length, 22);
  assert.equal(sim.pressurePlates.length, 6);
  assert.equal(sim.storyLogs.length, 8);
  assert.ok(sim.drawers.length >= 60);
  assert.equal(sim.chasers.length, 16);
  assert.equal(sim.players[0].hasHands, true);
  assert.ok(sim.props.length >= 140, `Expected dense spaceship props (>= 140), got ${sim.props.length}`);
  assert.ok(sim.props.some((p) => p.kind === 'switch_bank'));
  assert.ok(sim.props.some((p) => p.kind === 'dangling_wires'));
  assert.ok(sim.props.some((p) => p.kind === 'server_rack'));
  assert.ok(sim.props.some((p) => p.kind === 'valve_manifold'));
  assert.ok(sim.switches.length >= 22, `Expected >= 22 interactive switches, got ${sim.switches.length}`);
  assert.equal(sim.guide.name, 'Cmdr. Marcus Vance');

  // Verify flipping an interactive wall switch emits switch_flip and toggles isOn
  const sw = sim.switches[0];
  const initOn = sw.isOn;
  sim.players[0].x = sw.x + 1.4;
  sim.players[0].z = sw.z;
  sim.players[0].yaw = Math.PI / 2;
  sim.players[0].pitch = -0.1;
  const swEvents = stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.ok(swEvents.some((e) => e.type === 'switch_flip'));
  assert.equal(sw.isOn, !initOn);

  // Verify Dark Rooms exist across the 9-room ship
  const darkRoomIds = SHIP_ROOMS.filter((r) => r.isDark).map((r) => r.id).sort();
  assert.deepEqual(darkRoomIds, ['armory', 'engine', 'hangar', 'medbay', 'nav', 'o2']);

  const o2Task = sim.tasks.find((t) => t.id === 'task-o2');
  const powerTask = sim.tasks.find((t) => t.id === 'task-power');
  assert.ok(o2Task && o2Task.roomName === 'O2 Room');
  assert.ok(powerTask && powerTask.roomName === 'Power Room');
  assert.equal(getRoomAtPosition(o2Task.x, o2Task.z).id, 'o2');
  assert.equal(getRoomAtPosition(sim.charger.x, sim.charger.z).id, 'power');

  for (const chaser of sim.chasers) {
    assert.ok(chaser.scale >= 2.35, `Expected super-big key scale >= 2.35, got ${chaser.scale}`);
  }

  const snap = buildHudSnapshot(sim);
  assert.equal(snap.totalChapters, 6);
  assert.equal(snap.totalDrawers, sim.drawers.length);
  assert.equal(snap.totalTasks, 6);
  assert.equal(snap.doors.length, 6);
  assert.equal(snap.climbRigs.length, 6);
  assert.equal(snap.movableProps.length, 22);
  assert.equal(snap.pressurePlates.length, 6);
  assert.equal(snap.storyLogs.length, 8);
  assert.equal(snap.hasHands, true);
});

test('opening intro cutscene advances cleanly and supports instant skip', () => {
  const sim = createInitialSimulation('intro_cutscene', 1, 1);
  assert.equal(sim.phase, 'intro_cutscene');

  for (let i = 0; i < 40; i++) {
    stepSimulation(sim, neutralInput(), 0.05);
  }
  assert.ok(sim.introTime > 1.9);
  assert.equal(sim.phase, 'intro_cutscene');

  skipIntroCutscene(sim);
  assert.equal(sim.phase, 'playing');
});

test('sprint increases movement speed while draining stamina, and sneak drops eye height and stealth profile', () => {
  const sim = createInitialSimulation('playing');
  sim.players[0].x = -4;
  sim.players[0].z = 2;
  sim.players[0].yaw = 0;

  const startZ = sim.players[0].z;
  for (let i = 0; i < 10; i++) {
    stepSimulation(sim, neutralInput({ forward: 1, sprintHeld: true }), 0.05);
  }
  const distMoved = startZ - sim.players[0].z;
  assert.ok(distMoved > PLAYER_SPRINT_SPEED * 0.45, `Expected sprint displacement, got ${distMoved}`);
  assert.equal(sim.players[0].isSprinting, true);
  assert.ok(sim.players[0].stamina < 100);

  stepSimulation(sim, neutralInput({ sneakTogglePressed: true }), 0.05);
  assert.equal(sim.players[0].isSneaking, true);
  for (let i = 0; i < 20; i++) {
    stepSimulation(sim, neutralInput(), 0.05);
  }
  assert.ok(
    Math.abs(sim.players[0].y - PLAYER_SNEAK_EYE_HEIGHT) < 0.08,
    `Expected sneak eye height near ${PLAYER_SNEAK_EYE_HEIGHT}, got ${sim.players[0].y}`,
  );
  assert.ok(sim.players[0].y < PLAYER_EYE_HEIGHT - 0.5);
});

test('Giant Keys turn crimson RED when near (<6.8m) before spotting at 3 feet (~2.3m), and hiding conceals player', () => {
  const sim = createInitialSimulation('playing');
  const chaser = sim.chasers[0];

  // Clear open space in Command Bridge
  sim.players[0].x = -2;
  sim.players[0].z = 0;
  chaser.x = 12; // 14m away
  chaser.z = 0;
  chaser.state = 'patrol';

  stepSimulation(sim, neutralInput(), 0.05);
  assert.equal(chaser.nearAlert, false);
  assert.equal(chaser.state, 'patrol');

  // 5m away (< KEY_NEAR_RED_M=6.8m, > 2.3m 3-ft sight): Key turns RED (nearAlert) BEFORE spotting!
  chaser.x = 3;
  chaser.z = 0;
  assert.ok(5 < KEY_NEAR_RED_M);
  stepSimulation(sim, neutralInput(), 0.05);
  assert.equal(chaser.nearAlert, true);
  assert.equal(chaser.state, 'patrol');
  assert.equal(buildHudSnapshot(sim).nearRedAlert, true);

  // 2.0m away while SNEAKING (> 1.65m sneak sight): Key stays blind in patrol!
  chaser.x = 0.0;
  chaser.z = 0;
  stepSimulation(sim, neutralInput({ sneakTogglePressed: true }), 0.05);
  assert.equal(sim.players[0].isSneaking, true);
  assert.equal(chaser.nearAlert, true);
  assert.equal(chaser.state, 'patrol');

  // Stand up at 2.0m (<= 2.3m 3-feet sightline): Key spots and chases!
  stepSimulation(sim, neutralInput({ sneakTogglePressed: true }), 0.05);
  assert.equal(sim.players[0].isSneaking, false);
  assert.equal(chaser.state, 'chase');

  // Enter hiding locker -> chaser loses sight completely even from 2m away
  const locker = sim.hidingSpots.find((h) => h.id === 'hide-bridge-nw')!;
  sim.players[0].x = locker.exitX;
  sim.players[0].z = locker.exitZ;
  sim.players[0].yaw = 0;
  sim.players[0].pitch = 0;
  const hideEvents = stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.ok(hideEvents.some((e) => e.type === 'hide_enter'));
  assert.equal(sim.players[0].hidingSpotId, locker.id);

  chaser.x = locker.x;
  chaser.z = locker.z + 2.0;
  chaser.state = 'chase';
  stepSimulation(sim, neutralInput(), 0.05);
  assert.equal(chaser.state, 'patrol');

  const exitHideEvents = stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.ok(exitHideEvents.some((e) => e.type === 'hide_exit'));
  assert.equal(sim.players[0].hidingSpotId, null);
});

test('Physical Real Hands grab & move required Cargo Blockades, weight Pressure Plates, and throw crates to stun Giant Keys', () => {
  const sim = createInitialSimulation('playing');

  // 1. Blockade crate obstructs movement until hauled aside with Bare Hands
  const blockade = sim.movableProps.find((m) => m.id === 'mprop-blockade-west')!;
  sim.player.x = blockade.x + 1.45;
  sim.player.z = blockade.z;
  sim.player.yaw = Math.PI / 2; // Facing -X toward blockade
  sim.player.pitch = Math.atan2(0.8 - 1.62, 1.45);
  const blockedBeforeX = sim.player.x;
  stepSimulation(sim, neutralInput({ forward: 1 }), 0.05);
  assert.ok(sim.player.x > blockade.x + blockade.radius, 'Blockade should block direct walk-through');
  sim.player.x = blockedBeforeX;

  // Grab blockade physically with Real Hands
  const grabBlockadeEv = stepSimulation(sim, neutralInput({ grabPressed: true }), 0.016);
  assert.ok(grabBlockadeEv.some((e) => e.type === 'prop_grab'));
  assert.equal(sim.player.grabbedPropId, blockade.id);
  assert.equal(blockade.heldByPlayerId, 0);

  // Drop blockade off to the side
  sim.player.yaw = 0;
  stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.equal(sim.player.grabbedPropId, null);
  assert.equal(blockade.heldByPlayerId, null);

  // 2. Grab Blue Power Cube and place onto Bridge Weight Pressure Plate
  const cube = sim.movableProps.find((m) => m.id === 'mprop-bridge-cube')!;
  const plate = sim.pressurePlates.find((pl) => pl.id === 'plate-bridge')!;
  assert.equal(plate.activated, false);

  sim.player.x = cube.x + 2.2;
  sim.player.z = cube.z;
  sim.player.yaw = Math.PI / 2;
  sim.player.pitch = Math.atan2(0.5 - 1.62, 2.2);
  const grabCubeEv = stepSimulation(sim, neutralInput({ grabPressed: true }), 0.016);
  assert.ok(grabCubeEv.some((e) => e.type === 'prop_grab'));
  assert.equal(sim.player.grabbedPropId, cube.id);

  // Stand right beside plate-bridge facing it and drop cube onto pad
  sim.player.x = plate.x + 1.85;
  sim.player.z = plate.z;
  sim.player.yaw = Math.PI / 2;
  sim.player.pitch = -0.25;
  stepSimulation(sim, neutralInput(), 0.016); // move held cube onto plate coordinates
  const dropEv = stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  for (let i = 0; i < 15; i++) {
    const settleEv = stepSimulation(sim, neutralInput(), 0.03);
    dropEv.push(...settleEv);
  }
  assert.equal(plate.activated, true, 'Power Cube on Weight Pad must activate plate-bridge');
  assert.ok(dropEv.some((e) => e.type === 'plate_activate'));

  // 3. Throw a Heavy Crate with right hand into a Giant Key to stun it
  const toyBlock = sim.movableProps.find((m) => m.id === 'mprop-bridge-block1')!;
  const chaser = sim.chasers[0];
  sim.player.x = 0;
  sim.player.z = 0;
  sim.player.yaw = 0; // Facing -Z
  toyBlock.x = 0;
  toyBlock.z = -2.2;
  sim.player.pitch = Math.atan2(0.5 - 1.62, 2.2);
  chaser.x = 0;
  chaser.z = -5.5;
  chaser.state = 'chase';

  stepSimulation(sim, neutralInput({ redHandPressed: true }), 0.016);
  assert.equal(sim.player.grabbedPropId, toyBlock.id);
  sim.player.pitch = 0.05; // Aim chest-high at Giant Key before throwing!
  const throwEv = stepSimulation(sim, neutralInput({ grabPressed: true }), 0.016);
  assert.ok(throwEv.some((e) => e.type === 'prop_throw'));

  let hitKey = false;
  for (let i = 0; i < 20; i++) {
    const flyEv = stepSimulation(sim, neutralInput(), 0.02);
    if (flyEv.some((e) => e.type === 'chaser_hit')) {
      hitKey = true;
      break;
    }
  }
  assert.equal(hitKey, true, 'Thrown physical prop should hit and stun Giant Key');
  assert.equal(chaser.state, 'stunned');
});

test('Escape Guide Vance gives dynamic tips and updates mission waypoint', () => {
  const sim = createInitialSimulation('playing');
  sim.player.x = sim.guide.x + 1.8;
  sim.player.z = sim.guide.z;
  sim.player.yaw = Math.PI / 2;
  sim.player.pitch = 0;

  const ev = stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.ok(ev.some((e) => e.type === 'guide_talk'));
  assert.ok(sim.activeStoryCaption.includes('Cmdr. Marcus Vance'));
});

test('climbing scaffolding tower retrieves High-Voltage Fuse and unlocks sealed Bulkhead Door', () => {
  const sim = createInitialSimulation('playing');
  const rig = sim.climbRigs.find((r) => r.id === 'climb-bridge')!;
  const door = sim.doors.find((d) => d.id === 'door-west')!;

  assert.equal(door.locked, true);
  assert.equal(sim.players[0].fuses, 0);

  sim.players[0].x = rig.ladderX;
  sim.players[0].z = rig.ladderZ - 1.3;
  sim.players[0].yaw = Math.PI;
  sim.players[0].pitch = 0;

  const mountEvents = stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.ok(mountEvents.some((e) => e.type === 'climb_start'));
  assert.equal(sim.players[0].climbingRigId, rig.id);

  for (let i = 0; i < 40; i++) {
    stepSimulation(sim, neutralInput({ forward: 1 }), 0.05);
  }
  assert.ok(sim.players[0].climbProgress >= 0.85);
  assert.ok(sim.players[0].y > 4.0);

  const fuseEvents = stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.ok(fuseEvents.some((e) => e.type === 'pickup_fuse'));
  assert.equal(rig.fuseCollected, true);
  assert.equal(sim.players[0].fuses, 1);

  const dismountEvents = stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.ok(dismountEvents.some((e) => e.type === 'climb_exit'));
  assert.equal(sim.players[0].climbingRigId, null);

  sim.players[0].x = door.x + 1.5;
  sim.players[0].z = door.z + 2.0;
  sim.players[0].yaw = Math.PI / 2;
  sim.players[0].pitch = 0;

  const doorEvents = stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.ok(doorEvents.some((e) => e.type === 'door_unlock'));
  assert.equal(door.locked, false);
  assert.equal(sim.players[0].fuses, 0);
});

test('flashlight drains battery, swaps spares, and recharges at Power Room Dock', () => {
  const sim = createInitialSimulation('playing');
  sim.players[0].battery = 1.0;
  sim.players[0].batteries = 1;
  sim.players[0].flashlightOn = true;

  let reloaded = false;
  for (let i = 0; i < 20; i++) {
    const events = stepSimulation(sim, neutralInput(), 0.05);
    if (events.some((e) => e.type === 'battery_reload')) reloaded = true;
  }
  assert.equal(reloaded, true);
  assert.equal(sim.players[0].batteries, 0);
  assert.ok(sim.players[0].battery > 50);

  sim.players[0].battery = 12;
  sim.players[0].flashlightOn = false;
  sim.powerSupply = 18;
  sim.players[0].x = sim.charger.x - 2.0;
  sim.players[0].z = sim.charger.z;
  sim.players[0].yaw = -Math.PI / 2;
  sim.players[0].pitch = Math.atan2(1.1 - 1.62, 2.0);

  const events = stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.ok(events.some((e) => e.type === 'charge_flashlight'));
  assert.equal(sim.players[0].battery, 100);
  assert.equal(sim.players[0].flashlightOn, true);
  assert.equal(sim.powerSupply, 100);
});

test('opening drawers reveals and collects Pulse Sidearm, Battery Pack, and Energy Ammo', () => {
  const sim = createInitialSimulation('playing');

  const gunDrawer = sim.drawers.find((d) => d.id === 'cab-bridge-w-d0')!;
  sim.player.x = gunDrawer.worldX + 1.9;
  sim.player.z = gunDrawer.worldZ;
  sim.player.yaw = Math.PI / 2;
  sim.player.pitch = Math.atan2(gunDrawer.worldY - 1.62, 1.9);

  const openEvents = stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.equal(gunDrawer.isOpen, true);
  assert.equal(sim.drawersOpenedCount, 1);
  assert.ok(openEvents.some((e) => e.type === 'drawer_open'));

  for (let i = 0; i < 25; i++) {
    stepSimulation(sim, neutralInput(), 0.03);
  }
  assert.ok(gunDrawer.openProgress > 0.85);

  sim.player.pitch = Math.atan2(gunDrawer.worldY + 0.06 - 1.62, 1.65);
  const pickupEvents = stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.equal(sim.player.hasGun, true);
  assert.equal(sim.player.activeSlot, 2);
  assert.ok(sim.player.ammo > 0);
  assert.ok(pickupEvents.some((e) => e.type === 'pickup_gun'));
});

test('completing Chapters 1-6 tasks, pressure plates, and blast doors progresses to Escape Pod cutscene', () => {
  const sim = createInitialSimulation('playing');
  const o2Task = sim.tasks.find((t) => t.id === 'task-o2')!;

  sim.player.x = o2Task.x + 2.0;
  sim.player.z = o2Task.z;
  sim.player.yaw = Math.PI / 2;
  sim.player.pitch = Math.atan2(1.0 - 1.62, 2.0);

  stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.equal(sim.activeTaskId, 'task-o2');
  closeTaskModal(sim);
  assert.equal(sim.activeTaskId, null);

  // Chapter 1 -> plate-bridge + door-west + task-bridge -> chapter_clear -> Chapter 2
  sim.pressurePlates.find((p) => p.id === 'plate-bridge')!.activated = true;
  sim.doors.find((d) => d.id === 'door-west')!.locked = false;
  completeShipTask(sim, 'task-bridge');
  assert.equal(sim.phase, 'chapter_clear');
  advanceToNextChapter(sim);
  assert.equal(sim.chapter, 2);
  assert.equal(sim.phase, 'playing');

  // Chapter 2 -> plate-medbay + door-o2 + task-medbay -> Chapter 3
  sim.pressurePlates.find((p) => p.id === 'plate-medbay')!.activated = true;
  sim.doors.find((d) => d.id === 'door-o2')!.locked = false;
  completeShipTask(sim, 'task-medbay');
  assert.equal(sim.phase, 'chapter_clear');
  advanceToNextChapter(sim);
  assert.equal(sim.chapter, 3);

  // Chapter 3 -> plate-o2 + door-east + task-o2 -> Chapter 4
  sim.pressurePlates.find((p) => p.id === 'plate-o2')!.activated = true;
  sim.doors.find((d) => d.id === 'door-east')!.locked = false;
  completeShipTask(sim, 'task-o2');
  assert.equal(sim.phase, 'chapter_clear');
  advanceToNextChapter(sim);
  assert.equal(sim.chapter, 4);

  // Chapter 4 -> plate-power + door-nav + task-power -> Chapter 5
  sim.pressurePlates.find((p) => p.id === 'plate-power')!.activated = true;
  sim.doors.find((d) => d.id === 'door-nav')!.locked = false;
  completeShipTask(sim, 'task-power');
  assert.equal(sim.phase, 'chapter_clear');
  advanceToNextChapter(sim);
  assert.equal(sim.chapter, 5);

  // Chapter 5 -> plate-nav + door-engine + task-nav -> Chapter 6
  sim.pressurePlates.find((p) => p.id === 'plate-nav')!.activated = true;
  sim.doors.find((d) => d.id === 'door-engine')!.locked = false;
  completeShipTask(sim, 'task-nav');
  assert.equal(sim.phase, 'chapter_clear');
  advanceToNextChapter(sim);
  assert.equal(sim.chapter, 6);

  // Chapter 6 -> plate-engine + door-pod + task-engine -> Escape Pod unlocked!
  sim.pressurePlates.find((p) => p.id === 'plate-engine')!.activated = true;
  sim.doors.find((d) => d.id === 'door-pod')!.locked = false;
  completeShipTask(sim, 'task-engine');
  assert.equal(sim.tasksCompleted, 6);
  assert.equal(sim.exitDoor.unlocked, true);

  sim.player.x = sim.exitDoor.x;
  sim.player.z = sim.exitDoor.z - 1.5;
  sim.player.yaw = Math.PI;
  for (let i = 0; i < 25; i++) {
    stepSimulation(sim, neutralInput(), 0.03);
  }

  let launched = false;
  for (let i = 0; i < 40; i++) {
    const ev = stepSimulation(sim, neutralInput({ forward: 1 }), 0.03);
    if (ev.some((e) => e.type === 'cutscene_launch')) {
      launched = true;
      break;
    }
  }
  assert.equal(launched, true);
  assert.equal(sim.phase, 'cutscene');
  assert.equal(sim.cutsceneAct, 'launch');

  let landed = false;
  for (let i = 0; i < 84; i++) {
    const ev = stepSimulation(sim, neutralInput(), 0.05);
    if (ev.some((e) => e.type === 'cutscene_land')) landed = true;
  }
  assert.equal(landed, true);
  assert.equal(sim.cutsceneAct, 'earth_landing');

  let newsStarted = false;
  for (let i = 0; i < 84; i++) {
    const ev = stepSimulation(sim, neutralInput(), 0.05);
    if (ev.some((e) => e.type === 'cutscene_news')) newsStarted = true;
  }
  assert.equal(newsStarted, true);
  assert.equal(sim.cutsceneAct, 'news_fame');

  finishCutscene(sim);
  assert.equal(sim.phase, 'gameover');
});

test('giant Key-Face chasers pursue player, can be stunned with sidearm, and deal ONE-SHOT lethal jumpscare catch', () => {
  const sim = createInitialSimulation('playing');
  sim.player.hasGun = true;
  sim.player.activeSlot = 2;
  sim.player.ammo = 6;

  const stalker = sim.chasers[0];
  sim.player.x = 0;
  sim.player.z = 0;
  sim.player.yaw = 0;
  const dir = getForwardVector(sim.player.yaw, 0);
  assert.ok(dir.z < -0.99);

  stalker.x = 0;
  stalker.z = -2.2; // Inside 3-feet (2.3m) clear-air sightline so stalker actively pursues!
  stalker.state = 'chase';
  assert.equal(buildHudSnapshot(sim).isChased, true);

  const startDist = Math.hypot(stalker.x - sim.player.x, stalker.z - sim.player.z);
  for (let i = 0; i < 4; i++) {
    stepSimulation(sim, neutralInput(), 0.05);
  }
  const closerDist = Math.hypot(stalker.x - sim.player.x, stalker.z - sim.player.z);
  assert.ok(closerDist < startDist, 'Giant Key should pursue player');

  sim.player.yaw = 0;
  sim.player.pitch = Math.atan2(2.15 - 1.62, Math.abs(stalker.z));
  const shootEvents = stepSimulation(sim, neutralInput({ shootPressed: true }), 0.016);
  assert.ok(shootEvents.some((e) => e.type === 'shoot'));
  assert.ok(shootEvents.some((e) => e.type === 'chaser_hit'));
  assert.equal(stalker.state, 'stunned');

  sim.hitstopTimer = 0;
  sim.player.hp = 100;
  sim.player.invulnTimer = 0;
  const attacker = sim.chasers[1];
  attacker.x = sim.player.x + 0.8;
  attacker.z = sim.player.z;
  attacker.state = 'windup';
  attacker.stateTimer = 0.02;

  const defeatEvents = stepSimulation(sim, neutralInput(), 0.03);
  assert.ok(defeatEvents.some((e) => e.type === 'jumpscare'));
  assert.ok(defeatEvents.some((e) => e.type === 'player_hurt' && e.amount === 100));
  assert.ok(defeatEvents.some((e) => e.type === 'defeat'));
  assert.equal(sim.player.hp, 0);
  assert.equal(sim.player.alive, false);
  assert.equal(sim.phase, 'gameover');
  assert.ok(sim.jumpscareTimer > 1.0);
});

test('4-player local console mode supports independent movement, 1-shot downed revive, and squad-wipe defeat', () => {
  const sim = createInitialSimulation('playing', 4);
  assert.equal(sim.playerCount, 4);
  assert.equal(sim.players.length, 4);

  const p2StartZ = sim.players[1].z;
  sim.players[1].yaw = 0;
  stepSimulationMulti(
    sim,
    [neutralInput(), neutralInput({ forward: 1 }), neutralInput(), neutralInput()],
    0.05,
  );
  assert.ok(sim.players[1].z < p2StartZ, 'P2 should move independently');

  const chaser = sim.chasers[0];
  chaser.x = sim.players[0].x + 0.7;
  chaser.z = sim.players[0].z;
  chaser.state = 'windup';
  chaser.stateTimer = 0.02;

  const downEvents = stepSimulationMulti(
    sim,
    [neutralInput(), neutralInput(), neutralInput(), neutralInput()],
    0.03,
  );
  assert.ok(downEvents.some((e) => e.type === 'player_hurt' && e.amount === 100));
  assert.ok(downEvents.some((e) => e.type === 'jumpscare'));
  assert.equal(downEvents.some((e) => e.type === 'defeat'), false);
  assert.equal(sim.players[0].alive, false);
  assert.equal(sim.phase, 'playing');

  sim.hitstopTimer = 0;
  sim.players[1].x = sim.players[0].x + 1.0;
  sim.players[1].z = sim.players[0].z;
  sim.players[1].yaw = Math.PI / 2;
  stepSimulationMulti(
    sim,
    [neutralInput(), neutralInput({ interactPressed: true }), neutralInput(), neutralInput()],
    0.02,
  );
  assert.equal(sim.players[0].alive, true);
  assert.equal(sim.players[0].hp, 50);

  sim.players[0].alive = false;
  sim.players[1].alive = false;
  sim.players[2].alive = false;
  sim.hitstopTimer = 0;
  chaser.x = sim.players[3].x + 0.7;
  chaser.z = sim.players[3].z;
  chaser.state = 'windup';
  chaser.stateTimer = 0.02;

  const squadWipeEvents = stepSimulationMulti(
    sim,
    [neutralInput(), neutralInput(), neutralInput(), neutralInput()],
    0.03,
  );
  assert.ok(squadWipeEvents.some((e) => e.type === 'defeat'));
  assert.equal(sim.phase, 'gameover');
});

test('Commander Vance speaks multi-line dialogs on hail, intro cutscene, and room entry', () => {
  const introSim = createInitialSimulation('intro_cutscene');
  assert.ok(introSim.activeDialog);
  assert.equal(introSim.activeDialog?.speaker, 'Cmdr. Marcus Vance');

  let sawIntroLine2 = false;
  for (let i = 0; i < 80; i++) {
    const ev = stepIntroCutscene(introSim, 0.05);
    if (ev.some((e) => e.type === 'dialog_line' && e.dialogText?.includes('Giant Key'))) {
      sawIntroLine2 = true;
    }
  }
  assert.equal(sawIntroLine2, true, 'Intro cutscene should emit dialog_line events for spoken voice');

  const sim = createInitialSimulation('playing');
  assert.ok(sim.activeDialog, 'Playing mode initializes with opening Commander Vance dialog');
  assert.ok(sim.dialogQueue.length >= 1, 'Opening dialog queues follow-up line');

  const hailEvents = hailGuideVance(sim);
  assert.ok(hailEvents.some((e) => e.type === 'dialog_line'));
  assert.ok(hailEvents.some((e) => e.type === 'guide_talk'));
  assert.ok(sim.activeDialog);
  assert.equal(sim.dialogQueue.length, 1);

  const nextEvents = advanceActiveDialog(sim);
  assert.ok(nextEvents.some((e) => e.type === 'dialog_line'));
  assert.equal(sim.dialogQueue.length, 0);

  const closeEvents = advanceActiveDialog(sim);
  assert.equal(closeEvents.length, 0);
  assert.equal(sim.activeDialog, null);

  // Entering Power Room triggers sector dialog once
  sim.players[0].x = 80;
  sim.players[0].z = -12;
  const roomEvents = stepSimulation(sim, neutralInput(), 0.02);
  assert.ok(
    roomEvents.some((e) => e.type === 'dialog_line' && e.dialogText?.includes('Power Room')),
    'Entering Power Room should trigger spoken sector dialog',
  );
});

test('Smarter Key AI investigates noise, spots with chaser_spot + pack alert, pursues corners, and reacts to dark torch beams', () => {
  const sim = createInitialSimulation('playing');
  const chaser = sim.chasers[0];
  const ally = sim.chasers[1];

  // Clear open space in Command Bridge
  sim.players[0].x = 0;
  sim.players[0].z = 0;
  sim.players[0].yaw = 0;
  sim.players[0].hasGun = true;
  sim.players[0].activeSlot = 2;
  sim.players[0].ammo = 4;

  chaser.x = 11.0; // 11m away (> 3ft sight, < 18m gunshot noise radius)
  chaser.z = 0;
  chaser.state = 'patrol';
  chaser.patrolPoints = [{ x: 25, z: 0 }, { x: 28, z: 0 }];
  chaser.patrolIndex = 0;

  // Firing sidearm alerts chaser to noise origin and triggers keyHuntingAlert
  const shootEv = stepSimulation(sim, neutralInput({ shootPressed: true }), 0.05);
  assert.ok(shootEv.some((e) => e.type === 'shoot'));
  assert.ok((chaser.noiseTimer ?? 0) > 2.0);
  assert.equal(buildHudSnapshot(sim).keyHuntingAlert, true);

  const distBeforeInvestigate = Math.hypot(chaser.x - sim.players[0].x, chaser.z - sim.players[0].z);
  for (let i = 0; i < 6; i++) {
    stepSimulation(sim, neutralInput(), 0.05);
  }
  const distAfterInvestigate = Math.hypot(chaser.x - sim.players[0].x, chaser.z - sim.players[0].z);
  assert.ok(distAfterInvestigate < distBeforeInvestigate, 'Key should move toward gunshot noise');

  // Spot transition emits chaser_spot and alerts nearby ally within 20m
  chaser.x = 1.9;
  chaser.z = 0;
  chaser.state = 'patrol';
  ally.x = 12.0;
  ally.z = 0;
  ally.state = 'patrol';
  ally.noiseTimer = 0;

  const spotEv = stepSimulation(sim, neutralInput(), 0.04);
  assert.ok(spotEv.some((e) => e.type === 'chaser_spot'), 'Transitioning patrol -> chase should emit chaser_spot');
  assert.equal(chaser.state, 'chase');
  assert.ok((chaser.jawOpen ?? 0) > 0.2, 'Key jaw opens during chase');
  assert.ok((ally.noiseTimer ?? 0) > 2.0, 'Pack alert should notify nearby Key within 20m');

  // Breaking 3-ft sight retains lastSeen corner pursuit while dropping out of direct chase
  sim.players[0].x = -8.0;
  sim.players[0].z = 0;
  chaser.x = 2.0;
  chaser.z = 0;
  stepSimulation(sim, neutralInput(), 0.05);
  assert.equal(chaser.state, 'patrol');
  assert.ok((chaser.investigateTimer ?? 0) > 2.5, 'Key should keep investigating last-seen position');

  // Dark room flashlight beam alerts Key from 8m away when aimed directly at it
  sim.players[0].x = -56.0;
  sim.players[0].z = 24.0;
  sim.players[0].yaw = Math.PI / 2; // Facing -X
  sim.players[0].flashlightOn = true;
  sim.players[0].battery = 80;
  chaser.x = -64.0; // 8m straight ahead in -X inside dark Medbay
  chaser.z = 24.0;
  chaser.state = 'patrol';
  chaser.investigateTimer = 0;
  chaser.noiseTimer = 0;

  stepSimulation(sim, neutralInput(), 0.05);
  assert.equal(chaser.nearAlert, true, 'Dark room torch beam should alert Key at 8m');
  assert.ok((chaser.noiseTimer ?? 0) > 1.0, 'Torch beam should draw Key to investigate');
});

test('Multi-gun arsenal supports Sidearm [2], Riot Scattergun [3], Auto-Carbine [4], and Ion Railcannon [5] instant KO', () => {
  const sim = createInitialSimulation('playing');

  // Collect Riot Scattergun & Ion Railcannon open Armory pickups
  const shotgunLoot = sim.loot.find((l) => l.type === 'shotgun')!;
  const railgunLoot = sim.loot.find((l) => l.type === 'railgun')!;
  assert.ok(shotgunLoot && railgunLoot);

  sim.players[0].x = shotgunLoot.x;
  sim.players[0].z = shotgunLoot.z + 1.4;
  sim.players[0].yaw = 0;
  sim.players[0].pitch = Math.atan2(shotgunLoot.y + 0.04 - 1.62, 1.4);
  const sgEv = stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.ok(sgEv.some((e) => e.type === 'pickup_gun' && e.weaponKind === 'shotgun'));
  assert.equal(sim.players[0].activeWeapon, 'shotgun');
  assert.equal(sim.players[0].activeSlot, 3);

  sim.players[0].x = railgunLoot.x;
  sim.players[0].z = railgunLoot.z + 1.4;
  sim.players[0].yaw = 0;
  sim.players[0].pitch = Math.atan2(railgunLoot.y + 0.04 - 1.62, 1.4);
  const rgEv = stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.ok(rgEv.some((e) => e.type === 'pickup_gun' && e.weaponKind === 'railgun'));
  assert.equal(sim.players[0].activeWeapon, 'railgun');
  assert.equal(sim.players[0].activeSlot, 5);

  // Switch back to Shotgun [3], fire close-range multi-pellet blast -> stuns or KOs Key
  sim.players[0].x = 0;
  sim.players[0].z = 0;
  sim.players[0].yaw = 0;
  const chaser = sim.chasers[0];
  chaser.x = 0;
  chaser.z = -3.0;
  chaser.hp = 6;
  sim.players[0].pitch = Math.atan2(2.15 - 1.62, 3.0);
  stepSimulation(sim, neutralInput({ equipSlot: 3, shootPressed: true }), 0.016);
  assert.ok(chaser.hp <= 3, `Expected shotgun pellets to deal multiple hits, hp=${chaser.hp}`);

  // Switch to Ion Railcannon [5] -> instant KO with 3+ damage
  sim.players[0].fireCooldown = 0;
  sim.hitstopTimer = 0;
  chaser.hp = 3;
  chaser.state = 'patrol';
  const koEv = stepSimulation(sim, neutralInput({ equipSlot: 5, shootPressed: true }), 0.016);
  assert.ok(koEv.some((e) => e.type === 'chaser_ko'), 'Ion Railcannon should KO 3-HP chaser in one shot');
  assert.equal(chaser.state, 'ko');
});

test('10-player Become the Key mode unlocks all 6 bulkhead doors, triggers Heat-Sense [E], and Lunge Catches Survivors to win', () => {
  const sim = createInitialSimulation('playing', 10, 1, {
    gameMode: 'online',
    matchVariant: 'become_key',
    difficulty: 'hardcore',
    playAsKey: true,
  });

  assert.equal(sim.playerCount, 10);
  assert.equal(sim.players.length, 10);
  assert.equal(sim.localSplitCount, 4);
  assert.equal(sim.chasers.length, 0, 'Become-the-Key removes duplicate AI chasers');
  assert.equal(sim.players[0].isKeyHunter, true);
  assert.ok(sim.doors.every((d) => !d.locked), 'All bulkhead doors open for full-ship hunt');
  assert.equal(buildHudSnapshot(sim).isPlayerKey, true);
  assert.equal(buildHudSnapshot(sim).survivorsTotal, 9);

  // Trigger Heartbeat Sense [E]
  const senseEv = stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.ok(senseEv.some((e) => e.type === 'key_sense'));
  assert.equal(buildHudSnapshot(sim).keySenseActive, true);

  // Position and Lunge Catch every Survivor
  for (let s = 1; s < sim.players.length; s++) {
    const surv = sim.players[s];
    sim.players[0].fireCooldown = 0;
    sim.players[0].x = surv.x;
    sim.players[0].z = surv.z + 1.8;
    sim.players[0].yaw = 0; // Facing -Z toward survivor
    const ev = stepSimulation(sim, neutralInput({ shootPressed: true }), 0.016);
    assert.ok(ev.some((e) => e.type === 'key_lunge'));
    assert.equal(surv.alive, false, `Survivor ${surv.name} should be caught by Key Lunge`);
  }

  assert.equal(sim.players[0].catchesCount, 9);
  assert.equal(sim.keyOutcomeReason, 'caught_all');
  assert.equal(sim.phase, 'gameover');
  assert.equal(buildHudSnapshot(sim).outcome, 'victory');
});

test('Medkit pickup stores kit, [T] activates Trauma Shield & heals, and shielded survivor survives a Giant Key swipe', () => {
  const sim = createInitialSimulation('playing', 1, 1);
  const p = sim.players[0];
  const bridgeMedkit = sim.loot.find((l) => l.id === 'loot-open-medkit-bridge');
  assert.ok(bridgeMedkit, 'Bridge open Medkit should exist');

  // Position player looking directly at the Bridge Medkit
  p.x = bridgeMedkit.x;
  p.z = bridgeMedkit.z + 1.4;
  p.y = PLAYER_EYE_HEIGHT;
  p.yaw = 0; // Facing -Z
  p.pitch = Math.atan2(bridgeMedkit.y - p.y, 1.4);

  const pickupEvents = stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.ok(pickupEvents.some((e) => e.type === 'pickup_medkit'), 'Should emit pickup_medkit event');
  assert.equal(p.medkits, 1);
  assert.equal(buildHudSnapshot(sim).medkits, 1);

  // Activate Medkit [T] to enable 10s Trauma Shield
  p.stamina = 40;
  const shieldEvents = stepSimulation(sim, neutralInput({ useMedkitPressed: true }), 0.016);
  assert.ok(shieldEvents.some((e) => e.type === 'use_medkit'), 'Should emit use_medkit event');
  assert.equal(p.medkits, 0);
  assert.equal(p.stamina, 100);
  assert.ok(p.medkitShieldTimer > 9.5, 'Trauma Shield should activate for 10s');
  assert.ok(buildHudSnapshot(sim).medkitShieldSeconds >= 9);

  // Simulate Giant Key-Face windup landing a hit while Trauma Shield is active
  const chaser = sim.chasers[0];
  chaser.state = 'windup';
  chaser.stateTimer = 0.01;
  chaser.x = p.x;
  chaser.z = p.z - 1.5;

  const hitEvents = stepSimulation(sim, neutralInput(), 0.03);
  assert.ok(hitEvents.some((e) => e.type === 'player_hurt' && e.amount === 55), 'Shielded hit deals 55 non-lethal damage');
  assert.equal(p.alive, true, 'Trauma Shield prevents 1-shot death');
  assert.equal(p.hp, 45);
  assert.equal(p.medkitShieldTimer, 0, 'Trauma Shield is consumed on hit');
  assert.equal(chaser.state, 'stunned', 'Chaser is staggered by Trauma Shield');

  // Clear hitstop stun pause before picking up second Medkit
  sim.hitstopTimer = 0;

  // Collect another Medkit while injured (<55 HP) -> auto-applies emergency heal +60 HP
  const medbayMedkit = sim.loot.find((l) => l.id === 'loot-open-medkit-medbay');
  assert.ok(medbayMedkit);
  p.x = medbayMedkit.x;
  p.z = medbayMedkit.z + 1.3;
  p.yaw = 0;
  p.pitch = Math.atan2(medbayMedkit.y - p.y, 1.3);
  const autoHealEvents = stepSimulation(sim, neutralInput({ interactPressed: true }), 0.016);
  assert.ok(autoHealEvents.some((e) => e.type === 'use_medkit'));
  assert.equal(p.hp, 100);
  assert.ok(p.medkitShieldTimer > 9.5);
});

test('Dual VR hands can independently pick up and carry two props simultaneously, pick up loot by hand, and throw using hand velocity', () => {
  const sim = createInitialSimulation('playing', 1, 1);
  const p = sim.players[0];
  p.x = 0;
  p.y = PLAYER_EYE_HEIGHT;
  p.z = 0;
  p.yaw = 0;
  p.pitch = 0;

  assert.ok(sim.movableProps.length >= 2, 'Expected at least 2 movable props in ship');
  const propA = sim.movableProps[0];
  const propB = sim.movableProps[1];
  propA.x = -0.8;
  propA.y = 0;
  propA.z = -1.6;
  propB.x = 0.8;
  propB.y = 0;
  propB.z = -1.6;

  // Left hand picks propA while positioned directly toward propA
  const grabLeft = stepSimulation(
    sim,
    neutralInput({
      leftGrabPressed: true,
      leftHandPos: { x: -0.45, y: 1.25, z: -0.6 },
      leftHandDir: { x: -0.32, y: -0.7, z: -0.85 },
    }),
    0.016,
  );
  assert.ok(grabLeft.some((e) => e.type === 'prop_grab'));
  assert.equal(p.leftGrabbedPropId, propA.id);
  assert.equal(p.grabbedPropId, null);

  // Right hand simultaneously picks propB without dropping propA
  const grabRight = stepSimulation(
    sim,
    neutralInput({
      grabPressed: true,
      leftHandPos: { x: -0.45, y: 1.25, z: -0.6 },
      rightHandPos: { x: 0.45, y: 1.25, z: -0.6 },
      rightHandDir: { x: 0.32, y: -0.7, z: -0.85 },
    }),
    0.016,
  );
  assert.ok(grabRight.some((e) => e.type === 'prop_grab'));
  assert.equal(p.leftGrabbedPropId, propA.id, 'Left hand still holds propA');
  assert.equal(p.grabbedPropId, propB.id, 'Right hand holds propB at the same time');

  const hudBoth = buildHudSnapshot(sim);
  assert.equal(hudBoth.leftGrabbedPropLabel, propA.label);
  assert.equal(hudBoth.grabbedPropLabel, propB.label);

  // Carried props track their respective Left / Right 3D hand positions (+palmOffset along handDir)
  stepSimulation(
    sim,
    neutralInput({
      leftHandPos: { x: -0.65, y: 1.55, z: -0.9 },
      leftHandDir: { x: 0, y: 0, z: -1 },
      rightHandPos: { x: 0.7, y: 1.6, z: -0.95 },
      rightHandDir: { x: 0, y: 0, z: -1 },
    }),
    0.016,
  );
  const expectedPalmA = propA.radius * 0.72 + 0.16;
  const expectedPalmB = propB.radius * 0.72 + 0.16;
  assert.ok(
    Math.hypot(propA.x - -0.65, propA.z - (-0.9 - expectedPalmA)) < 0.08,
    'propA follows Left Hand 3D pose',
  );
  assert.ok(
    Math.hypot(propB.x - 0.7, propB.z - (-0.95 - expectedPalmB)) < 0.08,
    'propB follows Right Hand 3D pose',
  );

  // Releasing Left Hand grip with rapid VR swing velocity throws propA forward
  const throwLeft = stepSimulation(
    sim,
    neutralInput({
      leftGrabReleased: true,
      leftHandPos: { x: -0.65, y: 1.55, z: -0.9 },
      leftHandDir: { x: 0, y: 0.15, z: -1 },
      leftHandVel: { x: 0, y: 0.8, z: -2.4 },
    }),
    0.016,
  );
  assert.ok(throwLeft.some((e) => e.type === 'prop_throw'), 'Fast VR release throws propA');
  assert.equal(p.leftGrabbedPropId, null);
  assert.ok(propA.vz < -5, 'Thrown prop receives negative Z velocity from forward VR swing');
  assert.equal(p.grabbedPropId, propB.id, 'Right hand keeps holding propB');

  // Free Left Hand can also pick up loose loot directly by reaching toward it
  const medkit = sim.loot.find((l) => !l.collected && !l.drawerId && l.type === 'medkit')!;
  assert.ok(medkit);
  p.medkits = 0;
  const pickLoot = stepSimulation(
    sim,
    neutralInput({
      leftGrabPressed: true,
      leftHandPos: { x: medkit.x - 0.15, y: medkit.y + 0.1, z: medkit.z + 0.35 },
      leftHandDir: { x: 0.35, y: -0.2, z: -0.9 },
    }),
    0.016,
  );
  assert.ok(pickLoot.some((e) => e.type === 'pickup_medkit'));
  assert.equal(p.medkits, 1);
});

test('Key-Face AI steers around solid obstacles with wall-follow and projects last-seen corners', () => {
  const sim = createInitialSimulation('playing');
  const chaser = sim.chasers[0];
  const p = sim.players[0];

  // Clear open spot in Command Bridge with an intervening static wall box collider
  sim.boxes.push({
    id: 'test-obstacle',
    minX: 4.5,
    maxX: 5.5,
    minZ: -2.0,
    maxZ: 2.0,
    height: 3.2,
    kind: 'wall',
  });
  p.x = -12.0;
  p.z = 0;
  chaser.x = 8.0;
  chaser.z = 0;
  chaser.state = 'patrol';
  chaser.investigateTimer = 4.5;
  chaser.lastSeenX = 1.5;
  chaser.lastSeenZ = 0;
  chaser.stuckTimer = 0;
  chaser.wallFollowTimer = 0;

  const startDist = Math.hypot(chaser.x - 1.5, chaser.z - 0);
  for (let i = 0; i < 65; i++) {
    stepSimulation(sim, neutralInput(), 0.05);
  }
  const endDist = Math.hypot(chaser.x - 1.5, chaser.z - 0);
  assert.ok(
    endDist < startDist - 1.0,
    `Expected Key-Face wall-follow steering to navigate past obstacle (${startDist.toFixed(2)} -> ${endDist.toFixed(2)})`,
  );

  // Corner carry: breaking sight while player moves extends lastSeen ahead along player velocity
  p.x = -6.0;
  p.z = 0;
  chaser.x = -3.9; // within 2.3m sight initially
  chaser.z = 0;
  chaser.state = 'chase';
  stepSimulation(sim, neutralInput({ strafe: -1 }), 0.05); // track velocity
  p.x = -12.0; // out of sight
  stepSimulation(sim, neutralInput({ strafe: -1 }), 0.05);
  assert.equal(chaser.state, 'patrol');
  assert.ok((chaser.investigateTimer ?? 0) >= 4.5, 'Lost-sight carry should set extended search window');
});
