// Sound: every effect is synthesized with WebAudio — no audio files, no
// network. The music is a quiet bass arpeggio that follows the wave.
export function createAudio() {
  let ctx = null;
  let master = null;
  let musicTimer = null;
  let muted = false;
  let musicStep = 0;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || muted) return;
    try {
      const t0 = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch { /* audio is garnish; never break the game */ }
  }

  function noise(dur, vol, lowpass) {
    if (!ensure() || muted) return;
    try {
      const t0 = ctx.currentTime;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = lowpass;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0);
    } catch { /* ignore */ }
  }

  const sfx = {
    shoot() { tone(880, 0.07, 'square', 0.05, 440); },
    explode(big) {
      noise(big ? 0.35 : 0.2, big ? 0.35 : 0.22, big ? 900 : 1400);
      tone(big ? 160 : 220, 0.25, 'sawtooth', 0.12, 40);
    },
    pickup(combo) {
      const base = 520 + Math.min(combo, 8) * 60;
      tone(base, 0.09, 'sine', 0.14, base * 1.5);
    },
    dash() { noise(0.18, 0.16, 2400); tone(300, 0.16, 'sine', 0.08, 900); },
    hit() { noise(0.3, 0.4, 700); tone(110, 0.35, 'sawtooth', 0.2, 45); },
    waveClear() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'triangle', 0.14), i * 70)); },
    powerup() { [440, 554, 659, 880].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'sine', 0.12), i * 55)); },
    gameOver() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.16), i * 160)); },
    start() { [262, 392, 523].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'triangle', 0.12), i * 60)); },
  };

  // A slow bass line: root notes that climb one semitone per wave.
  const BASS = [55, 55, 65.41, 49, 55, 55, 73.42, 82.41];
  function startMusic(wave) {
    if (!ensure() || musicTimer) return;
    musicStep = 0;
    musicTimer = setInterval(() => {
      if (muted || !ctx) return;
      const shift = Math.min(wave - 1, 12);
      const f = BASS[musicStep % BASS.length] * Math.pow(2, shift / 12);
      tone(f, 0.42, 'triangle', 0.07);
      if (musicStep % 4 === 2) tone(f * 2, 0.2, 'sine', 0.035);
      musicStep++;
    }, 300);
  }
  function stopMusic() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }

  return {
    sfx,
    startMusic,
    stopMusic,
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },
  };
}
