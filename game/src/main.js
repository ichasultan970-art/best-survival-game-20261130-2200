// Browser entrypoint: canvas sizing, fixed-timestep game loop, ?shot= staging, and ARIA status updates.

import { STEP } from './config.js';
import { createAudioEngine } from './audio.js';
import { renderHud } from './hud.js';
import { createInputController } from './input.js';
import { createRenderer } from './renderer.js';
import { stageShot } from './shots.js';
import { createGameState, stepSimulation } from './simulation.js';
import { getDayInfo } from './weather.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed') || '1');
const seed = Number.isFinite(seedParam) && seedParam > 0 ? Math.floor(seedParam) : 1;

const audio = createAudioEngine();
const renderer = createRenderer();

let state = createGameState(seed, 'TITLE');
let hitTargets = [];
const viewSize = { width: 1280, height: 720 };

const input = createInputController(canvas, () => ({
  state,
  audio,
  hitTargets,
  viewSize,
}));

function syncCanvasSize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(640, window.innerWidth || 1280);
  const h = Math.max(480, window.innerHeight || 720);
  viewSize.width = w;
  viewSize.height = h;
  const targetW = Math.round(w * dpr);
  const targetH = Math.round(h * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

syncCanvasSize();
window.addEventListener('resize', syncCanvasSize);

if (shotName) {
  state = stageShot(shotName, seed, input);
}

function renderFrame() {
  syncCanvasSize();
  renderer.renderScene(ctx, state, viewSize.width, viewSize.height, input);
  hitTargets = renderHud(ctx, state, viewSize.width, viewSize.height, audio.isMuted(), input.hoverId);
}

if (shotName) {
  renderFrame();
  window.__SHOT_READY = shotName;
} else {
  let lastTime = performance.now();
  let accumulator = 0;
  let statusTimer = 0;

  const tick = (now) => {
    const frameDt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    accumulator += frameDt;

    while (accumulator >= STEP) {
      stepSimulation(state, input, STEP, audio, viewSize.width, viewSize.height);
      accumulator -= STEP;
    }

    renderFrame();

    statusTimer += frameDt;
    if (statusTimer >= 0.8 && statusEl) {
      statusTimer = 0;
      const d = getDayInfo(state.worldTime);
      statusEl.textContent = `Day ${d.dayNumber} ${d.phaseName}, HP ${Math.round(state.player.health)}, Hunger ${Math.round(state.player.hunger)}, Warmth ${Math.round(state.player.warmth)}`;
    }

    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
