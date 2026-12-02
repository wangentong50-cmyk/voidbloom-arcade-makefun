// Main: the game loop, screen states, canvas scaling and the screenshot
// modes (?shot=start|play|wave|end&seed=N) the maker uses for screenshots.
import { ARENA } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { makeRng } from './random.js';
import { createWorld } from './world.js';
import { createRenderer } from './render.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot');
const seed = Number(params.get('seed') || '20261202');

const audio = createAudio();
const input = createInput(canvas);
const renderer = createRenderer(canvas);
const { world, update, startGame } = createWorld(seed, audio, onEvent);

let dpr = 1;
let cssScale = 1;
let offsetXCss = 0;
let offsetYCss = 0;

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  cssScale = Math.min(window.innerWidth / ARENA.w, window.innerHeight / ARENA.h);
  offsetXCss = (window.innerWidth - ARENA.w * cssScale) / 2;
  offsetYCss = (window.innerHeight - ARENA.h * cssScale) / 2;
}
window.addEventListener('resize', resize);
resize();

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function onEvent(kind, value) {
  if (kind === 'start') announce('Game started. Good luck, pilot.');
  else if (kind === 'wave') announce(`Wave ${value}.`);
  else if (kind === 'waveClear') announce(`Wave ${value} cleared.`);
  else if (kind === 'hit') announce(value > 0 ? `Hit! ${value} lives left.` : 'No lives left.');
  else if (kind === 'over') announce(`Game over. Final score ${value}. Press Enter to play again.`);
}

// --- autopilot: plays the game for the screenshot modes ------------------
function autopilot() {
  const s = input.state;
  const p = world.player;
  if (!p.alive) return;
  // Aim at the nearest enemy; move toward the nearest shard, else strafe.
  let target = null;
  let best = Infinity;
  for (const e of world.enemies) {
    const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
    if (d < best) { best = d; target = e; }
  }
  if (target) { s.aimX = target.x; s.aimY = target.y; }
  let mx = 0, my = 0;
  let shard = null;
  best = Infinity;
  for (const sh of world.shards) {
    const d = (sh.x - p.x) ** 2 + (sh.y - p.y) ** 2;
    if (d < best) { best = d; shard = sh; }
  }
  if (shard) {
    mx = shard.x - p.x; my = shard.y - p.y;
  } else if (target) {
    // Keep some distance and strafe around the target.
    const dx = p.x - target.x, dy = p.y - target.y;
    const d = Math.hypot(dx, dy) || 1;
    const want = 200;
    const radial = (d - want) / 60;
    mx = (dx / d) * radial + (-dy / d) * 0.7;
    my = (dy / d) * radial + (dx / d) * 0.7;
  }
  const l = Math.hypot(mx, my);
  if (l > 0.01) { s.moveX = mx / l; s.moveY = my / l; }
  else { s.moveX = 0; s.moveY = 0; }
  // Dash away when something is right on top of us.
  if (target && best < 70 * 70 && p.dashCooldown <= 0) s.dashQueued = true;
}

// Simulate `seconds` of real play at 60 steps a second. If the autopilot
// dies, restart and keep going: a screenshot wants a busy mid-game frame.
function simulate(seconds) {
  const step = 1 / 60;
  let left = seconds;
  while (left > 0) {
    if (world.state !== 'playing') startGame();
    autopilot();
    update(step, input);
    left -= step;
  }
  if (world.state !== 'playing') {
    startGame();
    for (let i = 0; i < 8 * 60; i++) { autopilot(); update(step, input); }
  }
}

function stageGameOver() {
  startGame();
  world.score = 12480;
  world.wave = 7;
  world.kills = 143;
  world.best = Math.max(world.best, 12480);
  world.lives = 0;
  world.player.alive = false;
  world.enemies = [];
  world.shards = [];
  world.bullets = [];
  world.state = 'over';
  world.time = 42;
}

if (shotMode === 'start') {
  world.state = 'title';
  world.time = 3;
} else if (shotMode === 'play') {
  simulate(26);
} else if (shotMode === 'wave') {
  simulate(46);
} else if (shotMode === 'end') {
  stageGameOver();
}

// --- the loop ------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;

  const s = input.state;
  if (input.consumeMute()) {
    const muted = audio.toggleMute();
    announce(muted ? 'Sound muted.' : 'Sound on.');
  }
  if (input.consumePause() && world.state === 'playing') {
    world.state = 'paused';
    audio.stopMusic();
    announce('Paused.');
  } else if (input.consumePause() && world.state === 'paused') {
    world.state = 'playing';
    audio.startMusic(world.wave);
    announce('Resumed.');
  }

  if (world.state === 'title' && input.consumeConfirm()) {
    audio.unlock();
    startGame();
  } else if (world.state === 'over' && input.consumeConfirm()) {
    audio.unlock();
    startGame();
  } else if (world.state === 'playing') {
    // Mouse position from CSS pixels into arena coordinates.
    s.aimX = (s.mouseX - offsetXCss) / cssScale;
    s.aimY = (s.mouseY - offsetYCss) / cssScale;
    // Idle mouse: aim where the ship points. Keeps keyboard-only play sane.
    if (s.aimX < 0 || s.aimX > ARENA.w || s.aimY < 0 || s.aimY > ARENA.h) {
      s.aimX = world.player.x + Math.cos(world.player.angle) * 100;
      s.aimY = world.player.y + Math.sin(world.player.angle) * 100;
    }
    update(dt, input);
  } else if (world.state === 'title' || world.state === 'paused') {
    world.time += dt;
  }
  input.consumeDash();
  input.consumeConfirm();

  renderer.render(world, cssScale * dpr, offsetXCss * dpr, offsetYCss * dpr);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
