// Procedural highland world generation, resource harvesting, pickups, building placement, and collisions.

import {
  CAMP_X,
  CAMP_Y,
  STRUCTURES,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './config.js';
import { addItem, canAfford, spendCost } from './crafting.js';
import { createRng, fbm2D } from './random.js';

export function distSq(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function pointInPond(ponds, x, y, pad = 0) {
  for (let i = 0; i < ponds.length; i += 1) {
    const p = ponds[i];
    const dx = x - p.x;
    const dy = y - p.y;
    const cos = Math.cos(-p.angle);
    const sin = Math.sin(-p.angle);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    const rx = p.rx + pad;
    const ry = p.ry + pad;
    if ((lx * lx) / (rx * rx) + (ly * ly) / (ry * ry) <= 1) {
      return true;
    }
  }
  return false;
}

export function generateWorld(seed = 1) {
  const rng = createRng(seed);
  const ponds = [
    { x: CAMP_X - 270, y: CAMP_Y + 195, rx: 112, ry: 72, angle: -0.25 },
    { x: CAMP_X + 490, y: CAMP_Y - 350, rx: 135, ry: 88, angle: 0.35 },
    { x: CAMP_X - 520, y: CAMP_Y - 460, rx: 120, ry: 78, angle: 0.15 },
    { x: CAMP_X + 430, y: CAMP_Y + 520, rx: 150, ry: 95, angle: -0.4 },
    { x: CAMP_X - 790, y: CAMP_Y + 460, rx: 125, ry: 82, angle: 0.22 },
  ];

  const nodes = [];
  let nextId = 1;

  const tryAddNode = (kind, x, y, extra = {}) => {
    if (x < 75 || x > WORLD_WIDTH - 75 || y < 75 || y > WORLD_HEIGHT - 75) return false;
    if (dist(x, y, CAMP_X, CAMP_Y) < 88) return false;
    if (pointInPond(ponds, x, y, 22)) return false;

    const specs = {
      pine: { radius: 22, maxHp: 45, solid: true, drop: 'timber', yieldCount: 3, toolBonus: 'axe' },
      birch: { radius: 18, maxHp: 38, solid: true, drop: 'timber', yieldCount: 2, bonusDrop: 'reeds', toolBonus: 'axe' },
      flint: { radius: 20, maxHp: 46, solid: true, drop: 'flint', yieldCount: 3, toolBonus: 'axe' },
      slate: { radius: 24, maxHp: 60, solid: true, drop: 'flint', yieldCount: 2, toolBonus: 'axe' },
      berryBush: { radius: 17, maxHp: 24, solid: true, drop: 'berries', yieldCount: 3 },
      reedCluster: { radius: 15, maxHp: 18, solid: false, drop: 'reeds', yieldCount: 3 },
      standingStone: { radius: 26, maxHp: 9999, solid: true, drop: null, yieldCount: 0, immortal: true },
    }[kind];

    for (let i = 0; i < nodes.length; i += 1) {
      const other = nodes[i];
      const minGap = specs.radius + other.radius + 18;
      if (distSq(x, y, other.x, other.y) < minGap * minGap) return false;
    }

    nodes.push({
      id: nextId++,
      kind,
      x,
      y,
      radius: specs.radius,
      hp: specs.maxHp,
      maxHp: specs.maxHp,
      solid: specs.solid,
      drop: specs.drop,
      yieldCount: specs.yieldCount,
      bonusDrop: specs.bonusDrop ?? null,
      immortal: Boolean(specs.immortal),
      depleted: false,
      regrowDays: 0,
      shake: 0,
      scale: rng.range(0.92, 1.12),
      variant: rng.int(0, 3),
      ...extra,
    });
    return true;
  };

  // Ancient highland standing stone landmark just northwest of camp center
  tryAddNode('standingStone', CAMP_X - 108, CAMP_Y - 94);

  // Guaranteed starter ring of nearby resources so gathering starts within seconds
  const starterRing = [
    ['pine', CAMP_X + 148, CAMP_Y - 115],
    ['pine', CAMP_X + 215, CAMP_Y - 40],
    ['birch', CAMP_X - 165, CAMP_Y + 60],
    ['flint', CAMP_X + 135, CAMP_Y + 110],
    ['flint', CAMP_X - 55, CAMP_Y - 195],
    ['berryBush', CAMP_X - 145, CAMP_Y - 35],
    ['berryBush', CAMP_X + 95, CAMP_Y - 195],
    ['reedCluster', CAMP_X - 180, CAMP_Y + 130],
    ['reedCluster', CAMP_X - 135, CAMP_Y + 180],
    ['reedCluster', CAMP_X - 310, CAMP_Y + 115],
  ];
  for (const [kind, x, y] of starterRing) {
    tryAddNode(kind, x, y);
  }

  // Shore reeds around every pond
  for (const p of ponds) {
    for (let a = 0; a < 10; a += 1) {
      const theta = (a / 10) * Math.PI * 2 + rng.range(-0.18, 0.18);
      const lx = Math.cos(theta) * (p.rx + 28);
      const ly = Math.sin(theta) * (p.ry + 28);
      const cos = Math.cos(p.angle);
      const sin = Math.sin(p.angle);
      const rx = p.x + lx * cos - ly * sin;
      const ry = p.y + lx * sin + ly * cos;
      tryAddNode('reedCluster', rx, ry);
    }
  }

  // Biome scatter across the valley
  for (let i = 0; i < 420; i += 1) {
    const x = rng.range(90, WORLD_WIDTH - 90);
    const y = rng.range(90, WORLD_HEIGHT - 90);
    if (dist(x, y, CAMP_X, CAMP_Y) < 165) continue;
    const moisture = fbm2D(x * 0.0022, y * 0.0022, seed + 19, 3);
    const elevation = fbm2D(x * 0.0026, y * 0.0026, seed + 73, 3);

    let kind = 'pine';
    if (elevation > 0.62) {
      kind = rng.next() < 0.64 ? 'flint' : 'slate';
    } else if (moisture > 0.58) {
      kind = rng.next() < 0.45 ? 'berryBush' : rng.next() < 0.65 ? 'birch' : 'reedCluster';
    } else if (rng.next() < 0.22) {
      kind = 'berryBush';
    } else if (rng.next() < 0.16) {
      kind = 'birch';
    } else if (rng.next() < 0.14) {
      kind = 'flint';
    }
    tryAddNode(kind, x, y);
  }

  // Ambient ground stones & grass tufts for painterly depth
  const pebbles = [];
  for (let i = 0; i < 240; i += 1) {
    const x = rng.range(40, WORLD_WIDTH - 40);
    const y = rng.range(40, WORLD_HEIGHT - 40);
    if (pointInPond(ponds, x, y, 8)) continue;
    pebbles.push({
      x,
      y,
      size: rng.range(3, 8),
      kind: rng.next() < 0.68 ? 'tuft' : 'pebble',
      tint: rng.range(0, 1),
    });
  }

  return {
    ponds,
    nodes,
    pebbles,
    structures: [],
    pickups: [],
    nextId,
  };
}

export function spawnPickup(state, itemId, x, y, count = 1, angle = null) {
  const a = angle ?? Math.random() * Math.PI * 2;
  const speed = 65 + Math.random() * 55;
  state.world.pickups.push({
    id: state.world.nextId++,
    itemId,
    count,
    x,
    y,
    vx: Math.cos(a) * speed,
    vy: Math.sin(a) * speed,
    z: 10,
    vz: 105,
    age: 0,
  });
}

export function harvestNode(state, node, tool, audio) {
  if (node.depleted || node.immortal) return false;
  const isWood = node.kind === 'pine' || node.kind === 'birch';
  const power = (tool.gatherPower || 1) * (isWood && tool.id === 'stoneAxe' ? 1.45 : 1);
  const dmg = Math.round(tool.damage * power);
  node.hp = Math.max(0, node.hp - dmg);
  node.shake = 0.22;

  const isStone = node.kind === 'flint' || node.kind === 'slate';
  const color = isWood ? '#d9a45c' : isStone ? '#a6b7c2' : node.kind === 'berryBush' ? '#e34c67' : '#e6c55c';
  for (let i = 0; i < 6; i += 1) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 45 + Math.random() * 90;
    state.particles.push({
      x: node.x + (Math.random() - 0.5) * 14,
      y: node.y - 10 + (Math.random() - 0.5) * 12,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 35,
      size: 2.5 + Math.random() * 3,
      color,
      life: 0.35 + Math.random() * 0.25,
      maxLife: 0.6,
      gravity: 170,
    });
  }

  if (audio) {
    if (isWood) audio.playChop();
    else if (isStone) audio.playClink();
    else audio.playRustle();
  }

  if (node.hp <= 0) {
    node.depleted = true;
    node.solid = false;
    node.regrowDays = 2;
    state.stats.gathered += node.yieldCount;
    for (let i = 0; i < node.yieldCount; i += 1) {
      const ang = ((i / node.yieldCount) * Math.PI * 2) + 0.4;
      spawnPickup(state, node.drop, node.x, node.y, 1, ang);
    }
    if (node.bonusDrop) {
      spawnPickup(state, node.bonusDrop, node.x, node.y, 1, 1.9);
    }
    state.popups.push({
      x: node.x,
      y: node.y - 34,
      text: `+${node.yieldCount} ${node.drop.toUpperCase()}`,
      color: '#ffe599',
      life: 1.05,
      maxLife: 1.05,
    });
    return true;
  }
  return false;
}

export function collectPickups(state, dt, audio) {
  const p = state.player;
  const list = state.world.pickups;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const drop = list[i];
    drop.age += dt;
    drop.x += drop.vx * dt;
    drop.y += drop.vy * dt;
    drop.vx *= Math.pow(0.05, dt);
    drop.vy *= Math.pow(0.05, dt);

    if (drop.z > 0 || drop.vz !== 0) {
      drop.z += drop.vz * dt;
      drop.vz -= 420 * dt;
      if (drop.z <= 0) {
        drop.z = 0;
        drop.vz = Math.abs(drop.vz) > 45 ? -drop.vz * 0.32 : 0;
      }
    }

    if (drop.age < 0.22) continue;
    const d = dist(p.x, p.y, drop.x, drop.y);
    if (d < 84) {
      const pull = (84 - d) * 6.5 + 150;
      const nx = (p.x - drop.x) / Math.max(1, d);
      const ny = (p.y - drop.y) / Math.max(1, d);
      drop.x += nx * pull * dt;
      drop.y += ny * pull * dt;
    }
    if (d < 26) {
      const added = addItem(state, drop.itemId, drop.count);
      if (added > 0) {
        if (audio) audio.playPickup();
        list.splice(i, 1);
      }
    }
  }
}

export function canPlaceStructure(state, kind, x, y, ignoreRange = false) {
  const def = STRUCTURES[kind];
  if (!def) return { ok: false, reason: 'Unknown blueprint' };
  if (x < 60 || x > WORLD_WIDTH - 60 || y < 60 || y > WORLD_HEIGHT - 60) {
    return { ok: false, reason: 'Beyond valley bounds' };
  }
  if (!ignoreRange && dist(state.player.x, state.player.y, x, y) > 195) {
    return { ok: false, reason: 'Move closer to build' };
  }
  if (pointInPond(state.world.ponds, x, y, def.radius + 6)) {
    return { ok: false, reason: 'Cannot build in water' };
  }
  if (def.solid && dist(state.player.x, state.player.y, x, y) < state.player.radius + def.radius - 2) {
    return { ok: false, reason: 'Clear your footing' };
  }
  for (const n of state.world.nodes) {
    if (n.solid && dist(x, y, n.x, n.y) < def.radius + n.radius + 4) {
      return { ok: false, reason: 'Blocked by terrain' };
    }
  }
  for (const s of state.world.structures) {
    if (dist(x, y, s.x, s.y) < def.radius + s.radius + 4) {
      return { ok: false, reason: 'Too close to structure' };
    }
  }
  return { ok: true, reason: '' };
}

export function placeStructure(state, kind, x, y, free = false, audio = null) {
  const def = STRUCTURES[kind];
  if (!def) return null;
  if (!free) {
    const check = canPlaceStructure(state, kind, x, y, false);
    if (!check.ok) return null;
    if (!canAfford(state, def.cost)) return null;
    spendCost(state, def.cost);
  }

  const structure = {
    id: state.world.nextId++,
    kind,
    x,
    y,
    radius: def.radius,
    hp: def.maxHp,
    maxHp: def.maxHp,
    solid: def.solid,
    fuel: kind === 'hearth' ? 100 : kind === 'brazier' ? 100 : 0,
    maxFuel: 100,
    charges: kind === 'snare' ? 2 : 0,
    triggeredTimer: 0,
    age: 0,
  };
  state.world.structures.push(structure);
  state.stats.built += 1;

  for (let i = 0; i < 12; i += 1) {
    const ang = (i / 12) * Math.PI * 2;
    const spd = 40 + Math.random() * 65;
    state.particles.push({
      x: x + Math.cos(ang) * 10,
      y: y + Math.sin(ang) * 10,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 22,
      size: 3 + Math.random() * 2.5,
      color: kind === 'hearth' || kind === 'brazier' ? '#ffaf4a' : '#d5be95',
      life: 0.45,
      maxLife: 0.45,
      gravity: 95,
    });
  }
  state.popups.push({
    x,
    y: y - 34,
    text: `BUILT ${def.short.toUpperCase()}`,
    color: '#a8f0b0',
    life: 1.1,
    maxLife: 1.1,
  });
  if (audio) audio.playBuild();
  return structure;
}

export function findNearestStructure(state, x, y, kind = null, maxDist = Infinity) {
  let best = null;
  let bestDist = maxDist;
  for (const s of state.world.structures) {
    if (kind && s.kind !== kind) continue;
    const d = dist(x, y, s.x, s.y);
    if (d <= bestDist) {
      best = s;
      bestDist = d;
    }
  }
  return best;
}

export function resolveCircleCollisions(state, entity, radius) {
  entity.x = Math.max(radius + 24, Math.min(WORLD_WIDTH - radius - 24, entity.x));
  entity.y = Math.max(radius + 24, Math.min(WORLD_HEIGHT - radius - 24, entity.y));

  // Push out of ponds smoothly
  for (const p of state.world.ponds) {
    const dx = entity.x - p.x;
    const dy = entity.y - p.y;
    const cos = Math.cos(-p.angle);
    const sin = Math.sin(-p.angle);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    const rx = p.rx + radius;
    const ry = p.ry + radius;
    const norm = (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry);
    if (norm < 1 && norm > 0.0001) {
      const scale = 1 / Math.sqrt(norm);
      const nlx = lx * scale;
      const nly = ly * scale;
      const wcos = Math.cos(p.angle);
      const wsin = Math.sin(p.angle);
      entity.x = p.x + nlx * wcos - nly * wsin;
      entity.y = p.y + nlx * wsin + nly * wcos;
    }
  }

  const pushCircle = (cx, cy, cr) => {
    const dx = entity.x - cx;
    const dy = entity.y - cy;
    const minDist = radius + cr;
    const d2 = dx * dx + dy * dy;
    if (d2 < minDist * minDist && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      const push = minDist - d;
      entity.x += (dx / d) * push;
      entity.y += (dy / d) * push;
    }
  };

  for (const n of state.world.nodes) {
    if (n.solid) pushCircle(n.x, n.y, n.radius * 0.78);
  }
  for (const s of state.world.structures) {
    if (s.solid) pushCircle(s.x, s.y, s.radius * 0.85);
  }
}

export function regrowDawnResources(state) {
  for (const n of state.world.nodes) {
    if (!n.depleted) continue;
    n.regrowDays -= 1;
    if (n.regrowDays <= 0) {
      n.depleted = false;
      n.hp = n.maxHp;
      n.solid = n.kind !== 'reedCluster';
    }
  }
}
