// VOIDBLOOM tuning: every number that shapes the game lives here, so a
// balance pass touches one file and nothing else.
export const ARENA = { w: 960, h: 600 };

export const PLAYER = {
  radius: 14,
  accel: 2600,
  maxSpeed: 340,
  drag: 4.2,
  fireInterval: 0.14,      // seconds between shots
  bulletSpeed: 620,
  bulletRadius: 4,
  bulletDamage: 1,
  dashSpeed: 900,
  dashTime: 0.16,
  dashCooldown: 2.2,
  dashDamage: 2,           // dashing through an enemy hurts it
  invulnerableAfterHit: 2.0,
  startLives: 3,
};

export const ENEMIES = {
  mote:    { radius: 13, hp: 1, speed: 62,  score: 50,  shards: 1, color: '#ff5da2', shape: 'tri' },
  darter:  { radius: 12, hp: 1, speed: 96,  score: 100, shards: 2, color: '#ff5a3c', shape: 'dart' },
  splitter:{ radius: 20, hp: 3, speed: 46,  score: 150, shards: 3, color: '#ffb020', shape: 'hex' },
  spitter: { radius: 15, hp: 2, speed: 52,  score: 200, shards: 2, color: '#b46bff', shape: 'diamond' },
};

// Wave n spawns this many of each type (before the wave-size scaler).
export function waveComposition(n) {
  const list = [];
  const add = (type, count) => { for (let i = 0; i < count; i++) list.push(type); };
  add('mote', 4 + n * 2);
  if (n >= 2) add('darter', 1 + n);
  if (n >= 3) add('splitter', Math.min(1 + Math.floor(n / 2), 6));
  if (n >= 4) add('spitter', Math.min(n - 2, 6));
  return list;
}

export const SCORING = {
  shardValue: 10,          // per shard, times the combo multiplier
  comboMax: 8,             // multiplier caps at x8
  comboWindow: 2.5,        // seconds without a pickup before the combo resets
  shardLifetime: 7,        // seconds before a shard fades
  waveClearBonus: 250,     // times the wave number
};

export const POWERUPS = {
  dropChance: 0.09,        // chance an enemy drops one
  duration: 12,            // seconds a timed power-up lasts
  kinds: ['spread', 'shield', 'magnet'],
};

export const COLORS = {
  bg0: '#05010f',
  bg1: '#140833',
  player: '#4df3ff',
  playerCore: '#e8feff',
  shard: '#ffd75e',
  bullet: '#bff6ff',
  text: '#f2f6ff',
  dim: '#8d9bc7',
  danger: '#ff4d6d',
};

export const SHOT = { width: 1280, height: 800 }; // screenshot viewport
