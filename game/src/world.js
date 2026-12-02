// World: the game itself — waves, collisions, scoring, combo, lives and
// power-ups. Entities move in entities.js; this file decides what happens
// when they meet.
import { ARENA, ENEMIES, PLAYER, POWERUPS, SCORING, waveComposition } from './config.js';
import { dist2, makeRng } from './random.js';
import {
  makeBullet, makeEnemy, makeParticle, makePlayer, makePopup, makePowerup,
  makeShard, tryDash, updateBullets, updateEnemy, updateParticles,
  updatePlayer, updatePopups, updateShards,
} from './entities.js';

export function createWorld(seed, audio, onEvent) {
  const rng = makeRng(seed);
  const world = {
    state: 'title', // title | playing | paused | over
    player: makePlayer(),
    enemies: [],
    bullets: [],
    enemyBullets: [],
    shards: [],
    powerups: [],
    particles: [],
    popups: [],
    stars: makeStars(rng),
    score: 0,
    best: loadBest(),
    wave: 0,
    lives: PLAYER.startLives,
    combo: 1,
    comboTimer: 0,
    kills: 0,
    spawnQueue: [],
    spawnTimer: 0,
    waveBreakTimer: 0,
    shake: 0,
    time: 0,
    spreadTimer: 0,
    shield: false,
    magnetTimer: 0,
    flash: 0,
  };

  function makeStars(r) {
    const stars = [];
    for (let i = 0; i < 90; i++) {
      stars.push({
        x: r.range(0, ARENA.w), y: r.range(0, ARENA.h),
        size: r.range(0.6, 2.2), twinkle: r.range(0, Math.PI * 2),
        depth: r.range(0.2, 1),
      });
    }
    return stars;
  }

  function loadBest() {
    try {
      const v = Number(window.localStorage.getItem('voidbloom-best'));
      return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
    } catch { return 0; }
  }
  function saveBest() {
    try { window.localStorage.setItem('voidbloom-best', String(world.best)); } catch { /* ignore */ }
  }

  function addScore(n, x, y, showPopup) {
    const m = Math.round(n);
    world.score += m;
    if (world.score > world.best) { world.best = world.score; saveBest(); }
    if (showPopup) world.popups.push(makePopup(x, y, `+${m}`, '#ffd75e'));
  }

  function startWave(n) {
    world.wave = n;
    world.spawnQueue = [...waveComposition(n)];
    // Shuffle the queue so the mix arrives in a random order.
    for (let i = world.spawnQueue.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [world.spawnQueue[i], world.spawnQueue[j]] = [world.spawnQueue[j], world.spawnQueue[i]];
    }
    world.spawnTimer = 0.4;
    onEvent('wave', n);
  }

  function spawnOne(type) {
    // Enter from a random edge, away from the player.
    let x, y, tries = 0;
    do {
      const edge = rng.int(0, 3);
      if (edge === 0) { x = rng.range(30, ARENA.w - 30); y = 24; }
      else if (edge === 1) { x = rng.range(30, ARENA.w - 30); y = ARENA.h - 24; }
      else if (edge === 2) { x = 24; y = rng.range(30, ARENA.h - 30); }
      else { x = ARENA.w - 24; y = rng.range(30, ARENA.h - 30); }
      tries++;
    } while (tries < 8 && dist2(x, y, world.player.x, world.player.y) < 220 * 220);
    world.enemies.push(makeEnemy(type, x, y, rng, world.wave));
    world.particles.push(...makeParticle(x, y, ENEMIES[type].color, 8, 90, 0.4, 2));
  }

  function dropLoot(e) {
    for (let i = 0; i < e.shards; i++) world.shards.push(makeShard(e.x, e.y, rng));
    if (rng.chance(POWERUPS.dropChance)) {
      world.powerups.push(makePowerup(e.x, e.y, rng.pick(POWERUPS.kinds)));
    }
  }

  function killEnemy(e, award) {
    world.kills++;
    if (award) {
      const pts = e.score * world.combo;
      addScore(pts, e.x, e.y, true);
      world.comboTimer = SCORING.comboWindow;
    }
    world.particles.push(...makeParticle(e.x, e.y, e.color, e.type === 'splitter' ? 26 : 16, 260, 0.6, 3));
    world.particles.push(...makeParticle(e.x, e.y, '#ffffff', 6, 160, 0.3, 2));
    world.shake = Math.max(world.shake, e.type === 'splitter' ? 7 : 4);
    audio.sfx.explode(e.type === 'splitter');
    dropLoot(e);
    if (e.type === 'splitter') {
      for (let i = 0; i < 3; i++) {
        const m = makeEnemy('mote', e.x + rng.range(-16, 16), e.y + rng.range(-16, 16), rng, world.wave);
        m.spawnAge = 0.4;
        world.enemies.push(m);
      }
    }
  }

  function hurtPlayer() {
    const p = world.player;
    if (p.invulnerable > 0 || !p.alive) return;
    if (world.shield) {
      world.shield = false;
      p.invulnerable = 1.2;
      world.particles.push(...makeParticle(p.x, p.y, '#7df9ff', 24, 300, 0.5, 3));
      world.popups.push(makePopup(p.x, p.y - 24, 'SHIELD!', '#7df9ff'));
      audio.sfx.hit();
      return;
    }
    world.lives--;
    world.combo = 1;
    world.comboTimer = 0;
    p.invulnerable = PLAYER.invulnerableAfterHit;
    world.shake = 12;
    world.flash = 0.25;
    world.particles.push(...makeParticle(p.x, p.y, '#4df3ff', 30, 320, 0.7, 3));
    audio.sfx.hit();
    onEvent('hit', world.lives);
    if (world.lives <= 0) {
      p.alive = false;
      world.state = 'over';
      world.particles.push(...makeParticle(p.x, p.y, '#4df3ff', 60, 420, 1.1, 4));
      world.particles.push(...makeParticle(p.x, p.y, '#ffffff', 30, 300, 0.9, 3));
      audio.sfx.gameOver();
      audio.stopMusic();
      onEvent('over', world.score);
    }
  }

  function firePlayer() {
    const p = world.player;
    if (!p.alive || p.fireTimer > 0) return;
    p.fireTimer = PLAYER.fireInterval;
    const spread = world.spreadTimer > 0;
    const angles = spread ? [-0.14, 0, 0.14] : [0];
    for (const off of angles) {
      const a = p.angle + off;
      const bx = p.x + Math.cos(a) * (p.radius + 6);
      const by = p.y + Math.sin(a) * (p.radius + 6);
      world.bullets.push(makeBullet(bx, by, a, PLAYER.bulletSpeed, PLAYER.bulletDamage, true));
    }
    audio.sfx.shoot();
  }

  function applyPowerup(kind) {
    if (kind === 'spread') world.spreadTimer = POWERUPS.duration;
    else if (kind === 'shield') world.shield = true;
    else if (kind === 'magnet') world.magnetTimer = POWERUPS.duration;
    const label = kind === 'spread' ? 'TRIPLE SHOT!' : kind === 'shield' ? 'SHIELD!' : 'MAGNET!';
    world.popups.push(makePopup(world.player.x, world.player.y - 28, label, '#7df9ff'));
    audio.sfx.powerup();
  }

  function collide() {
    const p = world.player;
    // Player bullets vs enemies.
    for (let i = world.bullets.length - 1; i >= 0; i--) {
      const b = world.bullets[i];
      for (let j = world.enemies.length - 1; j >= 0; j--) {
        const e = world.enemies[j];
        if (e.spawnAge < 0.4) continue;
        const rr = e.radius + b.radius;
        if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
          e.hp -= b.damage;
          e.flash = 0.12;
          world.bullets.splice(i, 1);
          world.particles.push(...makeParticle(b.x, b.y, e.color, 4, 140, 0.25, 2));
          if (e.hp <= 0) { world.enemies.splice(j, 1); killEnemy(e, true); }
          break;
        }
      }
    }
    // Dash damage: dashing through an enemy hurts it.
    if (p.alive && p.dashTimer > 0) {
      for (let j = world.enemies.length - 1; j >= 0; j--) {
        const e = world.enemies[j];
        if (e.spawnAge < 0.4) continue;
        const rr = e.radius + p.radius;
        if (dist2(p.x, p.y, e.x, e.y) < rr * rr) {
          e.hp -= PLAYER.dashDamage;
          e.flash = 0.15;
          world.particles.push(...makeParticle(e.x, e.y, '#4df3ff', 8, 200, 0.3, 2));
          if (e.hp <= 0) { world.enemies.splice(j, 1); killEnemy(e, true); }
        }
      }
    }
    // Enemies vs player.
    if (p.alive && p.invulnerable <= 0) {
      for (let j = world.enemies.length - 1; j >= 0; j--) {
        const e = world.enemies[j];
        if (e.spawnAge < 0.4) continue;
        const rr = e.radius + p.radius - 3;
        if (dist2(p.x, p.y, e.x, e.y) < rr * rr) {
          // The enemy dies with the hit: every death has a clear reason.
          world.enemies.splice(j, 1);
          killEnemy(e, false);
          hurtPlayer();
          break;
        }
      }
    }
    // Enemy bullets vs player.
    if (p.alive && p.invulnerable <= 0) {
      for (let i = world.enemyBullets.length - 1; i >= 0; i--) {
        const b = world.enemyBullets[i];
        const rr = p.radius + b.radius - 2;
        if (dist2(b.x, b.y, p.x, p.y) < rr * rr) {
          world.enemyBullets.splice(i, 1);
          hurtPlayer();
          break;
        }
      }
    }
    // Shards vs player: collect, grow the combo.
    if (p.alive) {
      for (let i = world.shards.length - 1; i >= 0; i--) {
        const s = world.shards[i];
        const rr = p.radius + s.radius + 6;
        if (dist2(s.x, s.y, p.x, p.y) < rr * rr) {
          world.shards.splice(i, 1);
          world.combo = Math.min(world.combo + 0.25, SCORING.comboMax);
          world.comboTimer = SCORING.comboWindow;
          addScore(Math.round(SCORING.shardValue * world.combo), s.x, s.y, false);
          world.particles.push(...makeParticle(s.x, s.y, '#ffd75e', 5, 120, 0.3, 2));
          audio.sfx.pickup(world.combo);
        }
      }
    }
    // Power-ups vs player.
    if (p.alive) {
      for (let i = world.powerups.length - 1; i >= 0; i--) {
        const u = world.powerups[i];
        const rr = p.radius + u.radius + 4;
        if (dist2(u.x, u.y, p.x, p.y) < rr * rr) {
          world.powerups.splice(i, 1);
          applyPowerup(u.kind);
        }
      }
    }
  }

  function update(dt, input) {
    world.time += dt;
    if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 26);
    if (world.flash > 0) world.flash -= dt;
    updateParticles(world.particles, dt);
    updatePopups(world.popups, dt);
    for (const s of world.stars) s.twinkle += dt * 2;

    if (world.state !== 'playing') return;

    // Timers.
    if (world.comboTimer > 0) {
      world.comboTimer -= dt;
      if (world.comboTimer <= 0) world.combo = 1;
    }
    if (world.spreadTimer > 0) world.spreadTimer -= dt;
    if (world.magnetTimer > 0) world.magnetTimer -= dt;

    // Spawning.
    if (world.spawnQueue.length > 0) {
      world.spawnTimer -= dt;
      if (world.spawnTimer <= 0) {
        const batch = world.wave >= 5 ? 2 : 1;
        for (let i = 0; i < batch && world.spawnQueue.length > 0; i++) {
          spawnOne(world.spawnQueue.shift());
        }
        world.spawnTimer = Math.max(0.25, 0.9 - world.wave * 0.06);
      }
    } else if (world.enemies.length === 0) {
      // Wave cleared: bonus, breather, next wave.
      if (world.waveBreakTimer <= 0) {
        const bonus = SCORING.waveClearBonus * world.wave;
        addScore(bonus, ARENA.w / 2, ARENA.h / 2 - 40, true);
        world.popups.push(makePopup(ARENA.w / 2, ARENA.h / 2 - 70, `WAVE ${world.wave} CLEAR!`, '#7dff9e'));
        audio.sfx.waveClear();
        world.waveBreakTimer = 2.2;
        onEvent('waveClear', world.wave);
      }
      world.waveBreakTimer -= dt;
      if (world.waveBreakTimer <= 0) startWave(world.wave + 1);
    }

    const p = world.player;
    updatePlayer(p, input, dt, audio);
    if (input.consumeDash()) tryDash(p, input, audio);
    firePlayer();
    for (const e of world.enemies) {
      updateEnemy(e, p, dt, rng, (x, y, a, sp, dmg, friendly) => {
        world.enemyBullets.push(makeBullet(x, y, a, sp, dmg, friendly));
      });
    }
    updateBullets(world.bullets, dt);
    updateBullets(world.enemyBullets, dt);
    updateShards(world.shards, p, dt, world.magnetTimer > 0);
    for (let i = world.powerups.length - 1; i >= 0; i--) {
      const u = world.powerups[i];
      u.life -= dt; u.bob += dt * 4;
      u.y += u.vy * dt * 0.3;
      if (u.life <= 0) world.powerups.splice(i, 1);
    }
    collide();
  }

  function startGame() {
    world.player = makePlayer();
    world.enemies = [];
    world.bullets = [];
    world.enemyBullets = [];
    world.shards = [];
    world.powerups = [];
    world.particles = [];
    world.popups = [];
    world.score = 0;
    world.wave = 0;
    world.lives = PLAYER.startLives;
    world.combo = 1;
    world.comboTimer = 0;
    world.kills = 0;
    world.spreadTimer = 0;
    world.shield = false;
    world.magnetTimer = 0;
    world.state = 'playing';
    audio.unlock();
    audio.sfx.start();
    audio.startMusic(1);
    startWave(1);
    onEvent('start', 0);
  }

  return { world, update, startGame, startWave, addScore, hurtPlayer };
}
