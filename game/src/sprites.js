// Hand-crafted procedural 2D canvas art: seamless highland terrain, flora, Emberkeeper, structures, creatures, and HUD icons.

import { createRng } from './random.js';

export function buildGroundPattern(ctx) {
  const size = 256;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const g = tile.getContext('2d');
  g.fillStyle = '#314b34';
  g.fillRect(0, 0, size, size);

  const rng = createRng(409);
  const offsets = [-size, 0, size];

  // Toroidally wrapped moss and turf patches for zero grid seams
  for (let i = 0; i < 150; i += 1) {
    const x = rng.range(0, size);
    const y = rng.range(0, size);
    const rx = rng.range(12, 36);
    const ry = rx * rng.range(0.62, 0.85);
    const rot = rng.range(0, Math.PI);
    const pick = rng.next();
    g.fillStyle = pick < 0.45
      ? 'rgba(64, 97, 56, 0.28)'
      : pick < 0.82
        ? 'rgba(35, 57, 39, 0.29)'
        : 'rgba(84, 108, 61, 0.19)';
    for (const ox of offsets) {
      for (const oy of offsets) {
        if (x + ox + rx < 0 || x + ox - rx > size || y + oy + ry < 0 || y + oy - ry > size) continue;
        g.beginPath();
        g.ellipse(x + ox, y + oy, rx, ry, rot, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  // Wrapped grass blades & tiny highland heather blossoms
  for (let i = 0; i < 145; i += 1) {
    const x = rng.range(0, size);
    const y = rng.range(0, size);
    const isFlower = rng.next() < 0.18;
    const bladeCol = rng.next() < 0.55 ? 'rgba(98, 137, 74, 0.42)' : 'rgba(132, 149, 82, 0.28)';
    const flowerCol = rng.next() < 0.5 ? 'rgba(232, 224, 182, 0.55)' : 'rgba(186, 152, 212, 0.52)';
    for (const ox of offsets) {
      for (const oy of offsets) {
        const px = x + ox;
        const py = y + oy;
        if (px < -8 || px > size + 8 || py < -8 || py > size + 8) continue;
        if (isFlower) {
          g.fillStyle = flowerCol;
          g.beginPath();
          g.arc(px, py, 1.5, 0, Math.PI * 2);
          g.fill();
        } else {
          g.strokeStyle = bladeCol;
          g.lineWidth = 1.3;
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(px - 2, py - 5);
          g.moveTo(px + 2, py);
          g.lineTo(px + 4, py - 4);
          g.stroke();
        }
      }
    }
  }
  return ctx.createPattern(tile, 'repeat');
}

export function drawPond(ctx, pond, time) {
  ctx.save();
  ctx.translate(pond.x, pond.y);
  ctx.rotate(pond.angle);

  ctx.fillStyle = '#5a5241';
  ctx.beginPath();
  ctx.ellipse(0, 0, pond.rx + 10, pond.ry + 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shore pebbles
  ctx.fillStyle = '#756e5f';
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2 + 0.2;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * (pond.rx + 5), Math.sin(a) * (pond.ry + 5), 4.5, 2.8, a, 0, Math.PI * 2);
    ctx.fill();
  }

  const grad = ctx.createRadialGradient(-pond.rx * 0.22, -pond.ry * 0.22, 12, 0, 0, pond.rx);
  grad.addColorStop(0, '#3e8590');
  grad.addColorStop(0.65, '#255a67');
  grad.addColorStop(1, '#1a3d48');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(158, 222, 224, 0.38)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, pond.rx - 4, pond.ry - 4, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Sunlit water crescent & animated ripple
  ctx.strokeStyle = 'rgba(225, 248, 245, 0.26)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(-pond.rx * 0.14, -pond.ry * 0.14, pond.rx * 0.55, pond.ry * 0.45, 0, -2.5, -0.8);
  ctx.stroke();

  const phase = (time * 0.65) % 1;
  ctx.strokeStyle = `rgba(188, 238, 240, ${0.34 * (1 - phase)})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(-pond.rx * 0.16, -pond.ry * 0.1, pond.rx * 0.45 * phase + 12, pond.ry * 0.38 * phase + 8, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Lily pads
  const pads = [[-pond.rx * 0.38, pond.ry * 0.22, 7.5], [pond.rx * 0.34, -pond.ry * 0.18, 6.2]];
  for (const [lx, ly, lr] of pads) {
    ctx.fillStyle = '#487e48';
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0.3, Math.PI * 2 - 0.3);
    ctx.lineTo(lx, ly);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawNode(ctx, node, time, sunDx, sunDy) {
  ctx.save();
  const wobble = node.shake > 0 ? Math.sin(node.shake * 55) * 4.5 : 0;
  ctx.translate(node.x + wobble, node.y);
  ctx.scale(node.scale, node.scale);

  if (node.depleted) {
    if (node.kind === 'pine' || node.kind === 'birch') {
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.beginPath();
      ctx.ellipse(3, 5, 14, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = node.kind === 'birch' ? '#cfd1c4' : '#6c4b34';
      ctx.beginPath();
      ctx.ellipse(0, 0, 10.5, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cba16d';
      ctx.beginPath();
      ctx.ellipse(0, -1, 7.2, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (node.kind === 'flint' || node.kind === 'slate') {
      ctx.fillStyle = '#4e585f';
      ctx.beginPath();
      ctx.ellipse(-5, 2, 6, 4, 0.2, 0, Math.PI * 2);
      ctx.ellipse(6, 3, 5, 3, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  const sway = Math.sin(time * 1.8 + node.x * 0.02) * 2.2;

  if (node.kind === 'pine') {
    ctx.fillStyle = 'rgba(8, 14, 12, 0.30)';
    ctx.beginPath();
    ctx.ellipse(sunDx * 14, sunDy * 14 + 7, 26, 13, 0.2, 0, Math.PI * 2);
    ctx.fill();
    // Flared pine trunk
    ctx.fillStyle = '#573824';
    ctx.beginPath();
    ctx.moveTo(-7, 7);
    ctx.lineTo(-4.5, -14);
    ctx.lineTo(4.5, -14);
    ctx.lineTo(7, 7);
    ctx.closePath();
    ctx.fill();
    const tiers = [
      { y: -9, w: 29, h: 25, c: '#1d442b', hi: '#306740' },
      { y: -25, w: 24, h: 23, c: '#245434', hi: '#3d7c4b' },
      { y: -41, w: 17, h: 21, c: '#2d683e', hi: '#52965c' },
    ];
    for (const t of tiers) {
      ctx.fillStyle = t.c;
      ctx.beginPath();
      ctx.moveTo(sway * 0.4, t.y - t.h);
      ctx.lineTo(t.w, t.y + 4);
      ctx.quadraticCurveTo(t.w * 0.4, t.y + 9, 0, t.y + 7);
      ctx.quadraticCurveTo(-t.w * 0.4, t.y + 9, -t.w, t.y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = t.hi;
      ctx.beginPath();
      ctx.moveTo(sway * 0.4, t.y - t.h);
      ctx.lineTo(t.w * 0.35, t.y + 1);
      ctx.lineTo(-t.w * 0.55, t.y + 2);
      ctx.closePath();
      ctx.fill();
    }
  } else if (node.kind === 'birch') {
    ctx.fillStyle = 'rgba(8, 14, 12, 0.26)';
    ctx.beginPath();
    ctx.ellipse(sunDx * 12, sunDy * 12 + 6, 22, 11, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e5e3d6';
    ctx.fillRect(-4, -23, 8, 28);
    ctx.fillStyle = '#3b3b35';
    ctx.fillRect(-4, -15, 5, 2);
    ctx.fillRect(0, -7, 4, 2);
    const puffs = [
      { x: -11, y: -27, r: 14.5, c: '#819a3e' },
      { x: 11, y: -25, r: 13.5, c: '#99b048' },
      { x: sway * 0.4, y: -38, r: 16, c: '#bacb5b' },
    ];
    for (const p of puffs) {
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (node.kind === 'flint' || node.kind === 'slate') {
    ctx.fillStyle = 'rgba(8, 12, 16, 0.28)';
    ctx.beginPath();
    ctx.ellipse(sunDx * 8, sunDy * 8 + 7, 22, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = node.kind === 'flint' ? '#43505c' : '#5e666e';
    ctx.beginPath();
    ctx.moveTo(-20, 6);
    ctx.lineTo(-14, -13);
    ctx.lineTo(3, -19);
    ctx.lineTo(19, -8);
    ctx.lineTo(17, 9);
    ctx.lineTo(-6, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = node.kind === 'flint' ? '#6d7e8f' : '#7f8992';
    ctx.beginPath();
    ctx.moveTo(-14, -13);
    ctx.lineTo(3, -19);
    ctx.lineTo(8, -4);
    ctx.lineTo(-8, 0);
    ctx.closePath();
    ctx.fill();
    if (node.kind === 'flint') {
      ctx.fillStyle = '#d8eefc';
      ctx.beginPath();
      ctx.moveTo(-4, -11);
      ctx.lineTo(4, -15);
      ctx.lineTo(6, -6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f2b866';
      ctx.beginPath();
      ctx.moveTo(8, -2);
      ctx.lineTo(15, -5);
      ctx.lineTo(12, 4);
      ctx.closePath();
      ctx.fill();
    }
  } else if (node.kind === 'berryBush') {
    ctx.fillStyle = 'rgba(8, 12, 10, 0.24)';
    ctx.beginPath();
    ctx.ellipse(4, 7, 18, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2d5730';
    ctx.beginPath();
    ctx.arc(-6, -4, 12, 0, Math.PI * 2);
    ctx.arc(7, -3, 11, 0, Math.PI * 2);
    ctx.arc(0, -10, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#427844';
    ctx.beginPath();
    ctx.arc(-2, -10, 8, 0, Math.PI * 2);
    ctx.fill();
    const berries = [[-8, -7], [5, -10], [8, 0], [-2, -1], [-10, 1], [1, -14]];
    ctx.fillStyle = '#e63d5a';
    for (const [bx, by] of berries) {
      ctx.beginPath();
      ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (node.kind === 'reedCluster') {
    ctx.strokeStyle = '#cbb053';
    ctx.lineWidth = 2.4;
    for (let k = -2; k <= 2; k += 1) {
      const tipX = k * 5 + sway * (0.55 + Math.abs(k) * 0.1);
      const tipY = -21 + Math.abs(k) * 2;
      ctx.beginPath();
      ctx.moveTo(k * 3.5, 5);
      ctx.quadraticCurveTo(k * 4, -8, tipX, tipY);
      ctx.stroke();
      ctx.fillStyle = '#6c4928';
      ctx.beginPath();
      ctx.ellipse(tipX, tipY + 3, 2.2, 4.5, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (node.kind === 'standingStone') {
    ctx.fillStyle = 'rgba(8, 12, 14, 0.34)';
    ctx.beginPath();
    ctx.ellipse(sunDx * 14, sunDy * 14 + 8, 26, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#586269';
    ctx.beginPath();
    ctx.moveTo(-16, 10);
    ctx.lineTo(-14, -36);
    ctx.lineTo(0, -48);
    ctx.lineTo(15, -34);
    ctx.lineTo(17, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#758088';
    ctx.beginPath();
    ctx.moveTo(-14, -36);
    ctx.lineTo(0, -48);
    ctx.lineTo(3, 8);
    ctx.lineTo(-12, 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 232, 218, 0.78)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(0, -8);
    ctx.moveTo(-6, -22);
    ctx.lineTo(6, -15);
    ctx.moveTo(-5, -13);
    ctx.lineTo(5, -21);
    ctx.stroke();
  }

  if (!node.immortal && node.hp < node.maxHp) {
    const ratio = node.hp / node.maxHp;
    ctx.fillStyle = 'rgba(16, 18, 22, 0.75)';
    ctx.fillRect(-16, 14, 32, 5);
    ctx.fillStyle = '#f2c15a';
    ctx.fillRect(-15, 15, 30 * ratio, 3);
  }
  ctx.restore();
}

export function drawStructure(ctx, s, time, isGhost = false, ghostOk = true) {
  ctx.save();
  ctx.translate(s.x, s.y);
  if (isGhost) ctx.globalAlpha = 0.7;

  if (s.kind === 'hearth') {
    if (!isGhost) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 5, 28, 15, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Glowing coal bed
    if (isGhost || s.fuel > 0) {
      ctx.fillStyle = 'rgba(255, 86, 28, 0.55)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 13, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Stone ring
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      ctx.fillStyle = i % 2 === 0 ? '#6b747b' : '#525b62';
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 18, Math.sin(a) * 12, 7.5, 5.5, a, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crossed logs
    ctx.strokeStyle = '#5c3921';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-11, -5);
    ctx.lineTo(11, 5);
    ctx.moveTo(-11, 5);
    ctx.lineTo(11, -5);
    ctx.stroke();

    if (isGhost || s.fuel > 0) {
      const flick = Math.sin(time * 14 + s.x) * 2.5;
      ctx.fillStyle = '#ff6d2e';
      ctx.beginPath();
      ctx.moveTo(-11, 2);
      ctx.quadraticCurveTo(-8, -18, flick, -28);
      ctx.quadraticCurveTo(9, -18, 11, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd159';
      ctx.beginPath();
      ctx.moveTo(-6, 2);
      ctx.quadraticCurveTo(-4, -12, flick * 0.6, -19);
      ctx.quadraticCurveTo(5, -12, 6, 2);
      ctx.closePath();
      ctx.fill();
    }

    // Timber roasting tripod & suspended iron cauldron/spit
    ctx.strokeStyle = '#4c321f';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-17, 6);
    ctx.lineTo(0, -34);
    ctx.lineTo(17, 6);
    ctx.moveTo(0, -34);
    ctx.lineTo(0, -21);
    ctx.stroke();
    ctx.fillStyle = '#2d3338';
    ctx.beginPath();
    ctx.arc(0, -18, 4.5, 0, Math.PI);
    ctx.fill();

    if (!isGhost && s.fuel < 99) {
      ctx.strokeStyle = 'rgba(255, 190, 86, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 25, -Math.PI * 0.5, -Math.PI * 0.5 + (s.fuel / s.maxFuel) * Math.PI * 2);
      ctx.stroke();
    }
  } else if (s.kind === 'palisade') {
    if (!isGhost) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.beginPath();
      ctx.ellipse(2, 7, 24, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const xs = [-13, -4.5, 4.5, 13];
    for (let i = 0; i < xs.length; i += 1) {
      const lx = xs[i];
      ctx.fillStyle = i % 2 === 0 ? '#7c5334' : '#684429';
      ctx.beginPath();
      ctx.moveTo(lx - 4.5, 8);
      ctx.lineTo(lx - 4.5, -20);
      ctx.lineTo(lx, -28);
      ctx.lineTo(lx + 4.5, -20);
      ctx.lineTo(lx + 4.5, 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#3b2414';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.fillStyle = '#b48f5a';
    ctx.fillRect(-18, -11, 36, 5);
  } else if (s.kind === 'brazier') {
    if (!isGhost) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 15, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#2d3338';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-10, 8);
    ctx.lineTo(0, -14);
    ctx.lineTo(10, 8);
    ctx.moveTo(0, 9);
    ctx.lineTo(0, -14);
    ctx.stroke();
    ctx.fillStyle = '#3d454d';
    ctx.beginPath();
    ctx.ellipse(0, -14, 11, 6, 0, 0, Math.PI);
    ctx.fill();
    if (isGhost || s.fuel > 0) {
      const f = Math.sin(time * 16 + s.y) * 1.8;
      ctx.fillStyle = '#ff9d3b';
      ctx.beginPath();
      ctx.moveTo(-6, -15);
      ctx.quadraticCurveTo(0, -30 + f, 6, -15);
      ctx.fill();
      ctx.fillStyle = '#ffe27a';
      ctx.beginPath();
      ctx.arc(0, -17, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (s.kind === 'snare') {
    ctx.strokeStyle = '#c8aa58';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#8b5e39';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const sx = Math.cos(a) * 10;
      const sy = Math.sin(a) * 6.5;
      ctx.beginPath();
      ctx.moveTo(sx - 2.5, sy + 2);
      ctx.lineTo(sx, sy - 8);
      ctx.lineTo(sx + 2.5, sy + 2);
      ctx.closePath();
      ctx.fill();
    }
  } else if (s.kind === 'shelter') {
    if (!isGhost) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 8, 34, 17, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#2d2219';
    ctx.beginPath();
    ctx.moveTo(-24, 8);
    ctx.lineTo(24, 8);
    ctx.lineTo(18, -14);
    ctx.lineTo(-18, -14);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6e492c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-26, 9);
    ctx.lineTo(-16, -26);
    ctx.moveTo(26, 9);
    ctx.lineTo(16, -26);
    ctx.stroke();
    ctx.fillStyle = '#be9b4c';
    ctx.beginPath();
    ctx.moveTo(-29, 2);
    ctx.lineTo(-18, -28);
    ctx.lineTo(18, -28);
    ctx.lineTo(29, 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8d6c2c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-24, -8);
    ctx.lineTo(24, -8);
    ctx.moveTo(-21, -18);
    ctx.lineTo(21, -18);
    ctx.stroke();
  }

  if (isGhost) {
    ctx.strokeStyle = ghostOk ? '#69f09c' : '#ff6961';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, s.radius + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (s.hp < s.maxHp) {
    ctx.fillStyle = 'rgba(12, 14, 18, 0.78)';
    ctx.fillRect(-18, 16, 36, 5);
    ctx.fillStyle = '#62d987';
    ctx.fillRect(-17, 17, 34 * (s.hp / s.maxHp), 3);
  }
  ctx.restore();
}

export function drawPickup(ctx, drop, time) {
  const bob = Math.sin(time * 5 + drop.id) * 2.5;
  ctx.save();
  ctx.translate(drop.x, drop.y - drop.z + bob);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 7 + drop.z * 0.4, 9, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 234, 168, 0.25)';
  ctx.beginPath();
  ctx.arc(0, -2, 13, 0, Math.PI * 2);
  ctx.fill();
  drawItemIcon(ctx, drop.itemId, 0, -2, 18);
  ctx.restore();
}

export function drawPlayer(ctx, p, time) {
  ctx.save();
  ctx.translate(p.x, p.y);
  const bob = Math.sin(p.walkPhase) * 2.0;
  const stride = Math.sin(p.walkPhase) * 3.5;

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 16, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  const cos = Math.cos(p.facing);
  const sin = Math.sin(p.facing);

  // Equipped weapon
  ctx.save();
  const swingOffset = p.swingTimer > 0 ? Math.sin((p.swingTimer / 0.18) * Math.PI) * 1.15 : 0;
  ctx.rotate(p.facing - 0.55 + swingOffset);
  if (p.equippedTool === 'flintSpear') {
    ctx.strokeStyle = '#744b2c';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-12, 7);
    ctx.lineTo(29, 7);
    ctx.stroke();
    ctx.strokeStyle = '#c43b33';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(23, 7);
    ctx.lineTo(27, 7);
    ctx.stroke();
    ctx.fillStyle = '#d4eaf7';
    ctx.strokeStyle = '#405868';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(27, 3);
    ctx.lineTo(41, 7);
    ctx.lineTo(27, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#6f482b';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(4, 7);
    ctx.lineTo(22, 7);
    ctx.stroke();
    ctx.fillStyle = p.equippedTool === 'stoneAxe' ? '#c2d6e3' : '#96a5b2';
    ctx.beginPath();
    ctx.moveTo(15, 2);
    ctx.lineTo(25, -1);
    ctx.lineTo(24, 12);
    ctx.lineTo(15, 8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Held lit torch in off-hand
  if (p.torchLit && p.torchFuel > 0) {
    const tx = Math.cos(p.facing + 0.72) * 16;
    const ty = Math.sin(p.facing + 0.72) * 16 - 4 + bob;
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(tx * 0.4, ty + 6);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    const fl = Math.sin(time * 18) * 1.6;
    ctx.fillStyle = '#ff7b29';
    ctx.beginPath();
    ctx.arc(tx, ty - 3 + fl * 0.3, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe67a';
    ctx.beginPath();
    ctx.arc(tx, ty - 3, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Striding boots
  ctx.fillStyle = '#2d2018';
  ctx.beginPath();
  ctx.ellipse(-4, 11 + stride * 0.4, 4, 2.8, 0, 0, Math.PI * 2);
  ctx.ellipse(4, 11 - stride * 0.4, 4, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Fluttering highland teal scarf tail
  const scarfWave = Math.sin(time * 7) * 2.5;
  ctx.fillStyle = '#387d7a';
  ctx.beginPath();
  ctx.moveTo(-cos * 4, -5 + bob);
  ctx.lineTo(-cos * 16 - 4, 2 + scarfWave + bob);
  ctx.lineTo(-cos * 12, 7 + scarfWave + bob);
  ctx.closePath();
  ctx.fill();

  // Layered ranger cloak with hem trim
  ctx.fillStyle = p.hitFlash > 0 ? '#ffffff' : '#a84f2a';
  ctx.beginPath();
  ctx.moveTo(-12, 9 + bob);
  ctx.quadraticCurveTo(-13, -6 + bob, 0, -10 + bob);
  ctx.quadraticCurveTo(13, -6 + bob, 12, 9 + bob);
  ctx.quadraticCurveTo(0, 12 + bob, -12, 9 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#401d0e';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Satchel belt & pack
  ctx.strokeStyle = '#5c381f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-8, -5 + bob);
  ctx.lineTo(8, 7 + bob);
  ctx.stroke();

  // Hood & face
  ctx.fillStyle = p.hitFlash > 0 ? '#ffffff' : '#cf733d';
  ctx.beginPath();
  ctx.arc(0, -9 + bob, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4d2312';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#ebd0aa';
  ctx.beginPath();
  ctx.arc(cos * 3.8, -8.5 + sin * 2.5 + bob, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#231b16';
  ctx.beginPath();
  ctx.arc(cos * 5.2 - sin * 2.1, -9 + sin * 2.8 + bob, 1.35, 0, Math.PI * 2);
  ctx.arc(cos * 5.2 + sin * 2.1, -9 + sin * 2.8 + bob, 1.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawCreature(ctx, c, time) {
  ctx.save();
  ctx.translate(c.x, c.y);

  if (c.aiState === 'telegraph') {
    const distLen = c.kind === 'boar' ? 148 : c.kind === 'stalker' ? 128 : 88;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 84, 68, 0.85)';
    ctx.fillStyle = 'rgba(255, 64, 48, 0.20)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([8, 6]);
    ctx.rotate(Math.atan2(c.lungeDy, c.lungeDx));
    ctx.fillRect(0, -14, distLen, 28);
    ctx.strokeRect(0, -14, distLen, 28);
    ctx.setLineDash([]);
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, 12, c.radius + 4, c.radius * 0.54, 0, 0, Math.PI * 2);
  ctx.fill();

  const flip = Math.cos(c.facing) < 0 ? -1 : 1;
  const flash = c.hitFlash > 0;
  const trot = Math.sin(time * 9 + c.id) * 2;

  if (c.kind === 'boar') {
    ctx.save();
    ctx.scale(flip * 1.16, 1.16);
    ctx.fillStyle = flash ? '#ffffff' : '#73452c';
    ctx.strokeStyle = '#331c10';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, trot * 0.4, 19, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Thorny bramble dorsal crest
    ctx.fillStyle = '#3e4f2b';
    ctx.beginPath();
    ctx.moveTo(-14, -9);
    ctx.lineTo(-5, -17);
    ctx.lineTo(1, -13);
    ctx.lineTo(7, -17);
    ctx.lineTo(13, -9);
    ctx.closePath();
    ctx.fill();
    // Snout & curved tusks
    ctx.fillStyle = '#a8725d';
    ctx.beginPath();
    ctx.ellipse(18, 2, 6, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8f0d8';
    ctx.beginPath();
    ctx.moveTo(15, 3);
    ctx.quadraticCurveTo(24, -1, 24, -7);
    ctx.lineTo(19, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff4b33';
    ctx.beginPath();
    ctx.arc(11, -3, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (c.kind === 'stalker') {
    ctx.save();
    ctx.scale(flip * 1.24, 1.24);
    // Silver-violet rim highlight so shadow wolf pops cleanly against dark grass
    ctx.fillStyle = flash ? '#ffffff' : '#262b3b';
    ctx.strokeStyle = '#7e86b0';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.ellipse(-2, trot * 0.4, 17, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Jagged mane & snout
    ctx.fillStyle = '#1b1f2d';
    ctx.beginPath();
    ctx.moveTo(4, -9);
    ctx.lineTo(12, -19);
    ctx.lineTo(16, -7);
    ctx.lineTo(23, 0);
    ctx.lineTo(11, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Bared pale fang
    ctx.fillStyle = '#f2ede0';
    ctx.beginPath();
    ctx.moveTo(17, 4);
    ctx.lineTo(19, 8);
    ctx.lineTo(21, 3);
    ctx.closePath();
    ctx.fill();
    // Smoking tail
    ctx.fillStyle = '#252a3a';
    ctx.beginPath();
    ctx.moveTo(-16, -2);
    ctx.lineTo(-28, -8 + trot);
    ctx.lineTo(-19, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (c.kind === 'strider') {
    const hover = Math.sin(time * 4 + c.id) * 2.5;
    // Translucent cyan spectral aura behind cloak
    const aura = ctx.createRadialGradient(0, -16 + hover, 4, 0, -16 + hover, 34);
    aura.addColorStop(0, 'rgba(92, 238, 255, 0.34)');
    aura.addColorStop(1, 'rgba(92, 238, 255, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -16 + hover, 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = flash ? '#ffffff' : '#263642';
    ctx.strokeStyle = '#5eb0bf';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-18, 12);
    ctx.lineTo(-12, -26 + hover);
    ctx.lineTo(0, -34 + hover);
    ctx.lineTo(12, -26 + hover);
    ctx.lineTo(18, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bone stag skull mask
    ctx.fillStyle = '#e0dcd0';
    ctx.beginPath();
    ctx.ellipse(0, -24 + hover, 8.5, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Antler crown
    ctx.strokeStyle = '#a39278';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-6, -31 + hover);
    ctx.lineTo(-18, -44 + hover);
    ctx.moveTo(-12, -37 + hover);
    ctx.lineTo(-8, -46 + hover);
    ctx.moveTo(6, -31 + hover);
    ctx.lineTo(18, -44 + hover);
    ctx.moveTo(12, -37 + hover);
    ctx.lineTo(8, -46 + hover);
    ctx.stroke();
  }

  if (c.rootTimer > 0) {
    ctx.strokeStyle = '#ffbe55';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 8, c.radius + 4, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (c.hp < c.maxHp || c.aiState !== 'prowl') {
    ctx.fillStyle = 'rgba(12, 14, 18, 0.84)';
    ctx.fillRect(-18, -42, 36, 5);
    ctx.fillStyle = '#ef5a52';
    ctx.fillRect(-17, -41, 34 * Math.max(0, c.hp / c.maxHp), 3);
  }
  ctx.restore();
}

export function drawCreatureGlowEyes(ctx, c, time) {
  if (c.kind === 'boar') return;
  const flip = Math.cos(c.facing) < 0 ? -1 : 1;
  ctx.save();
  ctx.translate(c.x, c.y);
  if (c.kind === 'stalker') {
    ctx.fillStyle = c.aiState === 'telegraph' ? '#ff4f38' : '#ffbe38';
    ctx.shadowColor = '#ff8822';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(flip * 15, -4, 2.7, 0, Math.PI * 2);
    ctx.arc(flip * 20, -2, 2.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (c.kind === 'strider') {
    const hover = Math.sin(time * 4 + c.id) * 2.5;
    ctx.fillStyle = '#7bf8ff';
    ctx.shadowColor = '#3de5ff';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(-3.4, -24 + hover, 2.5, 0, Math.PI * 2);
    ctx.arc(3.4, -24 + hover, 2.5, 0, Math.PI * 2);
    ctx.fill();
    // Chest rune glow
    ctx.strokeStyle = 'rgba(115, 247, 255, 0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -10 + hover);
    ctx.lineTo(0, 1 + hover);
    ctx.moveTo(-4, -5 + hover);
    ctx.lineTo(4, -5 + hover);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawToolIcon(ctx, toolId, cx, cy, size = 20) {
  const s = size / 24;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  if (toolId === 'flintSpear') {
    ctx.strokeStyle = '#7c512f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-8, 9);
    ctx.lineTo(4, -4);
    ctx.stroke();
    ctx.fillStyle = '#d4eaf7';
    ctx.beginPath();
    ctx.moveTo(1, -6);
    ctx.lineTo(10, -10);
    ctx.lineTo(6, -1);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = '#7c512f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-7, 9);
    ctx.lineTo(5, -5);
    ctx.stroke();
    ctx.fillStyle = '#b9d0de';
    ctx.beginPath();
    ctx.moveTo(1, -9);
    ctx.lineTo(9, -6);
    ctx.lineTo(7, 2);
    ctx.lineTo(1, -2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawItemIcon(ctx, itemId, cx, cy, size = 22) {
  const s = size / 24;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);

  if (itemId === 'timber') {
    ctx.fillStyle = '#7c4f2b';
    ctx.strokeStyle = '#331d0c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-9, -4, 18, 8, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d4a66a';
    ctx.beginPath();
    ctx.ellipse(8, 0, 3, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (itemId === 'flint') {
    ctx.fillStyle = '#53626e';
    ctx.beginPath();
    ctx.moveTo(-7, 8);
    ctx.lineTo(-5, -4);
    ctx.lineTo(2, -10);
    ctx.lineTo(8, 1);
    ctx.lineTo(3, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#b9d6e8';
    ctx.beginPath();
    ctx.moveTo(-2, -3);
    ctx.lineTo(2, -8);
    ctx.lineTo(5, -1);
    ctx.closePath();
    ctx.fill();
  } else if (itemId === 'reeds') {
    ctx.strokeStyle = '#d9b857';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-5, 9);
    ctx.lineTo(-2, -9);
    ctx.moveTo(0, 9);
    ctx.lineTo(2, -10);
    ctx.moveTo(5, 9);
    ctx.lineTo(7, -7);
    ctx.stroke();
    ctx.fillStyle = '#734b28';
    ctx.fillRect(-3, -10, 3, 5);
    ctx.fillRect(1, -11, 3, 5);
  } else if (itemId === 'berries') {
    ctx.fillStyle = '#488246';
    ctx.beginPath();
    ctx.ellipse(0, -6, 6, 3, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e03c59';
    ctx.beginPath();
    ctx.arc(-4, 2, 4.2, 0, Math.PI * 2);
    ctx.arc(4, 2, 4.2, 0, Math.PI * 2);
    ctx.arc(0, -2, 4.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (itemId === 'meat') {
    ctx.fillStyle = '#b8423e';
    ctx.beginPath();
    ctx.ellipse(-1, 0, 8, 6, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#efe5cf';
    ctx.fillRect(5, -2, 6, 4);
    ctx.beginPath();
    ctx.arc(-3, -1, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (itemId === 'feast') {
    ctx.fillStyle = '#8b5b36';
    ctx.beginPath();
    ctx.ellipse(0, 4, 10, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d97638';
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd569';
    ctx.beginPath();
    ctx.arc(-3, -2, 2, 0, Math.PI * 2);
    ctx.arc(3, -1, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (itemId === 'salve') {
    ctx.fillStyle = '#755339';
    ctx.beginPath();
    ctx.roundRect(-6, -3, 12, 11, 3);
    ctx.fill();
    ctx.fillStyle = '#62d987';
    ctx.fillRect(-4, -7, 8, 4);
    ctx.fillStyle = '#b4f5c6';
    ctx.fillRect(-1.5, -1, 3, 7);
    ctx.fillRect(-3.5, 1, 7, 3);
  } else if (itemId === 'torch') {
    ctx.strokeStyle = '#784c2a';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-4, 9);
    ctx.lineTo(3, -3);
    ctx.stroke();
    ctx.fillStyle = '#ff812b';
    ctx.beginPath();
    ctx.arc(4, -6, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe570';
    ctx.beginPath();
    ctx.arc(4, -6, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawStructureIcon(ctx, kind, cx, cy, size = 22) {
  ctx.save();
  ctx.translate(cx, cy);
  const scale = size / 44;
  ctx.scale(scale, scale);
  drawStructure(ctx, { kind, x: 0, y: 6, radius: 16, hp: 100, maxHp: 100, fuel: 100, maxFuel: 100 }, 0.5, false, true);
  ctx.restore();
}
