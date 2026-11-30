// Creature spawning, AI states, telegraphed attacks, snare trap triggers, and combat damage.

import { CREATURE_TYPES, PLAYER_CFG, STRUCTURES, WORLD_HEIGHT, WORLD_WIDTH } from './config.js';
import { getDayInfo } from './weather.js';
import { dist, resolveCircleCollisions, spawnPickup } from './world.js';

export function spawnCreature(state, kind, x, y) {
  const cfg = CREATURE_TYPES[kind];
  if (!cfg) return null;
  const c = {
    id: state.world.nextId++,
    kind,
    name: cfg.name,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: cfg.radius,
    hp: cfg.maxHp,
    maxHp: cfg.maxHp,
    facing: Math.random() * Math.PI * 2,
    aiState: 'prowl', // prowl | telegraph | lunge | recover
    stateTimer: 0,
    rootTimer: 0,
    slowTimer: 0,
    hitFlash: 0,
    lungeDx: 1,
    lungeDy: 0,
    didStrike: false,
    wanderAngle: Math.random() * Math.PI * 2,
    wanderTimer: 1 + Math.random() * 2,
  };
  state.creatures.push(c);
  return c;
}

function getFirelightPush(state, x, y) {
  let pushX = 0;
  let pushY = 0;
  let inBrazier = false;
  for (const s of state.world.structures) {
    if ((s.kind === 'hearth' || s.kind === 'brazier') && s.fuel > 0) {
      const def = STRUCTURES[s.kind];
      const fuelScale = 0.45 + 0.55 * (s.fuel / s.maxFuel);
      const effRad = def.lightRadius * fuelScale;
      const d = dist(x, y, s.x, s.y);
      if (s.kind === 'brazier' && d < effRad * 0.85) inBrazier = true;
      if (d < effRad * 0.62 && d > 1) {
        const w = 1 - d / (effRad * 0.62);
        pushX += ((x - s.x) / d) * w;
        pushY += ((y - s.y) / d) * w;
      }
    }
  }
  if (state.player.torchLit && state.player.torchFuel > 0) {
    const d = dist(x, y, state.player.x, state.player.y);
    if (d < 115 && d > 1) {
      pushX += ((x - state.player.x) / d) * 0.55;
      pushY += ((y - state.player.y) / d) * 0.55;
    }
  }
  return { pushX, pushY, inBrazier };
}

export function hitCreature(state, creature, dmg, knockX, knockY, audio = null) {
  creature.hp -= dmg;
  creature.hitFlash = 0.16;
  creature.vx += knockX * 220;
  creature.vy += knockY * 220;

  for (let i = 0; i < 8; i += 1) {
    const ang = Math.atan2(knockY, knockX) + (Math.random() - 0.5) * 1.4;
    const spd = 85 + Math.random() * 110;
    state.particles.push({
      x: creature.x,
      y: creature.y - 10,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 20,
      size: 3 + Math.random() * 3,
      color: creature.kind === 'strider' ? '#7ef0ff' : '#ff7b61',
      life: 0.34,
      maxLife: 0.34,
      gravity: 110,
    });
  }
  state.popups.push({
    x: creature.x,
    y: creature.y - 32,
    text: `-${dmg}`,
    color: '#ffdf80',
    life: 0.75,
    maxLife: 0.75,
  });
  if (audio) audio.playHit();

  if (creature.hp <= 0) {
    const cfg = CREATURE_TYPES[creature.kind];
    state.stats.slain += 1;
    state.stats.score += creature.kind === 'strider' ? 140 : creature.kind === 'stalker' ? 85 : 60;
    for (const drop of cfg.drops) {
      for (let k = 0; k < drop.count; k += 1) {
        spawnPickup(state, drop.id, creature.x, creature.y, 1, Math.random() * Math.PI * 2);
      }
    }
    return true;
  }
  return false;
}

function damagePlayer(state, dmg, sourceX, sourceY, causeLabel, audio = null) {
  const p = state.player;
  if (p.invulnTimer > 0 || state.mode !== 'PLAY') return;
  p.health = Math.max(0, p.health - dmg);
  p.invulnTimer = 0.65;
  p.hitFlash = 0.22;
  const d = Math.max(1, dist(p.x, p.y, sourceX, sourceY));
  p.vx += ((p.x - sourceX) / d) * 230;
  p.vy += ((p.y - sourceY) / d) * 230;
  state.shake = Math.max(state.shake, 7);
  state.popups.push({
    x: p.x,
    y: p.y - 38,
    text: `-${dmg} HP`,
    color: '#ff6659',
    life: 0.9,
    maxLife: 0.9,
  });
  if (audio) audio.playHurt();
  if (p.health <= 0) {
    state.mode = 'GAME_OVER';
    state.deathCause = causeLabel;
  }
}

export function stepCreatures(state, dt, audio = null) {
  const dayInfo = getDayInfo(state.worldTime);
  const p = state.player;

  // Periodic world population management
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    state.spawnTimer = dayInfo.isNight || dayInfo.isDusk ? 7.5 : 12.0;
    const boarCount = state.creatures.filter((c) => c.kind === 'boar').length;
    const nightCount = state.creatures.filter((c) => c.kind !== 'boar').length;
    const maxBoars = 4;
    const maxNight = dayInfo.isNight ? Math.min(6, 2 + dayInfo.dayNumber) : dayInfo.isDusk ? 2 : 0;

    if (boarCount < maxBoars) {
      const ang = Math.random() * Math.PI * 2;
      const r = 370 + Math.random() * 240;
      const sx = Math.max(100, Math.min(WORLD_WIDTH - 100, p.x + Math.cos(ang) * r));
      const sy = Math.max(100, Math.min(WORLD_HEIGHT - 100, p.y + Math.sin(ang) * r));
      spawnCreature(state, 'boar', sx, sy);
    }
    if (nightCount < maxNight) {
      const ang = Math.random() * Math.PI * 2;
      const r = 390 + Math.random() * 140;
      const sx = Math.max(90, Math.min(WORLD_WIDTH - 90, p.x + Math.cos(ang) * r));
      const sy = Math.max(90, Math.min(WORLD_HEIGHT - 90, p.y + Math.sin(ang) * r));
      const kind = dayInfo.dayNumber >= 2 && Math.random() < 0.38 ? 'strider' : 'stalker';
      spawnCreature(state, kind, sx, sy);
    }
  }

  for (let i = state.creatures.length - 1; i >= 0; i -= 1) {
    const c = state.creatures[i];
    const cfg = CREATURE_TYPES[c.kind];
    if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt);
    if (c.rootTimer > 0) c.rootTimer = Math.max(0, c.rootTimer - dt);
    if (c.slowTimer > 0) c.slowTimer = Math.max(0, c.slowTimer - dt);

    // Snare trap contact
    for (let sIdx = state.world.structures.length - 1; sIdx >= 0; sIdx -= 1) {
      const s = state.world.structures[sIdx];
      if (s.kind !== 'snare' || s.triggeredTimer > 0) continue;
      if (dist(c.x, c.y, s.x, s.y) < c.radius + s.radius) {
        s.triggeredTimer = 2.0;
        s.charges -= 1;
        c.rootTimer = 3.2;
        c.aiState = 'recover';
        c.stateTimer = 0.5;
        state.popups.push({
          x: s.x,
          y: s.y - 36,
          text: 'SNARED!',
          color: '#ffbe66',
          life: 1.0,
          maxLife: 1.0,
        });
        const killed = hitCreature(state, c, 34, 0, -0.4, audio);
        if (s.charges <= 0) state.world.structures.splice(sIdx, 1);
        if (killed) {
          state.creatures.splice(i, 1);
          continue;
        }
      }
    }
    if (c.hp <= 0) continue;

    // Cooldown snare reset timers
    const dPlayer = dist(c.x, c.y, p.x, p.y);
    const lightInfo = c.kind === 'stalker' ? getFirelightPush(state, c.x, c.y) : { pushX: 0, pushY: 0, inBrazier: false };
    if (lightInfo.inBrazier) c.slowTimer = 0.4;
    const speedScale = (c.rootTimer > 0 ? 0.08 : c.slowTimer > 0 ? 0.62 : 1) * (dayInfo.isDawn && c.kind !== 'boar' ? 0.7 : 1);

    if (c.aiState === 'prowl') {
      if (dPlayer < cfg.sightRange) {
        const angToPlayer = Math.atan2(p.y - c.y, p.x - c.x);
        c.facing = angToPlayer;
        const attackRange = c.kind === 'boar' ? 175 : c.kind === 'stalker' ? 145 : 95;
        const lightFear = c.kind === 'stalker' && (lightInfo.pushX !== 0 || lightInfo.pushY !== 0) && dPlayer > 95;

        if (lightFear) {
          // Circle outside bright camp firelight
          const tanX = -Math.sin(angToPlayer) * 0.8 + lightInfo.pushX * 1.1;
          const tanY = Math.cos(angToPlayer) * 0.8 + lightInfo.pushY * 1.1;
          const len = Math.max(0.01, Math.hypot(tanX, tanY));
          c.vx += ((tanX / len) * cfg.speed * speedScale - c.vx) * Math.min(1, dt * 6);
          c.vy += ((tanY / len) * cfg.speed * speedScale - c.vy) * Math.min(1, dt * 6);
        } else if (dPlayer <= attackRange && c.rootTimer <= 0) {
          c.aiState = 'telegraph';
          c.stateTimer = cfg.telegraphTime;
          c.lungeDx = Math.cos(angToPlayer);
          c.lungeDy = Math.sin(angToPlayer);
          c.didStrike = false;
          c.vx *= 0.25;
          c.vy *= 0.25;
        } else {
          c.vx += (Math.cos(angToPlayer) * cfg.speed * speedScale - c.vx) * Math.min(1, dt * 6);
          c.vy += (Math.sin(angToPlayer) * cfg.speed * speedScale - c.vy) * Math.min(1, dt * 6);
        }
      } else {
        c.wanderTimer -= dt;
        if (c.wanderTimer <= 0) {
          c.wanderTimer = 1.5 + Math.random() * 2.2;
          c.wanderAngle += (Math.random() - 0.5) * 1.9;
        }
        c.facing = c.wanderAngle;
        c.vx += (Math.cos(c.wanderAngle) * cfg.speed * 0.45 * speedScale - c.vx) * Math.min(1, dt * 4);
        c.vy += (Math.sin(c.wanderAngle) * cfg.speed * 0.45 * speedScale - c.vy) * Math.min(1, dt * 4);
      }
    } else if (c.aiState === 'telegraph') {
      c.vx *= Math.pow(0.02, dt);
      c.vy *= Math.pow(0.02, dt);
      c.stateTimer -= dt;
      if (c.stateTimer <= 0) {
        c.aiState = 'lunge';
        c.stateTimer = c.kind === 'boar' ? cfg.chargeTime : cfg.lungeTime;
        const spd = c.kind === 'boar' ? cfg.chargeSpeed : cfg.lungeSpeed;
        c.vx = c.lungeDx * spd * speedScale;
        c.vy = c.lungeDy * spd * speedScale;
        if (audio && dPlayer < 360) audio.playSnort();
      }
    } else if (c.aiState === 'lunge') {
      c.stateTimer -= dt;
      if (!c.didStrike && dPlayer < c.radius + PLAYER_CFG.radius + 10) {
        c.didStrike = true;
        damagePlayer(state, cfg.damage, c.x, c.y, `Felled by a ${cfg.name}`, audio);
      }
      // Striders and Boars can slam solid Palisades
      if (!c.didStrike && (c.kind === 'strider' || c.kind === 'boar')) {
        for (let sIdx = state.world.structures.length - 1; sIdx >= 0; sIdx -= 1) {
          const s = state.world.structures[sIdx];
          if (!s.solid) continue;
          if (dist(c.x, c.y, s.x, s.y) < c.radius + s.radius + 10) {
            c.didStrike = true;
            const wd = cfg.wallDamage || 16;
            s.hp -= wd;
            state.popups.push({ x: s.x, y: s.y - 28, text: `-${wd}`, color: '#ff8a75', life: 0.65, maxLife: 0.65 });
            if (s.hp <= 0) state.world.structures.splice(sIdx, 1);
            break;
          }
        }
      }
      if (c.stateTimer <= 0) {
        c.aiState = 'recover';
        c.stateTimer = cfg.recoverTime;
      }
    } else if (c.aiState === 'recover') {
      c.vx *= Math.pow(0.04, dt);
      c.vy *= Math.pow(0.04, dt);
      c.stateTimer -= dt;
      if (c.stateTimer <= 0) {
        c.aiState = 'prowl';
      }
    }

    c.x += c.vx * dt;
    c.y += c.vy * dt;
    resolveCircleCollisions(state, c, c.radius);
  }
}
