// Procedural sound with WebAudio — no files, no network. Thuds scale with impact
// strength, spawns pop, explosions boom, wins chime. Browsers require a user
// gesture before audio starts, so the context is created lazily on first use.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let lastThud = 0;

  function ensure() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null) {
    if (muted || !ensure()) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, gain, filterFreq) {
    if (muted || !ensure()) return;
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, t);
    filter.frequency.exponentialRampToValueAtTime(60, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(ctx.destination);
    src.start(t);
  }

  return {
    unlock() { ensure(); },
    setMuted(value) { muted = value; },
    isMuted() { return muted; },
    pop() { tone(420, 0.09, 'triangle', 0.1, 720); },
    click() { tone(660, 0.05, 'square', 0.05); },
    thud(strength) {
      const now = performance.now();
      if (now - lastThud < 70) return;
      lastThud = now;
      const s = Math.min(1, strength / 900);
      tone(90 + s * 60, 0.12 + s * 0.1, 'sine', 0.05 + s * 0.16, 45);
      noise(0.08 + s * 0.08, 0.03 + s * 0.1, 500 + s * 700);
    },
    fuse() { tone(1200, 0.15, 'sawtooth', 0.04, 1800); },
    boom() {
      noise(0.7, 0.5, 900);
      tone(70, 0.6, 'sine', 0.4, 30);
    },
    launch() { tone(240, 0.25, 'triangle', 0.14, 880); },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => {
        setTimeout(() => tone(f, 0.22, 'triangle', 0.14), i * 110);
      });
    },
  };
}
