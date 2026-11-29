// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps, and the renderer paints what is there. This file also wires the
// DOM toolbar (tools, presets, challenges, gravity) to the world — the canvas
// stays a pure view of the simulation.
//
// ?shot=build|motion|collapse|result stages that scene instead of running the
// loop, paints it twice and sets window.__shotReady for a screenshot.

import { CHALLENGES, GRAVITIES, PARTS, SAVE_KEY, STEP, TOOLS } from './config.js';
import { createWorld } from './world.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { overlapsAny, pickBody, wake } from './physics.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld();
const renderer = createRenderer(canvas);
const audio = createAudio();

function announce(message) {
  if (status) status.textContent = message;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, { ghost: scene.ghost || null, ghostOk: scene.ghostOk !== false, mouse: { x: 0, y: 0 } });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, renderer.toWorld);
  const state = world.state;

  let tool = 'hand';
  let ghostAngle = 0;
  let snap = false;
  let drag = null;          // {body, dx, dy} while hauling a part
  let linkFrom = null;      // first body picked by weld/rope tools
  let lastPaintAt = null;   // last spawn position while drag-painting parts
  let wasWon = false;

  const undoStack = [];
  const redoStack = [];
  function remember() {
    undoStack.push(world.snapshot());
    if (undoStack.length > 60) undoStack.shift();
    redoStack.length = 0;
  }
  function undo() {
    if (!undoStack.length) { world.say('Nothing to undo.'); return; }
    redoStack.push(world.snapshot());
    world.restore(undoStack.pop());
    drag = null; linkFrom = null;
  }
  function redo() {
    if (!redoStack.length) { world.say('Nothing to redo.'); return; }
    undoStack.push(world.snapshot());
    world.restore(redoStack.pop());
    drag = null; linkFrom = null;
  }

  // ---- Toolbar (built from config so the page and the game can never disagree) ----
  const toolbar = document.getElementById('toolbar');
  const toolButtons = new Map();
  for (const t of TOOLS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tool';
    btn.dataset.tool = t.id;
    btn.title = t.hint;
    btn.innerHTML = `<span class="swatch sw-${t.part ? PARTS[t.part].material : 'tool'}"></span>${t.label}`;
    btn.addEventListener('click', () => setTool(t.id));
    toolbar.appendChild(btn);
    toolButtons.set(t.id, btn);
  }
  const hint = document.getElementById('hint');
  function setTool(id) {
    tool = id;
    linkFrom = null;
    ghostAngle = 0;
    for (const [key, btn] of toolButtons) btn.classList.toggle('active', key === id);
    const spec = TOOLS.find((t) => t.id === id);
    if (hint && spec) hint.textContent = spec.hint;
    audio.click();
  }
  setTool('hand');

  const presets = document.getElementById('presets');
  for (const [id, label] of [['tower', 'Tower'], ['bridge', 'Bridge'], ['cart', 'Cart'], ['catapult', 'Catapult'], ['castle', 'Castle']]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset';
    btn.textContent = label;
    btn.addEventListener('click', () => { remember(); world.presets[id](); audio.pop(); });
    presets.appendChild(btn);
  }

  const challengeSelect = document.getElementById('challenge');
  for (const c of CHALLENGES) {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.label;
    challengeSelect.appendChild(opt);
  }
  const goalText = document.getElementById('goal-text');
  challengeSelect.addEventListener('change', () => {
    remember();
    world.setupChallenge(challengeSelect.value);
    wasWon = false;
    const c = CHALLENGES.find((x) => x.id === challengeSelect.value);
    if (goalText && c) goalText.textContent = c.goal;
    announce(`Challenge: ${c ? c.label : ''}. ${c ? c.goal : ''}`);
  });

  const gravitySelect = document.getElementById('gravity');
  for (const g of GRAVITIES) {
    const opt = document.createElement('option');
    opt.value = String(g.g);
    opt.textContent = g.label;
    if (g.id === 'earth') opt.selected = true;
    gravitySelect.appendChild(opt);
  }
  gravitySelect.addEventListener('change', () => {
    state.gravity = Number(gravitySelect.value);
    for (const b of state.bodies) wake(b);
    world.say(`Gravity: ${gravitySelect.options[gravitySelect.selectedIndex].text}`);
  });

  const pauseBtn = document.getElementById('btn-pause');
  function togglePause() {
    state.paused = !state.paused;
    pauseBtn.textContent = state.paused ? 'Play' : 'Pause';
    announce(state.paused ? 'Paused.' : 'Playing.');
  }
  pauseBtn.addEventListener('click', togglePause);
  document.getElementById('btn-reset').addEventListener('click', () => {
    remember();
    world.setupChallenge(challengeSelect.value);
    wasWon = false;
  });
  document.getElementById('btn-clear').addEventListener('click', () => {
    remember();
    state.bodies = state.bodies.filter((b) => b.kind === 'ground');
    state.joints = [];
    world.say('Yard cleared. The ground stays; your dignity is optional.');
  });
  document.getElementById('btn-undo').addEventListener('click', undo);
  document.getElementById('btn-redo').addEventListener('click', redo);
  document.getElementById('btn-launch').addEventListener('click', () => {
    if (world.launchCatapult()) audio.launch();
  });
  document.getElementById('btn-save').addEventListener('click', () => {
    try {
      window.localStorage.setItem(SAVE_KEY, world.snapshot());
      world.say('Build saved in this browser.');
    } catch { world.say('Saving is unavailable in this browser.'); }
  });
  document.getElementById('btn-load').addEventListener('click', () => {
    try {
      const saved = window.localStorage.getItem(SAVE_KEY);
      if (saved) { remember(); world.restore(saved); }
      else world.say('No saved build yet — press Save first.');
    } catch { world.say('Loading is unavailable in this browser.'); }
  });
  const soundBtn = document.getElementById('btn-sound');
  soundBtn.addEventListener('click', () => {
    audio.setMuted(!audio.isMuted());
    soundBtn.textContent = audio.isMuted() ? 'Sound: off' : 'Sound: on';
  });
  document.getElementById('slowmo').addEventListener('change', (event) => {
    state.timeScale = event.target.checked ? 0.35 : 1;
  });

  // ---- Pointer tools ----
  function snapped(x, y) {
    if (!snap) return { x, y };
    return { x: Math.round(x / 26) * 26, y: Math.round(y / 26) * 26 };
  }

  function ghostFor(x, y) {
    const spec = TOOLS.find((t) => t.id === tool);
    if (!spec || !spec.part) return null;
    const part = PARTS[spec.part];
    const pos = snapped(x, y);
    return {
      kind: spec.part, material: part.material, shape: part.shape,
      w: part.w || 0, h: part.h || 0, r: part.r || 0,
      x: pos.x, y: pos.y,
      angle: part.angle !== undefined && ghostAngle === 0 ? part.angle : ghostAngle,
      hitFlash: 0, fuse: -1, pinned: !!part.fixed,
    };
  }

  function placeAt(x, y) {
    const ghost = ghostFor(x, y);
    if (!ghost) return;
    if (overlapsAny(state.bodies, ghost)) { world.say('No room there — that spot overlaps something solid.'); return; }
    const body = world.spawnPart(ghost.kind, ghost.x, ghost.y, ghost.angle);
    if (body) audio.pop();
  }

  function handlePointer() {
    const p = input.pointer;
    if (p.justRight) {
      const body = pickBody(state.bodies, p.x, p.y);
      if (body) { remember(); world.removeBody(body); audio.click(); }
      return;
    }
    if (!p.justDown && !(p.down && lastPaintAt)) {
      if (!p.down) { drag = null; lastPaintAt = null; }
      return;
    }
    const spec = TOOLS.find((t) => t.id === tool);
    if (spec && spec.part) {
      if (p.justDown) remember();
      // Drag-paint: keep placing while the button is held and the mouse moved on.
      if (p.justDown || (lastPaintAt && Math.hypot(p.x - lastPaintAt.x, p.y - lastPaintAt.y) > 56)) {
        placeAt(p.x, p.y);
        lastPaintAt = { x: p.x, y: p.y };
      }
      return;
    }
    if (!p.justDown) return;
    const body = pickBody(state.bodies, p.x, p.y);
    if (tool === 'hand') {
      if (body && body.explosive && world.lightFuse(body)) { audio.fuse(); return; }
      if (body && !body.pinned) {
        drag = { body, dx: body.x - p.x, dy: body.y - p.y };
        wake(body);
      }
    } else if (tool === 'weld' || tool === 'rope') {
      if (!body) return;
      if (!linkFrom) { linkFrom = body; world.say(tool === 'weld' ? 'Now click the part to weld it to.' : 'Now click the other end of the rope.'); }
      else if (linkFrom !== body) {
        remember();
        if (tool === 'weld') world.weld(linkFrom, body);
        else world.rope(linkFrom, body);
        linkFrom = null;
        audio.click();
      }
    } else if (tool === 'pin') {
      if (body) {
        remember();
        body.pinned = !body.pinned;
        body.vx = 0; body.vy = 0; body.va = 0;
        wake(body);
        world.say(body.pinned ? 'Pinned in place.' : 'Unpinned — gravity resumes.');
        audio.click();
      }
    } else if (tool === 'blast') {
      world.explode(p.x, p.y, 210, 26);
      audio.boom();
    } else if (tool === 'erase') {
      if (body) { remember(); world.removeBody(body); audio.click(); }
    }
  }

  function handleActions() {
    for (const action of input.takeActions()) {
      if (action === 'pause') togglePause();
      else if (action === 'rotate') ghostAngle += Math.PI / 12;
      else if (action === 'rotate-left') ghostAngle -= Math.PI / 12;
      else if (action === 'rotate-right') ghostAngle += Math.PI / 12;
      else if (action === 'snap') { snap = !snap; world.say(snap ? 'Grid snap on (G).' : 'Grid snap off.'); }
      else if (action === 'launch') { if (world.launchCatapult()) audio.launch(); }
      else if (action === 'undo') undo();
      else if (action === 'redo') redo();
      else if (action === 'save') document.getElementById('btn-save').click();
      else if (action === 'mute') soundBtn.click();
      else if (action === 'cancel') { linkFrom = null; drag = null; }
      else if (action === 'blast-here') { world.explode(input.pointer.x, input.pointer.y, 210, 26); audio.boom(); }
      else if (action === 'pin-here') {
        const body = pickBody(state.bodies, input.pointer.x, input.pointer.y);
        if (body) { remember(); body.pinned = !body.pinned; wake(body); }
      } else if (action === 'erase-here') {
        const body = pickBody(state.bodies, input.pointer.x, input.pointer.y);
        if (body) { remember(); world.removeBody(body); }
      } else if (action.startsWith('tool-')) {
        const index = Number(action.slice(5));
        if (index >= 1 && index <= 9 && TOOLS[index - 1]) setTool(TOOLS[index - 1].id);
        else if (index === 0 && TOOLS[9]) setTool(TOOLS[9].id);
      }
    }
  }

  let accumulator = 0;
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handlePointer();

    const dragTarget = drag ? { body: drag.body, x: input.pointer.x + drag.dx, y: input.pointer.y + drag.dy } : null;
    if (!input.pointer.down) drag = null;

    while (accumulator >= STEP) {
      const events = world.step(STEP, dragTarget, input.drive());
      for (const ev of events) {
        if (ev.type === 'impact') audio.thud(ev.strength);
        else if (ev.type === 'explosion') audio.boom();
      }
      accumulator -= STEP;
    }
    if (state.won && !wasWon) { wasWon = true; audio.win(); announce('Challenge complete!'); }

    const ghost = ghostFor(input.pointer.x, input.pointer.y);
    renderer.draw(state, {
      ghost,
      ghostOk: ghost ? !overlapsAny(state.bodies, ghost) : true,
      snap,
      mouse: input.pointer,
      linkFrom,
      hoverBody: tool === 'hand' || tool === 'erase' || tool === 'pin' ? pickBody(state.bodies, input.pointer.x, input.pointer.y) : null,
    });
    input.endFrame();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !state.paused) togglePause();
  });
  canvas.addEventListener('pointerdown', () => audio.unlock(), { once: true });

  if (goalText) goalText.textContent = CHALLENGES[0].goal;
  announce('Tinkerfall Yard. Pick a part from the toolbar and click the yard to place it.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
