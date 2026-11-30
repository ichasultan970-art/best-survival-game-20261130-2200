// Day/night clock, weather transitions, warmth calculation, and atmospheric weather particles.

import { CAMP_X, CAMP_Y, DAY_DURATION, PHASE_BANDS, PLAYER_CFG, STRUCTURES } from './config.js';
import { dist, regrowDawnResources } from './world.js';

export function getDayInfo(worldTime) {
  const dayNumber = Math.floor(worldTime / DAY_DURATION) + 1;
  const timeOfDay = ((worldTime % DAY_DURATION) + DAY_DURATION) % DAY_DURATION / DAY_DURATION;

  let phaseName = 'MORNING';
  for (const band of PHASE_BANDS) {
    if (timeOfDay >= band.start && timeOfDay < band.end) {
      phaseName = band.name;
      break;
    }
  }

  // Smooth darkness curve: 0 in full day, up to 0.84 at deep night
  let darkness = 0;
  if (timeOfDay < 0.12) {
    // Dawn fades from 0.68 -> 0.08
    darkness = 0.68 * (1 - timeOfDay / 0.12) + 0.05;
  } else if (timeOfDay < 0.62) {
    darkness = 0;
  } else if (timeOfDay < 0.78) {
    // Dusk deepens 0 -> 0.62
    darkness = ((timeOfDay - 0.62) / 0.16) * 0.62;
  } else if (timeOfDay < 0.94) {
    // Deep night
    const t = (timeOfDay - 0.78) / 0.16;
    darkness = 0.62 + Math.sin(Math.min(1, t) * Math.PI * 0.5) * 0.22;
  } else {
    // Pre-dawn easing toward 0.68
    const t = (timeOfDay - 0.94) / 0.06;
    darkness = 0.84 - t * 0.16;
  }

  const sunAngle = (timeOfDay - 0.1) * Math.PI * 2;
  const isNight = phaseName === 'NIGHT';
  const isDusk = phaseName === 'DUSK';
  const isDawn = phaseName === 'DAWN';

  return {
    dayNumber,
    timeOfDay,
    phaseName,
    darkness,
    sunAngle,
    isNight,
    isDusk,
    isDawn,
  };
}

export function stepWeather(state, dt, audio = null) {
  const prevInfo = getDayInfo(state.worldTime);
  state.worldTime += dt;
  const info = getDayInfo(state.worldTime);

  // Dawn and Dusk transitions
  if (prevInfo.dayNumber !== info.dayNumber) {
    regrowDawnResources(state);
    state.popups.push({
      x: state.player.x,
      y: state.player.y - 46,
      text: `DAWN OF DAY ${info.dayNumber}`,
      color: '#ffe38a',
      life: 1.6,
      maxLife: 1.6,
    });
    if (audio) audio.playChime(true);
    // Cycle weather deterministically per day
    state.weather.targetKind = info.dayNumber % 2 === 0 ? 'RAIN' : 'CLEAR';
  } else if (prevInfo.phaseName !== 'DUSK' && info.phaseName === 'DUSK') {
    state.popups.push({
      x: state.player.x,
      y: state.player.y - 46,
      text: 'DUSK FALLS — KINDLE THE HEARTH',
      color: '#ffaa66',
      life: 1.6,
      maxLife: 1.6,
    });
    if (audio) audio.playChime(false);
    if (info.dayNumber >= 1 && state.weather.kind === 'CLEAR') {
      state.weather.targetKind = 'MIST';
    }
  } else if (prevInfo.phaseName !== 'NIGHT' && info.phaseName === 'NIGHT') {
    if (info.dayNumber >= 2) state.weather.targetKind = 'RAIN';
  }

  // Smooth weather intensity interpolation
  state.weather.timer += dt;
  const targetInt = state.weather.targetKind === 'CLEAR' ? 0 : state.weather.targetKind === 'MIST' ? 0.55 : 1.0;
  state.weather.intensity += (targetInt - state.weather.intensity) * Math.min(1, dt * 0.6);
  if (state.weather.intensity < 0.15) state.weather.kind = 'CLEAR';
  else if (state.weather.intensity < 0.72) state.weather.kind = state.weather.targetKind === 'RAIN' ? 'RAIN' : 'MIST';
  else state.weather.kind = 'RAIN';

  // Hearth / Brazier fuel burn and player warmth calculation
  const p = state.player;
  let warmthGain = 0;
  let sheltered = false;

  for (const s of state.world.structures) {
    s.age += dt;
    if (s.kind === 'hearth' || s.kind === 'brazier') {
      if (s.fuel > 0) {
        const burnRate = s.kind === 'hearth' ? 1.15 : 1.35;
        s.fuel = Math.max(0, s.fuel - burnRate * dt);
        const def = STRUCTURES[s.kind];
        const d = dist(p.x, p.y, s.x, s.y);
        if (d < def.lightRadius * 0.78) {
          const factor = 1 - d / (def.lightRadius * 0.78);
          warmthGain += def.warmthBonus * (0.4 + 0.6 * factor);
        }
      }
    } else if (s.kind === 'shelter') {
      if (dist(p.x, p.y, s.x, s.y) < STRUCTURES.shelter.shelterRadius) {
        sheltered = true;
        warmthGain += 6;
      }
    }
  }

  if (p.torchLit && p.torchFuel > 0) {
    p.torchFuel = Math.max(0, p.torchFuel - dt);
    warmthGain += 4.5;
    if (p.torchFuel <= 0) p.torchLit = false;
  }

  p.sheltered = sheltered;

  // Soft warm cooking steam wisps from lit Hearthfires
  for (const s of state.world.structures) {
    if (s.kind === 'hearth' && s.fuel > 0 && Math.random() < 0.16) {
      state.particles.push({
        x: s.x + (Math.random() - 0.5) * 8,
        y: s.y - 22,
        vx: (Math.random() - 0.5) * 10,
        vy: -22 - Math.random() * 14,
        size: 3.8 + Math.random() * 2.5,
        color: 'rgba(232, 224, 212, 0.34)',
        life: 0.75,
        maxLife: 0.75,
        gravity: -8,
      });
    }
  }

  const nightChill = info.darkness * (sheltered ? 3.5 : 8.5);
  const rainChill = state.weather.kind === 'RAIN' ? (sheltered ? 1.2 : 5.2) : state.weather.kind === 'MIST' ? 1.5 : 0;
  const sunWarmth = Math.max(0, 1 - info.darkness * 1.4) * 3.8;
  const warmthDelta = sunWarmth + warmthGain - nightChill - rainChill;

  p.warmth = Math.max(0, Math.min(PLAYER_CFG.maxWarmth, p.warmth + warmthDelta * dt));

  // Weather particle updates (rain streaks & splashes, dust motes / fireflies)
  const wParticles = state.weatherParticles;
  const targetRain = state.weather.kind === 'RAIN' ? Math.round(70 * state.weather.intensity) : 0;
  while (wParticles.length < targetRain + 24) {
    const isRain = wParticles.length < targetRain;
    wParticles.push({
      kind: isRain ? 'rain' : info.darkness > 0.35 ? 'firefly' : 'pollen',
      x: (Math.random() - 0.5) * 1450 + state.camera.x,
      y: (Math.random() - 0.5) * 900 + state.camera.y,
      vx: isRain ? -135 : (Math.random() - 0.5) * 26,
      vy: isRain ? 680 + Math.random() * 180 : (Math.random() - 0.5) * 20,
      phase: Math.random() * Math.PI * 2,
      life: 0.4 + Math.random() * 0.9,
    });
  }
  if (wParticles.length > targetRain + 32) {
    wParticles.length = targetRain + 32;
  }

  for (let i = 0; i < wParticles.length; i += 1) {
    const wp = wParticles[i];
    wp.x += wp.vx * dt;
    wp.y += wp.vy * dt;
    wp.phase += dt * 4;
    wp.life -= dt;
    if (
      wp.life <= 0 ||
      wp.x < state.camera.x - 760 ||
      wp.x > state.camera.x + 760 ||
      wp.y < state.camera.y - 470 ||
      wp.y > state.camera.y + 470
    ) {
      const wantRain = i < targetRain;
      wp.kind = wantRain ? 'rain' : info.darkness > 0.35 ? 'firefly' : 'pollen';
      wp.x = state.camera.x + (Math.random() - 0.5) * 1420;
      wp.y = wantRain
        ? state.camera.y - 430 + Math.random() * 140
        : state.camera.y + (Math.random() - 0.5) * 820;
      wp.vx = wantRain ? -135 : (Math.random() - 0.5) * 26;
      wp.vy = wantRain ? 680 + Math.random() * 180 : (Math.random() - 0.5) * 20;
      wp.life = wantRain ? 0.8 + Math.random() * 0.5 : 1.5 + Math.random() * 1.5;

      if (wantRain && Math.random() < 0.35) {
        state.particles.push({
          x: state.camera.x + (Math.random() - 0.5) * 1240,
          y: state.camera.y + (Math.random() - 0.5) * 680,
          vx: 0,
          vy: 0,
          size: 5,
          color: 'rgba(182, 224, 245, 0.55)',
          life: 0.22,
          maxLife: 0.22,
          kind: 'ripple',
        });
      }
    }
  }

  // Keep camp center reference reachable if needed
  if (Number.isNaN(p.warmth)) p.warmth = CAMP_X > 0 && CAMP_Y > 0 ? 50 : 50;
}
