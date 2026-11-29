// Tinkerfall Yard — keyboard + pointer input, queued one-shot actions (v2).
import { W, H } from './config.js';

export function makeInput(canvas) {
  const input = {
    keys: new Set(), actions: [],
    pointer: { x: W / 2, y: H / 2, down: false, rightDown: false },
    wheelDelta: 0,
  };
  function toWorld(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  }
  canvas.addEventListener('pointermove', (e) => {
    const p = toWorld(e); input.pointer.x = p.x; input.pointer.y = p.y;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const p = toWorld(e); input.pointer.x = p.x; input.pointer.y = p.y;
    if (e.button === 2) { input.pointer.rightDown = true; input.actions.push({ type: 'rightdown', x: p.x, y: p.y }); }
    else { input.pointer.down = true; input.actions.push({ type: 'down', x: p.x, y: p.y }); }
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointerup', (e) => {
    const p = toWorld(e);
    if (e.button === 2) input.pointer.rightDown = false;
    else { input.pointer.down = false; input.actions.push({ type: 'up', x: p.x, y: p.y }); }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); input.wheelDelta += Math.sign(e.deltaY); }, { passive: false });
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { input.actions.push({ type: e.shiftKey ? 'redo' : 'undo' }); e.preventDefault(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'y') { input.actions.push({ type: 'redo' }); e.preventDefault(); return; }
    input.keys.add(k);
    input.actions.push({ type: 'key', key: k });
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.key.toLowerCase()));
  return input;
}

export function takeActions(input) {
  const a = input.actions; input.actions = []; return a;
}
