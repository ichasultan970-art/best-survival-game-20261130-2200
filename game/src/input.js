// Keyboard and mouse input handling, hover tracking, hold-to-swing, and HUD click dispatch.

import { BUILD_ORDER } from './config.js';
import { cancelBuildMode, craftRecipe, enterBuildMode, useInventorySlot } from './crafting.js';
import { cycleEquippedTool, performInteract, performPrimaryAction, startNewGame, toggleTorch } from './simulation.js';

export function createInputController(canvas, getContextRefs) {
  const input = {
    keys: { w: false, a: false, s: false, d: false, shift: false },
    mouseX: 640,
    mouseY: 360,
    mouseDown: false,
    mouseMoved: false,
    hoverId: null,
    dashPressed: false,
    slotPressed: -1,
  };

  function getScaledCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? canvas.clientWidth / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.clientHeight / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  function findHoverTarget(pt, hitTargets) {
    for (let i = hitTargets.length - 1; i >= 0; i -= 1) {
      const t = hitTargets[i];
      if (pt.x >= t.x && pt.x <= t.x + t.w && pt.y >= t.y && pt.y <= t.y + t.h) {
        return t.id;
      }
    }
    return null;
  }

  function handleHudAction(id, state, audio) {
    if (id === 'play' || id === 'restart') {
      startNewGame(state);
      return true;
    }
    if (id === 'mute') {
      audio.toggleMute();
      return true;
    }
    if (id.startsWith('build:')) {
      enterBuildMode(state, id.slice(6));
      return true;
    }
    if (id.startsWith('craft:')) {
      craftRecipe(state, id.slice(6), audio);
      return true;
    }
    if (id.startsWith('slot:')) {
      const idx = Number(id.slice(5));
      useInventorySlot(state, idx, audio);
      return true;
    }
    return false;
  }

  window.addEventListener('keydown', (e) => {
    const { state, audio } = getContextRefs();
    audio.unlock();
    const k = e.key.toLowerCase();

    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k)) {
      e.preventDefault();
    }

    if (k === 'w' || k === 'arrowup') input.keys.w = true;
    else if (k === 's' || k === 'arrowdown') input.keys.s = true;
    else if (k === 'a' || k === 'arrowleft') input.keys.a = true;
    else if (k === 'd' || k === 'arrowright') input.keys.d = true;
    else if (k === 'shift') input.keys.shift = true;
    else if (k === ' ') {
      if (state.mode === 'TITLE' || state.mode === 'GAME_OVER') {
        startNewGame(state);
      } else {
        input.dashPressed = true;
      }
    } else if (k === 'enter') {
      if (state.mode === 'TITLE' || state.mode === 'GAME_OVER') {
        startNewGame(state);
      }
    } else if (k === 'e') {
      performInteract(state, audio);
    } else if (k === 't') {
      toggleTorch(state, audio);
    } else if (k === 'tab') {
      cycleEquippedTool(state);
    } else if (k === 'm') {
      audio.toggleMute();
    } else if (k === 'q') {
      enterBuildMode(state, 'hearth');
    } else if (k === 'b') {
      const idx = BUILD_ORDER.indexOf(state.buildKind);
      enterBuildMode(state, BUILD_ORDER[(idx + 1) % BUILD_ORDER.length]);
    } else if (k === 'escape') {
      cancelBuildMode(state);
    } else if (k >= '1' && k <= '8') {
      input.slotPressed = Number(k) - 1;
    }
  });

  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'w' || k === 'arrowup') input.keys.w = false;
    else if (k === 's' || k === 'arrowdown') input.keys.s = false;
    else if (k === 'a' || k === 'arrowleft') input.keys.a = false;
    else if (k === 'd' || k === 'arrowright') input.keys.d = false;
    else if (k === 'shift') input.keys.shift = false;
  });

  window.addEventListener('blur', () => {
    input.mouseDown = false;
    input.keys.w = false;
    input.keys.a = false;
    input.keys.s = false;
    input.keys.d = false;
    input.keys.shift = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    const { hitTargets } = getContextRefs();
    const pt = getScaledCoords(e.clientX, e.clientY);
    input.mouseX = pt.x;
    input.mouseY = pt.y;
    input.mouseMoved = true;
    input.hoverId = findHoverTarget(pt, hitTargets);
    canvas.style.cursor = input.hoverId ? 'pointer' : 'crosshair';
  });

  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const { state } = getContextRefs();
    cancelBuildMode(state);
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) input.mouseDown = false;
  });

  canvas.addEventListener('mousedown', (e) => {
    const { state, audio, hitTargets, viewSize } = getContextRefs();
    audio.unlock();
    const pt = getScaledCoords(e.clientX, e.clientY);
    input.mouseX = pt.x;
    input.mouseY = pt.y;
    input.hoverId = findHoverTarget(pt, hitTargets);

    if (e.button === 2) {
      cancelBuildMode(state);
      return;
    }
    if (e.button !== 0) return;

    if (input.hoverId && handleHudAction(input.hoverId, state, audio)) {
      return;
    }

    if (state.mode === 'PLAY') {
      if (!state.buildKind) input.mouseDown = true;
      const worldX = state.camera.x + (pt.x - viewSize.width / 2);
      const worldY = state.camera.y + (pt.y - viewSize.height / 2);
      performPrimaryAction(state, worldX, worldY, audio);
    }
  });

  return input;
}
