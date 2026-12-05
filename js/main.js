// 白球ライフ — 画面と演出
import * as E from "./engine.js";
import { Sound, SOUND_STYLES } from "./audio.js";
import { renderCardPNG } from "./share.js";

const $ = id => document.getElementById(id);
const sleepRaw = ms => new Promise(r => setTimeout(r, ms));
const fmt = n => Number(n).toLocaleString("ja-JP");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pick = a => a[Math.floor(Math.random() * a.length)];
const retrigger = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

const SEI = ["青木", "石井", "上田", "遠藤", "大野", "小川", "片山", "北村", "久保", "小島", "坂本", "島田", "杉山", "高木", "竹内", "千葉", "土屋", "中島", "西村", "野口", "原田", "平野", "福田", "松井", "宮本", "村上", "森", "安田", "横山", "和田"];
const MEI = ["大地", "海斗", "空", "隼", "颯真", "光", "優斗", "陽向", "奏太", "瑛太", "歩夢", "結翔", "晴人", "蒼真", "湊斗", "悠", "凌", "隆之介", "翼", "直人"];

/* ---------- 端末に残すもの ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem("hl_" + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("hl_" + k, JSON.stringify(v)); } catch { /* 保存できなくても遊べる */ } },
};

/* ---------- 状態 ---------- */
const cohort = E.buildCohort();
let L = null;
const U = { boost: false, auto: false, fast: false, busy: false, lifeNo: 0, summary: null, blob: null };
const sleep = ms => sleepRaw(U.fast ? Math.min(ms, 60) : ms);

/* ---------- 画面切り替え ---------- */
const SCREENS = ["scrTitle", "scrSlot", "scrChoice", "scrCup", "scrDraft", "scrResult"];
function show(id) { SCREENS.forEach(k => $(k).classList.toggle("is-on", k === id)); window.scrollTo(0, 0); }

let toastT = 0;
function toast(t) { const el = $("toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("on"), 1800); }
function ticker(text, mode = "") { const el = $("ticker"); el.className = "ticker" + (mode ? " " + mode : ""); $("tickerText").textContent = text; }

async function cutin(text, sub = "", color = "", rainbow = false, ms = 1400) {
  const el = $("cutin");
  el.querySelector("b").textContent = text;
  el.querySelector("small").textContent = sub;
  el.style.setProperty("--c", color || "var(--led)");
  el.classList.toggle("rainbow", rainbow);
  retrigger(el, "on");
  await sleep(ms);
}

/* ---------- 紙吹雪 ---------- */
const fx = (() => {
  const cv = $("fx"), g = cv.getContext("2d");
  let parts = [], raf = 0;
  const resize = () => { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; };
  addEventListener("resize", resize); resize();
  function loop() {
    g.clearRect(0, 0, cv.width, cv.height);
    parts = parts.filter(p => p.life > 0);
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.18 * devicePixelRatio; p.vx *= 0.99; p.life--; p.rot += p.vr;
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.c; g.globalAlpha = Math.min(1, p.life / 30);
      g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore();
    }
    raf = parts.length ? requestAnimationFrame(loop) : 0;
  }
  return {
    burst(colors, n = 80) {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const d = devicePixelRatio;
      for (let i = 0; i < n; i++) parts.push({
        x: cv.width / 2 + (Math.random() - 0.5) * 120 * d, y: cv.height * 0.45,
        vx: (Math.random() - 0.5) * 16 * d, vy: (-Math.random() * 14 - 4) * d, s: (6 + Math.random() * 8) * d,
        c: pick(colors), life: 60 + Math.random() * 50, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
      });
      if (!raf) raf = requestAnimationFrame(loop);
    },
  };
})();
const RAINBOW = ["#ff4fd8", "#ffb21e", "#2fd27a", "#38a8ff", "#f4f1e8"];

/* ---------- タイトル ---------- */
let role = "batter";
function initTitle() {
  $("inPos").innerHTML = E.POSITIONS.map(p => `<option>${p}</option>`).join("");
  const last = store.get("last", null);
  if (last) { $("inName").value = last.name || ""; role = last.role || "batter"; if (last.pos) $("inPos").value = last.pos; }
  paintRole();
  $("segRole").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; role = b.dataset.role; paintRole(); });
  $("setup").addEventListener("submit", e => { e.preventDefault(); Sound.unlock(); start(); });
  paintTitleFoot();
}
function paintRole() {
  [...$("segRole").children].forEach(b => b.classList.toggle("on", b.dataset.role === role));
  $("posField").hidden = role === "pitcher";
  $("posField").querySelector("span").textContent = role === "two" ? "投げないときの守備位置" : "守備位置";
}
function paintTitleFoot() {
  U.lifeNo = store.get("lives", 0) + 1;
  $("lifeNo").textContent = `${U.lifeNo}回目の人生`;
  const best = store.get("best", null);
  $("bestRank").innerHTML = best ? `これまでの最高 <b>${fmt(best)}</b>位` : "";
  paintBoost();
}

/* ---------- 1年ずつ回す ---------- */
async function start() {
  const name = $("inName").value.trim() || `${pick(SEI)} ${pick(MEI)}`;
  const pos = $("inPos").value;
  store.set("last", { name: $("inName").value.trim(), role, pos });
  // 確認用: ?talent=S で素質を固定できる
  const talent = new URLSearchParams(location.search).get("talent");
  L = E.newLife({ name, role, pos, talent, boost: U.boost });
  E.setBoostTargets(L, cohort);
  $("scrSlot").classList.toggle("boost", U.boost);
  U.blob = null;
  $("log").innerHTML = "";
  buildReels();
  paintAll();
  $("scrSlot").classList.remove("zone", "reach");
  Sound.bgmStop();
  ticker("タップして、1年目の打席へ");
  show("scrSlot");
  if (DEV.get("fx") === "cup") { // 確認用: 甲子園まで勝ち進む大会を見る
    Object.assign(L, { teamKey: "hsElite", teamYear: 2, status: "star", school: E.schoolName(Math.random, true) });
    L.vals = L.vals.map(() => 80);
    await cupScreen(E.summer(L, Math.random, true));
    show("scrSlot");
  }
  await runLife();
  showResult();
}

async function runLife() {
  while (!L.done) {
    if (L.pending) {
      const key = await choice(L.pending);
      const ev = E.choose(L, key, cohort);
      show("scrSlot");
      buildReels(); paintAll();
      await showEvents(ev);
      continue;
    }
    paintAll();
    await waitSpin();
    const res = E.spin(L, Math.random, devForce());
    // 大当たりのときだけ、まれにフリーズ
    const big = res.tiers.includes(5) || res.awaken;
    const freeze = DEV.get("fx") === "freeze" || !U.fast && ((big && Math.random() < 0.2) || (Math.max(...res.tiers) >= 4 && Math.random() < 0.01));
    if (freeze) await freezeSeq();
    else await premonition(E.preLevel(res));
    await animateSpin(res, { freeze });
    const ev = E.endYear(L, cohort);
    await showEvents(ev);
    if (!L.done && !L.pending) { paintAll(true); }
  }
}

function waitSpin() {
  const btn = $("btnSpin");
  btn.disabled = false;
  if (U.auto) return sleep(350).then(() => { btn.disabled = true; });
  return new Promise(r => {
    const go = () => { btn.removeEventListener("click", go); btn.disabled = true; r(); };
    btn.addEventListener("click", go);
    U.autoResolve = () => { btn.removeEventListener("click", go); btn.disabled = true; r(); };
  });
}

/* ---------- リール ---------- */
const CELL_H = 104;
function cellHTML(t, gain) {
  const T = E.TIERS[t];
  return `<div class="cell t${t}" style="--c:${T.color}"><span class="sym">${T.short}</span>${gain != null ? `<span class="gain">+${gain}</span>` : ""}</div>`;
}
function randTier() { const w = E.BASE_W; let u = Math.random() * 100; for (let i = 0; i < w.length; i++) { u -= w[i]; if (u < 0) return i; } return 0; }

function buildReels() {
  const ab = E.ABIL[L.role];
  $("reels").style.setProperty("--n", ab.length);
  $("reels").dataset.n = ab.length;
  $("reels").innerHTML = ab.map(([key, label], i) => `
    <div class="reel" data-i="${i}">
      <div class="rhead"><span class="rname">${label}</span><span class="rval"><span class="grade"></span><span class="val"></span></span></div>
      <div class="win"><div class="strip">${cellHTML(randTier())}</div></div>
      <div class="gauge"><i></i></div>
    </div>`).join("");
  L.vals.forEach((_, i) => paintPlate(i));
}
const reelEl = i => $("reels").children[i];
function paintPlate(i, animate = false) {
  const el = reelEl(i), v = L.vals[i], [, letter, col] = E.gradeOf(v);
  const g = el.querySelector(".grade"), val = el.querySelector(".val");
  val.innerHTML = E.ABIL[L.role][i][0] === "velo" ? `${E.kmh(v)}<small>km</small>` : String(v);
  const changed = g.textContent && g.textContent !== letter;
  g.textContent = letter; g.style.color = col;
  const bar = el.querySelector(".gauge i"); bar.style.width = v + "%"; bar.style.background = col;
  if (animate) { retrigger(val, "bump"); if (changed) retrigger(g, "pop"); }
}

async function animateSpin(res, opt = {}) {
  Sound.spin();
  ticker(opt.freeze ? "…………" : `${E.yearLabel(L)}の打席…`, opt.freeze ? "hot" : "");
  const n = res.tiers.length;
  const anims = [];
  let bigSoFar = 0;
  const totalBefore = Math.round(res.before.reduce((a, b) => a + b, 0) / n);
  for (let i = 0; i < n; i++) {
    const el = reelEl(i);
    el.classList.remove("hit", "t5");
    const strip = el.querySelector(".strip");
    strip.getAnimations().forEach(a => a.cancel());
    const fillers = U.fast || opt.freeze ? 6 : 14 + i * 4;
    let html = strip.lastElementChild ? strip.lastElementChild.outerHTML : "";
    for (let k = 0; k < fillers; k++) html += cellHTML(randTier());
    html += cellHTML(res.tiers[i], res.gains[i]);
    strip.innerHTML = html;
    const dist = (fillers + 1) * CELL_H;
    anims.push({ el, strip, dist });
  }
  // 全部いっしょに回し始めて、左から順に止める(フリーズのときは一斉に止まる)
  anims.forEach(({ strip, dist }, i) => {
    const dur = opt.freeze ? 260 : U.fast ? 220 + i * 50 : 620 + i * 190;
    anims[i].a = strip.animate([{ transform: "translateY(0)" }, { transform: `translateY(-${dist}px)` }],
      { duration: dur, easing: "cubic-bezier(.12,.75,.25,1)", fill: "forwards" });
  });
  let reachBeat = 0;
  for (let i = 0; i < n; i++) {
    await anims[i].a.finished;
    land(i);
    // 先に止まったリールで大当たりが2つ出たら、リーチ。残りをじらす
    if (!U.fast && !opt.freeze && !reachBeat && bigSoFar >= 2 && i < n - 1) {
      $("scrSlot").classList.add("reach");
      Sound.reach();
      ticker("リーチ！ 残りのリールに注目", "hot");
      retrigger($("reachTag"), "on");
      reachBeat = setInterval(() => Sound.heartbeat(), 650);
      for (let j = i + 1; j < n; j++) anims[j].a.updatePlaybackRate(0.3 - (j - i - 1) * 0.04);
    }
  }
  if (reachBeat) { clearInterval(reachBeat); await sleep(250); $("scrSlot").classList.remove("reach"); }
  $("btnSpin").removeAttribute("data-pre");
  $("preLamp").removeAttribute("data-pre");

  function land(i) {
    const t = res.tiers[i], el = reelEl(i);
    el.style.setProperty("--c", E.TIERS[t].color);
    if (t >= 2) el.classList.add("hit");
    if (t === 5) el.classList.add("t5");
    if (t >= 4) bigSoFar++;
    Sound.stop(t);
    paintPlate(i, true);
  }

  // 総合の数字
  const after = E.total(L);
  paintTotal(totalBefore, after);
  const best = Math.max(...res.tiers);
  paintRail();
  addLog(res, totalBefore, after);

  // 演出
  const perfect = res.tiers.every(t => t >= 3);
  if (res.awaken) { Sound.siren(); shake(); fx.burst(RAINBOW, 140); await cutin("覚醒", "全能力 +10", "", true, 1800); }
  if (perfect) {
    Sound.perfect(); shake(); flash("rainbow"); fx.burst(RAINBOW, 220);
    await cutin("全打席長打", `${res.tiers.length}本すべてが大きく伸びた`, "", true, 2200);
  } else if (res.tiers.includes(5)) {
    Sound.grand(); flash("rainbow"); fx.burst(RAINBOW, 110);
    await cutin("満塁ホームラン", `${E.ABIL[L.role][res.tiers.indexOf(5)][1]}が大きく伸びた`, "", true);
  } else if (best === 4) { Sound.hr(); flash("gold"); fx.burst(["#ff9a1f", "#ffd36b", "#f4f1e8"], 50); }
  if (res.zoneIn) {
    Sound.zone(); $("scrSlot").classList.add("zone"); paintZone(); flash("rainbow");
    await cutin("ZONE RUSH 突入", "2年間、大きい出目が出やすくなる", "#ff4fd8", true, 1800);
    Sound.bgmStart();
  } else if (res.zoneCont) {
    Sound.kyuin(2); flash("rainbow"); paintZone();
    await cutin("ZONE 継続", "もう1年、RUSHが続く", "#ff4fd8", true, 1600);
  } else if (res.inZone && L.zone === 0) {
    Sound.bgmStop(); ticker("ZONE RUSH 終了");
    await sleep(700);
  }
  if (res.injury) { Sound.bad(); await cutin("ケガ", "この1年はあまり伸びなかった", "#ff4d4d"); }
  $("scrSlot").classList.toggle("zone", L.zone > 0);
  paintZone();

  const gained = res.after.reduce((a, b) => a + b, 0) - res.before.reduce((a, b) => a + b, 0);
  ticker(res.injury ? "ケガに泣いた1年" : gained >= 30 ? "とんでもない1年だった！" : gained >= 15 ? "大きく伸びた1年" : gained > 0 ? "こつこつ積み上げた1年" : "思うようにいかない1年", res.injury ? "bad" : gained >= 15 ? "hot" : "");
  await sleep(450);
}

function shake() { retrigger($("app"), "shake"); setTimeout(() => $("app").classList.remove("shake"), 500); }
function flash(kind) { const el = $("flash"); el.dataset.k = kind; retrigger(el, "on"); }
function paintZone() {
  $("zoneTag").textContent = L.zone > 0 ? `ZONE RUSH 残り${L.zone}年` : "ZONE";
  if (L.zone <= 0) Sound.bgmStop();
}

/* ---------- 確認用 (?fx=perfect / grand / zone / freeze / reach) ---------- */
const DEV = new URLSearchParams(location.search);
function devForce() {
  const k = DEV.get("fx");
  const F = {
    perfect: { tiers: [3, 4, 3, 5, 4] }, grand: { tiers: [1, 2, 5, 1, 0] }, freeze: { tiers: [2, 5, 3, 1, 2] },
    zone: { tiers: [4, 4, 4, 1, 2] }, reach: { tiers: [4, 5, 1, 2, 4] },
  }[k];
  return F ? { injury: false, awaken: false, ...F } : null;
}

/* ---------- 予告とフリーズ ---------- */
const PRE_TEXT = ["", "", "", "赤予告…！", "金予告！ HR以上確定", "虹予告！！ 満塁弾確定"];
async function premonition(level) {
  if (!level) return;
  const c = E.PRE_COLORS[level];
  $("btnSpin").dataset.pre = level;
  $("preLamp").dataset.pre = level;
  $("preLamp").style.setProperty("--c", c === "rainbow" ? "#ff4fd8" : c);
  Sound.pre(level);
  if (level >= 3) ticker(PRE_TEXT[level], "hot");
  if (level >= 4) flash(level === 5 ? "rainbow" : "gold");
  if (level === 5) shake();
  await sleep([0, 250, 300, 700, 1000, 1300][level]);
}
async function freezeSeq() {
  const el = $("freeze");
  Sound.bgmStop();
  el.className = "freeze on";
  Sound.freeze();
  await sleepRaw(1700);
  el.className = "freeze on hit";
  Sound.freezeHit();
  await sleepRaw(1100);
  el.className = "freeze";
  flash("rainbow");
}

function addLogStats(line) {
  const li = $("log").firstElementChild;
  if (!li || !line) return;
  const st = document.createElement("span");
  st.className = "st"; st.textContent = line;
  li.appendChild(st);
}
function addLog(res, from, to) {
  const li = document.createElement("li");
  const label = E.yearLabel(L);
  li.innerHTML = `<b>${label}</b><span class="chips">${res.tiers.map(t => `<i style="--c:${E.TIERS[t].color}"></i>`).join("")}${res.injury ? " ケガ" : ""}${res.zoneIn ? " ZONE" : ""}</span><span class="d">${from}→${to}</span>`;
  $("log").prepend(li);
  while ($("log").children.length > 6) $("log").lastElementChild.remove();
}

function paintTotal(from, to) {
  const el = $("totalNum");
  const d = $("totalDelta");
  if (to !== from) { d.textContent = (to > from ? "+" : "") + (to - from); retrigger(d, "show"); }
  const t0 = performance.now(), dur = U.fast ? 120 : 520;
  (function step(now) {
    const k = Math.min(1, (now - t0) / dur), v = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
    el.textContent = v;
    if (k < 1) requestAnimationFrame(step); else retrigger(el.parentElement, "bump");
  })(t0);
}

/* ---------- HUD ---------- */
function paintAll(pop = false) {
  $("yearMain").textContent = L.done ? "引退" : E.yearLabel(L);
  if (pop) retrigger($("yearMain"), "pop");
  $("yearTeam").textContent = E.teamName(L);
  paintStatus();
  $("totalNum").textContent = E.total(L);
  paintRank();
  buildRail();
  L.vals.forEach((_, i) => paintPlate(i));
  $("btnSpin").querySelector("span").textContent = isPro() ? "シーズンへ" : "打席に立つ";
}
const isPro = () => L.teamKey === "pro" || L.teamKey === "mlb";
function paintStatus() {
  const b = $("statusBadge");
  if (L.teamKey === "mlb") {
    const last = L.seasons.filter(x => x.mlb).at(-1);
    const key = last ? (L.mlbLast || "minor") : null;
    b.textContent = key ? E.MLB_STATUS.find(s => s.key === key).name : "メジャー挑戦";
    b.dataset.s = !key ? "bench" : key === "minor" ? "out" : key === "bench" ? "bench" : key === "reg" ? "reg" : "star";
    return;
  }
  if (L.teamKey === "pro") {
    const last = L.pro && L.pro.log.at(-1);
    b.textContent = last ? E.PRO_STATUS.find(s => s.key === last.status).name : "ルーキー";
    b.dataset.s = last ? (["main", "star"].includes(last.status) ? "star" : last.status === "first" ? "reg" : last.status === "half" ? "bench" : "out") : "bench";
    return;
  }
  b.textContent = E.statusText(L);
  b.dataset.s = L.status;
}
function paintRank() {
  const el = $("totalRank");
  if (L.teamKey === "pro") { el.innerHTML = `プロ通算<b>${L.pro.years}<small>年</small></b>`; return; }
  if (L.teamKey === "mlb") { el.innerHTML = `メジャー通算<b>${L.mlb.years}<small>年</small></b>`; return; }
  if (L.year === 0) { el.innerHTML = `同学年の球児<b>${fmt(E.COHORT)}<small>人</small></b>`; return; }
  const r = E.rank(cohort, L), prev = Number(el.dataset.rank || E.COHORT);
  el.innerHTML = `同学年 ${fmt(E.COHORT)}人中<b>${fmt(r)}<small>位</small></b>`;
  el.classList.toggle("up", r < prev);
  el.dataset.rank = r;
}
function buildRail() {
  const groups = [];
  let idx = 0;
  const LABEL = { youth: "小学", jhClub: "中学", jhElite: "中学", hsPublic: "高校", hsElite: "高校", univ: "大学", corp: "社会人", indep: "独立", pro: "プロ", mlb: "MLB" };
  L.path.forEach((p, k) => {
    const T = E.TEAMS[p.team];
    const isLast = k === L.path.length - 1;
    const open = ["pro", "mlb", "indep"].includes(p.team);
    const n = !isLast ? L.path[k + 1].from - p.from : open ? L.age - p.from + (L.done ? 0 : 1) : T.years;
    if (n > 0) { groups.push({ label: LABEL[p.team], n, start: idx }); idx += n; }
  });
  // まだ進んでいない段階も見せる
  const last = L.path.at(-1).team;
  if (last === "youth") groups.push({ label: "中学", n: 3, start: idx }, { label: "高校", n: 3, start: idx + 3 });
  else if (last.startsWith("jh")) groups.push({ label: "高校", n: 3, start: idx });
  $("rail").innerHTML = groups.map(g => `<div class="grp" style="flex:${g.n}"><div class="lamps">${Array.from({ length: g.n }, (_, j) => `<i class="lamp" data-y="${g.start + j}"></i>`).join("")}</div><span class="glabel">${g.label}</span></div>`).join("");
  paintRail();
}
function paintRail() {
  document.querySelectorAll(".rail .lamp").forEach(el => {
    const y = Number(el.dataset.y);
    const t = L.lamps[y];
    el.classList.toggle("now", y === L.year && !L.done);
    el.style.background = t != null ? E.TIERS[t].color : "";
    el.style.boxShadow = t >= 4 ? `0 0 6px ${E.TIERS[t].color}` : "";
  });
}

/* ---------- できごと ---------- */
async function showEvents(evs) {
  for (const ev of evs) {
    if (ev.type === "status") {
      paintStatus(); retrigger($("statusBadge"), "pop");
      const label = E.statusText(L, ev.to);
      if (ev.up) {
        Sound.up();
        const msg = ev.to === "star" ? `${label}の座をつかんだ！` : ev.to === "reg" ? "レギュラーをつかんだ" : ev.to === "bench" ? "ベンチ入りを果たした" : "";
        if (ev.to === "star") { fx.burst(["#ffb21e", "#ffd36b", "#fff"], 60); await cutin(label, "チームの中心になった"); }
        if (msg) { ticker(msg, "hot"); await sleep(900); }
      } else if (ev.to !== "rookie") {
        Sound.down();
        ticker(ev.to === "out" ? "ベンチから外れた…" : `${E.statusText(L, ev.from)}の座を失った`, "bad"); await sleep(1000);
      }
    } else if (ev.type === "summer") {
      await cupScreen(ev);
      show("scrSlot");
    } else if (ev.type === "enter" && ev.team === "mlb") {
      Sound.fanfare(); fx.burst(["#fff", "#38a8ff", "#ff4d4d"], 160); flash("gold");
      paintAll(); show("scrSlot");
      await cutin("海を渡る", "メジャーリーグへ挑戦", "#38a8ff", false, 1800);
    } else if (ev.type === "enter") {
      ticker(`${E.TEAMS[ev.team].name}へ`, "hot");
      $("scrSlot").classList.toggle("zone", L.zone > 0);
      await sleep(700);
    } else if (ev.type === "draft") {
      await draftScreen(ev);
      show("scrSlot"); buildReels(); paintAll();
    } else if (ev.type === "season") {
      addLogStats(ev.line);
      if (ev.stats.games) { ticker(`今季：${ev.line}`, "hot"); await sleep(U.fast ? 250 : 1100); }
    } else if (ev.type === "mlb") {
      L.mlbLast = ev.status;
      addLogStats(ev.line);
      if (ev.title) { Sound.grand(); fx.burst(RAINBOW, 160); flash("rainbow"); await cutin(ev.titleLabel || "タイトル獲得", `メジャー${L.mlb.years}年目・タイトル獲得`, "", true, 2000); }
      ticker(`${ev.label}：${ev.line}`, ev.status === "minor" ? "" : "hot");
      paintStatus(); retrigger($("statusBadge"), "pop");
      await sleep(U.fast ? 300 : 900);
    } else if (ev.type === "back") {
      Sound.down(); ticker(ev.to === "pro" ? "日本球界に復帰することになった" : "帰国して、独立リーグからやり直す", "bad"); await sleep(U.fast ? 300 : 1200);
      buildReels(); paintAll();
    } else if (ev.type === "pro") {
      addLogStats(ev.line);
      if (ev.title) { Sound.grand(); fx.burst(RAINBOW, 120); await cutin(ev.titleLabel || "タイトル獲得", `プロ${L.pro.years}年目・タイトル獲得`, "", true, 1800); }
      ticker(`${ev.label}：${ev.line}`, ev.status === "farm" ? "" : "hot");
      paintStatus(); retrigger($("statusBadge"), "pop");
      await sleep(U.fast ? 300 : 900);
    }
  }
  if (L.done) { ticker(L.retireReason); await sleep(1400); }
}

/* ---------- 分かれ道 ---------- */
function teamTags(key) {
  const T = E.TEAMS[key];
  const grow = T.shift >= 0.15 ? "伸び：大きい" : T.shift > 0 ? "伸び：やや大きい" : "伸び：ふつう";
  const reg = T.roles[1];
  const comp = reg <= 10 ? "レギュラー争い：激しい" : reg <= 30 ? "レギュラー争い：ふつう" : "レギュラー争い：ゆるめ";
  const extra = T.koshien ? [`甲子園：${T.koshien >= 0.1 ? "毎年ねらえる" : "夢のまた夢"}`] : [];
  return [grow, comp, ...extra];
}
function choice(pend) {
  const r = pend.rank;
  const top = r ? (r / E.COHORT * 100) : 100;
  const topTxt = top < 1 ? top.toFixed(2) : top < 10 ? top.toFixed(1) : Math.round(top);
  let kicker = "", title = "", lead = "", items = [];
  if (pend.kind === "mlb") {
    const stName = pend.status ? E.PRO_STATUS.find(x => x.key === pend.status).name : "";
    const strong = ["main", "star"].includes(pend.status);
    const again = L.mlb && L.mlb.tries > 0;
    kicker = `プロ${pend.years}年目のオフ・${pend.via}`;
    title = again ? "もう一度、<br>メジャーに挑むか" : "メジャーに<br>挑戦するか";
    lead = `今季は「${stName}」。` + (strong ? "<br>海の向こうから、評価の声が届いている。" : "<br>厳しい道になるかもしれない。それでも行くか。");
    items = [
      { key: "mlb", label: "メジャーに挑戦する", note: "マイナー暮らしが2年続けば、日本に帰ってくる", tags: ["相手のレベル：世界最高", strong ? "評価：高い" : "評価：まだ低い"], hot: true },
      { key: "stay", label: "日本に残る", note: "来年のオフにも、また選べる", tags: [], hot: false },
      { key: "never", label: "日本でやりきると決める", note: "これからはメジャー挑戦を聞かれない", tags: [], hot: false },
    ];
  } else if (pend.kind === "fork" && pend.stage === "jh") {
    kicker = "小学6年・卒業"; title = "強豪の硬式クラブから<br>声がかかった";
    lead = `いまの実力は同学年の上位 <b>${topTxt}%</b>。<br>「うちで、硬い球に慣れておかないか」`;
    items = pend.options.map(k => ({ key: k, label: E.TEAMS[k].name, note: k === "jhElite" ? "遠いグラウンドに毎週末通う" : "友だちと一緒に、学校の部活で", tags: teamTags(k), hot: k === "jhElite" }));
  } else if (pend.kind === "fork" && pend.stage === "hs") {
    kicker = "中学3年・秋"; title = "強豪私立高校の<br>スカウトが来た";
    lead = `いまの実力は同学年の上位 <b>${topTxt}%</b>。<br>「3年間、本気でてっぺんを獲りにいこう」`;
    items = pend.options.map(k => ({ key: k, label: E.TEAMS[k].name, note: k === "hsElite" ? "寮生活。部員は100人を超える" : "家から自転車で通える", tags: teamTags(k), hot: k === "hsElite" }));
  } else {
    kicker = pend.stage === "univ" ? "大学4年・秋" : L.submitted ? "ドラフトのあと" : "高校3年・夏のあと";
    title = L.submitted && pend.stage === "hs" ? "次の道を選ぶ" : "進路を決める";
    lead = r ? `高校3年夏の時点で、同学年 ${fmt(E.COHORT)}人中 <b>${fmt(r)}位</b>。` : "";
    if (pend.stage === "univ") lead = `いまの実力は、同学年 ${fmt(E.COHORT)}人中 <b>${fmt(E.rank(cohort, L))}位</b> ぐらい。`;
    items = pend.options.map(k => ({ key: k, label: E.PATH_OPTIONS[k].label, note: (L.boost && E.PATH_OPTIONS[k].noteBoost) || E.PATH_OPTIONS[k].note, tags: [], hot: k === "proSubmit" }));
  }
  $("choiceKicker").textContent = kicker;
  $("choiceTitle").innerHTML = title;
  $("choiceLead").innerHTML = lead;
  $("choiceList").innerHTML = items.map(it => `
    <button class="opt${it.hot ? " hot" : ""}" data-key="${it.key}">
      <b>${esc(it.label)}</b><small>${esc(it.note)}</small><span class="go">▶</span>
      ${it.tags.length ? `<span class="tags">${it.tags.map(t => `<span>${esc(t)}</span>`).join("")}</span>` : ""}
    </button>`).join("");
  show("scrChoice");
  Sound.up();
  return new Promise(res => {
    $("choiceList").onclick = e => {
      const b = e.target.closest(".opt"); if (!b) return;
      $("choiceList").onclick = null;
      res(b.dataset.key);
    };
  });
}

/* ---------- 夏の大会 ---------- */
async function cupScreen(ev) {
  const scr = $("scrCup");
  const who = !ev.inBench ? "スタンドから応援" : ev.playing ? `${E.statusText(L)}として出場` : "ベンチ入り";
  scr.classList.remove("koshien");
  $("cupKicker").textContent = `高校${ev.grade}年・夏`;
  $("cupTitle").textContent = "地方大会";
  $("cupSchool").innerHTML = `<b>${esc(ev.school || "")}</b>　${esc(L.name)}（${who}）`;
  $("cupBanner").className = "cup-banner"; $("cupBanner").textContent = "";
  $("cupNote").textContent = "";
  $("ladder").innerHTML = "";
  addLadder("local", "地方大会", E.LOCAL_ROUNDS);
  show("scrCup");
  const step = U.fast ? 90 : 260;
  await sleep(step);

  // 結果を1回戦から順に、パンパンと書きこむ
  for (let i = 0; i < ev.games.length; i++) {
    const g = ev.games[i];
    if (g.stage === "koshien" && ev.games[i - 1].stage === "local") {
      Sound.fanfare(); fx.burst(["#fff", "#ffb21e", "#2fd27a"], 120); flash("gold");
      $("cupBanner").className = "cup-banner big"; $("cupBanner").textContent = "甲子園出場";
      await sleep(U.fast ? 300 : 1100);
      scr.classList.add("koshien");
      $("cupTitle").textContent = "甲子園";
      $("cupBanner").className = "cup-banner"; $("cupBanner").textContent = "";
      const loc = $("ladder").querySelector(":scope > section.local");
      loc.classList.add("folded");
      loc.querySelector("h3 span").textContent = "7戦全勝・優勝";
      addLadder("koshien", "甲子園", E.KOSHIEN_ROUNDS);
      await sleep(step);
    }
    const row = ladderRow(g.stage, g.round);
    const isFinal = g.round === "決勝";
    if (isFinal && !U.fast) { row.className = "now"; await sleep(350); }
    row.className = (g.win ? "w" : "l") + " new";
    row.querySelector(".op").textContent = `vs ${g.opp}`;
    row.querySelector(".sc").textContent = `${g.mine}-${g.theirs}${g.sayonara ? "x" : ""}`;
    row.querySelector(".wl").textContent = g.win ? "勝" : "負";
    Sound.stop(g.win ? (isFinal ? 4 : 2) : 0);
    if (!g.win) {
      $("ladder").querySelectorAll(`:scope > section.${g.stage} li:not(.w):not(.l)`).forEach(li => { li.className = "skip"; li.querySelector(".sc").textContent = "—"; });
      $("ladder").querySelector(`:scope > section.${g.stage} h3 span`).textContent = `${g.round}で敗退`;
    } else if (isFinal) {
      $("ladder").querySelector(`:scope > section.${g.stage} h3 span`).textContent = "優勝！";
    }
    await sleep(step);
  }

  // 最後の結果
  const lastG = ev.games.at(-1);
  const champ = ev.koshien && ev.wins >= 6;
  if (champ) { Sound.perfect(); fx.burst(RAINBOW, 220); flash("rainbow"); }
  else if (ev.koshien) { Sound.fanfare(); }
  else Sound.bad();
  $("cupBanner").className = "cup-banner " + (champ ? "big" : ev.koshien ? "win" : "lose");
  $("cupBanner").textContent = champ ? "全国制覇" : ev.koshien ? `甲子園 ${ev.round}` : `${lastG.round}で敗退`;
  // 自分の成績(出場した試合ぶん)
  const notes = ev.games.filter(g => g.note).length;
  $("cupNote").innerHTML = ev.playing ? `${esc(L.name)}：<b>${notes}試合に出場</b>${lastG.note ? `（最後の試合 ${esc(lastG.note)}）` : ""}` : (ev.inBench ? "出番はなかった" : "スタンドから声をからした");
  await waitCup(U.fast ? 500 : 1400, "スロットに戻る");
}

function addLadder(stage, title, rounds) {
  const sec = document.createElement("section");
  sec.className = stage;
  sec.innerHTML = `<h3>${title}<span></span></h3><ol>${rounds.map(r => `<li data-r="${r}"><span>${r}</span><span class="op"></span><span class="sc"></span><span class="wl"></span></li>`).join("")}</ol>`;
  $("ladder").appendChild(sec);
}
const ladderRow = (stage, round) => $("ladder").querySelector(`:scope > section.${stage} li[data-r="${round}"]`);

function waitCup(autoMs, label = "次へ") {
  const btn = $("btnCupNext");
  btn.querySelector("span").textContent = label;
  if (U.auto) { btn.hidden = true; return sleep(autoMs); }
  btn.hidden = false;
  return new Promise(r => { btn.onclick = () => { btn.onclick = null; btn.hidden = true; r(); }; });
}


/* ---------- ドラフト ---------- */
const SLOT_TEXT = { "1位": "1位指名", "上位": "上位指名", "下位": "下位指名", "育成": "育成選手として指名" };
async function draftScreen(ev) {
  show("scrDraft");
  const call = $("draftCall"), sub = $("draftSub"), next = $("btnDraftNext");
  call.className = "draft-call"; call.textContent = "名前が呼ばれるのを待っている…"; sub.textContent = ""; next.hidden = true;
  Sound.drum();
  await sleepRaw(U.fast ? 600 : 2200);
  if (ev.ok) {
    call.classList.add("ok");
    call.innerHTML = `${esc(L.name)}<br>${SLOT_TEXT[ev.slot]}`;
    sub.textContent = "プロ野球選手になった。";
    Sound.fanfare(); fx.burst(RAINBOW, 160);
  } else {
    call.classList.add("ng");
    call.textContent = "名前は、呼ばれなかった。";
    sub.textContent = `同学年の中では ${fmt(ev.rank)}位。プロの壁は高い。`;
    Sound.bad();
  }
  next.hidden = false;
  if (U.auto) { await sleepRaw(1500); return; }
  await new Promise(r => { next.onclick = () => { next.onclick = null; r(); }; });
}

/* ---------- 結果 ---------- */
function showResult() {
  Sound.bgmStop();
  const S = E.summary(L, cohort);
  U.summary = S;
  const lives = store.get("lives", 0) + 1;
  store.set("lives", lives);
  // 設定6の記録は、通常の最高順位とは別にとる
  const bestKey = L.boost ? "best6" : "best";
  const best = store.get(bestKey, null);
  if (!best || S.hsRank < best) store.set(bestKey, S.hsRank);
  U.blob = null;

  const ab = E.ABIL[L.role];
  const P = L.pro;
  const pathItems = L.path.map((p, i) => {
    const to = i < L.path.length - 1 ? L.path[i + 1].from : L.age;
    const yrs = to - p.from;
    return `<li><span>${p.from}歳〜</span>${esc(E.TEAMS[p.team].name)}${["pro", "mlb"].includes(p.team) ? `（${yrs}年）` : ""}</li>`;
  });
  const extras = [];
  if (L.koshien.apps) extras.push(`甲子園 ${L.koshien.apps}回出場・最高 ${E.KOSHIEN_ROUND[L.koshien.best]}`);
  if (P) extras.push(`プロ ${P.years}年・一軍 ${P.first}年${P.titles ? `・タイトル ${P.titles}回` : ""}`);
  if (L.zoneCount) extras.push(`ZONE ${L.zoneCount}回`);
  if (L.grands) extras.push(`満塁弾 ${L.grands}本`);
  if (L.mlb) extras.push(`メジャー ${L.mlb.years}年・出場 ${L.mlb.major}年`);
  const countTitles = (list, pre = "") => Object.entries(list.reduce((m, t) => (m[t] = (m[t] || 0) + 1, m), {})).map(([t, n]) => `${pre}${t}${n > 1 ? ` ×${n}` : ""}`);
  if (L.mlb && L.mlb.titleList.length) extras.push(...countTitles(L.mlb.titleList, "MLB "));
  if (P && P.titleList) extras.push(...countTitles(P.titleList));
  // 通算成績
  const statRows = [];
  const mlbC = L.mlb ? E.careerStats(L, x => x.mlb && !x.stats.farm) : null;
  if (mlbC && mlbC.seasons) statRows.push(["MLB通算（メジャー）", E.careerLine(mlbC)]);
  else if (L.mlb) statRows.push(["MLB通算", "メジャー出場なし"]);
  const proC = P ? E.careerStats(L, x => x.pro && !x.stats.farm) : null;
  if (proC && proC.seasons) statRows.push(["プロ通算（一軍）", E.careerLine(proC)]);
  else if (P) statRows.push(["プロ通算", "一軍出場なし"]);
  const hsC = E.careerStats(L, x => x.team.startsWith("hs"));
  if (hsC.seasons) statRows.push(["高校通算", E.careerLine(hsC)]);
  const bestYr = bestSeason(L);
  if (bestYr) statRows.push([`最高の1年（${bestYr.label}）`, E.statLine(bestYr.stats)]);
  S.statRows = statRows;

  $("card").dataset.tier = S.tier;
  $("card").innerHTML = `
    <div class="card-top"><span>白球ライフ${L.boost ? ' <em class="b6">設定6</em>' : ""}</span><span>${lives}回目の人生</span></div>
    <div class="card-title">${esc(S.title)}</div>
    <div class="card-name">${esc(L.name)}<small>${esc(L.pos)}</small></div>
    <div class="card-score">
      <div><span>総合</span><b>${S.total}</b></div>
      <div><span>高3夏 同学年${fmt(E.COHORT)}人中</span><b>${fmt(S.hsRank)}<small>位</small></b></div>
    </div>
    <div class="card-abil">${ab.map(([k, label], i) => { const [, g, c] = E.gradeOf(L.vals[i]); return `<div><span>${label}</span><b style="color:${c}">${g}</b></div>`; }).join("")}</div>
    ${statRows.length ? `<dl class="card-stats">${statRows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""}
    <ul class="card-path">${pathItems.join("")}</ul>
    ${extras.length ? `<div class="card-reveal">${extras.map(x => `<span>${esc(x)}</span>`).join("")}</div>` : ""}
    <div class="card-reveal"><span>素質 <b>${S.talent}</b></span><span>成長の型 <b>${S.growth}</b></span></div>
    <p class="card-reason">${esc(S.reason)}（${L.age}歳）</p>`;
  $("againNo").textContent = `${lives + 1}回目の人生へ`;
  show("scrResult");
  if (S.tier >= 2) { fx.burst(S.tier >= 3 ? RAINBOW : ["#ffb21e", "#fff"], 120); Sound.fanfare(); }
  U.auto = false; $("btnAuto").setAttribute("aria-pressed", "false");
}

// いちばん良かった年(プロ優先)
function bestSeason(L) {
  const ss = L.seasons.filter(x => x.stats && x.stats.games && !x.stats.farm);
  const pool = ss.some(x => x.pro || x.mlb) ? ss.filter(x => x.pro || x.mlb) : ss;
  const score = x => (x.stats.bat ? x.stats.bat.avg * 3 + x.stats.bat.hr / 15 : 0) + (x.stats.pit ? 4 - x.stats.pit.era + x.stats.pit.w / 5 : 0);
  return pool.sort((a, b) => score(b) - score(a))[0] || null;
}

async function cardBlob() {
  if (!U.blob) U.blob = await renderCardPNG(L, U.summary, store.get("lives", 1));
  return U.blob;
}

function shareText() {
  const S = U.summary;
  return `【${S.title}】${L.name}（${L.pos}）${L.boost ? "［設定6］" : ""}\n高3夏の時点で同学年 ${fmt(E.COHORT)}人中 ${fmt(S.hsRank)}位 / 総合${S.total}\n#白球ライフ`;
}

/* ---------- 確率のしくみ ---------- */
let oddsCache = null;
function openOdds() {
  const m = $("odds");
  m.hidden = false;
  const W = E.weights(0), sum = W.reduce((a, b) => a + b, 0);
  const pc = (x, d = 1) => (x * 100).toFixed(d) + "%";
  const rows = E.TIERS.map((t, i) => `<tr><td style="color:${t.color}">${t.short}　${t.name}</td><td class="n">+${t.min}〜${t.max}</td><td class="n">${pc(W[i] / sum)}</td></tr>`).join("");
  const tal = E.TALENTS.slice().reverse().map(t => `<tr><td>素質 ${t.key}</td><td class="n">${t.w}%</td></tr>`).join("");
  const gro = E.GROWTH.map(g => `<tr><td>${g.name}</td><td class="n">${g.w}%</td></tr>`).join("");
  $("oddsBody").innerHTML = `
    <p>毎年、能力ごとに1本ずつリールが回り、止まった打席結果のぶん能力が伸びます。上手くなるほど伸びにくくなります。</p>
    <h3>リールの出目（素質も補正もないとき）</h3>
    <table><tr><th>出目</th><th>伸び</th><th>割合</th></tr>${rows}</table>
    <p class="note">隠れた「素質」と「成長の型」、所属チーム、立場（レギュラーは実戦で伸びる）、ZONE中かどうかで、大きい出目が出やすくなったり、出にくくなったりします。1年で HR 以上が3つ以上出るか、ツーベース以上で全部のリールが同じ出目にそろうと ZONE RUSH（2年間）。RUSH の最終年には 25% で1年継続します。</p>
    <h3>予告の色</h3>
    <p>打席の前に、ボタンとランプが光ることがあります。色が派手なほど、大きい出目が出やすい年です。</p>
    <table><tr><th>色</th><th>意味</th></tr>
      <tr><td style="color:#38a8ff">青</td><td>ちょっと期待</td></tr>
      <tr><td style="color:#2fd27a">緑</td><td>期待</td></tr>
      <tr><td style="color:#ff4d4d">赤</td><td>3B 以上のチャンス大</td></tr>
      <tr><td style="color:#ffb21e">金</td><td>HR 以上が確定</td></tr>
      <tr><td style="color:#ff4fd8">虹</td><td>満塁弾か覚醒が確定</td></tr></table>
    <p class="note">満塁弾の年は、まれに予告なしで画面が止まる「フリーズ」が起きます。左から2本 HR 以上がそろうと「リーチ」です。</p>
    <h3>設定6モード</h3>
    <p>タイトル画面で「設定6」を選ぶと、すべての年で大きい出目が出やすくなり、ZONE RUSH の継続率も 25% → 50% に上がります。さらに、素質に関係なく高校3年の夏には同学年トップクラス（プロ級）の能力まで必ず育ち、プロ志望届を出せばドラフト指名が確定します。順位はふつうの同学年と比べるので、上位をねらいやすくなります。設定6の最高順位は、通常とは別に記録します。</p>
    <h3>隠れた素質（最後にわかる）</h3>
    <table>${tal}</table>
    <h3>成長の型</h3>
    <table>${gro}</table>
    <p class="note">早熟は小中学校でよく伸び、晩成は高校以降に伸びます。</p>
    <h3>このゲームで起きる確率</h3>
    <div id="oddsSim"><p>計算中…（自動で2万回の人生を遊んでいます）</p></div>
    <h3>現実の数字（参考）</h3>
    <p>高校の硬式野球部員は全国でおよそ13万人（3学年の合計）。このゲームでは1学年を <b>42,000人</b> としています（日本高等学校野球連盟の部員数調査をもとにした概数）。</p>
    <p>プロ野球（NPB）のドラフトで指名されるのは、育成選手を含めて毎年およそ120人前後。高校・大学・社会人・独立リーグからの合計です。1学年に置きかえると、<b>だいたい350人に1人</b>。</p>
    <p>夏の甲子園に出られるのは、毎年49校だけです。</p>
    <p class="note">ゲームの確率は、この現実の数字に近くなるように調整していますが、遊びとしての誇張もあります。</p>`;
  setTimeout(() => {
    if (!oddsCache) oddsCache = [E.estimateOdds(cohort, 20000), E.estimateOdds(cohort, 20000, 778, { boost: true })];
    const one = (o, k) => o[k] ? (o[k] / o.n >= 0.5 ? pc(o[k] / o.n, 0) : `${fmt(Math.round(o.n / o[k]))}人に1人`) : "ほぼ0";
    const row = (label, k) => `<tr><td>${label}</td><td class="n">${one(oddsCache[0], k)}</td><td class="n b6c">${one(oddsCache[1], k)}</td></tr>`;
    $("oddsSim").innerHTML = `<table>
      <tr><th></th><th class="n">通常</th><th class="n b6c">設定6</th></tr>
      ${row("エース・4番になる", "ace")}
      ${row("甲子園に出る", "koshien")}
      ${row("甲子園で優勝", "koshienWin")}
      ${row("プロ入り", "pro")}
      ${row("　高校から", "proHS")}
      ${row("　大学・社会人・独立から", "proAdult")}
      ${row("プロで一軍に定着", "first")}
      ${row("プロでタイトル", "title")}
      ${row("メジャーに挑戦", "mlb")}
      ${row("満塁弾が1回以上", "grand")}
      ${row("ZONEに入る", "zone")}
      ${row("覚醒する", "awaken")}
    </table><p class="note">プロ志望届は上位500位以内なら出す、など決まった選び方で自動プレイした推定です。</p>`;
  }, 30);
}

/* ---------- ボタン ---------- */
function bind() {
  document.addEventListener("click", e => {
    if (e.target.closest("[data-open='odds']")) openOdds();
    if (e.target.closest("[data-close]") || e.target === $("odds")) $("odds").hidden = true;
  });
  $("btnAuto").addEventListener("click", () => {
    U.auto = !U.auto; $("btnAuto").setAttribute("aria-pressed", String(U.auto));
    if (U.auto && U.autoResolve && !$("btnSpin").disabled) U.autoResolve();
  });
  $("btnFast").addEventListener("click", () => { U.fast = !U.fast; $("btnFast").setAttribute("aria-pressed", String(U.fast)); });
  const muted = store.get("muted", false);
  Sound.setMuted(muted); paintMute();
  $("btnMute").addEventListener("click", () => { Sound.setMuted(!Sound.muted); store.set("muted", Sound.muted); paintMute(); });
  Sound.setStyle(store.get("sound", "std")); paintStyle();
  U.boost = store.get("boost", false); paintBoost();
  $("segMode").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    U.boost = b.dataset.boost === "1"; store.set("boost", U.boost); paintBoost();
    Sound.unlock(); if (U.boost) Sound.kyuin(1);
  });
  $("btnStyle").addEventListener("click", () => {
    const i = SOUND_STYLES.findIndex(x => x.key === Sound.style);
    Sound.setStyle(SOUND_STYLES[(i + 1) % SOUND_STYLES.length].key);
    store.set("sound", Sound.style); paintStyle();
    Sound.unlock(); Sound.pre(4);
  });
  $("btnAgain").addEventListener("click", () => { paintTitleFoot(); show("scrTitle"); });
  $("btnSaveImg").addEventListener("click", async () => {
    const b = await cardBlob();
    const file = new File([b], "hakkyu-life.png", { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: shareText() }); return; } catch { /* キャンセル */ return; }
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "hakkyu-life.png"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast("画像を保存しました");
  });
  $("btnShareX").addEventListener("click", () => {
    const url = location.origin + location.pathname;
    window.open(`https://x.com/intent/post?text=${encodeURIComponent(shareText())}&url=${encodeURIComponent(url)}`, "_blank", "noopener");
  });
  document.addEventListener("keydown", e => {
    if ((e.key === " " || e.key === "Enter") && $("scrSlot").classList.contains("is-on") && !$("btnSpin").disabled) { e.preventDefault(); $("btnSpin").click(); }
  });
}
function paintBoost() {
  [...$("segMode").children].forEach(b => b.classList.toggle("on", (b.dataset.boost === "1") === U.boost));
  const b6 = store.get("best6", null);
  $("bestRank6").innerHTML = U.boost && b6 ? `設定6の最高 <b>${fmt(b6)}</b>位` : "";
  document.body.classList.toggle("boost", U.boost);
}
function paintStyle() { $("btnStyle").textContent = `音：${Sound.styleLabel}`; }
function paintMute() { $("btnMute").textContent = Sound.muted ? "音なし" : "音あり"; $("btnMute").setAttribute("aria-pressed", String(Sound.muted)); }

initTitle();
bind();
