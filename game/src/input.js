// Input: keyboard + mouse, with one job — tell the game what the player
// is doing this frame, and nothing else.
export function createInput(canvas) {
  const keys = new Set();
  const state = {
    moveX: 0,
    moveY: 0,
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    dashQueued: false,
    pauseQueued: false,
    muteQueued: false,
    confirmQueued: false, // Enter / click to start or restart
    anyKey: false,
  };

  const updateMove = () => {
    let x = 0, y = 0;
    if (keys.has('arrowleft') || keys.has('a')) x -= 1;
    if (keys.has('arrowright') || keys.has('d')) x += 1;
    if (keys.has('arrowup') || keys.has('w')) y -= 1;
    if (keys.has('arrowdown') || keys.has('s')) y += 1;
    if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    state.moveX = x;
    state.moveY = y;
  };

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    state.anyKey = true;
    if (k === ' ' || k === 'shift') state.dashQueued = true;
    if (k === 'p' || k === 'escape') state.pauseQueued = true;
    if (k === 'm') state.muteQueued = true;
    if (k === 'enter') state.confirmQueued = true;
    updateMove();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.key.toLowerCase());
    updateMove();
  });
  window.addEventListener('blur', () => { keys.clear(); updateMove(); });

  const trackMouse = (e) => {
    const r = canvas.getBoundingClientRect();
    state.mouseX = e.clientX - r.left;
    state.mouseY = e.clientY - r.top;
  };
  canvas.addEventListener('mousemove', trackMouse);
  canvas.addEventListener('mousedown', (e) => {
    trackMouse(e);
    state.mouseDown = true;
    state.confirmQueued = true;
    if (e.button === 2) state.dashQueued = true;
  });
  window.addEventListener('mouseup', () => { state.mouseDown = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Touch: drag to move, the ship fires on its own. Kept minimal — this is
  // a desktop-browser game, but a stray touch should not break it.
  canvas.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    state.mouseX = t.clientX; state.mouseY = t.clientY;
    state.confirmQueued = true;
    e.preventDefault();
  }, { passive: false });

  return {
    state,
    consumeDash() { const v = state.dashQueued; state.dashQueued = false; return v; },
    consumePause() { const v = state.pauseQueued; state.pauseQueued = false; return v; },
    consumeMute() { const v = state.muteQueued; state.muteQueued = false; return v; },
    consumeConfirm() { const v = state.confirmQueued; state.confirmQueued = false; return v; },
  };
}
