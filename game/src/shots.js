// Deterministic scenario director for ?shot=twilight-camp|day-gather|night-storm|title renders.

import { CAMP_X, CAMP_Y, DAY_DURATION } from './config.js';
import { addItem, enterBuildMode } from './crafting.js';
import { spawnCreature } from './creatures.js';
import { createGameState, performPrimaryAction, spawnPopup } from './simulation.js';
import { stepWeather } from './weather.js';
import { dist, harvestNode, placeStructure, spawnPickup } from './world.js';

function advanceIdleFrames(state, frames, dt = 1 / 60) {
  for (let i = 0; i < frames; i += 1) {
    stepWeather(state, dt, null);
    for (const pt of state.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
    }
  }
}

function clearNodesNear(state, x, y, radius) {
  state.world.nodes = state.world.nodes.filter((n) => n.immortal || dist(n.x, n.y, x, y) > radius);
}

export function stageShot(name, seed = 1, input = { mouseX: 640, mouseY: 360 }) {
  if (name === 'title') {
    const state = createGameState(seed, 'TITLE');
    state.camera.x = CAMP_X + 20;
    state.camera.y = CAMP_Y - 46;
    advanceIdleFrames(state, 20);
    return state;
  }

  const state = createGameState(seed, 'PLAY');
  state.inventory.forEach((s) => {
    s.id = null;
    s.count = 0;
  });

  if (name === 'day-gather') {
    state.worldTime = DAY_DURATION * 0.24; // Bright Morning
    state.weather = { kind: 'CLEAR', targetKind: 'CLEAR', intensity: 0, timer: 5 };

    clearNodesNear(state, CAMP_X - 24, CAMP_Y + 12, 42);
    clearNodesNear(state, CAMP_X - 110, CAMP_Y - 36, 48);
    const hearth = placeStructure(state, 'hearth', CAMP_X - 24, CAMP_Y + 12, true, null);
    if (hearth) hearth.fuel = 96;
    placeStructure(state, 'shelter', CAMP_X - 110, CAMP_Y - 36, true, null);
    state.popups.length = 0;

    addItem(state, 'timber', 6);
    addItem(state, 'flint', 3);
    addItem(state, 'reeds', 4);
    addItem(state, 'berries', 4);
    addItem(state, 'torch', 1);

    state.player.unlockedTools.stoneAxe = true;
    state.player.equippedTool = 'stoneAxe';
    state.player.health = 96;
    state.player.hunger = 84;
    state.player.warmth = 95;

    const tree = state.world.nodes.find((n) => n.kind === 'pine' && n.x > CAMP_X) || state.world.nodes[1];
    state.player.x = tree.x - 46;
    state.player.y = tree.y + 18;
    state.player.facing = Math.atan2(tree.y - state.player.y, tree.x - state.player.x);
    tree.hp = 10;
    performPrimaryAction(state, tree.x, tree.y, null);
    spawnPickup(state, 'timber', tree.x - 16, tree.y + 22, 1, 2.3);
    spawnPickup(state, 'flint', CAMP_X + 44, CAMP_Y + 42, 1, 0.7);

    enterBuildMode(state, 'palisade');
    state.camera.x = CAMP_X + 46;
    state.camera.y = CAMP_Y - 10;
    input.mouseX = 640 + (CAMP_X + 68 - state.camera.x);
    input.mouseY = 360 + (CAMP_Y - 54 - state.camera.y);

    clearNodesNear(state, CAMP_X + 245, CAMP_Y + 95, 52);
    const boar = spawnCreature(state, 'boar', CAMP_X + 245, CAMP_Y + 95);
    if (boar) {
      boar.facing = Math.PI * 0.88;
      boar.aiState = 'telegraph';
      boar.lungeDx = -0.92;
      boar.lungeDy = -0.38;
      boar.stateTimer = 0.42;
    }
    state.stats = { gathered: 9, built: 2, crafted: 1, slain: 0, score: 120 };
    return state;
  }

  if (name === 'night-storm') {
    state.worldTime = DAY_DURATION * 1.84; // Rainy Night 2
    state.weather = { kind: 'RAIN', targetKind: 'RAIN', intensity: 1.0, timer: 25 };

    clearNodesNear(state, CAMP_X - 135, CAMP_Y - 48, 48);
    clearNodesNear(state, CAMP_X + 102, CAMP_Y + 38, 42);
    const hearth = placeStructure(state, 'hearth', CAMP_X - 45, CAMP_Y + 10, true, null);
    if (hearth) hearth.fuel = 88;
    placeStructure(state, 'brazier', CAMP_X + 52, CAMP_Y - 68, true, null);
    placeStructure(state, 'palisade', CAMP_X + 95, CAMP_Y - 92, true, null);
    const wall2 = placeStructure(state, 'palisade', CAMP_X + 120, CAMP_Y - 46, true, null);
    if (wall2) wall2.hp = 108;
    placeStructure(state, 'shelter', CAMP_X - 135, CAMP_Y - 48, true, null);
    const snare = placeStructure(state, 'snare', CAMP_X + 102, CAMP_Y + 38, true, null);
    state.popups.length = 0;

    addItem(state, 'timber', 4);
    addItem(state, 'flint', 3);
    addItem(state, 'reeds', 2);
    addItem(state, 'berries', 3);
    addItem(state, 'meat', 2);
    addItem(state, 'feast', 1);
    addItem(state, 'salve', 1);
    addItem(state, 'torch', 1);

    state.player.unlockedTools.stoneAxe = true;
    state.player.unlockedTools.flintSpear = true;
    state.player.equippedTool = 'flintSpear';
    state.player.torchLit = true;
    state.player.torchFuel = 48;
    state.player.health = 66;
    state.player.hunger = 58;
    state.player.warmth = 64;
    state.player.x = CAMP_X + 34;
    state.player.y = CAMP_Y + 26;

    const stalker = spawnCreature(state, 'stalker', snare.x, snare.y);
    if (stalker) {
      stalker.rootTimer = 2.6;
      stalker.hp = 64;
      stalker.facing = Math.PI;
    }
    const strider = spawnCreature(state, 'strider', CAMP_X + 218, CAMP_Y - 38);
    if (strider) {
      strider.facing = Math.PI;
      strider.aiState = 'telegraph';
      strider.lungeDx = -0.95;
      strider.lungeDy = 0.25;
    }

    state.camera.x = CAMP_X + 36;
    state.camera.y = CAMP_Y - 8;
    advanceIdleFrames(state, 28, 1 / 60);
    performPrimaryAction(state, stalker.x, stalker.y, null);
    spawnPopup(state, snare.x, snare.y - 60, 'SNARED!', '#ffbe66');
    advanceIdleFrames(state, 2, 1 / 60);
    state.slashArcs.push({
      x: state.player.x,
      y: state.player.y,
      angle: state.player.facing,
      range: 92,
      arc: 1.05,
      toolId: 'flintSpear',
      life: 0.14,
      maxLife: 0.18,
    });

    state.player.health = 66;
    state.player.hunger = 58;
    state.player.warmth = 64;
    state.stats = { gathered: 22, built: 6, crafted: 4, slain: 3, score: 420 };
    return state;
  }

  // Cover ('twilight-camp'): rich dusk-to-night highland camp defense
  state.worldTime = DAY_DURATION * 0.77;
  state.weather = { kind: 'MIST', targetKind: 'MIST', intensity: 0.35, timer: 12 };

  clearNodesNear(state, CAMP_X - 125, CAMP_Y - 46, 48);
  clearNodesNear(state, CAMP_X + 150, CAMP_Y + 18, 42);
  const hearth = placeStructure(state, 'hearth', CAMP_X - 38, CAMP_Y + 6, true, null);
  if (hearth) hearth.fuel = 92;
  placeStructure(state, 'shelter', CAMP_X - 125, CAMP_Y - 46, true, null);
  placeStructure(state, 'palisade', CAMP_X + 68, CAMP_Y - 88, true, null);
  placeStructure(state, 'palisade', CAMP_X + 102, CAMP_Y - 46, true, null);
  placeStructure(state, 'palisade', CAMP_X + 104, CAMP_Y + 52, true, null);
  placeStructure(state, 'brazier', CAMP_X + 58, CAMP_Y + 74, true, null);
  placeStructure(state, 'snare', CAMP_X + 150, CAMP_Y + 18, true, null);
  state.popups.length = 0;

  const pine = state.world.nodes.find((n) => n.kind === 'pine' && n.x > CAMP_X);
  if (pine) {
    pine.hp = 12;
    harvestNode(state, pine, { damage: 25, gatherPower: 2, id: 'stoneAxe' }, null);
  }
  spawnPickup(state, 'timber', CAMP_X + 32, CAMP_Y + 46, 1, 0.5);
  spawnPickup(state, 'flint', CAMP_X - 10, CAMP_Y + 66, 1, 1.4);

  addItem(state, 'timber', 7);
  addItem(state, 'flint', 4);
  addItem(state, 'reeds', 5);
  addItem(state, 'berries', 4);
  addItem(state, 'meat', 2);
  addItem(state, 'feast', 2);
  addItem(state, 'salve', 1);
  addItem(state, 'torch', 1);

  state.player.unlockedTools.stoneAxe = true;
  state.player.unlockedTools.flintSpear = true;
  state.player.equippedTool = 'flintSpear';
  state.player.torchLit = true;
  state.player.torchFuel = 56;
  state.player.x = CAMP_X + 26;
  state.player.y = CAMP_Y + 14;
  state.player.facing = 0.08;

  const stalker = spawnCreature(state, 'stalker', CAMP_X + 195, CAMP_Y + 26);
  if (stalker) {
    stalker.facing = Math.PI;
    stalker.aiState = 'telegraph';
    stalker.lungeDx = -0.96;
    stalker.lungeDy = -0.18;
    stalker.stateTimer = 0.35;
  }
  const strider = spawnCreature(state, 'strider', CAMP_X + 275, CAMP_Y - 82);
  if (strider) {
    strider.facing = Math.PI;
  }

  state.camera.x = CAMP_X + 48;
  state.camera.y = CAMP_Y - 4;
  advanceIdleFrames(state, 24, 1 / 60);
  state.popups.length = 0;
  state.player.health = 84;
  state.player.hunger = 72;
  state.player.warmth = 88;
  state.stats = { gathered: 16, built: 7, crafted: 3, slain: 2, score: 310 };
  return state;
}
