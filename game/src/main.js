// Tinkerfall Yard — boot, fixed-step loop, DOM toolbar wiring (v2).
import { W, H, STEP, GRID, PARTS, TOOLS, PRESETS, CHALLENGES, GRAVITIES } from './config.js';
import { stepWorld, containsPoint, makeWeld, makeRope, makePin, wake, aabb, syncTrig } from './physics.js';
import {
  makeWorld, spawnPart, clearDynamic, setGravity, buildPreset, launchCatapult,
  setupChallenge, checkChallenge, blast, lightTNT, updateFuses, updateParticles, snapshot, restore,
} from './world.js';
import { drawWorld } from './render.js';
import { makeInput, takeActions } from './input.js';
import * as sfx from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const world = makeWorld();
const input = makeInput(canvas);

const ui = {
  mode: 'part', partId: 'crate', toolId: 'move',
  angle: 0, snap: false, paused: false, slowmo: false,
  drag: null, linkFrom: null, selected: null, ghost: null,
};
const undoStack = [], redoStack = [];
const MAX_HISTORY = 40;

function pushHistory() {
  undoStack.push(snapshot(world));
  if (undoStack.length > MAX_HISTORY) undoStack.shift();
  redoStack.length = 0;
}

function setStatus(msg) {
  const el = document.getElementById('status');
  if (el) el.textContent = msg;
  const hint = document.getElementById('hint');
  if (hint) hint.textContent = msg;
}

function setGoalText() {
  const c = CHALLENGES.find((v) => v.id === world.challenge);
  document.getElementById('goal-text').textContent = c ? c.goal : '';
}

// ---- toolbar DOM ----
function buildToolbar() {
  const bar = document.getElementById('toolbar');
  bar.innerHTML = '';
  for (const p of PARTS) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'tool'; btn.dataset.part = p.id;
    btn.innerHTML = `<span class="swatch ${p.sw}"></span>${p.label}`;
    btn.addEventListener('click', () => selectPart(p.id));
    bar.appendChild(btn);
  }
  for (const t of TOOLS) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'tool'; btn.dataset.tool = t.id;
    btn.innerHTML = `<span class="swatch sw-tool"></span>${t.label}`;
    btn.addEventListener('click', () => selectTool(t.id));
    bar.appendChild(btn);
  }
  const presets = document.getElementById('presets');
  presets.innerHTML = '';
  for (const p of PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'preset'; btn.dataset.preset = p.id;
    btn.textContent = p.label;
    btn.addEventListener('click', () => { pushHistory(); buildPreset(world, p.id); sfx.pop(); setStatus(`${p.label} built.`); });
    presets.appendChild(btn);
  }
  const chal = document.getElementById('challenge');
  chal.innerHTML = CHALLENGES.map((c) => `<option value="${c.id}">${c.label}</option>`).join('');
  chal.addEventListener('change', () => { pushHistory(); setupChallenge(world, chal.value); setGoalText(); });
  const grav = document.getElementById('gravity');
  grav.innerHTML = GRAVITIES.map((g) => `<option value="${g.id}"${g.id === 'earth' ? ' selected' : ''}>${g.label}</option>`).join('');
  grav.addEventListener('change', () => setGravity(world, grav.value));
  markActive();
}

function markActive() {
  document.querySelectorAll('#toolbar .tool').forEach((el) => {
    const active = (ui.mode === 'part' && el.dataset.part === ui.partId) || (ui.mode === 'tool' && el.dataset.tool === ui.toolId);
    el.classList.toggle('active', !!active);
  });
}
function selectPart(id) { ui.mode = 'part'; ui.partId = id; const p = PARTS.find((v) => v.id === id); ui.angle = p && p.angle ? p.angle : 0; markActive(); sfx.click(); }
function selectTool(id) { ui.mode = 'tool'; ui.toolId = id; ui.linkFrom = null; markActive(); sfx.click(); }

// ---- header buttons ----
function wireButtons() {
  const pauseBtn = document.getElementById('btn-pause');
  pauseBtn.addEventListener('click', () => { ui.paused = !ui.paused; pauseBtn.textContent = ui.paused ? 'Resume' : 'Pause'; });
  document.getElementById('btn-reset').addEventListener('click', () => { pushHistory(); setupChallenge(world, world.challenge); setGoalText(); });
  document.getElementById('btn-clear').addEventListener('click', () => { pushHistory(); clearDynamic(world); setStatus('Yard cleared.'); });
  document.getElementById('btn-undo').addEventListener('click', doUndo);
  document.getElementById('btn-redo').addEventListener('click', doRedo);
  document.getElementById('btn-save').addEventListener('click', () => { localStorage.setItem('tinkerfall-save', snapshot(world)); setStatus('Build saved.'); });
  document.getElementById('btn-load').addEventListener('click', () => {
    const s = localStorage.getItem('tinkerfall-save');
    if (s && restore(world, s)) { setGoalText(); setStatus('Build loaded.'); } else setStatus('No saved build found.');
  });
  const soundBtn = document.getElementById('btn-sound');
  soundBtn.addEventListener('click', () => { sfx.setSoundEnabled(!sfx.soundEnabled()); soundBtn.textContent = sfx.soundEnabled() ? 'Sound: on' : 'Sound: off'; });
  document.getElementById('slowmo').addEventListener('change', (e) => { ui.slowmo = e.target.checked; });
  document.getElementById('btn-launch').addEventListener('click', doLaunch);
}
function doLaunch() { if (launchCatapult(world)) sfx.launch(); else setStatus('Build a catapult first (one-click builds).'); }
function doUndo() { if (!undoStack.length) return; redoStack.push(snapshot(world)); restore(world, undoStack.pop()); setGoalText(); }
function doRedo() { if (!redoStack.length) return; undoStack.push(snapshot(world)); restore(world, redoStack.pop()); setGoalText(); }

// ---- pointer handling ----
function bodyAt(x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.kind === 'ground' || b.kind === 'wall') continue;
    if (containsPoint(b, x, y)) return b;
  }
  return null;
}
function snapVal(v) { return ui.snap ? Math.round(v / GRID) * GRID : v; }
function ghostValid(x, y, p, angle) {
  const probe = { shape: p.shape, x, y, angle, w: p.w || 0, h: p.h || 0, r: p.r || 0, cos: Math.cos(angle), sin: Math.sin(angle) };
  const pa = aabb(probe);
  if (pa[0] < 0 || pa[2] > W || pa[1] < 0 || pa[3] > H) return false;
  for (const b of world.bodies) {
    if (b.kind === 'ground' || b.kind === 'wall') continue;
    const ba = aabb(b);
    if (!(pa[2] < ba[0] || ba[2] < pa[0] || pa[3] < ba[1] || ba[3] < pa[1])) return false;
  }
  return true;
}

function handleDown(x, y) {
  if (ui.mode === 'part') {
    const p = PARTS.find((v) => v.id === ui.partId);
    const gx = snapVal(x), gy = snapVal(y);
    if (ghostValid(gx, gy, p, ui.angle)) {
      pushHistory();
      spawnPart(world, ui.partId, gx, gy, ui.angle);
      sfx.pop();
      ui.drag = { painting: true };
    } else setStatus('No room there — pick a clear spot.');
    return;
  }
  const b = bodyAt(x, y);
  if (ui.toolId === 'move') {
    if (b && b.tnt && lightTNT(world, b)) { sfx.fuse(); setStatus('TNT lit — run!'); return; }
    if (b && b.invMass > 0) { wake(b); ui.drag = { body: b, dx: b.x - x, dy: b.y - y, lx: x, ly: y, vx: 0, vy: 0 }; ui.selected = b; }
  } else if (ui.toolId === 'weld' || ui.toolId === 'rope') {
    if (!b) return;
    if (!ui.linkFrom) { ui.linkFrom = b; ui.selected = b; setStatus('Now click the second part.'); }
    else if (ui.linkFrom !== b) {
      pushHistory();
      world.joints.push(ui.toolId === 'weld' ? makeWeld(ui.linkFrom, b) : makeRope(ui.linkFrom, b));
      ui.linkFrom = null; ui.selected = null; sfx.click();
      setStatus(ui.toolId === 'weld' ? 'Welded.' : 'Roped.');
    }
  } else if (ui.toolId === 'pin') {
    if (b) { pushHistory(); world.joints.push(makePin(b, x, y)); sfx.click(); setStatus('Pinned.'); }
  } else if (ui.toolId === 'blast') {
    pushHistory(); blast(world, x, y); sfx.boom();
  } else if (ui.toolId === 'erase') {
    if (b) { pushHistory(); eraseBody(b); sfx.pop(); }
  }
}
function eraseBody(b) {
  world.bodies = world.bodies.filter((o) => o !== b);
  world.joints = world.joints.filter((j) => j.a !== b && j.b !== b);
}
function handleUp(x, y) {
  if (ui.drag && ui.drag.body) {
    const b = ui.drag.body;
    b.vx = ui.drag.vx; b.vy = ui.drag.vy;
    wake(b);
  }
  ui.drag = null;
}

function handleKey(key) {
  if (key === 'p') { ui.paused = !ui.paused; document.getElementById('btn-pause').textContent = ui.paused ? 'Resume' : 'Pause'; return; }
  if (key === 'l') { doLaunch(); return; }
  if (key === 'g') { ui.snap = !ui.snap; setStatus(ui.snap ? 'Grid snap on.' : 'Grid snap off.'); return; }
  if (key === 'r') ui.angle += Math.PI / 12;
  else if (key === 'q') ui.angle -= Math.PI / 12;
  else if (key === 'e') ui.angle += Math.PI / 12;
  else if (key === 'x') { pushHistory(); blast(world, input.pointer.x, input.pointer.y); sfx.boom(); }
  else if (key === 'f') selectTool('pin');
  else if (key === 'delete' || key === 'backspace') selectTool('erase');
  else if (/^[1-9]$/.test(key)) {
    const n = parseInt(key, 10) - 1;
    const all = [...PARTS.map((p) => ['part', p.id]), ...TOOLS.map((t) => ['tool', t.id])];
    if (all[n]) { if (all[n][0] === 'part') selectPart(all[n][1]); else selectTool(all[n][1]); }
  }
}

// ---- main loop ----
let last = performance.now(), acc = 0, wasWon = false;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (input.wheelDelta) { ui.angle += input.wheelDelta * Math.PI / 24; input.wheelDelta = 0; }
  for (const a of takeActions(input)) {
    if (a.type === 'down') handleDown(a.x, a.y);
    else if (a.type === 'rightdown') { const b = bodyAt(a.x, a.y); if (b) { pushHistory(); eraseBody(b); } }
    else if (a.type === 'up') handleUp(a.x, a.y);
    else if (a.type === 'key') handleKey(a.key);
    else if (a.type === 'undo') doUndo();
    else if (a.type === 'redo') doRedo();
  }
  // drag-paint placement + drag move
  if (ui.drag && ui.drag.painting && input.pointer.down && ui.mode === 'part') {
    const p = PARTS.find((v) => v.id === ui.partId);
    const gx = snapVal(input.pointer.x), gy = snapVal(input.pointer.y);
    if (ghostValid(gx, gy, p, ui.angle)) spawnPart(world, ui.partId, gx, gy, ui.angle);
  }
  if (ui.drag && ui.drag.body) {
    const b = ui.drag.body;
    const tx = input.pointer.x + ui.drag.dx, ty = input.pointer.y + ui.drag.dy;
    ui.drag.vx = (tx - b.x) * 12; ui.drag.vy = (ty - b.y) * 12;
    b.vx = ui.drag.vx; b.vy = ui.drag.vy; wake(b);
  }
  world.drive = (input.keys.has('d') ? 1 : 0) - (input.keys.has('a') ? 1 : 0);
  if (world.drive !== 0) for (const b of world.bodies) if (b.motor) wake(b);
  if (!ui.paused) {
    acc += dt * (ui.slowmo ? 0.3 : 1);
    while (acc >= STEP) {
      stepWorld(world, STEP);
      updateFuses(world, STEP, () => sfx.boom());
      updateParticles(world, STEP);
      acc -= STEP;
    }
    const stars = checkChallenge(world);
    if (stars > 0 && !wasWon) { wasWon = true; sfx.win(); setStatus('Challenge complete! ★★★'); }
    if (!world.won) wasWon = false;
  }
  // ghost
  if (ui.mode === 'part') {
    const p = PARTS.find((v) => v.id === ui.partId);
    const gx = snapVal(input.pointer.x), gy = snapVal(input.pointer.y);
    ui.ghost = { x: gx, y: gy, angle: ui.angle, shape: p.shape, w: p.w, h: p.h, r: p.r, valid: ghostValid(gx, gy, p, ui.angle) };
  } else ui.ghost = null;
  drawWorld(ctx, world, ui);
}

// ---- boot ----
buildToolbar();
wireButtons();
setupChallenge(world, 'free');
setGoalText();
const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(world, shot);
requestAnimationFrame(frame);
