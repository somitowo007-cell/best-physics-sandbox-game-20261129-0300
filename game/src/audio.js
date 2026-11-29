// Tinkerfall Yard — procedural WebAudio sounds, no sound files (v2).
let ctx = null;
let enabled = true;
let lastThud = 0;

export function setSoundEnabled(on) { enabled = on; }
export function soundEnabled() { return enabled; }

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, slideTo) {
  if (!enabled) return;
  const c = ac(); if (!c) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = freq;
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
  g.gain.setValueAtTime(gain, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
  o.connect(g).connect(c.destination);
  o.start(); o.stop(c.currentTime + dur);
}

function noise(dur, gain, lowpass) {
  if (!enabled) return;
  const c = ac(); if (!c) return;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass;
  const g = c.createGain(); g.gain.value = gain;
  src.connect(f).connect(g).connect(c.destination);
  src.start();
}

export function thud(strength) {
  const now = performance.now();
  if (now - lastThud < 60) return;
  lastThud = now;
  tone(90 + Math.min(120, strength), 0.12, 'sine', 0.25, 50);
  noise(0.08, 0.12, 600);
}
export function click() { tone(660, 0.05, 'square', 0.08); }
export function pop() { tone(420, 0.09, 'sine', 0.2, 180); }
export function fuse() { noise(0.7, 0.1, 4000); }
export function boom() { noise(0.6, 0.6, 400); tone(60, 0.5, 'sine', 0.5, 30); }
export function win() { tone(523, 0.15, 'triangle', 0.2); setTimeout(() => tone(784, 0.25, 'triangle', 0.2), 140); }
export function launch() { tone(200, 0.25, 'sawtooth', 0.12, 700); }
