// 効果音は全部その場で合成する(音声ファイルなし)
let ctx = null, master = null, muted = false;

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, dur = 0.12, { type = "square", vol = 0.3, at = 0, slide = 0 } = {}) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime + at;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur = 0.08, vol = 0.2, at = 0) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
  f.type = "highpass"; f.frequency.value = 1200;
  s.buffer = buf; g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(master);
  s.start(c.currentTime + at);
}

const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319];

export const Sound = {
  unlock() { ac(); },
  setMuted(v) { muted = v; },
  get muted() { return muted; },
  spin() { noise(0.06, 0.25); tone(220, 0.08, { type: "triangle", vol: 0.2, slide: 2 }); },
  // 打球音
  bat() { noise(0.05, 0.5); tone(1800, 0.05, { type: "square", vol: 0.12, slide: 0.5 }); },
  stop(tier) {
    tone(SCALE[Math.min(tier + 1, SCALE.length - 1)], 0.09, { type: "square", vol: 0.18 });
    if (tier >= 4) this.bat();
  },
  count(k) { tone(700 + k * 500, 0.03, { type: "square", vol: 0.06 }); },
  up() { [0, 2, 4].forEach((n, i) => tone(SCALE[n] * 1.5, 0.12, { at: i * 0.07, vol: 0.18 })); },
  down() { tone(330, 0.25, { type: "sawtooth", vol: 0.15, slide: 0.6 }); },
  hr() { this.bat(); [0, 2, 4, 7].forEach((n, i) => tone(SCALE[n] * 1.0, 0.16, { at: 0.08 + i * 0.09, vol: 0.2 })); },
  grand() {
    this.bat();
    [0, 2, 4, 5, 7, 7].forEach((n, i) => tone(SCALE[n] * 1.5, 0.18, { at: 0.08 + i * 0.08, vol: 0.2, type: "sawtooth" }));
    tone(80, 0.6, { type: "sine", vol: 0.4, at: 0.05, slide: 0.5 });
  },
  zone() { for (let i = 0; i < 10; i++) tone(300 + i * 90, 0.07, { at: i * 0.04, vol: 0.14, type: "sawtooth" }); },
  bad() { tone(200, 0.4, { type: "sawtooth", vol: 0.2, slide: 0.5 }); },
  siren() { for (let i = 0; i < 6; i++) tone(i % 2 ? 660 : 880, 0.2, { at: i * 0.2, vol: 0.14, type: "triangle" }); },
  fanfare() { [0, 0, 2, 4, 2, 4, 7].forEach((n, i) => tone(SCALE[n], 0.18, { at: i * 0.13, vol: 0.22 })); },
  drum() { for (let i = 0; i < 16; i++) noise(0.04, 0.12 + i * 0.01, i * 0.07); },
};
