// Entities: everything that moves in the arena. Factories make them, the
// update functions move them; world.js decides what they mean.
import { ARENA, ENEMIES, PLAYER } from './config.js';
import { clamp, dist2 } from './random.js';

export function makePlayer() {
  return {
    x: ARENA.w / 2, y: ARENA.h / 2,
    vx: 0, vy: 0,
    angle: -Math.PI / 2,
    radius: PLAYER.radius,
    fireTimer: 0,
    dashTimer: 0, dashCooldown: 0,
    dashX: 0, dashY: 0,
    invulnerable: 0,
    alive: true,
  };
}

export function makeEnemy(type, x, y, rng, wave) {
  const def = ENEMIES[type];
  const hpBonus = type === 'splitter' ? Math.floor(wave / 4) : 0;
  return {
    type, x, y,
    vx: 0, vy: 0,
    angle: rng.angle(),
    radius: def.radius,
    hp: def.hp + hpBonus,
    maxHp: def.hp + hpBonus,
    speed: def.speed * (1 + Math.min(wave - 1, 8) * 0.05),
    score: def.score,
    shards: def.shards,
    color: def.color,
    shape: def.shape,
    // per-type behaviour clocks
    lungeTimer: rng.range(1.2, 2.4),
    lungeState: 0, // 0 drift, 1 telegraph, 2 lunge
    shootTimer: rng.range(1.5, 3),
    spin: rng.range(-2, 2),
    flash: 0,
    spawnAge: 0, // fades in, harmless while < 0.4s
  };
}

export function makeBullet(x, y, angle, speed, damage, friendly) {
  return {
    x, y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: 4,
    damage,
    friendly,
    life: 1.1,
  };
}

export function makeShard(x, y, rng) {
  const a = rng.angle();
  return {
    x, y,
    vx: Math.cos(a) * rng.range(30, 90),
    vy: Math.sin(a) * rng.range(30, 90),
    radius: 6,
    value: 1,
    life: 7,
    bob: rng.range(0, Math.PI * 2),
  };
}

export function makePowerup(x, y, kind) {
  return { x, y, vx: 0, vy: 18, radius: 13, kind, life: 9, bob: 0 };
}

export function makeParticle(x, y, color, count, speed, life, size) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.3 + Math.random() * 0.7);
    parts.push({
      x, y,
      vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      radius: size * (0.5 + Math.random()),
      color,
      life: life * (0.6 + Math.random() * 0.4),
      maxLife: life,
    });
  }
  return parts;
}

export function makePopup(x, y, text, color) {
  return { x, y, text, color, life: 0.9, maxLife: 0.9 };
}

// --- updates -------------------------------------------------------------

export function updatePlayer(p, input, dt, audio) {
  if (!p.alive) return;
  const s = input.state;
  if (p.dashTimer > 0) {
    p.dashTimer -= dt;
    p.vx = p.dashX * PLAYER.dashSpeed;
    p.vy = p.dashY * PLAYER.dashSpeed;
  } else {
    p.vx += s.moveX * PLAYER.accel * dt;
    p.vy += s.moveY * PLAYER.accel * dt;
    const damp = Math.exp(-PLAYER.drag * dt);
    p.vx *= damp; p.vy *= damp;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > PLAYER.maxSpeed) { p.vx *= PLAYER.maxSpeed / sp; p.vy *= PLAYER.maxSpeed / sp; }
  }
  p.x = clamp(p.x + p.vx * dt, p.radius, ARENA.w - p.radius);
  p.y = clamp(p.y + p.vy * dt, p.radius, ARENA.h - p.radius);
  // aimX/aimY are arena coordinates (main.js converts the mouse); fall back
  // to the raw mouse position when no conversion ran (e.g. tests).
  const ax = s.aimX ?? s.mouseX;
  const ay = s.aimY ?? s.mouseY;
  p.angle = Math.atan2(ay - p.y, ax - p.x);
  if (p.dashCooldown > 0) p.dashCooldown -= dt;
  if (p.invulnerable > 0) p.invulnerable -= dt;
  if (p.fireTimer > 0) p.fireTimer -= dt;
}

export function tryDash(p, input, audio) {
  if (!p.alive || p.dashCooldown > 0 || p.dashTimer > 0) return false;
  let dx = input.state.moveX, dy = input.state.moveY;
  if (dx === 0 && dy === 0) { dx = Math.cos(p.angle); dy = Math.sin(p.angle); }
  const l = Math.hypot(dx, dy);
  p.dashX = dx / l; p.dashY = dy / l;
  p.dashTimer = PLAYER.dashTime;
  p.dashCooldown = PLAYER.dashCooldown;
  p.invulnerable = Math.max(p.invulnerable, PLAYER.dashTime + 0.1);
  audio.sfx.dash();
  return true;
}

export function updateEnemy(e, player, dt, rng, spawnBullet) {
  e.spawnAge += dt;
  if (e.flash > 0) e.flash -= dt;
  const dx = player.x - e.x, dy = player.y - e.y;
  const d = Math.hypot(dx, dy) || 1;
  const nx = dx / d, ny = dy / d;
  e.angle += e.spin * dt * 0.2;

  if (e.type === 'mote') {
    // Slow, steady chase with a wobble.
    const wob = Math.sin(e.spawnAge * 3 + e.x * 0.01) * 0.4;
    e.vx = (nx - ny * wob) * e.speed;
    e.vy = (ny + nx * wob) * e.speed;
  } else if (e.type === 'darter') {
    e.lungeTimer -= dt;
    if (e.lungeState === 0) {
      e.vx = nx * e.speed * 0.7; e.vy = ny * e.speed * 0.7;
      if (e.lungeTimer <= 0) { e.lungeState = 1; e.lungeTimer = 0.45; }
    } else if (e.lungeState === 1) {
      e.vx *= 0.9; e.vy *= 0.9; // telegraph: shiver in place
      e.vx += (Math.random() - 0.5) * 30;
      if (e.lungeTimer <= 0) {
        e.lungeState = 2; e.lungeTimer = 0.35;
        e.vx = nx * e.speed * 4.4; e.vy = ny * e.speed * 4.4;
      }
    } else {
      if (e.lungeTimer <= 0) { e.lungeState = 0; e.lungeTimer = rng.range(1.4, 2.6); }
    }
  } else if (e.type === 'splitter') {
    e.vx = nx * e.speed; e.vy = ny * e.speed;
    e.angle += dt * 1.2;
  } else if (e.type === 'spitter') {
    // Keeps its distance and fires slow orbs.
    const want = 260;
    const toward = d > want + 30 ? 1 : d < want - 30 ? -1 : 0;
    e.vx = nx * e.speed * toward;
    e.vy = ny * e.speed * toward;
    e.shootTimer -= dt;
    if (e.shootTimer <= 0 && e.spawnAge > 0.5 && d < 520) {
      e.shootTimer = rng.range(2.2, 3.2);
      spawnBullet(e.x, e.y, Math.atan2(dy, dx), 150, 1, false);
    }
  }
  e.x += e.vx * dt;
  e.y += e.vy * dt;
  // Soft walls: enemies slide along the edge instead of leaving.
  e.x = clamp(e.x, e.radius, ARENA.w - e.radius);
  e.y = clamp(e.y, e.radius, ARENA.h - e.radius);
}

export function updateBullets(bullets, dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.life <= 0 || b.x < -20 || b.x > ARENA.w + 20 || b.y < -20 || b.y > ARENA.h + 20) {
      bullets.splice(i, 1);
    }
  }
}

export function updateShards(shards, player, dt, magnet) {
  for (let i = shards.length - 1; i >= 0; i--) {
    const s = shards[i];
    s.life -= dt;
    s.bob += dt * 6;
    if (magnet) {
      const d2 = dist2(s.x, s.y, player.x, player.y);
      if (d2 < 260 * 260) {
        const d = Math.sqrt(d2) || 1;
        const pull = 900 * (1 - d / 260);
        s.vx += ((player.x - s.x) / d) * pull * dt;
        s.vy += ((player.y - s.y) / d) * pull * dt;
      }
    }
    s.vx *= Math.exp(-2.5 * dt); s.vy *= Math.exp(-2.5 * dt);
    s.x += s.vx * dt; s.y += s.vy * dt;
    if (s.life <= 0) shards.splice(i, 1);
  }
}

export function updateParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= Math.exp(-3 * dt); p.vy *= Math.exp(-3 * dt);
    if (p.life <= 0) particles.splice(i, 1);
  }
}

export function updatePopups(popups, dt) {
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    p.life -= dt;
    p.y -= 34 * dt;
    if (p.life <= 0) popups.splice(i, 1);
  }
}
