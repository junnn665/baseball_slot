// 効果音は全部その場で合成する(音声ファイルなし)
let ctx = null, master = null, muted = false, style = "std";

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

function tone(freq, dur = 0.12, { type = "square", vol = 0.3, at = 0, slide = 0, out = null } = {}) {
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
  o.connect(g); g.connect(out || master);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur = 0.08, vol = 0.2, at = 0, hp = 1200) {
  if (muted) return;
  const c = ac(); if (!c) return;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
  f.type = "highpass"; f.frequency.value = hp;
  s.buffer = buf; g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(master);
  s.start(c.currentTime + at);
}

const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568];

// 音の雰囲気ごとの基本の音色
const STYLE = {
  std:   { label: "スタンダード", wave: "square",   bell: false },
  slot:  { label: "パチスロ風",   wave: "sawtooth", bell: false },
  medal: { label: "メダルゲーム風", wave: "triangle", bell: true },
};
export const SOUND_STYLES = Object.entries(STYLE).map(([key, v]) => ({ key, label: v.label }));

function bell(freq, at = 0, vol = 0.2) {
  tone(freq, 0.5, { type: "sine", vol, at });
  tone(freq * 2.76, 0.25, { type: "sine", vol: vol * 0.35, at });
}

/* ---------- 連チャン中の BGM ---------- */
let bgmTimer = 0, bgmStep = 0;
const BGM = [0, 4, 7, 4, 2, 5, 9, 5, 0, 4, 7, 11, 9, 7, 5, 4];
function bgmTick() {
  if (muted) return;
  const n = BGM[bgmStep % BGM.length], root = bgmStep % 32 < 16 ? 262 : 294;
  const f = root * Math.pow(2, n / 12);
  const w = STYLE[style].wave;
  tone(f * 2, 0.1, { type: w, vol: 0.06 });
  if (bgmStep % 2 === 0) tone(root / 2, 0.14, { type: "triangle", vol: 0.12 });
  if (bgmStep % 4 === 0) noise(0.05, 0.12, 0, 4000);
  bgmStep++;
}

export const Sound = {
  unlock() { ac(); },
  setMuted(v) { muted = v; if (v) this.bgmStop(); },
  get muted() { return muted; },
  setStyle(s) { if (STYLE[s]) style = s; },
  get style() { return style; },
  get styleLabel() { return STYLE[style].label; },

  spin() {
    if (style === "medal") { bell(784, 0, 0.12); return; }
    noise(0.06, 0.25); tone(220, 0.08, { type: "triangle", vol: 0.2, slide: 2 });
  },
  // 打球音
  bat() { noise(0.05, 0.5); tone(1800, 0.05, { type: "square", vol: 0.12, slide: 0.5 }); },
  stop(tier) {
    const f = SCALE[Math.min(tier + 1, SCALE.length - 1)];
    if (style === "medal") bell(f, 0, 0.12 + tier * 0.03);
    else if (style === "slot") { tone(f / 2, 0.05, { type: "square", vol: 0.25 }); noise(0.02, 0.2, 0, 3000); }
    else tone(f, 0.09, { type: "square", vol: 0.18 });
    if (tier >= 4) this.bat();
  },
  count(k) { tone(700 + k * 500, 0.03, { type: "square", vol: 0.06 }); },
  up() { [0, 2, 4].forEach((n, i) => tone(SCALE[n] * 1.5, 0.12, { at: i * 0.07, vol: 0.18, type: STYLE[style].wave })); },
  down() { tone(330, 0.25, { type: "sawtooth", vol: 0.15, slide: 0.6 }); },

  // 予告音。レベルが上がるほど派手に
  pre(level) {
    if (!level) return;
    if (style === "medal") { for (let i = 0; i < level; i++) bell(SCALE[i + 2], i * 0.09, 0.15); return; }
    if (level <= 2) { tone(level === 1 ? 880 : 1047, 0.12, { type: STYLE[style].wave, vol: 0.18 }); return; }
    this.kyuin(level - 2);
  },
  // 駆け上がる「キュイン」
  kyuin(times = 1) {
    for (let i = 0; i < times; i++) {
      tone(500, 0.32, { type: style === "medal" ? "triangle" : "sawtooth", vol: 0.2, at: i * 0.34, slide: 4 });
      tone(1000, 0.32, { type: "square", vol: 0.08, at: i * 0.34, slide: 4 });
    }
  },
  reach() {
    if (style === "medal") { [0, 4, 7, 12].forEach((n, i) => bell(523 * Math.pow(2, n / 12), i * 0.08, 0.15)); return; }
    for (let i = 0; i < 6; i++) tone(i % 2 ? 784 : 1047, 0.1, { type: STYLE[style].wave, vol: 0.16, at: i * 0.1 });
  },
  heartbeat() { tone(70, 0.12, { type: "sine", vol: 0.5 }); tone(60, 0.14, { type: "sine", vol: 0.4, at: 0.18 }); },
  hr() {
    this.bat();
    if (style === "medal") { [0, 2, 4, 7].forEach((n, i) => bell(SCALE[n], 0.08 + i * 0.09, 0.15)); return; }
    [0, 2, 4, 7].forEach((n, i) => tone(SCALE[n], 0.16, { at: 0.08 + i * 0.09, vol: 0.2, type: STYLE[style].wave }));
  },
  grand() {
    this.bat();
    if (style === "medal") { [0, 2, 4, 5, 7, 8].forEach((n, i) => bell(SCALE[n], 0.08 + i * 0.08, 0.18)); return; }
    [0, 2, 4, 5, 7, 7].forEach((n, i) => tone(SCALE[n] * 1.5, 0.18, { at: 0.08 + i * 0.08, vol: 0.2, type: "sawtooth" }));
    tone(80, 0.6, { type: "sine", vol: 0.4, at: 0.05, slide: 0.5 });
  },
  perfect() {
    this.kyuin(2);
    [0, 4, 7, 12, 7, 12, 16].forEach((n, i) => tone(523 * Math.pow(2, n / 12), 0.2, { at: 0.7 + i * 0.11, vol: 0.2, type: STYLE[style].wave }));
  },
  zone() { for (let i = 0; i < 10; i++) tone(300 + i * 90, 0.07, { at: i * 0.04, vol: 0.14, type: "sawtooth" }); },
  bad() { tone(200, 0.4, { type: "sawtooth", vol: 0.2, slide: 0.5 }); },
  siren() { for (let i = 0; i < 6; i++) tone(i % 2 ? 660 : 880, 0.2, { at: i * 0.2, vol: 0.14, type: "triangle" }); },
  fanfare() { [0, 0, 2, 4, 2, 4, 7].forEach((n, i) => tone(SCALE[n], 0.18, { at: i * 0.13, vol: 0.22, type: style === "medal" ? "triangle" : "square" })); },
  drum() { for (let i = 0; i < 16; i++) noise(0.04, 0.12 + i * 0.01, i * 0.07); },

  // フリーズ: 低いうなりのあと無音
  freeze() { tone(55, 1.2, { type: "sawtooth", vol: 0.25, slide: 0.5 }); noise(0.3, 0.3, 0, 200); },
  freezeHit() { this.kyuin(3); noise(0.2, 0.4, 1.0); },

  bgmStart() {
    if (bgmTimer || muted) return;
    bgmStep = 0; bgmTick();
    bgmTimer = setInterval(bgmTick, 60000 / 150 / 2);
  },
  bgmStop() { clearInterval(bgmTimer); bgmTimer = 0; },
};
