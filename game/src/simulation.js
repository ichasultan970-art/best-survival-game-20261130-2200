// Main game state container, player movement, dodge, tool swings, hearth interaction, and survival vitals.

import {
  CAMP_X,
  CAMP_Y,
  DAY_DURATION,
  PLAYER_CFG,
  START_TIME_OF_DAY,
  STRUCTURES,
  TOOLS,
} from './config.js';
import { craftRecipe, createInventory, getItemCount, removeItem, useInventorySlot } from './crafting.js';
import { hitCreature, spawnCreature, stepCreatures } from './creatures.js';
import { createRng } from './random.js';
import { stepWeather } from './weather.js';
import {
  canPlaceStructure,
  collectPickups,
  dist,
  findNearestStructure,
  generateWorld,
  harvestNode,
  placeStructure,
  resolveCircleCollisions,
} from './world.js';

function createPlayer() {
  return {
    x: CAMP_X,
    y: CAMP_Y + 26,
    vx: 0,
    vy: 0,
    facing: -Math.PI * 0.25,
    radius: PLAYER_CFG.radius,
    health: PLAYER_CFG.maxHealth,
    hunger: 94,
    warmth: 92,
    stamina: PLAYER_CFG.maxStamina,
    equippedTool: 'hatchet',
    unlockedTools: { hatchet: true, stoneAxe: false, flintSpear: false },
    torchLit: false,
    torchFuel: 0,
    swingTimer: 0,
    swingCooldown: 0,
    swingAngle: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashDx: 1,
    dashDy: 0,
    invulnTimer: 0,
    hitFlash: 0,
    walkPhase: 0,
    sheltered: false,
  };
}

export function createGameState(seed = 1, mode = 'TITLE') {
  const state = {
    seed,
    mode, // 'TITLE' | 'PLAY' | 'GAME_OVER'
    rng: createRng(seed),
    worldTime: DAY_DURATION * START_TIME_OF_DAY,
    elapsedPlay: 0,
    world: generateWorld(seed),
    player: createPlayer(),
    inventory: createInventory(),
    selectedSlot: 0,
    buildKind: null,
    creatures: [],
    particles: [],
    slashArcs: [],
    popups: [],
    weatherParticles: [],
    weather: { kind: 'CLEAR', targetKind: 'CLEAR', intensity: 0, timer: 0 },
    camera: { x: CAMP_X, y: CAMP_Y },
    spawnTimer: 6,
    hitstop: 0,
    shake: 0,
    deathCause: '',
    stats: { gathered: 0, built: 0, crafted: 0, slain: 0, score: 0 },
  };

  if (mode === 'TITLE') {
    setupTitleDiorama(state);
  }
  return state;
}

function setupTitleDiorama(state) {
  state.worldTime = DAY_DURATION * 0.61; // Golden late-afternoon highland light
  const h = placeStructure(state, 'hearth', CAMP_X, CAMP_Y, true, null);
  if (h) h.fuel = 94;
  placeStructure(state, 'shelter', CAMP_X - 78, CAMP_Y - 34, true, null);
  placeStructure(state, 'palisade', CAMP_X + 74, CAMP_Y - 58, true, null);
  placeStructure(state, 'palisade', CAMP_X + 94, CAMP_Y - 12, true, null);
  placeStructure(state, 'brazier', CAMP_X + 68, CAMP_Y + 68, true, null);
  state.player.x = CAMP_X - 24;
  state.player.y = CAMP_Y + 46;
  state.player.facing = -0.35;
  state.player.equippedTool = 'flintSpear';
  state.player.unlockedTools.flintSpear = true;
  // Clear nodes overlapping pre-built title structures or roaming boar
  state.world.nodes = state.world.nodes.filter(
    (n) => dist(n.x, n.y, CAMP_X - 78, CAMP_Y - 34) > 46 && dist(n.x, n.y, CAMP_X + 240, CAMP_Y + 88) > 48,
  );
  spawnCreature(state, 'boar', CAMP_X + 240, CAMP_Y + 88);
  state.particles.length = 0;
  state.popups.length = 0;
  state.stats = { gathered: 0, built: 0, crafted: 0, slain: 0, score: 0 };
}

export function startNewGame(state) {
  const next = createGameState(state.seed, 'PLAY');
  Object.assign(state, next);
}

export function spawnParticle(state, p) {
  state.particles.push(p);
}

export function spawnPopup(state, x, y, text, color = '#ffffff') {
  state.popups.push({ x, y, text, color, life: 1.0, maxLife: 1.0 });
}

export function performPrimaryAction(state, worldX, worldY, audio = null) {
  if (state.mode !== 'PLAY') return false;
  const p = state.player;
  p.facing = Math.atan2(worldY - p.y, worldX - p.x);

  if (state.buildKind) {
    const check = canPlaceStructure(state, state.buildKind, worldX, worldY, false);
    if (!check.ok) {
      spawnPopup(state, worldX, worldY - 24, check.reason.toUpperCase(), '#ff9685');
      return false;
    }
    const built = placeStructure(state, state.buildKind, worldX, worldY, false, audio);
    if (!built) {
      spawnPopup(state, p.x, p.y - 36, 'NEED RESOURCES', '#ff9685');
      return false;
    }
    // Keep placing wall segments rapidly if player has timber; otherwise clear build mode
    if (state.buildKind !== 'palisade' || getItemCount(state, 'timber') < STRUCTURES.palisade.cost.timber) {
      state.buildKind = null;
    }
    return true;
  }

  if (p.swingCooldown > 0) return false;
  const tool = TOOLS[p.equippedTool] || TOOLS.hatchet;
  p.swingTimer = 0.18;
  p.swingCooldown = tool.cooldown;
  p.swingAngle = p.facing;

  state.slashArcs.push({
    x: p.x,
    y: p.y,
    angle: p.facing,
    range: tool.range,
    arc: tool.arc,
    toolId: tool.id,
    life: 0.18,
    maxLife: 0.18,
  });

  if (audio) audio.playSwing();

  let hitAny = false;
  // Hit creatures in swing arc
  for (let i = state.creatures.length - 1; i >= 0; i -= 1) {
    const c = state.creatures[i];
    const dx = c.x - p.x;
    const dy = c.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d <= tool.range + c.radius) {
      const ang = Math.atan2(dy, dx);
      let diff = Math.abs(ang - p.facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff <= tool.arc * 0.68 || d < p.radius + c.radius + 14) {
        const nx = dx / Math.max(1, d);
        const ny = dy / Math.max(1, d);
        const killed = hitCreature(state, c, tool.damage, nx, ny, audio);
        if (killed) state.creatures.splice(i, 1);
        hitAny = true;
      }
    }
  }

  // Hit harvestable world nodes in swing arc
  for (const n of state.world.nodes) {
    if (n.depleted || n.immortal) continue;
    const dx = n.x - p.x;
    const dy = n.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d <= tool.range + n.radius) {
      const ang = Math.atan2(dy, dx);
      let diff = Math.abs(ang - p.facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff <= tool.arc * 0.72 || d < p.radius + n.radius + 12) {
        harvestNode(state, n, tool, audio);
        hitAny = true;
      }
    }
  }

  if (hitAny) {
    state.hitstop = 0.032;
    state.shake = Math.max(state.shake, 3.6);
  }
  return true;
}

export function performInteract(state, audio = null) {
  if (state.mode !== 'PLAY') return false;
  const p = state.player;
  const hearth = findNearestStructure(state, p.x, p.y, 'hearth', 135);
  if (hearth) {
    if (hearth.fuel > 0 && getItemCount(state, 'meat') >= 1 && getItemCount(state, 'berries') >= 1) {
      return craftRecipe(state, 'roast', audio);
    }
    if (getItemCount(state, 'timber') >= 1 && hearth.fuel < 92) {
      removeItem(state, 'timber', 1);
      hearth.fuel = Math.min(hearth.maxFuel, hearth.fuel + 38);
      spawnPopup(state, hearth.x, hearth.y - 36, 'STOKED HEARTH +38%', '#ffb85c');
      if (audio) audio.playRoast();
      return true;
    }
  }

  // Repair nearby damaged structure
  for (const s of state.world.structures) {
    if (s.hp < s.maxHp && dist(p.x, p.y, s.x, s.y) < 115 && getItemCount(state, 'timber') >= 1) {
      removeItem(state, 'timber', 1);
      s.hp = Math.min(s.maxHp, s.hp + 55);
      spawnPopup(state, s.x, s.y - 30, 'REPAIRED +55', '#a8f0b0');
      if (audio) audio.playBuild();
      return true;
    }
  }

  // Otherwise gather nearest node directly in front or range
  let nearestNode = null;
  let nearestDist = 92;
  for (const n of state.world.nodes) {
    if (n.depleted || n.immortal) continue;
    const d = dist(p.x, p.y, n.x, n.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearestNode = n;
    }
  }
  if (nearestNode) {
    return performPrimaryAction(state, nearestNode.x, nearestNode.y, audio);
  }
  return false;
}

export function toggleTorch(state, audio = null) {
  const p = state.player;
  if (p.torchFuel > 0) {
    p.torchLit = !p.torchLit;
    spawnPopup(state, p.x, p.y - 36, p.torchLit ? 'TORCH LIT' : 'TORCH SHEATHED', '#ffb85c');
    if (audio) audio.playRoast();
    return true;
  }
  if (getItemCount(state, 'torch') > 0) {
    removeItem(state, 'torch', 1);
    p.torchFuel = 65;
    p.torchLit = true;
    spawnPopup(state, p.x, p.y - 36, 'TORCH LIT', '#ffb85c');
    if (audio) audio.playRoast();
    return true;
  }
  return false;
}

export function cycleEquippedTool(state) {
  const order = ['hatchet', 'stoneAxe', 'flintSpear'].filter((id) => state.player.unlockedTools[id]);
  if (order.length <= 1) return;
  const idx = order.indexOf(state.player.equippedTool);
  state.player.equippedTool = order[(idx + 1) % order.length];
  spawnPopup(state, state.player.x, state.player.y - 36, TOOLS[state.player.equippedTool].name.toUpperCase(), '#d6ecff');
}

function updateParticlesAndEffects(state, dt) {
  // Emit subtle fire embers from lit hearths, braziers, and torch
  for (const s of state.world.structures) {
    if (s.triggeredTimer > 0) s.triggeredTimer = Math.max(0, s.triggeredTimer - dt);
    if ((s.kind === 'hearth' || s.kind === 'brazier') && s.fuel > 0) {
      if (Math.random() < (s.kind === 'hearth' ? 0.35 : 0.2)) {
        state.particles.push({
          x: s.x + (Math.random() - 0.5) * 14,
          y: s.y - 6,
          vx: (Math.random() - 0.5) * 18,
          vy: -32 - Math.random() * 28,
          size: 2 + Math.random() * 2.2,
          color: Math.random() < 0.5 ? '#ffbe55' : '#ff6f3c',
          life: 0.55 + Math.random() * 0.3,
          maxLife: 0.85,
          gravity: -15,
        });
      }
    }
  }
  if (state.player.torchLit && state.player.torchFuel > 0 && Math.random() < 0.22) {
    state.particles.push({
      x: state.player.x + Math.cos(state.player.facing - 0.45) * 14,
      y: state.player.y - 10 + Math.sin(state.player.facing - 0.45) * 14,
      vx: (Math.random() - 0.5) * 15,
      vy: -28 - Math.random() * 18,
      size: 2,
      color: '#ffae42',
      life: 0.4,
      maxLife: 0.4,
      gravity: 0,
    });
  }

  for (const n of state.world.nodes) {
    if (n.shake > 0) n.shake = Math.max(0, n.shake - dt);
  }

  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const pt = state.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.gravity) pt.vy += pt.gravity * dt;
  }

  for (let i = state.slashArcs.length - 1; i >= 0; i -= 1) {
    state.slashArcs[i].life -= dt;
    if (state.slashArcs[i].life <= 0) state.slashArcs.splice(i, 1);
  }

  for (let i = state.popups.length - 1; i >= 0; i -= 1) {
    const pop = state.popups[i];
    pop.life -= dt;
    pop.y -= 24 * dt;
    if (pop.life <= 0) state.popups.splice(i, 1);
  }
}

export function stepSimulation(state, input, dt, audio = null, viewW = 1280, viewH = 720) {
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 24);
  if (state.hitstop > 0) {
    state.hitstop = Math.max(0, state.hitstop - dt);
    updateParticlesAndEffects(state, dt * 0.35);
    return;
  }

  if (state.mode === 'TITLE') {
    stepWeather(state, dt * 0.25, null);
    for (const c of state.creatures) {
      c.wanderTimer -= dt;
      if (c.wanderTimer <= 0) {
        c.wanderTimer = 2.2;
        c.wanderAngle += 0.9;
      }
      c.facing = c.wanderAngle;
      c.x += Math.cos(c.wanderAngle) * 24 * dt;
      c.y += Math.sin(c.wanderAngle) * 24 * dt;
      resolveCircleCollisions(state, c, c.radius);
    }
    updateParticlesAndEffects(state, dt);
    state.camera.x += (CAMP_X + 20 - state.camera.x) * Math.min(1, dt * 4);
    state.camera.y += (CAMP_Y - 46 - state.camera.y) * Math.min(1, dt * 4);
    return;
  }

  if (state.mode !== 'PLAY') {
    updateParticlesAndEffects(state, dt);
    return;
  }

  state.elapsedPlay += dt;
  const p = state.player;
  if (p.swingTimer > 0) p.swingTimer = Math.max(0, p.swingTimer - dt);
  if (p.swingCooldown > 0) p.swingCooldown = Math.max(0, p.swingCooldown - dt);
  if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);

  // Movement & dodge dash
  let moveX = (input.keys.d ? 1 : 0) - (input.keys.a ? 1 : 0);
  let moveY = (input.keys.s ? 1 : 0) - (input.keys.w ? 1 : 0);
  const mag = Math.hypot(moveX, moveY);
  if (mag > 0) {
    moveX /= mag;
    moveY /= mag;
  }

  if (input.dashPressed && p.dashCooldown <= 0 && p.stamina >= PLAYER_CFG.dashStamina) {
    p.stamina -= PLAYER_CFG.dashStamina;
    p.dashTimer = PLAYER_CFG.dashDuration;
    p.dashCooldown = PLAYER_CFG.dashCooldown;
    p.invulnTimer = Math.max(p.invulnTimer, PLAYER_CFG.dashDuration + 0.08);
    if (mag > 0) {
      p.dashDx = moveX;
      p.dashDy = moveY;
    } else {
      p.dashDx = Math.cos(p.facing);
      p.dashDy = Math.sin(p.facing);
    }
    for (let k = 0; k < 6; k += 1) {
      spawnParticle(state, {
        x: p.x + (Math.random() - 0.5) * 14,
        y: p.y + 8,
        vx: -p.dashDx * (40 + Math.random() * 40),
        vy: -p.dashDy * (40 + Math.random() * 40) - 10,
        size: 3.5 + Math.random() * 2,
        color: 'rgba(218, 206, 184, 0.72)',
        life: 0.28,
        maxLife: 0.28,
        gravity: 0,
      });
    }
    if (audio) audio.playDash();
  }
  input.dashPressed = false;

  if (p.dashTimer > 0) {
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.vx = p.dashDx * PLAYER_CFG.dashSpeed;
    p.vy = p.dashDy * PLAYER_CFG.dashSpeed;
  } else {
    const sprinting = input.keys.shift && mag > 0 && p.stamina > 2;
    const targetSpeed = PLAYER_CFG.speed * (sprinting ? PLAYER_CFG.sprintMult : 1);
    p.vx += (moveX * targetSpeed - p.vx) * Math.min(1, dt * 14);
    p.vy += (moveY * targetSpeed - p.vy) * Math.min(1, dt * 14);
    if (sprinting) {
      p.stamina = Math.max(0, p.stamina - PLAYER_CFG.sprintStamina * dt);
    } else {
      p.stamina = Math.min(PLAYER_CFG.maxStamina, p.stamina + PLAYER_CFG.staminaRegen * dt);
    }
  }

  p.x += p.vx * dt;
  p.y += p.vy * dt;
  resolveCircleCollisions(state, p, p.radius);

  const speedNow = Math.hypot(p.vx, p.vy);
  if (speedNow > 18) p.walkPhase += dt * (speedNow * 0.06);

  // Aim toward mouse and support hold-to-swing
  const worldMouseX = state.camera.x + (input.mouseX - viewW / 2);
  const worldMouseY = state.camera.y + (input.mouseY - viewH / 2);
  p.facing = Math.atan2(worldMouseY - p.y, worldMouseX - p.x);

  if (input.mouseDown && !state.buildKind && !input.hoverId && p.swingCooldown <= 0) {
    performPrimaryAction(state, worldMouseX, worldMouseY, audio);
  }

  // Camera look-ahead bias so incoming threats read early
  const lookAheadX = Math.max(-95, Math.min(95, (input.mouseX - viewW / 2) * 0.22));
  const lookAheadY = Math.max(-70, Math.min(70, (input.mouseY - viewH / 2) * 0.22));
  state.camera.x += (p.x + lookAheadX - state.camera.x) * Math.min(1, dt * 7);
  state.camera.y += (p.y + lookAheadY - state.camera.y) * Math.min(1, dt * 7);

  // World & survival systems
  stepWeather(state, dt, audio);
  collectPickups(state, dt, audio);
  stepCreatures(state, dt, audio);
  updateParticlesAndEffects(state, dt);

  // Hunger & Warmth survival loop
  const hungerBurn = PLAYER_CFG.hungerDecay * (speedNow > 235 ? 1.35 : 1.0);
  p.hunger = Math.max(0, p.hunger - hungerBurn * dt);

  if (p.sheltered && p.hunger > 45 && p.health < PLAYER_CFG.maxHealth) {
    p.health = Math.min(PLAYER_CFG.maxHealth, p.health + 2.2 * dt);
  } else if (p.hunger > 70 && p.warmth > 50 && p.health < PLAYER_CFG.maxHealth) {
    p.health = Math.min(PLAYER_CFG.maxHealth, p.health + 1.4 * dt);
  }
  if (p.hunger <= 0) {
    p.health = Math.max(0, p.health - 2.8 * dt);
    if (p.health <= 0) {
      state.mode = 'GAME_OVER';
      state.deathCause = 'Starved in the highland wilds';
    }
  }
  if (p.warmth <= 0 && state.mode === 'PLAY') {
    p.health = Math.max(0, p.health - 3.2 * dt);
    if (p.health <= 0) {
      state.mode = 'GAME_OVER';
      state.deathCause = 'Frozen by the highland night';
    }
  }

  // Handle slot quick-use if queued
  if (input.slotPressed !== -1) {
    useInventorySlot(state, input.slotPressed, audio);
    input.slotPressed = -1;
  }
}
