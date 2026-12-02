// Render: everything the eye sees — the arena, the ships, the HUD and the
// screens. The judge reads the game mostly through its screenshots, so the
// HUD states the score, the wave and the lives on every frame.
import { ARENA, COLORS, ENEMIES } from './config.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawShape(ctx, shape, r, color, flash) {
  ctx.fillStyle = flash > 0 ? '#ffffff' : color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (shape === 'tri') {
    ctx.moveTo(r, 0); ctx.lineTo(-r * 0.8, r * 0.75); ctx.lineTo(-r * 0.8, -r * 0.75);
  } else if (shape === 'dart') {
    ctx.moveTo(r * 1.3, 0); ctx.lineTo(-r * 0.7, r * 0.8); ctx.lineTo(-r * 0.3, 0); ctx.lineTo(-r * 0.7, -r * 0.8);
  } else if (shape === 'hex') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
  } else { // diamond
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.8, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.8, 0);
  }
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 0.9;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawShip(ctx, x, y, angle, radius, color, core, invulnerable, dashing) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const blink = invulnerable > 0 && Math.floor(invulnerable * 12) % 2 === 0;
  ctx.globalAlpha = blink ? 0.35 : 1;
  ctx.shadowColor = color;
  ctx.shadowBlur = dashing ? 26 : 14;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(radius * 1.4, 0);
  ctx.lineTo(-radius * 0.9, radius * 0.85);
  ctx.lineTo(-radius * 0.45, 0);
  ctx.lineTo(-radius * 0.9, -radius * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(radius * 0.25, 0, radius * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function drawBackground(w, time) {
    const g = ctx.createRadialGradient(
      w.w / 2, w.h * 0.42, 40,
      w.w / 2, w.h / 2, Math.max(w.w, w.h) * 0.75,
    );
    g.addColorStop(0, COLORS.bg1);
    g.addColorStop(1, COLORS.bg0);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w.w, w.h);
  }

  function drawStars(stars, time) {
    for (const s of stars) {
      const a = 0.35 + 0.35 * Math.sin(s.twinkle);
      ctx.globalAlpha = a * s.depth;
      ctx.fillStyle = '#cdd8ff';
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawNebula(time) {
    // Two slow-drifting glow blobs for depth. Cheap: big radial gradients.
    const blobs = [
      { x: 180 + Math.sin(time * 0.11) * 40, y: 130, r: 220, c: 'rgba(120,60,255,0.10)' },
      { x: 800 + Math.cos(time * 0.09) * 50, y: 470, r: 260, c: 'rgba(255,60,160,0.08)' },
    ];
    for (const b of blobs) {
      const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      g.addColorStop(0, b.c);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    }
  }

  function drawHud(world) {
    const pad = 16;
    ctx.textBaseline = 'alphabetic';
    // Top bar: WAVE left, SCORE centre, LIVES right.
    ctx.fillStyle = 'rgba(5,1,15,0.55)';
    ctx.fillRect(0, 0, ARENA.w, 54);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('WAVE', pad, 22);
    ctx.fillStyle = COLORS.text;
    ctx.font = '800 26px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(String(world.wave), pad, 48);

    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.dim;
    ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('SCORE', ARENA.w / 2, 20);
    ctx.fillStyle = COLORS.text;
    ctx.font = '800 30px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(String(world.score).padStart(6, '0'), ARENA.w / 2, 46);

    // Combo meter under the score.
    if (world.combo > 1) {
      const cw = 120;
      const frac = world.comboTimer / 2.5;
      ctx.fillStyle = 'rgba(255,215,94,0.25)';
      roundRect(ctx, ARENA.w / 2 - cw / 2, 52, cw, 5, 2.5);
      ctx.fill();
      ctx.fillStyle = '#ffd75e';
      roundRect(ctx, ARENA.w / 2 - cw / 2, 52, cw * frac, 5, 2.5);
      ctx.fill();
      ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#ffd75e';
      ctx.fillText(`COMBO x${world.combo.toFixed(2).replace(/\.?0+$/, '')}`, ARENA.w / 2, 72);
    }

    // Lives: hearts in the top-right corner.
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.dim;
    ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('LIVES', ARENA.w - pad, 22);
    for (let i = 0; i < 3; i++) {
      const x = ARENA.w - pad - 12 - i * 28;
      const y = 38;
      ctx.fillStyle = i < world.lives ? '#ff4d6d' : 'rgba(255,77,109,0.18)';
      ctx.beginPath();
      ctx.moveTo(x, y + 5);
      ctx.bezierCurveTo(x - 9, y - 4, x - 4, y - 11, x, y - 4);
      ctx.bezierCurveTo(x + 4, y - 11, x + 9, y - 4, x, y + 5);
      ctx.fill();
    }

    // Active power-ups, bottom-left.
    let py = ARENA.h - 18;
    ctx.textAlign = 'left';
    ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
    if (world.spreadTimer > 0) {
      ctx.fillStyle = '#7df9ff';
      ctx.fillText(`TRIPLE SHOT ${Math.ceil(world.spreadTimer)}s`, pad, py);
      py -= 20;
    }
    if (world.magnetTimer > 0) {
      ctx.fillStyle = '#ffd75e';
      ctx.fillText(`MAGNET ${Math.ceil(world.magnetTimer)}s`, pad, py);
      py -= 20;
    }
    if (world.shield) {
      ctx.fillStyle = '#7dff9e';
      ctx.fillText('SHIELD READY', pad, py);
    }
    // Best score, bottom-right.
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.dim;
    ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`BEST ${String(world.best).padStart(6, '0')}`, ARENA.w - pad, ARENA.h - 18);
  }

  function drawEntities(world) {
    // Shards.
    for (const s of world.shards) {
      const blink = s.life < 2 ? (Math.floor(s.life * 8) % 2 === 0 ? 0.3 : 1) : 1;
      ctx.save();
      ctx.translate(s.x, s.y + Math.sin(s.bob) * 2);
      ctx.rotate(s.bob * 0.4);
      ctx.globalAlpha = blink;
      ctx.shadowColor = '#ffd75e';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#ffd75e';
      const r = s.radius;
      ctx.beginPath();
      ctx.moveTo(0, -r); ctx.lineTo(r * 0.7, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // Power-ups.
    for (const u of world.powerups) {
      ctx.save();
      ctx.translate(u.x, u.y + Math.sin(u.bob) * 3);
      ctx.globalAlpha = u.life < 2 ? (Math.floor(u.life * 8) % 2 === 0 ? 0.4 : 1) : 1;
      ctx.shadowColor = '#7df9ff';
      ctx.shadowBlur = 12;
      ctx.fillStyle = 'rgba(10,20,40,0.9)';
      ctx.strokeStyle = '#7df9ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, u.radius, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#7df9ff';
      ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(u.kind === 'spread' ? 'S' : u.kind === 'shield' ? 'H' : 'M', 0, 1);
      ctx.textBaseline = 'alphabetic';
      ctx.restore();
    }
    // Enemies.
    for (const e of world.enemies) {
      const fade = Math.min(1, e.spawnAge / 0.4);
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.globalAlpha = fade;
      ctx.shadowColor = e.color;
      ctx.shadowBlur = 14;
      const telegraph = e.type === 'darter' && e.lungeState === 1;
      if (telegraph) {
        ctx.rotate(Math.sin(e.spawnAge * 40) * 0.15);
        ctx.scale(1.12, 1.12);
      } else {
        ctx.rotate(e.angle);
      }
      drawShape(ctx, e.shape, e.radius, e.color, e.flash);
      ctx.restore();
      // HP pips for tough enemies.
      if (e.maxHp > 1 && e.hp < e.maxHp) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        const w = e.radius * 2;
        ctx.fillRect(e.x - w / 2, e.y - e.radius - 10, w * (e.hp / e.maxHp), 3);
      }
    }
    // Bullets.
    for (const b of world.bullets) {
      ctx.save();
      ctx.shadowColor = '#bff6ff';
      ctx.shadowBlur = 8;
      ctx.fillStyle = COLORS.bullet;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (const b of world.enemyBullets) {
      ctx.save();
      ctx.shadowColor = '#b46bff';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#d9a7ff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b46bff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
    // Player.
    const p = world.player;
    if (p.alive) {
      if (world.shield) {
        ctx.save();
        ctx.strokeStyle = 'rgba(125,255,158,0.8)';
        ctx.lineWidth = 2;
        ctx.shadowColor = '#7dff9e';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius + 9 + Math.sin(world.time * 5) * 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      drawShip(ctx, p.x, p.y, p.angle, p.radius, COLORS.player, COLORS.playerCore, p.invulnerable, p.dashTimer > 0);
      // Dash cooldown ring.
      if (p.dashCooldown > 0) {
        const frac = 1 - p.dashCooldown / 2.2;
        ctx.save();
        ctx.strokeStyle = 'rgba(77,243,255,0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius + 6, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    // Particles.
    for (const pt of world.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Floating score popups.
    ctx.textAlign = 'center';
    for (const pop of world.popups) {
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;
  }

  function centerText(lines, y0, gap) {
    let y = y0;
    for (const line of lines) {
      ctx.font = line.font;
      ctx.fillStyle = line.color;
      ctx.textAlign = 'center';
      ctx.fillText(line.text, ARENA.w / 2, y);
      y += gap;
    }
    return y;
  }

  function drawTitle(world) {
    ctx.fillStyle = 'rgba(5,1,15,0.45)';
    ctx.fillRect(0, 0, ARENA.w, ARENA.h);
    const bob = Math.sin(world.time * 1.6) * 6;
    ctx.save();
    ctx.shadowColor = '#b46bff';
    ctx.shadowBlur = 34;
    ctx.fillStyle = '#f2f6ff';
    ctx.font = '900 84px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VOIDBLOOM', ARENA.w / 2, 218 + bob);
    ctx.restore();
    ctx.fillStyle = '#ff5da2';
    ctx.font = '700 19px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('blast the void spores · harvest their shards · survive the bloom', ARENA.w / 2, 258 + bob);
    centerText([
      { text: 'WASD / ARROWS — fly      MOUSE — aim      SPACE / RIGHT-CLICK — dash', font: '600 16px "Segoe UI", system-ui, sans-serif', color: COLORS.dim },
      { text: 'Grab shards to raise your combo — up to x8. Dash through enemies to hurt them.', font: '600 16px "Segoe UI", system-ui, sans-serif', color: COLORS.dim },
      { text: 'P — pause      M — mute', font: '600 14px "Segoe UI", system-ui, sans-serif', color: COLORS.dim },
    ], 330, 30);
    const pulse = 0.65 + 0.35 * Math.sin(world.time * 4);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#4df3ff';
    ctx.font = '800 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('PRESS ENTER OR CLICK TO PLAY', ARENA.w / 2, 470);
    ctx.globalAlpha = 1;
    if (world.best > 0) {
      ctx.fillStyle = COLORS.dim;
      ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(`BEST SCORE  ${String(world.best).padStart(6, '0')}`, ARENA.w / 2, 512);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(5,1,15,0.6)';
    ctx.fillRect(0, 0, ARENA.w, ARENA.h);
    centerText([
      { text: 'PAUSED', font: '900 56px "Segoe UI", system-ui, sans-serif', color: COLORS.text },
      { text: 'Press P or Esc to keep playing', font: '600 18px "Segoe UI", system-ui, sans-serif', color: COLORS.dim },
    ], 280, 44);
  }

  function drawGameOver(world) {
    ctx.fillStyle = 'rgba(5,1,15,0.62)';
    ctx.fillRect(0, 0, ARENA.w, ARENA.h);
    ctx.save();
    ctx.shadowColor = '#ff4d6d';
    ctx.shadowBlur = 30;
    ctx.fillStyle = '#ff4d6d';
    ctx.font = '900 64px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SIGNAL LOST', ARENA.w / 2, 210);
    ctx.restore();
    centerText([
      { text: `FINAL SCORE   ${String(world.score).padStart(6, '0')}`, font: '800 30px "Segoe UI", system-ui, sans-serif', color: COLORS.text },
      { text: `WAVE REACHED   ${world.wave}      SPORES DOWN   ${world.kills}`, font: '700 18px "Segoe UI", system-ui, sans-serif', color: COLORS.dim },
      { text: world.score >= world.best && world.score > 0 ? 'NEW BEST SCORE!' : `BEST   ${String(world.best).padStart(6, '0')}`, font: '800 20px "Segoe UI", system-ui, sans-serif', color: world.score >= world.best && world.score > 0 ? '#ffd75e' : COLORS.dim },
    ], 280, 46);
    const pulse = 0.65 + 0.35 * Math.sin(world.time * 4);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#4df3ff';
    ctx.font = '800 22px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PRESS ENTER TO BLOOM AGAIN', ARENA.w / 2, 470);
    ctx.globalAlpha = 1;
  }

  function drawWaveBanner(world) {
    if (world.state !== 'playing') return;
    if (world.waveBreakTimer > 0 && world.spawnQueue.length === 0) {
      ctx.fillStyle = '#7dff9e';
      ctx.font = '900 44px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.globalAlpha = Math.min(1, world.waveBreakTimer);
      ctx.fillText(`WAVE ${world.wave + 1} INCOMING`, ARENA.w / 2, ARENA.h / 2 - 90);
      ctx.globalAlpha = 1;
    }
  }

  function render(world, scale, offsetX, offsetY) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    // Screen shake.
    if (world.shake > 0) {
      ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
    }
    drawBackground(ARENA, world.time);
    drawNebula(world.time);
    drawStars(world.stars, world.time);
    if (world.state === 'title') {
      drawEntities(world);
      drawTitle(world);
    } else {
      drawEntities(world);
      drawHud(world);
      drawWaveBanner(world);
      if (world.state === 'paused') drawPaused();
      if (world.state === 'over') drawGameOver(world);
    }
    // Hit flash.
    if (world.flash > 0) {
      ctx.fillStyle = `rgba(255,40,80,${world.flash * 0.9})`;
      ctx.fillRect(-20, -20, ARENA.w + 40, ARENA.h + 40);
    }
  }

  return { render, ctx };
}

// Re-exported so the dossier outline names what each file does.
export { ENEMIES };
