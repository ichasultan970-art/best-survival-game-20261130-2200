// Inventory satchel management, crafting recipes, consumables, and blueprint placement selection.

import { ITEMS, PLAYER_CFG, RECIPES, STRUCTURES, TOOLS } from './config.js';
import { findNearestStructure } from './world.js';

export function createInventory() {
  const slots = Array.from({ length: 8 }, () => ({ id: null, count: 0 }));
  slots[0] = { id: 'timber', count: 2 };
  slots[1] = { id: 'flint', count: 1 };
  slots[2] = { id: 'berries', count: 2 };
  slots[3] = { id: 'torch', count: 1 };
  return slots;
}

export function getItemCount(state, itemId) {
  let total = 0;
  for (const slot of state.inventory) {
    if (slot.id === itemId) total += slot.count;
  }
  return total;
}

export function addItem(state, itemId, count = 1) {
  const def = ITEMS[itemId];
  if (!def || count <= 0) return 0;
  let remaining = count;
  for (const slot of state.inventory) {
    if (slot.id === itemId && slot.count < def.stackMax) {
      const add = Math.min(remaining, def.stackMax - slot.count);
      slot.count += add;
      remaining -= add;
      if (remaining === 0) return count;
    }
  }
  for (const slot of state.inventory) {
    if (slot.id === null) {
      const add = Math.min(remaining, def.stackMax);
      slot.id = itemId;
      slot.count = add;
      remaining -= add;
      if (remaining === 0) return count;
    }
  }
  return count - remaining;
}

export function removeItem(state, itemId, count = 1) {
  let remaining = count;
  for (let i = state.inventory.length - 1; i >= 0; i -= 1) {
    const slot = state.inventory[i];
    if (slot.id === itemId) {
      const take = Math.min(remaining, slot.count);
      slot.count -= take;
      remaining -= take;
      if (slot.count <= 0) {
        slot.id = null;
        slot.count = 0;
      }
      if (remaining === 0) return true;
    }
  }
  return remaining === 0;
}

export function canAfford(state, cost) {
  for (const [itemId, amt] of Object.entries(cost)) {
    if (getItemCount(state, itemId) < amt) return false;
  }
  return true;
}

export function spendCost(state, cost) {
  if (!canAfford(state, cost)) return false;
  for (const [itemId, amt] of Object.entries(cost)) {
    removeItem(state, itemId, amt);
  }
  return true;
}

export function hasLitHearthNear(state, range = 145) {
  const h = findNearestStructure(state, state.player.x, state.player.y, 'hearth', range);
  return Boolean(h && h.fuel > 0);
}

export function canCraftRecipe(state, recipeId) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { ok: false, reason: 'Unknown recipe' };
  if (recipe.tool && state.player.unlockedTools[recipe.tool]) {
    return { ok: false, reason: 'Already crafted' };
  }
  if (recipe.needsHearth && !hasLitHearthNear(state, 155)) {
    return { ok: false, reason: 'Needs lit Hearthfire nearby' };
  }
  if (!canAfford(state, recipe.cost)) {
    return { ok: false, reason: 'Missing ingredients' };
  }
  return { ok: true, reason: '' };
}

export function craftRecipe(state, recipeId, audio = null) {
  const check = canCraftRecipe(state, recipeId);
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!check.ok || !recipe) {
    state.popups.push({
      x: state.player.x,
      y: state.player.y - 36,
      text: check.reason.toUpperCase(),
      color: '#ff9685',
      life: 0.9,
      maxLife: 0.9,
    });
    return false;
  }
  spendCost(state, recipe.cost);
  if (recipe.tool) {
    state.player.unlockedTools[recipe.tool] = true;
    state.player.equippedTool = recipe.tool;
    state.popups.push({
      x: state.player.x,
      y: state.player.y - 38,
      text: `FORGED ${TOOLS[recipe.tool].name.toUpperCase()}!`,
      color: '#ffd670',
      life: 1.2,
      maxLife: 1.2,
    });
  } else if (recipe.out) {
    addItem(state, recipe.out.id, recipe.out.count);
    state.popups.push({
      x: state.player.x,
      y: state.player.y - 38,
      text: recipe.id === 'roast' ? 'ROASTED FEAST!' : `+${recipe.out.count} ${recipe.short.toUpperCase()}`,
      color: '#ffe599',
      life: 1.1,
      maxLife: 1.1,
    });
  }
  state.stats.crafted += 1;
  if (audio) {
    if (recipe.id === 'roast') audio.playRoast();
    else audio.playBuild();
  }
  return true;
}

export function useInventorySlot(state, slotIndex, audio = null) {
  state.selectedSlot = slotIndex;
  const slot = state.inventory[slotIndex];
  if (!slot || !slot.id || slot.count <= 0) return false;
  const def = ITEMS[slot.id];
  const p = state.player;

  if (def.kind === 'food' || def.kind === 'heal') {
    removeItem(state, def.id, 1);
    p.hunger = Math.max(0, Math.min(PLAYER_CFG.maxHunger, p.hunger + (def.hungerGain || 0)));
    p.health = Math.max(1, Math.min(PLAYER_CFG.maxHealth, p.health + (def.healthGain || 0)));
    p.warmth = Math.max(0, Math.min(PLAYER_CFG.maxWarmth, p.warmth + (def.warmthGain || 0)));
    const label = def.kind === 'heal'
      ? `+${def.healthGain} HP`
      : `+${def.hungerGain} HUNGER`;
    state.popups.push({
      x: p.x,
      y: p.y - 36,
      text: label,
      color: def.kind === 'heal' ? '#82f59f' : '#ffd875',
      life: 1.0,
      maxLife: 1.0,
    });
    if (audio) audio.playEat();
    return true;
  }

  if (def.id === 'torch') {
    if (p.torchFuel > 0) {
      p.torchLit = !p.torchLit;
    } else {
      removeItem(state, 'torch', 1);
      p.torchFuel = 65;
      p.torchLit = true;
    }
    state.popups.push({
      x: p.x,
      y: p.y - 36,
      text: p.torchLit ? 'TORCH LIT' : 'TORCH SHEATHED',
      color: '#ffb85c',
      life: 0.9,
      maxLife: 0.9,
    });
    if (audio) audio.playRoast();
    return true;
  }

  if (def.id === 'timber') {
    const hearth = findNearestStructure(state, p.x, p.y, 'hearth', 120);
    if (hearth) {
      removeItem(state, 'timber', 1);
      hearth.fuel = Math.min(hearth.maxFuel, hearth.fuel + 36);
      state.popups.push({
        x: hearth.x,
        y: hearth.y - 34,
        text: 'STOKED +36% FUEL',
        color: '#ffb85c',
        life: 1.0,
        maxLife: 1.0,
      });
      if (audio) audio.playRoast();
      return true;
    }
    enterBuildMode(state, 'palisade');
    return true;
  }

  if (def.id === 'flint') {
    enterBuildMode(state, 'hearth');
    return true;
  }

  if (def.id === 'reeds') {
    enterBuildMode(state, 'snare');
    return true;
  }
  return false;
}

export function enterBuildMode(state, structureKind) {
  if (!STRUCTURES[structureKind]) return;
  if (state.buildKind === structureKind) {
    state.buildKind = null;
  } else {
    state.buildKind = structureKind;
  }
}

export function cancelBuildMode(state) {
  state.buildKind = null;
}
