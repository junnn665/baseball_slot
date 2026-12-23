// 白球ライフ — ゲームの中身(抽選・成長・進路)。画面には触らない。
// ブラウザでも Node でも動く純粋なモジュール。

/* ---------- 乱数 ---------- */
export function makeRng(seed = (Math.random() * 2 ** 32) >>> 0) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rint = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));
const pickW = (rng, w) => {
  let u = rng() * w.reduce((s, x) => s + x, 0);
  for (let i = 0; i < w.length; i++) { u -= w[i]; if (u < 0) return i; }
  return w.length - 1;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- 定数 ---------- */
export const COHORT = 42000; // 1学年あたりの高校硬式野球部員(約13万人 ÷ 3学年)

// リールの出目。打席の結果になぞらえている。
export const TIERS = [
  { key: "foul",   name: "ファウル",     short: "F",  min: 0,  max: 1,  color: "#7d8799" },
  { key: "single", name: "ヒット",       short: "H",  min: 1,  max: 2,  color: "#e9eef6" },
  { key: "double", name: "ツーベース",   short: "2B", min: 3,  max: 4,  color: "#38a8ff" },
  { key: "triple", name: "スリーベース", short: "3B", min: 5,  max: 7,  color: "#2fd27a" },
  { key: "hr",     name: "ホームラン",   short: "HR", min: 8,  max: 12, color: "#ff9a1f" },
  { key: "grand",  name: "満塁弾",       short: "満塁", min: 15, max: 20, color: "#ff4fd8" },
];
export const BASE_W = [30, 32, 20, 11, 5, 2];

export const TALENTS = [
  { key: "D", w: 25, shift: -0.25, start: -1 },
  { key: "C", w: 35, shift: -0.10, start: 0 },
  { key: "B", w: 25, shift: 0.05, start: 1 },
  { key: "A", w: 12, shift: 0.20, start: 2 },
  { key: "S", w: 3,  shift: 0.38, start: 3 },
];
export const GROWTH = [
  { key: "early",  name: "早熟", w: 30, stage: { es: 0.20, jh: 0.15, hs: -0.05, adult: -0.25, pro: -0.30 } },
  { key: "normal", name: "普通", w: 45, stage: { es: 0, jh: 0, hs: 0, adult: -0.05, pro: -0.12 } },
  { key: "late",   name: "晩成", w: 25, stage: { es: -0.20, jh: -0.08, hs: 0.10, adult: 0.25, pro: 0.10 } },
];

export const ABIL = {
  batter:  [["contact", "ミート"], ["power", "パワー"], ["speed", "走力"], ["arm", "肩力"], ["field", "守備"]],
  pitcher: [["velo", "球速"], ["control", "制球"], ["stamina", "スタミナ"], ["breaking", "変化球"], ["kire", "キレ"]],
  two:     [["contact", "ミート"], ["power", "パワー"], ["speed", "走力"], ["velo", "球速"], ["control", "制球"], ["breaking", "変化球"]],
};
export const ROLE_LABEL = { batter: "野手", pitcher: "投手", two: "二刀流" };
export const bats = L => L.role !== "pitcher";
export const pitches = L => L.role !== "batter";
export const POSITIONS = ["捕手", "一塁手", "二塁手", "三塁手", "遊撃手", "左翼手", "中堅手", "右翼手"];

// roles: [ベンチ入り, レギュラー, 主力] になれる同学年内の上位%(小さいほど厳しい)
export const TEAMS = {
  youth:    { name: "地元の少年野球チーム", stage: "es", shift: 0,    years: 6, roles: [100, 60, 15] },
  jhClub:   { name: "中学の野球部",         stage: "jh", shift: 0,    years: 3, roles: [90, 50, 10] },
  jhElite:  { name: "強豪の硬式クラブ",     stage: "jh", shift: 0.15, years: 3, roles: [25, 10, 2.5] },
  hsPublic: { name: "地元の公立高校",       stage: "hs", shift: 0,    years: 3, roles: [55, 30, 8], koshien: 0.015, winP: 0.40 },
  hsElite:  { name: "強豪私立高校",         stage: "hs", shift: 0.20, years: 3, roles: [12, 5, 1],  koshien: 0.18,  winP: 0.55 },
  univ:     { name: "大学の野球部",         stage: "adult", shift: 0.10, years: 4, roles: [15, 6, 1.5] },
  corp:     { name: "社会人野球チーム",     stage: "adult", shift: 0.10, years: 3, roles: [5, 2, 0.5] },
  indep:    { name: "独立リーグ",           stage: "adult", shift: 0.05, years: 4, roles: [10, 4, 1] },
  pro:      { name: "プロ球団",             stage: "pro", shift: 0, years: 99, roles: null },
  mlb:      { name: "メジャーリーグ",       stage: "mlb", shift: 0, years: 99, roles: null },
};

export const STATUS_LABEL = { rookie: "見習い", out: "ベンチ外", bench: "ベンチ入り", reg: "レギュラー", star: "" };
export const STATUS_RANK = { rookie: 0, out: 0, bench: 1, reg: 2, star: 3 };
export const starLabel = L => (L.role === "pitcher" ? "エース" : L.role === "two" ? "エースで4番" : "4番");
export const statusText = (L, s = L.status) => (s === "star" ? starLabel(L) : STATUS_LABEL[s] || "");

export const PRO_STATUS = [
  { key: "farm",  name: "二軍",           min: 0 },
  { key: "half",  name: "一軍と二軍を往復", min: 89 },
  { key: "first", name: "一軍",           min: 92 },
  { key: "main",  name: "一軍の主力",     min: 95 },
  { key: "star",  name: "球界の顔",       min: 98 },
];

// メジャーでの立場
export const MLB_STATUS = [
  { key: "minor", name: "マイナー",       min: 0 },
  { key: "bench", name: "メジャーの控え", min: 93 },
  { key: "reg",   name: "メジャーのレギュラー", min: 95 },
  { key: "main",  name: "メジャーの主力", min: 97 },
  { key: "star",  name: "メジャーのスター", min: 99 },
];
export const MLB = { postingYear: 6, faYear: 9, minorLimit: 2 };
// 年齢での一律引退はない。衰えで総合が基準を割るまで、何歳でも現役を続けられる

export const KOSHIEN_ROUND = ["初戦敗退", "2回戦敗退", "3回戦敗退", "ベスト8", "ベスト4", "準優勝", "優勝"];

/* ---------- 成績表示 ---------- */
export function gradeOf(v) {
  const g = [[125, "SSS", "#8ff7ff"], [100, "SS", "#ffe14f"], [90, "S", "#ff4fd8"], [80, "A", "#ff9a1f"], [70, "B", "#ffd23f"], [60, "C", "#2fd27a"], [50, "D", "#38a8ff"], [40, "E", "#9fb2c8"], [30, "F", "#7d8799"], [0, "G", "#5b6474"]];
  return g.find(([min]) => v >= min);
}
// 90km〜。80を超えると一段と伸び、99で165km（日本人の最速クラス）。
// 限界突破(100〜)でも目に見えて伸び、110で170km、150で185km
export const kmh = v => v <= 99 ? Math.round(90 + v * 0.66 + Math.max(0, v - 80) * 0.5) : 165 + Math.round((v - 99) * 0.4);
export const total = L => Math.round(L.vals.reduce((a, b) => a + b, 0) / L.vals.length);

/* ---------- 人生をつくる ---------- */
// 設定6モード: 大きい出目が出やすく、ZONE も続きやすい
// cap: 能力の上限。設定6は99で頭打ちにせず「限界突破」して cap まで伸びる
export const BOOST = { shift: 0.4, zoneCont: 0.5, finalRank: 12, proTarget: 93, cap: 150 };
// 通常モードも99を超えられるが、伸びるのは ZONE RUSH 中か覚醒した年だけ。上限は NORMAL_CAP
export const NORMAL_CAP = 110;
export const capOf = L => (L.boost ? BOOST.cap : NORMAL_CAP);
// その年に、その能力が伸びてよい上限
const yearCap = (L, v, surge) => (L.boost || surge ? capOf(L) : Math.max(99, v));
// 限界突破(100〜)の伸びやすさ。99までの damp(0.18)よりは伸びるが、上ほど伸びにくい
export const dampOver = v => clamp(0.42 - (v - 99) / 200, 0.2, 0.42);
// 設定6はもっと伸びやすい(SSS に半分以上、150 に1割弱が届く)
export const dampOverBoost = v => clamp(0.9 - (v - 99) / 150, 0.55, 0.9);

export function newLife({ name = "", role = "batter", pos = "遊撃手", talent: tk = null, boost = false, rival = false } = {}, rng = Math.random) {
  const talent = TALENTS.find(t => t.key === tk) || TALENTS[pickW(rng, TALENTS.map(t => t.w))];
  const growth = GROWTH[pickW(rng, GROWTH.map(g => g.w))];
  const vals = ABIL[role].map(() => clamp(rint(rng, 4, 13) + talent.start, 1, 99));
  return {
    name, role, pos: role === "pitcher" ? "投手" : role === "two" ? `投手・${pos}` : pos, boost: !!boost,
    seasons: [],
    talent: talent.key, growth: growth.key,
    vals, year: 0, age: 6,
    teamKey: "youth", teamYear: 0, status: "rookie", bestStatus: "rookie",
    zone: 0, zoneCount: 0, injuries: 0, awakened: false, grands: 0,
    path: [{ team: "youth", from: 6 }],
    koshien: { apps: 0, best: -1, asReg: false },
    ranks: [], lamps: [],
    submitted: false, draft: null,
    pro: null,
    pending: null, done: false, retireReason: "",
    basePos: role === "pitcher" ? "右翼手" : pos, converts: 0, lastConvert: -99, convertLog: [],
    marks: {}, awards: [], maxKmh: 0, gainHist: [], num: null, numLog: [],
    rival: rival ? makeRival(rng) : null,
  };
}

/* ---------- ログインボーナス ---------- */
// 遊んだ日数(通算)で7日周期。もらった特典は、次の「いつもの」人生の最初に使う
export const LOGIN_BONUS = [
  { day: 1, name: "全能力 +3",       sub: "少しだけ先にスタート",       plus: 3 },
  { day: 2, name: "全能力 +5",       sub: "いいスタートが切れる",       plus: 5 },
  { day: 3, name: "素質アップ",      sub: "素質がひとつ上がる",         talentUp: 1 },
  { day: 4, name: "全能力 +8",       sub: "同級生より頭ひとつ上",       plus: 8 },
  { day: 5, name: "ZONE スタート",   sub: "小1から ZONE RUSH に入る",   zone: 2 },
  { day: 6, name: "素質 S 確定",     sub: "最高の素質で生まれる",       talentS: true },
  { day: 7, name: "覚醒スタート",    sub: "全能力 +10・素質S・ZONE",    plus: 10, talentS: true, zone: 2 },
];
export const loginBonusFor = days => LOGIN_BONUS[(Math.max(1, days) - 1) % LOGIN_BONUS.length];
export function applyLoginBonus(L, day) {
  const b = LOGIN_BONUS.find(x => x.day === day);
  if (!b) return null;
  const idx = TALENTS.findIndex(t => t.key === L.talent);
  const to = b.talentS ? TALENTS.length - 1 : b.talentUp ? Math.min(TALENTS.length - 1, idx + b.talentUp) : idx;
  const startUp = TALENTS[to].start - TALENTS[idx].start; // 素質が上がったぶん、最初の能力も少し上がる
  L.talent = TALENTS[to].key;
  L.vals = L.vals.map(v => clamp(v + startUp + (b.plus || 0), 1, 99));
  if (b.zone) L.zone = Math.max(L.zone, b.zone);
  L.loginBonus = day;
  return b;
}

/* ---------- ライバル ---------- */
const RIVAL_SEI = ["鷹野", "剣持", "氷室", "獅堂", "黒瀬", "真壁", "鬼塚", "不破", "神崎", "龍崎", "久遠", "雷堂"];
const RIVAL_MEI = ["翔", "迅", "豪", "嵐", "剛", "隼人", "煌", "烈", "響", "仁"];
export const RIVAL_SHIFT = 0.25;
export function makeRival(rng) {
  const role = rng() < 0.4 ? "pitcher" : rng() < 0.15 ? "two" : "batter";
  const R = newLife({
    name: `${RIVAL_SEI[Math.floor(rng() * RIVAL_SEI.length)]} ${RIVAL_MEI[Math.floor(rng() * RIVAL_MEI.length)]}`,
    role, pos: POSITIONS[Math.floor(rng() * POSITIONS.length)], talent: rng() < 0.35 ? "S" : "A",
  }, rng);
  R.isRival = true;
  return R;
}

export function yearLabel(L) {
  const t = L.teamKey, n = L.teamYear + 1;
  if (t === "youth") return `小学${n}年`;
  if (t.startsWith("jh")) return `中学${n}年`;
  if (t.startsWith("hs")) return `高校${n}年`;
  if (t === "univ") return `大学${n}年`;
  if (t === "pro") return `プロ${n}年目`;
  if (t === "mlb") return `メジャー${n}年目`;
  return `${TEAMS[t].name.replace("チーム", "")} ${n}年目`;
}
export const teamName = L => TEAMS[L.teamKey].name;

/* ---------- 1年を回す ---------- */
export const damp = v => clamp(1.15 - v / 100, 0.18, 1);
const dampFor = (L, v) => (v >= 99 ? (L.boost ? dampOverBoost(v) : dampOver(v)) : damp(v));
export function weights(s) { return BASE_W.map((w, i) => w * Math.exp(s * (i - 1.5))); }

export function growthShift(L) {
  const team = TEAMS[L.teamKey];
  const talent = TALENTS.find(t => t.key === L.talent);
  const growth = GROWTH.find(g => g.key === L.growth);
  let s = talent.shift + growth.stage[team.stage === "mlb" ? "pro" : team.stage] + team.shift;
  if (L.status === "reg" || L.status === "star") s += 0.06;
  if (L.status === "out") s -= 0.06;
  if (L.teamKey === "pro" || L.teamKey === "mlb") s += L.age >= 29 ? -0.3 : 0;
  if (L.zone > 0) s += 0.4;
  if (L.boost) s += BOOST.shift;
  if (L.isRival) s += RIVAL_SHIFT; // ライバルは天才肌
  return s;
}

// 1年ぶんの抽選。結果だけ返し、Lは書き換える。
export function spin(L, rng = Math.random, force = null) {
  const s = growthShift(L);
  const w = weights(s);
  const tiers = L.vals.map((_, i) => (force && force.tiers ? force.tiers[i] : pickW(rng, w)));
  const target = !(force && force.tiers) && L.target ? L.target[L.year + 1] : null;
  const injury = force ? !!force.injury : !target && rng() < 0.03;
  const awaken = force ? !!force.awaken : (!L.awakened && rng() < 0.004);
  const raw = tiers.map(t => rint(rng, TIERS[t].min, TIERS[t].max));
  // 上手くなるほど伸びにくい
  // ただしヒット以上なら最低でも +1 は伸びる
  // 通常モードで99を超えられるのは、ZONE RUSH 中か覚醒した年だけ
  const surge = L.zone > 0 || awaken;
  const caps = L.vals.map(v => yearCap(L, v, surge));
  let gains = raw.map((g, i) => (g > 0 ? Math.max(1, Math.round(g * dampFor(L, L.vals[i]))) : 0));
  // 設定6: プロ級に育つ道筋より下なら、低い出目から順に底上げする
  if (target != null) {
    const mean = () => L.vals.reduce((a, v, i) => a + clamp(v + gains[i], 1, caps[i]), 0) / L.vals.length;
    let guard = 0;
    while (mean() < target && guard++ < 30) {
      let lo = -1;
      tiers.forEach((t, i) => { if (t < 5 && L.vals[i] + gains[i] < caps[i] && (lo < 0 || t < tiers[lo])) lo = i; });
      if (lo < 0) break;
      tiers[lo]++;
      gains[lo] = Math.max(gains[lo], Math.round(TIERS[tiers[lo]].max * dampFor(L, L.vals[lo])));
    }
  }
  if (injury) gains = gains.map(g => Math.floor(g / 3));
  if (awaken) gains = gains.map(g => g + 10);
  // 30歳を過ぎると衰えが来る
  // 42歳を過ぎると衰えが一段と速くなる(年齢の上限はないが、ふつうは40代で力尽きる)
  const decline = L.age >= 31 ? L.vals.map(() => rint(rng, 1, 2 + Math.floor((L.age - 31) / 3) + Math.max(0, L.age - 42))) : L.vals.map(() => 0);
  const before = L.vals.slice();
  L.vals = L.vals.map((v, i) => clamp(Math.min(v + gains[i], caps[i]) - decline[i], 1, caps[i]));
  const wasZone = L.zone > 0;
  if (L.zone > 0) L.zone--;
  // ZONE の最終年に、まれに1年延長(継続)
  const zoneCont = wasZone && L.zone === 0 && (force && "zoneCont" in force ? !!force.zoneCont : rng() < (L.boost ? BOOST.zoneCont : 0.25));
  if (zoneCont) L.zone = 1;
  const big = tiers.filter(t => t >= 4).length;
  const allSame = tiers.every(t => t === tiers[0]) && tiers[0] >= 2;
  const zoneIn = !wasZone && (big >= 3 || allSame) && (force ? force.zone !== false : true);
  if (zoneIn) { L.zone = 2; L.zoneCount++; }
  if (awaken) L.awakened = true;
  if (injury) L.injuries++;
  L.grands += tiers.filter(t => t === 5).length;
  L.lamps[L.year] = Math.max(...tiers);
  L.year++;
  if (injury) L.lastInjury = L.year;
  (L.gainHist = L.gainHist || []).push((L.vals.reduce((a, b) => a + b, 0) - before.reduce((a, b) => a + b, 0)) / L.vals.length);
  return { tiers, gains, decline, before, injury, awaken, zoneIn, zoneCont, inZone: wasZone, zoneLeft: L.zone, after: L.vals.slice() };
}

/* ---------- 設定6の育成目標 ---------- */
// 高3の夏(12回目)に同学年の上位 BOOST.finalRank 位以内=プロ級。小1から少しずつ目標を上げていく
export function setBoostTargets(L, cohort) {
  if (!L.boost) { L.target = null; return; }
  const t = [0];
  for (let y = 1; y <= 12; y++) {
    const r = Math.exp(Math.log(3000) + (Math.log(BOOST.finalRank) - Math.log(3000)) * (y - 1) / 11);
    const arr = cohort.totals[y];
    const idx = clamp(Math.floor(arr.length * (1 - r / COHORT)), 0, arr.length - 1);
    t.push(arr[idx] + (y === 12 ? 1 : 0));
  }
  // 高校のあとも育ち続け、数年で一軍レベル(BOOST.proTarget)に届く。30歳ごろまで維持
  for (let y = 13; y <= 25; y++) t.push(Math.max(t[12], Math.min(BOOST.proTarget, t[12] + (y - 12) * 2)));
  L.target = t;
}

/* ---------- 順位 ---------- */
// cohort.totals[y] = y回回したあとの同学年の総合値(昇順)
export function rankOf(cohort, y, t) {
  const arr = cohort.totals[clamp(y, 1, cohort.totals.length - 1)];
  let lo = 0, hi = arr.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] <= t) lo = m + 1; else hi = m; }
  const better = arr.length - lo;
  return clamp(Math.round((better / arr.length) * COHORT) + 1, 1, COHORT);
}
export const rank = (cohort, L) => (L.year === 0 ? COHORT : rankOf(cohort, Math.min(L.year, cohort.totals.length - 1), total(L)));
const pctOf = r => (r / COHORT) * 100;

function statusFor(L, r) {
  const team = TEAMS[L.teamKey];
  if (L.teamKey === "youth" && L.teamYear < 3) return "rookie";
  let [b, g, s] = team.roles;
  if (L.teamYear === 0 && (team.stage === "jh" || team.stage === "hs")) { b *= 0.5; g *= 0.5; s *= 0.5; }
  const p = pctOf(r);
  return p <= s ? "star" : p <= g ? "reg" : p <= b ? "bench" : "out";
}

function proStatus(t) { let k = PRO_STATUS[0]; for (const s of PRO_STATUS) if (t >= s.min) k = s; return k; }

/* ---------- ドラフト ---------- */
const DRAFT_HS = [[20, 0.85], [50, 0.45], [130, 0.1], [350, 0.02]];
const DRAFT_ADULT = [[25, 0.7], [70, 0.25], [180, 0.05], [450, 0.01]];
export function draftChance(r, route, bonus = 1) {
  const table = route === "hs" ? DRAFT_HS : DRAFT_ADULT;
  const er = r * bonus;
  for (const [lim, p] of table) if (er <= lim) return p;
  return 0;
}
function draftSlot(r) { return r <= 15 ? "1位" : r <= 60 ? "上位" : r <= 200 ? "下位" : "育成"; }

function runDraft(L, cohort, rng, route) {
  const r = rank(cohort, L);
  let bonus = 1;
  if (route === "hs" && L.koshien.asReg) bonus = 0.75;
  if (route !== "hs" && L.status === "star") bonus = 0.8;
  const p = draftChance(r, route, bonus);
  // 設定6はドラフトに出れば必ず指名される
  const ok = L.boost || rng() < p;
  const slot = ok ? draftSlot(r * bonus) : null;
  L.draft = { tried: true, ok, slot, rank: r, age: L.age };
  return { type: "draft", ok, slot, rank: r };
}

/* ---------- 進路 ---------- */
function setTeam(L, key, rng = Math.random) {
  L.teamKey = key; L.teamYear = 0;
  if (key === "pro" && !L.pro) giveNumber(L, rng);
  if (key === "mlb" && !L.mlb) L.mlbNum = L.num && L.num < 100 ? L.num : rint(rng, 11, 99);
  L.path.push({ team: key, from: L.age });
  L.status = "out";
  if (key.startsWith("hs")) L.school = schoolName(rng, key === "hsElite");
  if (key === "pro" && L.pro) { L.teamYear = L.pro.years; L.pro.farmRun = 0; L.pro.back = true; } // メジャーから復帰
  else if (key === "pro") { L.pro = { years: 0, first: 0, best: "farm", titles: 0, farmRun: 0, log: [] }; L.status = "bench"; }
  if (key === "mlb") {
    L.mlb = L.mlb || { years: 0, major: 0, best: "minor", titles: 0, titleList: [], minorRun: 0, from: L.age, tries: 0 };
    L.mlb.minorRun = 0; L.mlb.tries = (L.mlb.tries || 0) + 1;
    L.teamYear = L.mlb.years; // 2回目の挑戦は通算年数から数える
  }
}

export const PATH_OPTIONS = {
  proSubmit: { label: "プロ志望届を出す", note: "指名されなければ、ほかの道を探す", noteBoost: "設定6：出せば指名確定" },
  univ:      { label: "大学で続ける",     note: "4年後にもう一度ドラフトへ" },
  corp:      { label: "社会人野球へ",     note: "3年後にドラフト解禁" },
  mlbDirect: { label: "メジャー球団と契約する", note: "日本のプロを経ずに海を渡る。まずはマイナーから" },
  indep:     { label: "独立リーグへ",     note: "毎年ドラフトのチャンス・最長4年" },
  retire:    { label: "ここで野球を終える", note: "ここまでの人生でカードをつくる" },
};

function hsPathOptions(L, cohort) {
  const r = rank(cohort, L);
  const opts = [];
  if (!L.submitted) opts.push("proSubmit");
  opts.push("univ");
  if (r <= 2500 && !L.submitted) opts.push("corp");
  opts.push("mlbDirect");
  opts.push("indep", "retire");
  return opts;
}

// 1年の終わり。立場・大会・進学を処理して、画面に出すできごとを返す。
// ライバルも同じだけ1年進み、記録ニュースや転向の話もここで出る。
export function endYear(L, cohort, rng = Math.random) {
  const ev = endYearCore(L, cohort, rng);
  if (!L.isRival) ev.push(...yearNews(L));
  if (!L.pending && !L.done) offerConvert(L, rng);
  if (L.rival && !L.rival.done) ev.push(...stepRival(L, cohort, rng));
  return ev;
}

function endYearCore(L, cohort, rng) {
  const ev = [];
  const r = rank(cohort, L);
  L.ranks[L.year - 1] = r;

  if (L.teamKey === "pro") return endProYear(L, rng);
  if (L.teamKey === "mlb") return endMlbYear(L, rng);

  const prev = L.status;
  L.status = statusFor(L, r);
  if (STATUS_RANK[L.status] > STATUS_RANK[L.bestStatus]) L.bestStatus = L.status;
  if (L.status !== prev) ev.push({ type: "status", from: prev, to: L.status, up: STATUS_RANK[L.status] > STATUS_RANK[prev] });

  const team = TEAMS[L.teamKey];
  const stats = seasonStats(L, rng);
  if (stats) { L.seasons.push({ label: yearLabel(L), team: L.teamKey, age: L.age, stats }); ev.push({ type: "season", stats, line: statLine(stats) }); }
  if (team.stage === "hs") ev.push(summer(L, rng, false, L.rival));

  L.teamYear++; L.age++;

  if (L.teamKey === "indep" && L.teamYear >= 1) {
    const d = runDraft(L, cohort, rng, "adult");
    if (d.ok) { ev.push(d); setTeam(L, "pro", rng); return ev; }
    if (L.teamYear >= team.years) { ev.push(d); finish(L, "独立リーグで4年間戦い、ユニフォームを脱いだ"); return ev; }
    if (rank(cohort, L) <= 600 || L.boost) ev.push(d);
    return ev;
  }

  if (L.teamYear < team.years) return ev;

  switch (L.teamKey) {
    case "youth": {
      if (pctOf(r) <= 20) L.pending = { kind: "fork", stage: "jh", options: ["jhElite", "jhClub"], rank: r };
      else { setTeam(L, "jhClub", rng); ev.push({ type: "enter", team: "jhClub" }); }
      break;
    }
    case "jhClub": case "jhElite": {
      if (pctOf(r) <= 15) L.pending = { kind: "fork", stage: "hs", options: ["hsElite", "hsPublic"], rank: r };
      else { setTeam(L, "hsPublic", rng); ev.push({ type: "enter", team: "hsPublic" }); }
      break;
    }
    case "hsPublic": case "hsElite":
      L.pending = { kind: "path", stage: "hs", options: hsPathOptions(L, cohort), rank: r };
      break;
    case "univ": {
      // 実力が足りなければ、そもそもプロ志望届を出さない
      const d = r <= 800 || L.boost ? runDraft(L, cohort, rng, "adult") : null;
      if (d) ev.push(d);
      if (d && d.ok) setTeam(L, "pro", rng);
      else L.pending = { kind: "path", stage: "univ", options: [...(r <= 1500 ? ["corp"] : []), "mlbDirect", "indep", "retire"], rank: r };
      break;
    }
    case "corp": {
      const d = r <= 800 || L.boost ? runDraft(L, cohort, rng, "adult") : null;
      if (d) ev.push(d);
      if (d && d.ok) setTeam(L, "pro", rng);
      else finish(L, "社会人野球でプレーを続け、現役を退いた");
      break;
    }
  }
  return ev;
}

/* ---------- 1年の成績(打率・防御率など) ---------- */
// 同じ段階の選手と比べた実力 x (おおむね -1〜1.3)
const STAGE_BASE = { es: [15, 25], jh: [28, 30], hs: [40, 30], adult: [55, 25], pro: [88, 8], mlb: [95, 5] };
function relSkill(L, keys) {
  const st = TEAMS[L.teamKey].stage, [b, sc] = STAGE_BASE[st];
  const ab = ABIL[L.role].map(a => a[0]);
  const vs = keys.map(k => { const i = ab.indexOf(k); return i >= 0 ? L.vals[i] : total(L); });
  const v = vs.reduce((a, x) => a + x, 0) / vs.length;
  // 限界突破(100〜)したぶんは、上限 1.4 を超えて成績に効く。150 なら4割打者・防御率0点台の格
  return clamp((v - b) / sc, -1.2, 1.4) + Math.max(0, v - 99) / 40;
}
const noise = (rng, a) => (rng() * 2 - 1) * a;
const rnd3 = x => Math.round(x * 1000) / 1000;

// 試合数: 立場で決まる。プロは一軍の試合数(二軍のときは二軍成績)
function gamesFor(L, proKey) {
  if (L.teamKey === "pro") return { farm: 80, half: 50, first: 110, main: 135, star: 143 }[proKey];
  if (L.teamKey === "mlb") return { minor: 90, bench: 70, reg: 140, main: 155, star: 160 }[proKey];
  return { rookie: 0, out: 0, bench: 8, reg: 30, star: 32 }[L.status] ?? 0;
}

export function seasonStats(L, rng, proKey = null) {
  const stage = TEAMS[L.teamKey].stage;
  if (stage === "es" || stage === "jh") return null;
  const G = gamesFor(L, proKey);
  if (!G) return { games: 0, farm: false };
  const two = L.role === "two";
  const s = { games: G, farm: proKey === "farm" || proKey === "minor", minor: proKey === "minor" };
  if (bats(L)) {
    const xc = relSkill(L, ["contact"]), xp = relSkill(L, ["power"]), xs = relSkill(L, ["speed"]);
    const pa = Math.round(G * (two ? 3.2 : 4.2) * (0.92 + rng() * 0.16));
    const ab = Math.round(pa * 0.89);
    const avg = clamp(0.255 + 0.055 * xc + noise(rng, 0.025), 0.12, 0.42);
    const h = Math.round(ab * avg);
    const hr = Math.max(0, Math.round(ab * clamp(0.022 + 0.03 * xp + noise(rng, 0.008), 0, 0.12)));
    const rbi = Math.max(hr, Math.round(hr * 2.2 + h * 0.22 + noise(rng, 4)));
    const sb = Math.max(0, Math.round(G * clamp(0.04 + 0.12 * xs + noise(rng, 0.03), 0, 0.4)));
    s.bat = { ab, h, avg: ab ? rnd3(h / ab) : 0, hr, rbi, sb };
  }
  if (pitches(L)) {
    const x = relSkill(L, ["velo", "control", "breaking"]), xk = relSkill(L, ["velo", "kire", "breaking"]);
    const pro = L.teamKey === "pro" || L.teamKey === "mlb";
  const starter = L.status === "star" || proKey === "main" || proKey === "star" || proKey === "reg" && L.teamKey === "mlb" || !pro;
    // 限界突破(x>1.4)した先発は、登板も勝ちも増える(150 なら20勝超え)
    const xs = relSkill(L, ["stamina"]), over = Math.max(0, x - 1.4), overS = Math.max(0, xs - 1.4);
    const pg = Math.max(1, Math.round(G * (two ? 0.13 : starter ? 0.18 : 0.35) * (1 + (starter ? 0.15 * overS : 0)) * (0.85 + rng() * 0.3)));
    const ip = Math.max(1, Math.round(pg * (starter ? 6.3 + 0.8 * xs : 1.1) * (0.9 + rng() * 0.2)));
    // 限界突破のぶんは防御率にはやや控えめに効かせる(150 なら0点台が当たり前)
    const xe = x <= 1.4 ? x : 1.4 + over * 0.75;
    const era = clamp(3.6 - 1.25 * xe + noise(rng, 0.45), 0.5, 9.9);
    const er = Math.round(ip * era / 9);
    const k = Math.max(0, Math.round(ip * clamp(7.2 + 2.2 * xk + noise(rng, 0.8), 3, 14) / 9));
    const dec = starter ? Math.round(pg * (0.7 + 0.05 * over)) : Math.round(pg * 0.15);
    const wp = clamp(0.5 + 0.18 * x + noise(rng, 0.08), 0.1, over > 0 ? 0.95 : 0.9);
    const w = Math.round(dec * wp);
    s.pit = { g: pg, ip, er, era: Math.round(er / ip * 9 * 100) / 100, k, w, l: dec - w };
  }
  return s;
}

export const fmtAvg = a => (a >= 1 ? "1.000" : "." + String(Math.round(a * 1000)).padStart(3, "0"));
export function statLine(s) {
  if (!s) return "";
  if (!s.games) return "出場なし";
  const parts = [];
  if (s.bat) parts.push(`打率${fmtAvg(s.bat.avg)} ${s.bat.hr}本 ${s.bat.rbi}打点${s.bat.sb >= 10 ? ` ${s.bat.sb}盗塁` : ""}`);
  if (s.pit) parts.push(`${s.pit.w}勝${s.pit.l}敗 防御率${s.pit.era.toFixed(2)} ${s.pit.k}奪三振`);
  return (s.farm ? (s.minor ? "マイナー " : "二軍 ") : "") + parts.join(" / ");
}
// 通算(プロは一軍の成績だけ)
export function careerStats(L, filter) {
  const ss = L.seasons.filter(x => x.stats && x.stats.games && filter(x));
  const c = { seasons: ss.length };
  const b = ss.filter(x => x.stats.bat).map(x => x.stats.bat);
  if (b.length) {
    const ab = b.reduce((a, x) => a + x.ab, 0), h = b.reduce((a, x) => a + x.h, 0);
    c.bat = { ab, h, avg: ab ? h / ab : 0, hr: b.reduce((a, x) => a + x.hr, 0), rbi: b.reduce((a, x) => a + x.rbi, 0), sb: b.reduce((a, x) => a + x.sb, 0) };
  }
  const p = ss.filter(x => x.stats.pit).map(x => x.stats.pit);
  if (p.length) {
    const ip = p.reduce((a, x) => a + x.ip, 0), er = p.reduce((a, x) => a + x.er, 0);
    c.pit = { ip, era: ip ? er / ip * 9 : 0, w: p.reduce((a, x) => a + x.w, 0), l: p.reduce((a, x) => a + x.l, 0), k: p.reduce((a, x) => a + x.k, 0) };
  }
  return c;
}
export function careerLine(c) {
  const parts = [];
  if (c.bat) parts.push(`打率${fmtAvg(c.bat.avg)} ${c.bat.h}安打 ${c.bat.hr}本塁打 ${c.bat.rbi}打点`);
  if (c.pit) parts.push(`${c.pit.w}勝${c.pit.l}敗 防御率${c.pit.era.toFixed(2)} ${c.pit.k}奪三振`);
  return parts.join(" / ");
}
function titleName(L, st, rng) {
  const opts = [];
  if (L.teamKey === "mlb" && rng() < 0.3) return st && st.pit && !st.bat ? "最優秀投手賞" : "MVP";
  if (st && st.bat) { opts.push(["首位打者", st.bat.avg], ["本塁打王", st.bat.hr / 40], ["打点王", st.bat.rbi / 110]); if (st.bat.sb >= 25) opts.push(["盗塁王", st.bat.sb / 40]); }
  if (st && st.pit) { opts.push(["最優秀防御率", 2.5 / Math.max(0.5, st.pit.era)], ["最多勝", st.pit.w / 15], ["最多奪三振", st.pit.k / 180]); }
  if (!opts.length) return "タイトル";
  opts.sort((a, b) => b[1] - a[1] + noise(rng, 0.15));
  return opts[0][0];
}

/* ---------- 夏の大会(1試合ずつ) ---------- */
export const LOCAL_ROUNDS = ["1回戦", "2回戦", "3回戦", "4回戦", "準々決勝", "準決勝", "決勝"];
export const KOSHIEN_ROUNDS = ["1回戦", "2回戦", "3回戦", "準々決勝", "準決勝", "決勝"];
// 架空の学校名
const SCHOOL_A = ["北陵", "東雲", "青嵐", "白鷺", "桜台", "緑ヶ丘", "光陽", "若葉", "星城", "翠嶺", "朝霧", "紅葉台", "大鷲", "汐見", "黎明", "雷鳴", "天雲", "銀杏", "藤ノ森", "鳴海", "早瀬", "宵月", "石楠", "霧島台", "鷹ノ巣", "千鳥", "葵ヶ丘", "橘", "蒼穹"];
const SCHOOL_B = ["高", "学園", "工業", "商業", "実業", "学院", "第一", "総合"];
export const schoolName = (rng, elite) => SCHOOL_A[Math.floor(rng() * SCHOOL_A.length)] + (elite ? ["学園", "学院", "大附属", "実業"][Math.floor(rng() * 4)] : "高");

// 9回ぶんのスコア
function lineScore(rng, runs, innings = 9) {
  const line = Array(innings).fill(0);
  for (let i = 0; i < runs; i++) line[Math.floor(rng() * innings)]++;
  return line;
}
function uniqueSchool(rng, elite, used, mine) {
  for (let k = 0; k < 30; k++) {
    const n = schoolName(rng, elite);
    if (!used.has(n) && n !== mine) { used.add(n); return n; }
  }
  return schoolName(rng, elite);
}
function makeGame(L, rng, stage, round, win, playing, used) {
  const elite = L.teamKey === "hsElite";
  const big = rng() < 0.15;
  let mine, theirs;
  if (win) { mine = rint(rng, 2, big ? 12 : 8); theirs = rint(rng, 0, mine - 1); }
  else { theirs = rint(rng, 2, big ? 12 : 8); mine = rint(rng, 0, theirs - 1); }
  const close = Math.abs(mine - theirs) === 1;
  const sayonara = win && close && rng() < 0.4;
  const g = {
    stage, round, win, opp: uniqueSchool(rng, rng() < (stage === "koshien" ? 0.6 : 0.3), used, L.school),
    mine, theirs, lineMine: lineScore(rng, mine), lineTheirs: lineScore(rng, theirs),
    sayonara, note: "",
  };
  if (sayonara) { // サヨナラ: 9回裏に1点
    g.lineMine = lineScore(rng, mine - 1, 8).concat([1]);
  } else if (win) { // 勝っているので 9回裏はない
    g.lineMine = lineScore(rng, mine, 8).concat([0]);
  }
  // 自分の成績
  if (playing) {
    const t = total(L), parts = [];
    if (pitches(L)) {
      const ip = L.status === "star" ? (win ? 9 : rint(rng, 5, 9)) : rint(rng, 1, 4);
      const k = Math.max(0, Math.round(ip * (0.4 + t / 120) + rint(rng, -2, 2)));
      parts.push(`${ip}回 ${k}奪三振 ${Math.min(theirs, rint(rng, 0, theirs))}失点`);
    }
    if (bats(L)) {
      const ab = rint(rng, 3, 5);
      let h = 0; for (let i = 0; i < ab; i++) if (rng() < 0.12 + t / 300) h++;
      const hr = h > 0 && rng() < t / 400 ? 1 : 0;
      parts.push(`${ab}打数${h}安打${hr ? " 1本塁打" : ""}${h ? ` ${rint(rng, 0, h + hr)}打点` : ""}`);
    }
    g.note = parts.join("・");
  }
  return g;
}

export function summer(L, rng, forceKoshien = false, rival = null) {
  const team = TEAMS[L.teamKey];
  const playing = L.status === "reg" || L.status === "star";
  let p = team.koshien;
  if (L.teamKey === "hsPublic") p *= L.status === "star" ? 4 : L.status === "reg" ? 1.6 : 1;
  else p *= L.status === "star" ? 1.4 : 1;
  const inBench = L.status !== "out";
  // 地方大会を7つ勝てば甲子園。1試合の勝率は、甲子園に行ける確率 p から逆算
  const w = forceKoshien ? 1 : Math.pow(Math.min(p, 0.95), 1 / LOCAL_ROUNDS.length);
  const games = [], used = new Set();
  // ライバルの学校と、地方大会のどこかで当たることがある
  const rivalHs = rival && !rival.done && rival.teamKey.startsWith("hs") && rival.school && rival.school !== L.school;
  const rivalAt = rivalHs && rng() < 0.45 ? rint(rng, 2, LOCAL_ROUNDS.length - 1) : -1;
  if (rivalHs) used.add(rival.school);
  let koshien = false, wins = 0, lostAt = null, rivalGame = null;
  for (let i = 0; i < LOCAL_ROUNDS.length; i++) {
    const win = rng() < w;
    const g = makeGame(L, rng, "local", LOCAL_ROUNDS[i], win, playing, used);
    if (i === rivalAt) { g.opp = rival.school; g.rival = rival.name; rivalGame = g; }
    games.push(g);
    if (!win) { lostAt = LOCAL_ROUNDS[i]; break; }
    if (i === LOCAL_ROUNDS.length - 1) koshien = true;
  }
  if (koshien) {
    const wp = team.winP + (L.status === "star" ? 0.06 : 0);
    for (let i = 0; i < KOSHIEN_ROUNDS.length; i++) {
      const win = rng() < wp;
      games.push(makeGame(L, rng, "koshien", KOSHIEN_ROUNDS[i], win, playing, used));
      if (!win) break;
      wins++;
    }
    if (inBench) {
      L.koshien.apps++; L.koshien.best = Math.max(L.koshien.best, wins);
      if (playing) L.koshien.asReg = true;
    }
  }
  const round = koshien ? KOSHIEN_ROUND[wins] : `地方大会 ${lostAt}で敗退`;
  if (rivalGame) (L.rivalH2H = L.rivalH2H || { w: 0, l: 0 })[rivalGame.win ? "w" : "l"]++;
  return { type: "summer", koshien, wins, round, games, inBench, playing, school: L.school, grade: L.teamYear + 1, rivalGame: rivalGame && { name: rival.name, win: rivalGame.win, round: rivalGame.round } };
}

function endProYear(L, rng) {
  const ev = [];
  const t = total(L);
  const st = proStatus(t);
  const P = L.pro;
  const label = yearLabel(L);
  const stats = seasonStats(L, rng, st.key);
  L.seasons.push({ label, team: "pro", age: L.age, stats, pro: true });
  P.years++;
  L.teamYear++; L.age++;
  if (STATUS_IDX(st.key) > STATUS_IDX(P.best)) P.best = st.key;
  if (STATUS_IDX(st.key) >= 2) P.first++;
  let title = false;
  if (st.key === "main" && rng() < 0.08) title = true;
  if (st.key === "star" && rng() < 0.3) title = true;
  let titleLabel = "";
  if (title) { P.titles++; titleLabel = titleName(L, stats, rng); (P.titleList = P.titleList || []).push(titleLabel); }
  P.farmRun = STATUS_IDX(st.key) <= (L.age >= 28 ? 1 : 0) ? P.farmRun + 1 : 0;
  P.log.push({ age: L.age - 1, status: st.key, title });
  ev.push({ type: "pro", status: st.key, label: st.name, title, titleLabel, line: statLine(stats) });
  ev.push(...seasonAwards(L, stats, st.key, "pro", label));
  ev.push(...numberChange(L, st.key, rng));
  const se = series(L, rng, "pro", st.key);
  if (se) ev.push(se);
  // 高卒は育成期間が長めにもらえる
  const grace = L.draft && L.draft.age <= 18 ? 6 : 4;
  if (P.farmRun >= 3 && P.years >= grace) { if (L.age >= 33) ceremony(L, rng); finish(L, L.age >= 33 ? "衰えを感じ、引退を決めた" : "戦力外通告を受け、ユニフォームを脱いだ"); }
  else if (L.age >= 30 && t < 84) { ceremony(L, rng); finish(L, "衰えを感じ、引退を決めた"); }
  // 毎オフ、メジャー挑戦を選べる(一度戻ってきても、もう一度挑戦できる)
  else if (!P.noMlb && L.age <= 38) {
    L.pending = { kind: "mlb", options: ["mlb", "stay", "never"], via: P.years >= MLB.faYear ? "海外FA" : "ポスティング", years: P.years, status: st.key };
  }
  return ev;
}

function endMlbYear(L, rng) {
  const ev = [];
  const t = total(L);
  let st = MLB_STATUS[0]; for (const x of MLB_STATUS) if (t >= x.min) st = x;
  const M = L.mlb;
  const label = yearLabel(L);
  const stats = seasonStats(L, rng, st.key);
  L.seasons.push({ label, team: "mlb", age: L.age, stats, mlb: true });
  M.years++;
  L.teamYear++; L.age++;
  const idx = k => MLB_STATUS.findIndex(x => x.key === k);
  if (idx(st.key) > idx(M.best)) M.best = st.key;
  if (idx(st.key) >= 1) M.major++;
  let title = false;
  if (st.key === "main" && rng() < 0.06) title = true;
  if (st.key === "star" && rng() < 0.25) title = true;
  let titleLabel = "";
  if (title) { M.titles++; titleLabel = titleName(L, stats, rng); M.titleList.push(titleLabel); }
  M.minorRun = st.key === "minor" ? M.minorRun + 1 : 0;
  ev.push({ type: "mlb", status: st.key, label: st.name, title, titleLabel, line: statLine(stats) });
  ev.push(...seasonAwards(L, stats, st.key, "mlb", label));
  const se = series(L, rng, "mlb", st.key);
  if (se) ev.push(se);
  if (L.age >= 32 && t < 90) { ceremony(L, rng); finish(L, "メジャーの舞台で、現役を退いた"); }
  else if (M.minorRun >= MLB.minorLimit) {
    // 日本のプロにいた人は古巣へ。直接渡った人は独立リーグからやり直す
    const to = L.pro ? "pro" : "indep";
    ev.push({ type: "back", to }); setTeam(L, to, rng);
  }
  return ev;
}
const STATUS_IDX = k => PRO_STATUS.findIndex(s => s.key === k);
const MLB_IDX = k => MLB_STATUS.findIndex(s => s.key === k);

/* ---------- 背番号 ---------- */
const ACE_NUM = { pitcher: [11, 18, 17, 14], batter: [1, 3, 5, 6, 7, 8, 9, 10], two: [11, 17, 18, 16] };
function giveNumber(L, rng) {
  const slot = L.draft && L.draft.slot;
  const n = slot === "育成" ? rint(rng, 101, 139)
    : slot === "1位" ? ACE_NUM[L.role][Math.floor(rng() * ACE_NUM[L.role].length)]
    : slot === "上位" ? rint(rng, 12, 30) : rint(rng, 31, 69);
  L.num = n; L.numLog = [n];
}
// 育成から支配下へ、活躍すると若い番号へ
function numberChange(L, key, rng) {
  if (L.num == null) return [];
  const from = L.num;
  if (from >= 100 && STATUS_IDX(key) >= 1) L.num = rint(rng, 40, 69);
  else if (from > 20 && STATUS_IDX(key) >= 3) L.num = ACE_NUM[L.role][Math.floor(rng() * ACE_NUM[L.role].length)];
  if (L.num === from) return [];
  L.numLog.push(L.num);
  return [{ type: "number", from, to: L.num, ikusei: from >= 100 }];
}

/* ---------- 年間の大きな賞 ---------- */
function seasonAwards(L, st, key, league, label) {
  if (!st || !st.games || st.farm) return [];
  const out = [];
  const give = (name, sub) => {
    L.awards.push({ name, label, league });
    const box = league === "mlb" ? L.mlb : L.pro;
    box.titles++; (box.titleList = box.titleList || []).push(name);
    out.push({ type: "news", head: name, sub, big: true, key: name });
  };
  const b = st.bat, p = st.pit;
  if (b && b.avg >= 0.330 && b.hr >= 36 && b.rbi >= 105) give(league === "mlb" ? "MLB三冠王" : "三冠王", `打率${fmtAvg(b.avg)} ${b.hr}本 ${b.rbi}打点`);
  if (league === "pro" && p && p.w >= 15 && p.era <= 2.0 && p.k >= 150) give("沢村賞", `${p.w}勝 防御率${p.era.toFixed(2)} ${p.k}奪三振`);
  // 伝説級のシーズン(タイトルとは別の記録ニュース)
  const lg = league === "mlb" ? "メジャーで" : "";
  if (b && b.ab >= 300 && b.avg >= 0.4) { L.marks.avg400 = L.marks.avg400 || L.age; out.push({ type: "news", head: "4割打者", sub: `${lg}打率${fmtAvg(b.avg)}（${b.ab}打数${b.h}安打）`, big: true, key: "avg400" }); }
  if (p && p.ip >= 100 && p.era < 1) { L.marks.era0 = L.marks.era0 || L.age; out.push({ type: "news", head: "防御率0点台", sub: `${lg}${p.ip}回で防御率${p.era.toFixed(2)}`, big: true, key: "era0" }); }
  return out;
}

/* ---------- 日本シリーズ / ワールドシリーズ(7試合制) ---------- */
export const SERIES_NAME = { pro: "日本シリーズ", mlb: "ワールドシリーズ" };
function series(L, rng, league, key) {
  const pennant = league === "pro" ? { first: 0.15, main: 0.2, star: 0.28 }[key] : { reg: 0.1, main: 0.14, star: 0.2 }[key];
  if (!pennant || rng() >= pennant) return null;
  const wp = 0.5 + (key === "star" ? 0.08 : key === "main" ? 0.04 : 0);
  const games = [];
  let w = 0, l = 0;
  while (w < 4 && l < 4) {
    const win = rng() < wp;
    let mine, theirs;
    if (win) { mine = rint(rng, 1, 9); theirs = rint(rng, 0, mine - 1); } else { theirs = rint(rng, 1, 9); mine = rint(rng, 0, theirs - 1); }
    const sayonara = win && mine - theirs === 1 && rng() < 0.35;
    games.push({ n: games.length + 1, win, mine, theirs, sayonara });
    win ? w++ : l++;
  }
  const champ = w === 4;
  const mvp = champ && rng() < (key === "star" ? 0.45 : key === "main" ? 0.25 : 0.1);
  const box = league === "mlb" ? L.mlb : L.pro;
  box.pennants = (box.pennants || 0) + 1;
  if (champ) box.champs = (box.champs || 0) + 1;
  if (mvp) L.awards.push({ name: `${SERIES_NAME[league]}MVP`, league });
  return { type: "series", league, name: SERIES_NAME[league], games, champ, mvp, w, l };
}

/* ---------- 引退試合と永久欠番 ---------- */
const FAREWELL = {
  bat: ["最後の打席はホームラン", "最後の打席はセンター前ヒット", "最後の打席は豪快な空振り三振", "最後の打席はフルスイングのファウルフライ"],
  pit: ["最後の1球はストレートで空振り三振", "最後の打者をショートゴロに打ち取った", "最後の1球は渾身のストレート"],
};
function ceremony(L, rng) {
  const P = L.pro, M = L.mlb;
  const big = (P && (P.first >= 5 || P.titles >= 1)) || (M && M.major >= 3);
  if (!big) return;
  const pool = pitches(L) && (!bats(L) || rng() < 0.5) ? FAREWELL.pit : FAREWELL.bat;
  const num = M && L.teamKey === "mlb" ? L.mlbNum : L.num;
  L.farewell = { text: pool[Math.floor(rng() * pool.length)], num, where: L.teamKey };
  const legend = (P && (P.titles >= 3 || (P.best === "star" && P.first >= 8))) || (M && (M.titles >= 2 || (M.best === "star" && M.major >= 5)));
  if (legend && num != null && num < 100) L.retiredNum = num;
}

/* ---------- 記録ニュース ---------- */
const MILESTONES = [
  ["h", 1000, "通算1000安打"], ["h", 2000, "通算2000安打"], ["h", 3000, "通算3000安打"],
  ["hr", 100, "通算100本塁打"], ["hr", 300, "通算300本塁打"], ["hr", 500, "通算500本塁打"],
  ["w", 100, "通算100勝"], ["w", 200, "通算200勝"],
  ["k", 1000, "通算1000奪三振"], ["k", 2000, "通算2000奪三振"], ["k", 3000, "通算3000奪三振"],
];
const KMH_MARKS = [150, 155, 160, 165, 170, 180];
// 日米通算(プロ・メジャーの一軍)
export function proCareer(L) {
  const c = careerStats(L, x => (x.pro || x.mlb) && !x.stats.farm);
  return { h: c.bat ? c.bat.h : 0, hr: c.bat ? c.bat.hr : 0, w: c.pit ? c.pit.w : 0, k: c.pit ? c.pit.k : 0 };
}
function yearNews(L) {
  const out = [], M = L.marks;
  const vi = ABIL[L.role].findIndex(a => a[0] === "velo");
  if (vi >= 0) {
    const km = kmh(L.vals[vi]);
    L.maxKmh = Math.max(L.maxKmh || 0, km);
    for (const m of KMH_MARKS) if (km >= m && !M["km" + m]) {
      M["km" + m] = L.age;
      if (m === KMH_MARKS.filter(x => km >= x).at(-1)) out.push({ type: "news", head: `${m}km到達`, sub: `${L.age}歳で球速${km}kmを記録`, big: m >= 160, key: "km" });
    }
  }
  // 設定6の限界突破
  const top = Math.max(...L.vals), ti = L.vals.indexOf(top);
  if (top >= 100 && !M.limit) { M.limit = L.age; out.push({ type: "news", head: "限界突破", sub: `${L.age}歳で${ABIL[L.role][ti][1]}が99の壁を越えた`, big: true, key: "limit" }); }
  if (top >= 125 && !M.sss) { M.sss = L.age; out.push({ type: "news", head: "SSS到達", sub: `${L.age}歳で${ABIL[L.role][ti][1]}が${top}に`, big: true, key: "limit" }); }
  if (top >= BOOST.cap && !M.max) { M.max = L.age; out.push({ type: "news", head: `能力MAX ${BOOST.cap}`, sub: `${L.age}歳で${ABIL[L.role][ti][1]}が頂点に届いた`, big: true, key: "limit" }); }
  if (total(L) >= 120 && !M.god) { M.god = L.age; out.push({ type: "news", head: "神の領域", sub: `${L.age}歳で総合${total(L)}に到達`, big: true, key: "limit" }); }
  if (L.pro || L.mlb) {
    const c = proCareer(L), both = L.pro && L.mlb ? "日米" : "";
    for (const [k, n, name] of MILESTONES) if (c[k] >= n && !M[name]) { M[name] = L.age; out.push({ type: "news", head: both + name, sub: `${L.age}歳で達成`, big: n >= 2000 || (k === "hr" && n >= 300) || (k === "w" && n >= 200), key: "milestone" }); }
    if ((c.h >= 2000 || c.w >= 200) && !M.meikyu) { M.meikyu = L.age; out.push({ type: "news", head: "名球会入り", sub: c.h >= 2000 ? `${both}通算${c.h}安打` : `${both}通算${c.w}勝`, big: true, key: "meikyu" }); }
  }
  return out;
}

/* ---------- ポジション転向 ---------- */
export const CONVERT_LABEL = { toBatter: "野手に転向する", toPitcher: "投手に転向する", toTwo: "二刀流に挑む", keep: "このまま続ける" };
const CONVERT_TO = { toBatter: "batter", toPitcher: "pitcher", toTwo: "two" };
function offerConvert(L, rng) {
  if (L.isRival || L.converts >= 2 || L.year - L.lastConvert < 3 || L.age < 13 || L.age > 33 || L.teamKey === "youth") return;
  const injured = L.lastInjury === L.year;
  const h = L.gainHist || [];
  const slump = L.age >= 16 && total(L) < 88 && h.length >= 2 && h.at(-1) + h.at(-2) <= 1.2 && rng() < 0.5;
  if (!injured && !slump) return;
  const options = Object.keys(CONVERT_TO).filter(k => CONVERT_TO[k] !== L.role).concat("keep");
  L.pending = { kind: "convert", options, why: injured ? "injury" : "slump" };
}
export function convertRole(L, to) {
  const from = L.role;
  const old = Object.fromEntries(ABIL[from].map(([k], i) => [k, L.vals[i]]));
  const base = Math.round(total(L) * 0.85);
  const carry = { arm: old.velo != null ? Math.round(old.velo * 0.95) : null, velo: old.arm != null ? Math.round(old.arm * 0.9) : null };
  L.vals = ABIL[to].map(([k]) => clamp(old[k] ?? carry[k] ?? base, 1, capOf(L)));
  L.role = to;
  L.pos = to === "pitcher" ? "投手" : to === "two" ? `投手・${L.basePos}` : L.basePos;
  L.converts++; L.lastConvert = L.year;
  L.convertLog.push({ from, to, age: L.age });
  return { type: "convert", from, to };
}

/* ---------- ライバルを1年進める ---------- */
function stepRival(L, cohort, rng) {
  const R = L.rival, out = [];
  const was = { team: R.teamKey, pro: !!R.pro, mlb: !!R.mlb, titles: (R.pro ? R.pro.titles : 0) + (R.mlb ? R.mlb.titles : 0) };
  spin(R, rng);
  const ev = endYear(R, cohort, rng);
  while (R.pending && !R.done) ev.push(...choose(R, autoChoose(R, cohort, rng), cohort, rng));
  const say = (text, hot = false) => out.push({ type: "rival", name: R.name, text, hot });
  for (const e of ev) {
    if (e.type === "summer" && e.koshien) say(`${R.school}で甲子園 ${e.round}`, e.wins >= 6);
    if (e.type === "draft" && e.ok) say(`ドラフト${e.slot}で指名された`, true);
    if (e.type === "enter" && e.team === "mlb") say("メジャーリーグに挑戦する", true);
    if (e.type === "series" && e.champ) say(`${e.name}を制した`, true);
  }
  const titles = (R.pro ? R.pro.titles : 0) + (R.mlb ? R.mlb.titles : 0);
  if (titles > was.titles) say(`${[...(R.pro && R.pro.titleList || []), ...(R.mlb ? R.mlb.titleList : [])].at(-1)}を獲った`, true);
  if (R.done) say(`現役を引退した（${R.retireReason}）`);
  return out;
}

// 人生の大きさを比べるための点数
export function lifeScore(L, cohort) {
  const S = summary(L, cohort);
  const P = L.pro, M = L.mlb;
  return S.tier * 1e6 + ((P ? P.titles + P.first : 0) + (M ? M.titles * 2 + M.major : 0)) * 1e4 + (COHORT - S.hsRank);
}
// 人生の最後に、ライバルと比べる(ライバルがまだ現役なら最後まで見届ける)
export function rivalResult(L, cohort, rng = Math.random) {
  const R = L.rival;
  if (!R) return null;
  let g = 0;
  while (!R.done && g++ < 80) { spin(R, rng); endYear(R, cohort, rng); while (R.pending && !R.done) choose(R, autoChoose(R, cohort, rng), cohort, rng); }
  const S = summary(R, cohort);
  const me = lifeScore(L, cohort), them = lifeScore(R, cohort);
  const res = { name: R.name, pos: R.pos, title: S.title, tier: S.tier, hsRank: S.hsRank, win: me > them, draw: me === them, h2h: L.rivalH2H || null, path: S.path };
  L.rivalWin = res.win;
  return res;
}
function finish(L, reason) { L.done = true; L.retireReason = reason; L.pending = null; }

// 分かれ道で選んだとき
export function choose(L, key, cohort, rng = Math.random) {
  const pend = L.pending; L.pending = null;
  const ev = [];
  if (["jhElite", "jhClub", "hsElite", "hsPublic", "univ", "corp", "indep"].includes(key)) {
    setTeam(L, key, rng); ev.push({ type: "enter", team: key });
  } else if (key === "proSubmit") {
    L.submitted = true;
    const d = runDraft(L, cohort, rng, "hs");
    ev.push(d);
    if (d.ok) setTeam(L, "pro", rng);
    else L.pending = { kind: "path", stage: "hs", options: ["univ", "mlbDirect", "indep", "retire"], rank: pend && pend.rank };
  } else if (key === "mlb" || key === "mlbDirect") {
    setTeam(L, "mlb", rng); ev.push({ type: "enter", team: "mlb" });
  } else if (key === "stay") {
    // 日本に残る(来年のオフにまた聞く)
  } else if (key === "never") {
    if (L.pro) L.pro.noMlb = true;
  } else if (CONVERT_TO[key]) {
    ev.push(convertRole(L, CONVERT_TO[key]));
  } else if (key === "keep") {
    L.lastConvert = L.year; // しばらくは聞かない
  } else if (key === "retire") {
    const where = pend && pend.stage === "univ" ? "大学で野球を終えた" : "高校で野球を終えた";
    finish(L, where);
  }
  return ev;
}

/* ---------- 結果 ---------- */
export function summary(L, cohort) {
  const finalRank = L.ranks.filter(Boolean).length ? L.ranks[Math.min(L.ranks.length, 12) - 1] : COHORT;
  const hsRank = L.ranks[11] || finalRank;
  const P = L.pro;
  let tier = 0, title;
  const M = L.mlb;
  if (M && (M.titles >= 2 || (M.best === "star" && M.major >= 5))) { tier = 4; title = "世界の頂点に立った"; }
  else if (M && (M.titles >= 1 || M.best === "star")) { tier = 4; title = "メジャーのスター"; }
  else if (M && (M.best === "main" || M.best === "reg")) { tier = 3; title = "海を渡ったレギュラー"; }
  else if (M && M.major > 0) { tier = 3; title = "メジャーリーガー"; }
  else if (M) { tier = 2; title = "メジャーへの挑戦者"; }
  else if (P) {
    if (P.titles >= 3 || (P.best === "star" && P.first >= 10)) { tier = 4; title = "伝説の名選手"; }
    else if (P.titles >= 1 || P.best === "star") { tier = 3; title = "タイトルホルダー"; }
    else if (P.best === "main") { tier = 3; title = "一軍の主力"; }
    else if (P.first >= 1) { tier = 2; title = "プロの一軍選手"; }
    else { tier = 2; title = "夢をつかんだプロ野球選手"; }
    if (P.titles === 0 && P.best !== "star" && P.best !== "main" && P.first === 0 && L.draft && L.draft.slot === "1位") title = "期待のドラ1";
  } else if (L.koshien.best >= 6) { tier = 2; title = "甲子園の優勝メンバー"; }
  else if (L.koshien.apps > 0) { tier = 1; title = L.koshien.asReg ? "甲子園のレギュラー" : "甲子園のベンチ入り"; }
  else {
    const best = L.bestStatus;
    const hsTeam = L.path.find(p => p.team.startsWith("hs"));
    const elite = hsTeam && hsTeam.team === "hsElite";
    if (best === "star") title = elite ? `強豪の${starLabel(L)}` : `公立の${starLabel(L)}`;
    else if (best === "reg") title = elite ? "強豪のレギュラー" : "チームの屋台骨";
    else if (best === "bench") title = "最後までベンチで声を出した";
    else title = "白球を追いかけた日々";
    if (hsRank <= 1000) tier = 1;
  }
  return {
    title, tier, total: total(L), hsRank, finalRank,
    talent: L.talent, growth: GROWTH.find(g => g.key === L.growth).name,
    path: L.path.map(p => TEAMS[p.team].name),
    reason: L.retireReason,
    num: L.num, retiredNum: L.retiredNum ?? null, farewell: L.farewell || null,
  };
}

/* ---------- 実績 ---------- */
const anyTitle = L => [...(L.pro && L.pro.titleList || []), ...(L.mlb ? L.mlb.titleList : [])];
const hasAward = (L, n) => L.awards.some(a => a.name === n) || anyTitle(L).includes(n);
export const ACHIEVEMENTS = [
  { key: "ace",      name: "チームの柱",       desc: "エース・4番になる",                 test: L => L.bestStatus === "star" },
  { key: "koshien",  name: "聖地の土",         desc: "甲子園に出る",                      test: L => L.koshien.apps > 0 },
  { key: "koshienW", name: "真紅の大旗",       desc: "甲子園で優勝する",                  test: L => L.koshien.best >= 6 },
  { key: "rivalKo",  name: "宿命の対決",       desc: "夏の大会でライバル校に勝つ",        test: L => !!(L.rivalH2H && L.rivalH2H.w) },
  { key: "pro",      name: "夢の扉",           desc: "プロ入りする",                      test: L => !!L.pro },
  { key: "draft1",   name: "ドラ1",            desc: "ドラフト1位で指名される",           test: L => !!(L.draft && L.draft.ok && L.draft.slot === "1位") },
  { key: "ikusei",   name: "雑草魂",           desc: "育成から一軍に上がる",              test: L => !!(L.draft && L.draft.slot === "育成" && L.pro && L.pro.first > 0) },
  { key: "indepPro", name: "叩き上げ",         desc: "独立リーグからプロ入りする",        test: L => L.path.some((p, i) => p.team === "pro" && i > 0 && L.path[i - 1].team === "indep") },
  { key: "first",    name: "一軍の顔",         desc: "一軍に5年以上いる",                 test: L => !!(L.pro && L.pro.first >= 5) },
  { key: "title",    name: "タイトルホルダー", desc: "タイトルを獲る",                    test: L => anyTitle(L).length > 0 },
  { key: "triple",   name: "三冠王",           desc: "打率・本塁打・打点の三冠",          test: L => hasAward(L, "三冠王") || hasAward(L, "MLB三冠王") },
  { key: "sawamura", name: "沢村賞",           desc: "15勝・防御率2点以下・150奪三振",   test: L => hasAward(L, "沢村賞") },
  { key: "nippon",   name: "日本一",           desc: "日本シリーズを制する",              test: L => !!(L.pro && L.pro.champs) },
  { key: "ws",       name: "世界一",           desc: "ワールドシリーズを制する",          test: L => !!(L.mlb && L.mlb.champs) },
  { key: "meikyu",   name: "名球会",           desc: "通算2000安打か200勝",               test: L => !!L.marks.meikyu },
  { key: "km160",    name: "160kmの壁",        desc: "球速160kmに届く",                   test: L => (L.maxKmh || 0) >= 160 },
  { key: "km165",    name: "最速の男",         desc: "球速165kmに届く",                   test: L => (L.maxKmh || 0) >= 165 },
  { key: "limit",    name: "限界突破",         desc: "能力が99を超える",           test: L => !!L.marks.limit },
  { key: "avg400",   name: "4割打者",          desc: "プロ・メジャーで打率4割",           test: L => !!L.marks.avg400 },
  { key: "era0",     name: "防御率0点台",      desc: "プロ・メジャーで防御率1点未満",     test: L => !!L.marks.era0 },
  { key: "sss",      name: "SSS",              desc: "能力が125に届く（SSS）",            test: L => !!L.marks.sss },
  { key: "max150",   name: "頂点",             desc: "能力が150（MAX）に届く",            test: L => !!L.marks.max },
  { key: "god",      name: "神の領域",         desc: "設定6で総合120に届く",              test: L => !!L.marks.god },
  { key: "mlb",      name: "海を渡る",         desc: "メジャーに挑戦する",                test: L => !!L.mlb },
  { key: "mlbMajor", name: "メジャーリーガー", desc: "メジャーの舞台に立つ",              test: L => !!(L.mlb && L.mlb.major > 0) },
  { key: "mlbStar",  name: "世界のスター",     desc: "メジャーのスターになる",            test: L => !!(L.mlb && L.mlb.best === "star") },
  { key: "mlbMvp",   name: "MVP",              desc: "メジャーでMVPに選ばれる",           test: L => !!(L.mlb && L.mlb.titleList.includes("MVP")) },
  { key: "comeback", name: "遠回りの夢",       desc: "メジャー→独立リーグ→プロ→メジャー", test: L => /mlb>indep>pro>mlb/.test(L.path.map(p => p.team).join(">")) },
  { key: "twoWay",   name: "二刀流",           desc: "二刀流でプロの一軍に立つ",          test: L => L.role === "two" && !!(L.pro && L.pro.first > 0 || L.mlb && L.mlb.major > 0) },
  { key: "convert",  name: "新しい自分",       desc: "転向して一軍・メジャーに立つ",      test: L => L.converts > 0 && !!(L.pro && L.pro.first > 0 || L.mlb && L.mlb.major > 0) },
  { key: "farewell", name: "花道",             desc: "引退試合をしてもらう",              test: L => !!L.farewell },
  { key: "retired",  name: "永久欠番",         desc: "背番号が永久欠番になる",            test: L => L.retiredNum != null },
  { key: "age42",    name: "鉄人",             desc: "42歳まで現役を続ける",              test: L => L.age >= 42 && (!!L.pro || !!L.mlb) },
  { key: "age50",    name: "生涯現役",         desc: "50歳まで現役を続ける",              test: L => L.age >= 50 && (!!L.pro || !!L.mlb) },
  { key: "rival",    name: "ライバルを越えて", desc: "人生の勝負でライバルに勝つ",        test: L => L.rivalWin === true },
  { key: "zone3",    name: "ゾーンの住人",     desc: "1回の人生でZONEに3回入る",          test: L => L.zoneCount >= 3 },
  { key: "grand3",   name: "満塁男",           desc: "1回の人生で満塁弾を3本",            test: L => L.grands >= 3 },
  { key: "awaken",   name: "覚醒",             desc: "覚醒する",                          test: L => L.awakened },
];
export const earnedAchievements = L => ACHIEVEMENTS.filter(a => { try { return a.test(L); } catch { return false; } }).map(a => a.key);

/* ---------- 同学年をつくる(順位のもと) ---------- */
// まず全員が地元に進む世界で分布をつくり、その順位で進路を選ばせた世界で作り直す。
export function buildCohort(n = 4000, seed = 12345) {
  const YEARS = 19; // 小1〜高3(12) + 大学(4) + 社会人(3)
  let cohort = null;
  for (let pass = 0; pass < 2; pass++) {
    const rng = makeRng(seed + pass);
    const totals = Array.from({ length: YEARS + 1 }, () => []);
    for (let k = 0; k < n; k++) {
      const role = rng() < 0.3 ? "pitcher" : "batter";
      const L = newLife({ role }, rng);
      totals[0].push(total(L));
      for (let y = 0; y < YEARS; y++) {
        spin(L, rng);
        totals[y + 1].push(total(L));
        // 進路と立場
        const r = cohort ? rank(cohort, L) : null;
        if (cohort) L.status = statusFor(L, r);
        L.teamYear++; L.age++;
        if (L.teamYear >= TEAMS[L.teamKey].years) {
          const p = r != null ? pctOf(r) : 100;
          if (L.teamKey === "youth") setTeam(L, p <= 20 && rng() < 0.6 ? "jhElite" : "jhClub");
          else if (L.teamKey.startsWith("jh")) setTeam(L, p <= 15 && rng() < 0.6 ? "hsElite" : "hsPublic");
          else if (L.teamKey.startsWith("hs")) setTeam(L, "univ");
          else if (L.teamKey === "univ") setTeam(L, "corp");
        }
      }
    }
    totals.forEach(a => a.sort((x, y) => x - y));
    cohort = { totals };
  }
  return cohort;
}

/* ---------- 自動でまるごと遊ぶ(確率表示とテスト用) ---------- */
export function autoPlay(cohort, rng, opts = {}) {
  const role = opts.role || (rng() < 0.3 ? "pitcher" : "batter");
  const L = newLife({ role, pos: "遊撃手", boost: opts.boost }, rng);
  setBoostTargets(L, cohort);
  let guard = 0;
  while (!L.done && guard++ < 80) {
    spin(L, rng);
    endYear(L, cohort, rng);
    while (L.pending && !L.done) choose(L, autoChoose(L, cohort, rng), cohort, rng);
  }
  return L;
}
// 自動で選ぶときの決まった選び方
export function autoChoose(L, cohort, rng) {
  const pend = L.pending, o = pend.options, r = pend.rank;
  if (pend.kind === "fork") return rng() < 0.6 ? o[0] : o[1];
  if (pend.kind === "mlb") return pend.status && ["main", "star"].includes(pend.status) && rng() < 0.5 ? "mlb" : "stay";
  if (pend.kind === "convert") return "keep";
  if (o.includes("proSubmit")) return r <= 500 || L.boost ? "proSubmit" : r <= 8000 ? "univ" : "retire";
  if (pend.stage === "hs") return r <= 8000 ? "univ" : "retire";
  return o.includes("corp") ? "corp" : "retire";
}

export function estimateOdds(cohort, n = 20000, seed = 777, opts = {}) {
  const rng = makeRng(seed);
  const c = { n, nippon: 0, ws: 0, meikyu: 0, km160: 0, mlb: 0, mlbMajor: 0, koshien: 0, koshienWin: 0, pro: 0, proHS: 0, proAdult: 0, first: 0, title: 0, zone: 0, grand: 0, awaken: 0, ace: 0 };
  for (let i = 0; i < n; i++) {
    const L = autoPlay(cohort, rng, opts);
    if (L.koshien.apps) c.koshien++;
    if (L.koshien.best >= 6) c.koshienWin++;
    if (L.pro) { c.pro++; if (L.draft && L.draft.age === 18) c.proHS++; else c.proAdult++; }
    if (L.pro && L.pro.first > 0) c.first++;
    if (L.pro && L.pro.titles > 0) c.title++;
    if (L.zoneCount > 0) c.zone++;
    if (L.mlb) { c.mlb++; if (L.mlb.major) c.mlbMajor++; }
    if (L.grands > 0) c.grand++;
    if (L.pro && L.pro.champs) c.nippon++;
    if (L.mlb && L.mlb.champs) c.ws++;
    if (L.marks.meikyu) c.meikyu++;
    if ((L.maxKmh || 0) >= 160) c.km160++;
    if (L.awakened) c.awaken++;
    if (L.bestStatus === "star") c.ace++;
  }
  return c;
}

/* ---------- 予告(回す前に出る色) ---------- */
// 0:なし 1:青 2:緑 3:赤 4:金 5:虹。金は HR 以上、虹は満塁弾か覚醒が確定。
export const PRE_COLORS = [null, "#38a8ff", "#2fd27a", "#ff4d4d", "#ffb21e", "rainbow"];
export const PRE_NAMES = ["なし", "青", "緑", "赤", "金", "虹"];
export const PRE_TABLE = [
  [85, 13, 2, 0, 0, 0],   // 最高の出目が F
  [70, 22, 8, 0, 0, 0],   // H
  [45, 33, 18, 4, 0, 0],  // 2B
  [25, 30, 30, 15, 0, 0], // 3B
  [8, 15, 27, 30, 20, 0], // HR
  [0, 5, 10, 25, 35, 25], // 満塁
];
export function preLevel(res, rng = Math.random) {
  if (res.awaken) return 5;
  return pickW(rng, PRE_TABLE[Math.max(...res.tiers)]);
}
