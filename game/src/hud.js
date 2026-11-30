// Carved-wood, parchment, and brass HUD: Vitals, Astrolabe, Minimap, Inventory Satchel, Craft/Build Dock, Title & Game Over.

import { BUILD_ORDER, ITEMS, RECIPES, STRUCTURES, TOOLS, WORLD_HEIGHT, WORLD_WIDTH } from './config.js';
import { canAfford, canCraftRecipe, getItemCount, hasLitHearthNear } from './crafting.js';
import { drawItemIcon, drawStructureIcon, drawToolIcon } from './sprites.js';
import { getDayInfo } from './weather.js';
import { findNearestStructure } from './world.js';

function drawWoodPanel(ctx, x, y, w, h, radius = 10, highlight = false, rivets = false) {
  ctx.save();
  ctx.fillStyle = 'rgba(24, 17, 13, 0.92)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();

  ctx.strokeStyle = highlight ? '#ebbd63' : '#96703c';
  ctx.lineWidth = highlight ? 2.2 : 1.6;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 228, 175, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 2, w - 4, h - 4, Math.max(2, radius - 2));
  ctx.stroke();

  if (rivets) {
    ctx.fillStyle = '#cfa252';
    for (const [rx, ry] of [[x + 7, y + 7], [x + w - 7, y + 7], [x + 7, y + h - 7], [x + w - 7, y + h - 7]]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawVitalBar(ctx, x, y, w, label, value, maxVal, fillColor, iconKind, badge = '') {
  const ratio = Math.max(0, Math.min(1, value / maxVal));
  const valNum = Math.round(value);

  ctx.save();
  ctx.translate(x + 9, y + 9);
  if (iconKind === 'hp') {
    ctx.fillStyle = '#eb5852';
    ctx.beginPath();
    ctx.arc(-2.6, -1.5, 3.7, 0, Math.PI * 2);
    ctx.arc(2.6, -1.5, 3.7, 0, Math.PI * 2);
    ctx.moveTo(-6.2, -0.5);
    ctx.lineTo(0, 6.4);
    ctx.lineTo(6.2, -0.5);
    ctx.fill();
  } else if (iconKind === 'hunger') {
    ctx.fillStyle = '#ebb044';
    ctx.beginPath();
    ctx.ellipse(-1, 0, 5.4, 4.1, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2e6cf';
    ctx.fillRect(3, -1.5, 4, 3);
  } else {
    ctx.fillStyle = '#ff8b3d';
    ctx.beginPath();
    ctx.moveTo(-4, 5);
    ctx.quadraticCurveTo(-4, -3, 0, -6.5);
    ctx.quadraticCurveTo(4, -3, 4, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f3e5c8';
  ctx.fillText(label, x + 22, y + 13);

  if (badge) {
    ctx.fillStyle = '#97e8ad';
    ctx.font = 'bold 10px Georgia, serif';
    ctx.fillText(badge, x + 92, y + 12);
  }

  ctx.textAlign = 'right';
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillStyle = '#fff6e0';
  ctx.fillText(`${valNum}`, x + w, y + 13);

  const barY = y + 17;
  const barH = 9;
  ctx.fillStyle = '#110c09';
  ctx.beginPath();
  ctx.roundRect(x, barY, w, barH, 4);
  ctx.fill();

  if (ratio > 0) {
    ctx.fillStyle = fillColor;
    ctx.beginPath();
    ctx.roundRect(x + 1, barY + 1, Math.max(4, (w - 2) * ratio), barH - 2, 3);
    ctx.fill();
  }
}

function formatCostShort(cost) {
  const tags = { timber: 'T', flint: 'F', reeds: 'R', berries: 'B', meat: 'M' };
  return Object.entries(cost)
    .map(([id, n]) => `${n}${tags[id] || id[0].toUpperCase()}`)
    .join(' ');
}

export function renderHud(ctx, state, width, height, audioMuted = false, hoverId = null) {
  const hitTargets = [];
  const dayInfo = getDayInfo(state.worldTime);

  if (state.mode === 'TITLE') {
    const cardW = 600;
    const cardH = 196;
    const cardX = (width - cardW) / 2;
    const cardY = 24;
    drawWoodPanel(ctx, cardX, cardY, cardW, cardH, 14, true, true);

    // Subtle ember diamond ornament above title
    ctx.fillStyle = '#ff9238';
    ctx.beginPath();
    ctx.moveTo(width / 2, cardY + 12);
    ctx.lineTo(width / 2 + 8, cardY + 20);
    ctx.lineTo(width / 2, cardY + 28);
    ctx.lineTo(width / 2 - 8, cardY + 20);
    ctx.closePath();
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5d284';
    ctx.font = 'bold 42px Georgia, serif';
    ctx.fillText('CINDERVALE', width / 2, cardY + 66);

    ctx.strokeStyle = 'rgba(224, 178, 92, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cardX + 90, cardY + 76);
    ctx.lineTo(cardX + cardW - 90, cardY + 76);
    ctx.stroke();

    ctx.fillStyle = '#e5d6b8';
    ctx.font = 'italic 15px Georgia, serif';
    ctx.fillText('Gather timber & flint. Kindle the hearth. Outlast the highland dusk.', width / 2, cardY + 100);

    const btnW = 230;
    const btnH = 44;
    const btnX = (width - btnW) / 2;
    const btnY = cardY + 126;
    ctx.fillStyle = hoverId === 'play' ? '#d47b31' : '#be6c29';
    ctx.strokeStyle = hoverId === 'play' ? '#ffe094' : '#f7ce7a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(btnX, btnY, btnW, btnH, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff8e3';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText('ENTER THE VALE', width / 2, btnY + 28);
    hitTargets.push({ id: 'play', x: btnX, y: btnY, w: btnW, h: btnH });

    const ctrlText = 'WASD Move  ·  Space Dash  ·  LMB Gather / Strike / Place  ·  E Roast / Stoke  ·  1–8 Satchel  ·  Dock Craft & Build';
    ctx.font = '13px Georgia, serif';
    const barW = Math.min(width - 40, Math.ceil(ctx.measureText(ctrlText).width) + 46);
    const barH = 34;
    const barX = (width - barW) / 2;
    const barY = height - 48;
    drawWoodPanel(ctx, barX, barY, barW, barH, 8, false);
    ctx.fillStyle = '#ead9ba';
    ctx.fillText(ctrlText, width / 2, barY + 21);
    return hitTargets;
  }

  // 1. TOP-LEFT VITALS PLAQUE
  const vx = 16;
  const vy = 14;
  const vw = 266;
  const vh = 132;
  drawWoodPanel(ctx, vx, vy, vw, vh, 10, false, true);

  drawVitalBar(ctx, vx + 14, vy + 10, vw - 28, 'HP', state.player.health, 100, '#dc4b45', 'hp');
  drawVitalBar(ctx, vx + 14, vy + 40, vw - 28, 'HUNGER', state.player.hunger, 100, '#e39a34', 'hunger');
  drawVitalBar(
    ctx,
    vx + 14,
    vy + 70,
    vw - 28,
    'WARMTH',
    state.player.warmth,
    100,
    state.player.warmth < 32 ? '#59b8ea' : '#ef7136',
    'warmth',
    state.player.sheltered ? 'SHELTERED' : '',
  );

  ctx.fillStyle = '#110c09';
  ctx.fillRect(vx + 14, vy + 105, 84, 6);
  ctx.fillStyle = '#63cf82';
  ctx.fillRect(vx + 14, vy + 105, Math.max(2, 84 * (state.player.stamina / 100)), 6);

  const hearthNear = findNearestStructure(state, state.player.x, state.player.y, 'hearth', 320);
  ctx.textAlign = 'right';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.fillStyle = '#e8ca8a';
  const toolName = TOOLS[state.player.equippedTool]?.short || 'Hatchet';
  const rightTag = hearthNear
    ? `HEARTH ${Math.round(hearthNear.fuel)}% · ${toolName.toUpperCase()}`
    : `GEAR: ${toolName.toUpperCase()}`;
  ctx.fillText(rightTag, vx + vw - 14, vy + 113);

  // 2. TOP-CENTER DAY/NIGHT ASTROLABE
  const ax = width / 2 - 128;
  const ay = 14;
  const aw = 256;
  const ah = 60;
  drawWoodPanel(ctx, ax, ay, aw, ah, 10, false, true);

  const ex = ax + 30;
  const ey = ay + 30;
  ctx.fillStyle = dayInfo.isNight || dayInfo.isDusk ? '#18243d' : '#4a6b8a';
  ctx.beginPath();
  ctx.arc(ex, ey, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d8a954';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (dayInfo.isNight || dayInfo.isDusk) {
    ctx.fillStyle = '#e8f1ff';
    ctx.beginPath();
    ctx.arc(ex - 2, ey, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#18243d';
    ctx.beginPath();
    ctx.arc(ex + 3, ey - 2, 6.8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#ffd659';
    ctx.beginPath();
    ctx.arc(ex, ey, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#fae8c0';
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillText(`DAY ${dayInfo.dayNumber} · ${dayInfo.phaseName}`, ax + 56, ay + 25);

  ctx.fillStyle = '#cbbda2';
  ctx.font = '12px Georgia, serif';
  ctx.fillText(`${state.weather.kind}  ·  BUILT ${state.stats.built}  ·  SLAIN ${state.stats.slain}`, ax + 56, ay + 45);

  // 3. TOP-RIGHT PARCHMENT MINIMAP + MUTE BUTTON
  const mapSize = 122;
  const mx = width - mapSize - 16;
  const my = 14;
  drawWoodPanel(ctx, mx, my, mapSize, mapSize, 10, false);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(mx + 4, my + 4, mapSize - 8, mapSize - 8, 7);
  ctx.clip();
  ctx.fillStyle = '#243528';
  ctx.fillRect(mx + 4, my + 4, mapSize - 8, mapSize - 8);

  const scaleX = (mapSize - 8) / WORLD_WIDTH;
  const scaleY = (mapSize - 8) / WORLD_HEIGHT;

  for (const pond of state.world.ponds) {
    ctx.fillStyle = '#2e6a77';
    ctx.beginPath();
    ctx.ellipse(mx + 4 + pond.x * scaleX, my + 4 + pond.y * scaleY, pond.rx * scaleX, pond.ry * scaleY, pond.angle, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of state.world.structures) {
    if (s.kind === 'hearth' && s.fuel > 0) {
      ctx.strokeStyle = 'rgba(255, 178, 72, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx + 4 + s.x * scaleX, my + 4 + s.y * scaleY, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = s.kind === 'hearth' || s.kind === 'brazier' ? '#ffaa44' : '#c7a46b';
    ctx.fillRect(mx + 3 + s.x * scaleX, my + 3 + s.y * scaleY, 3, 3);
  }
  for (const c of state.creatures) {
    ctx.fillStyle = c.kind === 'boar' ? '#e88b5a' : '#ff4747';
    ctx.beginPath();
    ctx.arc(mx + 4 + c.x * scaleX, my + 4 + c.y * scaleY, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#7bf59b';
  ctx.beginPath();
  ctx.arc(mx + 4 + state.player.x * scaleX, my + 4 + state.player.y * scaleY, 3.3, 0, Math.PI * 2);
  ctx.fill();

  // North compass marker
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(240, 214, 152, 0.85)';
  ctx.font = 'bold 9px Georgia, serif';
  ctx.fillText('N', mx + mapSize / 2, my + 14);
  ctx.restore();

  const muteX = mx;
  const muteY = my + mapSize + 6;
  const muteW = 64;
  const muteH = 22;
  drawWoodPanel(ctx, muteX, muteY, muteW, muteH, 6, hoverId === 'mute');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#d7c8ab';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.fillText(audioMuted ? '[M] OFF' : '[M] SFX', muteX + muteW / 2, muteY + 15);
  hitTargets.push({ id: 'mute', x: muteX, y: muteY, w: muteW, h: muteH });

  // 4. RIGHT-SIDE COMPACT BUILD & CRAFT DOCK
  const dockW = 162;
  const dockX = width - dockW - 14;
  let dockY = muteY + muteH + 10;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#e7c682';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.fillText('BUILD', dockX + 4, dockY + 10);
  dockY += 15;

  for (const kind of BUILD_ORDER) {
    const def = STRUCTURES[kind];
    const affordable = canAfford(state, def.cost);
    const active = state.buildKind === kind;
    const hovered = hoverId === `build:${kind}`;
    const rowH = 34;
    drawWoodPanel(ctx, dockX, dockY, dockW, rowH, 7, active || affordable || hovered);
    if (active || hovered) {
      ctx.fillStyle = active ? 'rgba(232, 180, 74, 0.22)' : 'rgba(232, 180, 74, 0.10)';
      ctx.fillRect(dockX + 2, dockY + 2, dockW - 4, rowH - 4);
    }

    drawStructureIcon(ctx, kind, dockX + 18, dockY + 17, 19);
    ctx.textAlign = 'left';
    ctx.fillStyle = affordable || active ? '#fff2d6' : '#8b7d69';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.fillText(def.short, dockX + 35, dockY + 15);

    ctx.fillStyle = affordable ? '#b8e89e' : '#a88473';
    ctx.font = '10px Georgia, serif';
    ctx.fillText(formatCostShort(def.cost), dockX + 35, dockY + 27);

    hitTargets.push({ id: `build:${kind}`, x: dockX, y: dockY, w: dockW, h: rowH });
    dockY += rowH + 4;
  }

  dockY += 4;
  ctx.fillStyle = '#e7c682';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.fillText('CRAFT', dockX + 4, dockY + 10);
  dockY += 15;

  for (const recipe of RECIPES) {
    const check = canCraftRecipe(state, recipe.id);
    const unlocked = Boolean(recipe.tool && state.player.unlockedTools[recipe.tool]);
    const hovered = hoverId === `craft:${recipe.id}`;
    const rowH = 32;
    drawWoodPanel(ctx, dockX, dockY, dockW, rowH, 7, check.ok || hovered);
    if (hovered) {
      ctx.fillStyle = 'rgba(232, 180, 74, 0.10)';
      ctx.fillRect(dockX + 2, dockY + 2, dockW - 4, rowH - 4);
    }

    if (recipe.out) {
      drawItemIcon(ctx, recipe.out.id, dockX + 18, dockY + 16, 18);
    } else {
      drawToolIcon(ctx, recipe.tool, dockX + 18, dockY + 16, 19);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = unlocked ? '#86e39d' : check.ok ? '#fff2d6' : '#8b7d69';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.fillText(unlocked ? `${recipe.short} ✓` : recipe.short, dockX + 35, dockY + 14);

    ctx.fillStyle = check.ok ? '#b8e89e' : '#9c8673';
    ctx.font = '10px Georgia, serif';
    ctx.fillText(unlocked ? 'Equipped / Ready' : formatCostShort(recipe.cost), dockX + 35, dockY + 26);

    hitTargets.push({ id: `craft:${recipe.id}`, x: dockX, y: dockY, w: dockW, h: rowH });
    dockY += rowH + 4;
  }

  // 5. BOTTOM-CENTER 8-SLOT INVENTORY SATCHEL
  const slotSize = 54;
  const gap = 8;
  const totalSlotsW = 8 * slotSize + 7 * gap;
  const sxStart = (width - totalSlotsW) / 2;
  const sy = height - 74;

  const nearHearth = findNearestStructure(state, state.player.x, state.player.y, 'hearth', 135);
  let promptMsg = '';
  if (state.buildKind) {
    promptMsg = `PLACING ${STRUCTURES[state.buildKind].name.toUpperCase()} — LMB PLACE · RMB CANCEL`;
  } else if (nearHearth && hasLitHearthNear(state, 135) && getItemCount(state, 'meat') > 0 && getItemCount(state, 'berries') > 0) {
    promptMsg = '[E] ROAST FEAST AT HEARTHFIRE  ·  [T] TORCH  ·  [TAB] SWAP TOOL';
  } else if (nearHearth) {
    promptMsg = '[E] STOKE HEARTH (+38% FUEL)  ·  [T] TORCH  ·  [TAB] SWAP TOOL';
  } else if (state.player.torchFuel > 0 || getItemCount(state, 'torch') > 0) {
    promptMsg = '[E] GATHER / INTERACT  ·  [T] TOGGLE TORCH  ·  [SPACE] DASH';
  }
  if (promptMsg) {
    ctx.font = 'bold 11px Georgia, serif';
    const pw = Math.min(width - 40, Math.ceil(ctx.measureText(promptMsg).width) + 40);
    drawWoodPanel(ctx, (width - pw) / 2, sy - 30, pw, 23, 6, Boolean(state.buildKind));
    ctx.textAlign = 'center';
    ctx.fillStyle = state.buildKind ? '#ffd670' : '#ead8b6';
    ctx.fillText(promptMsg, width / 2, sy - 14);
  }

  for (let i = 0; i < 8; i += 1) {
    const slot = state.inventory[i];
    const sx = sxStart + i * (slotSize + gap);
    const selected = state.selectedSlot === i || hoverId === `slot:${i}`;
    drawWoodPanel(ctx, sx, sy, slotSize, slotSize, 8, selected);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#bba989';
    ctx.font = 'bold 10px Georgia, serif';
    ctx.fillText(`${i + 1}`, sx + 5, sy + 12);

    if (slot && slot.id && slot.count > 0) {
      drawItemIcon(ctx, slot.id, sx + slotSize / 2, sy + 23, 25);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e7d7b8';
      ctx.font = '10px Georgia, serif';
      ctx.fillText(ITEMS[slot.id].short, sx + slotSize / 2, sy + slotSize - 5);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffe28c';
      ctx.font = 'bold 12px Georgia, serif';
      ctx.fillText(`${slot.count}`, sx + slotSize - 5, sy + 13);
    }

    hitTargets.push({ id: `slot:${i}`, x: sx, y: sy, w: slotSize, h: slotSize });
  }

  // 6. GAME OVER OVERLAY
  if (state.mode === 'GAME_OVER') {
    ctx.fillStyle = 'rgba(10, 12, 16, 0.68)';
    ctx.fillRect(0, 0, width, height);

    const ow = 460;
    const oh = 240;
    const ox = (width - ow) / 2;
    const oy = (height - oh) / 2;
    drawWoodPanel(ctx, ox, oy, ow, oh, 14, true, true);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f28274';
    ctx.font = 'bold 30px Georgia, serif';
    ctx.fillText('THE HEARTH WENT COLD', width / 2, oy + 50);

    ctx.fillStyle = '#e4d6bb';
    ctx.font = '15px Georgia, serif';
    ctx.fillText(state.deathCause || 'Lost to the highland night', width / 2, oy + 82);

    ctx.fillStyle = '#f3d082';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText(
      `Survived to Day ${dayInfo.dayNumber} · Gathered ${state.stats.gathered} · Built ${state.stats.built} · Slain ${state.stats.slain}`,
      width / 2,
      oy + 122,
    );

    const rW = 200;
    const rH = 42;
    const rX = (width - rW) / 2;
    const rY = oy + 160;
    ctx.fillStyle = hoverId === 'restart' ? '#d47b31' : '#b96928';
    ctx.strokeStyle = hoverId === 'restart' ? '#ffe094' : '#f5cb78';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(rX, rY, rW, rH, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff6df';
    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillText('SURVIVE AGAIN', width / 2, rY + 27);
    hitTargets.push({ id: 'restart', x: rX, y: rY, w: rW, h: rH });
  }

  return hitTargets;
}
