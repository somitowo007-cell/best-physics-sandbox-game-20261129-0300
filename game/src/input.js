// Keyboard and pointer input. Held keys give the motor drive direction; one-shot
// presses (pause, rotate, undo, tools…) are queued as named actions and taken once
// by the loop, so a press between two frames is never lost and never counted twice.
// Pointer events carry canvas coordinates already converted to yard coordinates.

export function createInput(canvas, toWorld) {
  const held = new Set();
  const actions = [];
  const pointer = {
    x: 640, y: 360, down: false, rightDown: false,
    justDown: false, justRight: false, moved: false,
  };

  function queue(name) { actions.push(name); }

  window.addEventListener('keydown', (event) => {
    const code = event.code;
    if (event.ctrlKey || event.metaKey) {
      if (code === 'KeyZ') { queue(event.shiftKey ? 'redo' : 'undo'); event.preventDefault(); }
      if (code === 'KeyY') { queue('redo'); event.preventDefault(); }
      if (code === 'KeyS') { queue('save'); event.preventDefault(); }
      return;
    }
    held.add(code);
    if (event.repeat) return;
    if (code === 'KeyP' || code === 'Space') queue('pause');
    else if (code === 'KeyR') queue('rotate');
    else if (code === 'KeyQ') queue('rotate-left');
    else if (code === 'KeyE') queue('rotate-right');
    else if (code === 'KeyG') queue('snap');
    else if (code === 'KeyL') queue('launch');
    else if (code === 'KeyX') queue('blast-here');
    else if (code === 'KeyF') queue('pin-here');
    else if (code === 'KeyM') queue('mute');
    else if (code === 'Delete' || code === 'Backspace') queue('erase-here');
    else if (code === 'Escape') queue('cancel');
    else if (/^Digit[0-9]$/.test(code)) queue('tool-' + code.slice(5));
    else return;
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  function updatePointer(event) {
    const p = toWorld(event.clientX, event.clientY);
    pointer.x = p.x; pointer.y = p.y; pointer.moved = true;
  }

  canvas.addEventListener('pointermove', updatePointer);
  canvas.addEventListener('pointerdown', (event) => {
    updatePointer(event);
    canvas.setPointerCapture(event.pointerId);
    if (event.button === 2) { pointer.rightDown = true; pointer.justRight = true; }
    else { pointer.down = true; pointer.justDown = true; }
  });
  canvas.addEventListener('pointerup', (event) => {
    if (event.button === 2) pointer.rightDown = false;
    else pointer.down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    queue(event.deltaY > 0 ? 'rotate-right' : 'rotate-left');
  }, { passive: false });

  return {
    pointer,
    /** -1 for A/←, 1 for D/→, 0 for neither or both. Drives motor wheels. */
    drive() {
      const left = held.has('KeyA') || held.has('ArrowLeft');
      const right = held.has('KeyD') || held.has('ArrowRight');
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    takeActions() {
      const taken = actions.slice();
      actions.length = 0;
      return taken;
    },
    /** Clear per-frame pointer edges after the loop has read them. */
    endFrame() {
      pointer.justDown = false;
      pointer.justRight = false;
      pointer.moved = false;
    },
  };
}
