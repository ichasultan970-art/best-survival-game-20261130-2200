// Layered 2.5D world renderer: seamless turf, camp earthwork, connected palisades, dynamic lightmap, weather, and threat chevrons.

import { CAMP_X, CAMP_Y, STRUCTURES, WORLD_HEIGHT, WORLD_WIDTH } from './config.js';
import {
  buildGroundPattern,
  drawCreature,
  drawCreatureGlowEyes,
  drawNode,
  drawPickup,
  drawPlayer,
  drawPond,
  drawStructure,
} from './sprites.js';
import { getDayInfo } from './weather.js';
import { canPlaceStructure, dist } from './world.js';

export function createRenderer() {
  let groundPattern = null;
  let lightCanvas = null;
  let lightCtx = null;

  function ensureBuffers(ctx, width, height) {
    if (!groundPattern) {
      groundPattern = buildGroundPattern(ctx);
    }
    const lw = Math.max(2, Math.floor(width * 0.5));
    const lh = Math.max(2, Math.floor(height * 0.5));
    if (!lightCanvas || lightCanvas.width !== lw || lightCanvas.height !== lh) {
      lightCanvas = document.createElement('canvas');
      lightCanvas.width = lw;
      lightCanvas.height = lh;
      lightCtx = lightCanvas.getContext('2d');
    }
  }

  function renderScene(ctx, state, width, height, input) {
    ensureBuffers(ctx, width, height);
    const dayInfo = getDayInfo(state.worldTime);
    const time = state.worldTime;

    const shakeX = state.shake > 0.1 ? Math.sin(time * 95) * state.shake : 0;
    const shakeY = state.shake > 0.1 ? Math.cos(time * 113) * state.shake : 0;
    const camX = state.camera.x + shakeX;
    const camY = state.camera.y + shakeY;

    const viewLeft = camX - width / 2;
    const viewTop = camY - height / 2;
    const sunDx = Math.cos(dayInfo.sunAngle) * 0.65;
    const sunDy = 0.48;

    ctx.save();
    ctx.fillStyle = '#18241b';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(-viewLeft, -viewTop);

    // Seamless ground turf
    if (groundPattern) {
      ctx.fillStyle = groundPattern;
      ctx.fillRect(Math.max(0, viewLeft - 40), Math.max(0, viewTop - 40), width + 80, height + 80);
    }

    // Worn mossy earth glade under central camp & hearths
    const paintDirtClear = (cx, cy, rad) => {
      const g = ctx.createRadialGradient(cx, cy, rad * 0.18, cx, cy, rad);
      g.addColorStop(0, 'rgba(84, 70, 50, 0.52)');
      g.addColorStop(0.65, 'rgba(72, 65, 45, 0.25)');
      g.addColorStop(1, 'rgba(72, 65, 45, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rad, rad * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    paintDirtClear(CAMP_X, CAMP_Y, 175);
    for (const s of state.world.structures) {
      if (s.kind === 'hearth') paintDirtClear(s.x, s.y, 92);
    }

    ctx.strokeStyle = 'rgba(22, 34, 24, 0.72)';
    ctx.lineWidth = 36;
    ctx.strokeRect(18, 18, WORLD_WIDTH - 36, WORLD_HEIGHT - 36);

    // Ponds
    for (const pond of state.world.ponds) {
      if (
        pond.x + pond.rx + 40 < viewLeft ||
        pond.x - pond.rx - 40 > viewLeft + width ||
        pond.y + pond.ry + 40 < viewTop ||
        pond.y - pond.ry - 40 > viewTop + height
      ) {
        continue;
      }
      drawPond(ctx, pond, time);
    }

    // Ground grass tufts & pebbles
    for (const pb of state.world.pebbles) {
      if (pb.x < viewLeft - 20 || pb.x > viewLeft + width + 20 || pb.y < viewTop - 20 || pb.y > viewTop + height + 20) {
        continue;
      }
      if (pb.kind === 'tuft') {
        ctx.strokeStyle = pb.tint > 0.5 ? 'rgba(132, 168, 86, 0.52)' : 'rgba(92, 128, 72, 0.48)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(pb.x, pb.y);
        ctx.lineTo(pb.x - 3, pb.y - pb.size);
        ctx.moveTo(pb.x + 2, pb.y);
        ctx.lineTo(pb.x + 5, pb.y - pb.size * 0.85);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(102, 110, 112, 0.52)';
        ctx.beginPath();
        ctx.ellipse(pb.x, pb.y, pb.size * 0.8, pb.size * 0.5, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Connected timber rail beams between adjacent Palisade walls
    const palisades = state.world.structures.filter((s) => s.kind === 'palisade');
    for (let i = 0; i < palisades.length; i += 1) {
      for (let j = i + 1; j < palisades.length; j += 1) {
        const a = palisades[i];
        const b = palisades[j];
        if (dist(a.x, a.y, b.x, b.y) <= 78) {
          ctx.strokeStyle = '#5a3a22';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y - 8);
          ctx.lineTo(b.x, b.y - 8);
          ctx.stroke();
          ctx.strokeStyle = '#a4804d';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y - 8);
          ctx.lineTo(b.x, b.y - 8);
          ctx.stroke();
        }
      }
    }

    // Flat ground structures (snares)
    for (const s of state.world.structures) {
      if (s.kind !== 'snare') continue;
      if (s.x < viewLeft - 60 || s.x > viewLeft + width + 60 || s.y < viewTop - 60 || s.y > viewTop + height + 60) {
        continue;
      }
      drawStructure(ctx, s, time, false, true);
    }

    // Build placement blueprint ghost
    if (state.mode === 'PLAY' && state.buildKind) {
      const worldMouseX = viewLeft + input.mouseX;
      const worldMouseY = viewTop + input.mouseY;
      const def = STRUCTURES[state.buildKind];
      const check = canPlaceStructure(state, state.buildKind, worldMouseX, worldMouseY, false);

      if (def.lightRadius > 0 || def.shelterRadius > 0) {
        const rad = def.lightRadius || def.shelterRadius;
        ctx.strokeStyle = check.ok ? 'rgba(255, 206, 108, 0.44)' : 'rgba(255, 102, 92, 0.35)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(worldMouseX, worldMouseY, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      drawStructure(
        ctx,
        { kind: state.buildKind, x: worldMouseX, y: worldMouseY, radius: def.radius, hp: 100, maxHp: 100, fuel: 100, maxFuel: 100 },
        time,
        true,
        check.ok,
      );
    }

    // Y-sorted entities
    const drawables = [];
    for (const n of state.world.nodes) {
      if (n.x < viewLeft - 80 || n.x > viewLeft + width + 80 || n.y < viewTop - 80 || n.y > viewTop + height + 90) {
        continue;
      }
      drawables.push({ y: n.y, draw: () => drawNode(ctx, n, time, sunDx, sunDy) });
    }
    for (const s of state.world.structures) {
      if (s.kind === 'snare') continue;
      if (s.x < viewLeft - 80 || s.x > viewLeft + width + 80 || s.y < viewTop - 80 || s.y > viewTop + height + 80) {
        continue;
      }
      drawables.push({ y: s.y, draw: () => drawStructure(ctx, s, time, false, true) });
    }
    for (const drop of state.world.pickups) {
      drawables.push({ y: drop.y, draw: () => drawPickup(ctx, drop, time) });
    }
    for (const c of state.creatures) {
      if (c.x < viewLeft - 120 || c.x > viewLeft + width + 120 || c.y < viewTop - 120 || c.y > viewTop + height + 120) {
        continue;
      }
      drawables.push({ y: c.y, draw: () => drawCreature(ctx, c, time) });
    }
    drawables.push({ y: state.player.y, draw: () => drawPlayer(ctx, state.player, time) });

    drawables.sort((a, b) => a.y - b.y);
    for (let i = 0; i < drawables.length; i += 1) {
      drawables[i].draw();
    }

    // Slash arcs
    for (const sl of state.slashArcs) {
      const t = sl.life / sl.maxLife;
      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.strokeStyle = sl.toolId === 'flintSpear'
        ? `rgba(218, 244, 255, ${0.88 * t})`
        : `rgba(255, 224, 152, ${0.85 * t})`;
      ctx.lineWidth = sl.toolId === 'flintSpear' ? 5.5 : 8 * t + 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, sl.range * 0.78, sl.angle - sl.arc * 0.52, sl.angle + sl.arc * 0.52);
      ctx.stroke();
      ctx.restore();
    }

    // World particles
    for (const pt of state.particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      if (pt.kind === 'ripple') {
        const r = pt.size + (1 - alpha) * 14;
        ctx.strokeStyle = `rgba(186, 228, 245, ${0.52 * alpha})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y, r, r * 0.55, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    // Dynamic firelight sources scaled by remaining fuel
    const lightSources = [];
    for (const s of state.world.structures) {
      if ((s.kind === 'hearth' || s.kind === 'brazier') && s.fuel > 0) {
        const def = STRUCTURES[s.kind];
        const fuelScale = 0.45 + 0.55 * (s.fuel / s.maxFuel);
        const flicker = Math.sin(time * 11 + s.id * 3) * 8;
        lightSources.push({ x: s.x, y: s.y - 6, r: def.lightRadius * fuelScale + flicker, kind: s.kind });
      }
    }
    if (state.player.torchLit && state.player.torchFuel > 0) {
      lightSources.push({
        x: state.player.x,
        y: state.player.y - 8,
        r: 185 + Math.sin(time * 15) * 6,
        kind: 'torch',
      });
    }

    if (lightSources.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const ls of lightSources) {
        const bloom = ctx.createRadialGradient(ls.x, ls.y, 8, ls.x, ls.y, ls.r * 0.9);
        bloom.addColorStop(0, 'rgba(255, 175, 76, 0.25)');
        bloom.addColorStop(0.55, 'rgba(255, 118, 42, 0.10)');
        bloom.addColorStop(1, 'rgba(255, 100, 30, 0)');
        ctx.fillStyle = bloom;
        ctx.beginPath();
        ctx.arc(ls.x, ls.y, ls.r * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore(); // End world-space transform

    // Dynamic dusk/night lightmap veil
    if (dayInfo.darkness > 0.02 && lightCtx) {
      const lw = lightCanvas.width;
      const lh = lightCanvas.height;
      const sx = lw / width;
      const sy = lh / height;

      lightCtx.clearRect(0, 0, lw, lh);
      lightCtx.globalCompositeOperation = 'source-over';
      const tint = dayInfo.isDusk
        ? `rgba(18, 22, 48, ${dayInfo.darkness.toFixed(3)})`
        : `rgba(7, 12, 28, ${dayInfo.darkness.toFixed(3)})`;
      lightCtx.fillStyle = tint;
      lightCtx.fillRect(0, 0, lw, lh);

      lightCtx.globalCompositeOperation = 'destination-out';
      const px = (state.player.x - viewLeft) * sx;
      const py = (state.player.y - viewTop) * sy;
      const heroRad = (state.player.torchLit ? 195 : 100) * sx;
      const heroCut = lightCtx.createRadialGradient(px, py, heroRad * 0.2, px, py, heroRad);
      heroCut.addColorStop(0, 'rgba(0,0,0,0.92)');
      heroCut.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = heroCut;
      lightCtx.beginPath();
      lightCtx.arc(px, py, heroRad, 0, Math.PI * 2);
      lightCtx.fill();

      for (const ls of lightSources) {
        const lx = (ls.x - viewLeft) * sx;
        const ly = (ls.y - viewTop) * sy;
        const lr = ls.r * sx;
        const cut = lightCtx.createRadialGradient(lx, ly, lr * 0.14, lx, ly, lr);
        cut.addColorStop(0, 'rgba(0,0,0,1)');
        cut.addColorStop(0.55, 'rgba(0,0,0,0.74)');
        cut.addColorStop(1, 'rgba(0,0,0,0)');
        lightCtx.fillStyle = cut;
        lightCtx.beginPath();
        lightCtx.arc(lx, ly, lr, 0, Math.PI * 2);
        lightCtx.fill();
      }
      ctx.drawImage(lightCanvas, 0, 0, width, height);
    }

    // Glowing predator eyes drawn above darkness veil
    if (dayInfo.darkness > 0.15) {
      ctx.save();
      ctx.translate(-viewLeft, -viewTop);
      for (const c of state.creatures) {
        drawCreatureGlowEyes(ctx, c, time);
      }
      ctx.restore();
    }

    // Sunbeam shafts in bright daylight
    if (dayInfo.darkness < 0.15 && state.weather.kind === 'CLEAR') {
      ctx.save();
      const beamGrad = ctx.createLinearGradient(0, 0, width * 0.45, height * 0.85);
      beamGrad.addColorStop(0, 'rgba(255, 242, 188, 0.15)');
      beamGrad.addColorStop(1, 'rgba(255, 242, 188, 0)');
      ctx.fillStyle = beamGrad;
      for (let b = 0; b < 3; b += 1) {
        const bx = width * (0.12 + b * 0.28);
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + 120, 0);
        ctx.lineTo(bx + 360, height);
        ctx.lineTo(bx + 190, height);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Weather particles & soft drifting mist ribbons
    if (state.weather.kind === 'MIST' || state.weather.kind === 'RAIN') {
      const mistAlpha = state.weather.kind === 'MIST' ? 0.15 * state.weather.intensity : 0.11;
      ctx.fillStyle = `rgba(176, 198, 214, ${mistAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = 'rgba(206, 224, 236, 0.06)';
      for (let m = 0; m < 3; m += 1) {
        const mx = ((time * (18 + m * 6) + m * 420) % (width + 500)) - 250;
        const my = height * (0.22 + m * 0.28);
        ctx.beginPath();
        ctx.ellipse(mx, my, 240, 34, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.save();
    for (const wp of state.weatherParticles) {
      const sx = wp.x - viewLeft;
      const sy = wp.y - viewTop;
      if (sx < -30 || sx > width + 30 || sy < -30 || sy > height + 30) continue;
      if (wp.kind === 'rain') {
        ctx.strokeStyle = 'rgba(186, 228, 250, 0.58)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - 6, sy + 24);
        ctx.stroke();
      } else if (wp.kind === 'firefly') {
        const pulse = 0.4 + 0.6 * Math.abs(Math.sin(wp.phase));
        ctx.fillStyle = `rgba(232, 255, 138, ${(0.78 * pulse).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255, 246, 200, 0.42)';
        ctx.beginPath();
        ctx.arc(sx, sy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Subtle atmospheric screen-edge vignette
    const vig = ctx.createRadialGradient(width * 0.5, height * 0.5, width * 0.34, width * 0.5, height * 0.5, width * 0.72);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(6, 10, 14, 0.32)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);

    // Floating popups drawn above darkness & vignette
    ctx.save();
    ctx.translate(-viewLeft, -viewTop);
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'center';
    for (const pop of state.popups) {
      const alpha = Math.min(1, pop.life / (pop.maxLife * 0.45));
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3.6;
      ctx.strokeStyle = '#120d0a';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // Screen-edge Threat Chevrons
    if (state.mode === 'PLAY') {
      const cx = width / 2;
      const cy = height / 2;
      for (const c of state.creatures) {
        if (dist(c.x, c.y, state.player.x, state.player.y) > 540) continue;
        const sx = c.x - viewLeft;
        const sy = c.y - viewTop;
        if (sx >= 32 && sx <= width - 32 && sy >= 32 && sy <= height - 32) continue;
        const ang = Math.atan2(sy - cy, sx - cx);
        const rx = cx - 44;
        const ry = cy - 44;
        const ax = cx + Math.max(-rx, Math.min(rx, Math.cos(ang) * 900));
        const ay = cy + Math.max(-ry, Math.min(ry, Math.sin(ang) * 900));
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);
        ctx.fillStyle = c.kind === 'strider' ? '#6ef2ff' : '#ff5a47';
        ctx.strokeStyle = '#180c0a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-7, -7);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-7, 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      if (!state.buildKind && input.mouseMoved && !input.hoverId) {
        ctx.save();
        ctx.strokeStyle = 'rgba(245, 210, 130, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(input.mouseX, input.mouseY, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 232, 175, 0.85)';
        ctx.beginPath();
        ctx.arc(input.mouseX, input.mouseY, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  return { renderScene };
}
