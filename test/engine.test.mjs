import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../js/engine.js";

const cohort = E.buildCohort(2000, 1);

test("同学年の分布は年ごとに上がっていく", () => {
  const med = y => cohort.totals[y][cohort.totals[y].length >> 1];
  assert.ok(med(12) > med(6) && med(6) > med(1));
});

test("順位は 1〜COHORT に収まる", () => {
  assert.equal(E.rankOf(cohort, 12, 999), 1);
  assert.equal(E.rankOf(cohort, 12, -1), E.COHORT);
});

test("能力は 1〜NORMAL_CAP に収まり、人生は必ず終わる", () => {
  const rng = E.makeRng(42);
  for (let i = 0; i < 2000; i++) {
    const L = E.autoPlay(cohort, rng);
    assert.ok(L.done, "人生が終わっていない");
    assert.ok(L.vals.every(v => v >= 1 && v <= E.NORMAL_CAP));
    assert.ok(L.age <= 60);
    const S = E.summary(L, cohort);
    assert.ok(S.title && S.tier >= 0 && S.tier <= 4);
  }
});

test("プロ入りは数百人に1人ぐらい", () => {
  // 順位の細かさがゲームと同じになるよう、ゲームと同じ大きさの同学年で測る
  const o = E.estimateOdds(E.buildCohort(), 20000, 9);
  const rate = o.pro / o.n;
  assert.ok(rate > 1 / 1000 && rate < 1 / 100, `pro rate ${rate}`);
});

test("強制した出目どおりに伸びる", () => {
  const L = E.newLife({}, E.makeRng(1));
  L.vals = [10, 10, 10, 10, 10];
  const r = E.spin(L, E.makeRng(2), { tiers: [0, 0, 0, 0, 5], injury: false, awaken: false, zone: false });
  assert.deepEqual(r.tiers, [0, 0, 0, 0, 5]);
  assert.ok(L.vals[4] >= 25);
});

test("設定6はプロ志望届を出せば必ず指名される", () => {
  const b = E.estimateOdds(cohort, 5000, 3, { boost: true });
  assert.equal(b.pro, b.n);
  const rng = E.makeRng(8);
  for (let i = 0; i < 300; i++) {
    const L = E.newLife({ boost: true, talent: "D" }, rng);
    while (!L.pending || L.pending.kind !== "path") {
      if (L.pending) E.choose(L, L.pending.kind === "convert" ? "keep" : L.pending.options[1], cohort, rng);
      else { E.spin(L, rng); E.endYear(L, cohort, rng); }
    }
    E.choose(L, "proSubmit", cohort, rng);
    assert.equal(L.teamKey, "pro");
  }
});

test("大会のスコアボードは合計と勝敗が合う", () => {
  const rng = E.makeRng(11);
  for (let i = 0; i < 300; i++) {
    const L = E.newLife({}, rng);
    Object.assign(L, { teamKey: "hsElite", teamYear: 2, status: "star", school: "テスト高" });
    const ev = E.summer(L, rng, i % 2 === 0);
    for (const g of ev.games) {
      const sum = a => a.reduce((x, y) => x + y, 0);
      assert.equal(sum(g.lineMine), g.mine);
      assert.equal(sum(g.lineTheirs), g.theirs);
      assert.equal(g.win, g.mine > g.theirs);
      if (g.win && !g.sayonara) assert.ok(sum(g.lineMine.slice(0, 8)) > sum(g.lineTheirs));
    }
    const opps = ev.games.map(g => g.opp);
    assert.equal(new Set(opps).size, opps.length);
  }
});

test("設定6は素質に関係なく、高3夏にプロ級(上位十数位)の能力になる", () => {
  const full = E.buildCohort(); // ゲームと同じ同学年
  const rng = E.makeRng(21);
  for (let i = 0; i < 300; i++) {
    const L = E.newLife({ boost: true, talent: "D", role: i % 2 ? "pitcher" : "batter" }, rng);
    E.setBoostTargets(L, full);
    for (let y = 0; y < 12; y++) E.spin(L, rng);
    const r = E.rank(full, L);
    assert.ok(r <= 20, `rank ${r}`);
  }
});

test("二刀流は6本のリールで、打撃と投球の両方の成績が出る", () => {
  const rng = E.makeRng(5);
  let saw = 0;
  for (let i = 0; i < 400 && saw < 20; i++) {
    const L = E.autoPlay(cohort, rng, { role: "two" });
    assert.equal(L.vals.length, 6);
    for (const x of L.seasons) if (x.stats && x.stats.games) { assert.ok(x.stats.bat && x.stats.pit); saw++; }
  }
  assert.ok(saw > 0);
});

test("成績の数字はありえる範囲", () => {
  const rng = E.makeRng(6);
  for (let i = 0; i < 300; i++) {
    const L = E.autoPlay(cohort, rng, { boost: i % 2 === 0 });
    for (const x of L.seasons) {
      const s = x.stats; if (!s || !s.games) continue;
      if (s.bat) { assert.ok(s.bat.avg >= 0 && s.bat.avg < 0.5); assert.ok(s.bat.h <= s.bat.ab); assert.ok(s.bat.rbi >= s.bat.hr); }
      if (s.pit) { assert.ok(s.pit.era >= 0 && s.pit.era < 15); assert.ok(s.pit.ip >= 1); }
    }
  }
});

test("メジャー挑戦: 選べば海を渡り、マイナー続きなら日本に戻る", () => {
  const rng = E.makeRng(31);
  let went = 0, back = 0;
  for (let i = 0; i < 600; i++) {
    const L = E.autoPlay(cohort, rng, { boost: true });
    if (L.mlb) {
      went++;
      assert.ok(L.path.some(p => p.team === "mlb"));
      const i2 = L.path.findIndex(p => p.team === "mlb");
      if (L.path[i2 + 1]) { assert.equal(L.path[i2 + 1].team, "pro"); back++; }
    }
    assert.ok(L.done);
  }
  assert.ok(went > 50, `went ${went}`);
});

test("高校卒業後はいつでもメジャー直行を選べる。マイナー続きなら独立リーグへ", () => {
  const rng = E.makeRng(41);
  let returned = 0;
  for (let i = 0; i < 200; i++) {
    const L = E.newLife({}, rng);
    while (!L.pending || L.pending.kind !== "path") {
      if (L.pending) E.choose(L, L.pending.kind === "convert" ? "keep" : L.pending.options[1], cohort, rng);
      else { E.spin(L, rng); E.endYear(L, cohort, rng); }
    }
    assert.ok(L.pending.options.includes("mlbDirect"));
    E.choose(L, "mlbDirect", cohort, rng);
    assert.equal(L.teamKey, "mlb");
    let g = 0;
    while (!L.done && g++ < 60) { E.spin(L, rng); E.endYear(L, cohort, rng); if (L.pending) E.choose(L, L.pending.options.at(-1), cohort, rng); }
    const k = L.path.findIndex(p => p.team === "mlb");
    if (L.path[k + 1]) { assert.equal(L.path[k + 1].team, "indep"); returned++; }
  }
  assert.ok(returned > 0);
});

test("メジャー → 独立リーグ → ドラフト → 日本のプロ → もう一度メジャー、のルートがある", () => {
  const rng = E.makeRng(55);
  let full = 0;
  for (let i = 0; i < 400 && full < 3; i++) {
    const L = E.newLife({ talent: "S" }, rng);
    let g = 0;
    while (!L.done && g++ < 80) {
      if (L.pending) {
        const o = L.pending.options;
        const k = L.pending.kind === "convert" ? "keep" : L.pending.kind === "fork" ? o[0] : o.includes("mlbDirect") && !L.mlb ? "mlbDirect" : o.includes("mlb") ? "mlb" : o[0];
        E.choose(L, k, cohort, rng);
        continue;
      }
      E.spin(L, rng); E.endYear(L, cohort, rng);
    }
    const route = L.path.map(p => p.team).join(">");
    if (/mlb>indep>pro>mlb/.test(route)) {
      full++;
      // 2回目のメジャーは通算年数から数える
      const mlbSeasons = L.seasons.filter(x => x.mlb).map(x => x.label);
      assert.equal(new Set(mlbSeasons).size, mlbSeasons.length);
    }
  }
  assert.ok(full > 0, "ルートが一度も通らなかった");
});

test("日本のプロからは毎オフ、メジャー挑戦を選べる", () => {
  const rng = E.makeRng(56);
  let offers = 0;
  const L = E.newLife({ boost: true }, rng);
  E.setBoostTargets(L, cohort);
  let g = 0;
  while (!L.done && g++ < 80) {
    if (L.pending) {
      if (L.pending.kind === "mlb") { offers++; E.choose(L, "stay", cohort, rng); continue; }
      if (L.pending.kind === "convert") { E.choose(L, "keep", cohort, rng); continue; }
      const o = L.pending.options; E.choose(L, o.includes("proSubmit") ? "proSubmit" : o[0], cohort, rng); continue;
    }
    E.spin(L, rng); E.endYear(L, cohort, rng);
  }
  // 38歳までの毎オフ(引退した年を除く)
  const eligible = L.pro.log.filter(x => x.age + 1 <= 38).length;
  assert.ok(offers >= eligible - 1, `offers ${offers} eligible ${eligible}`);
});

// 画面と同じ手順で1人生を遊ぶ(選択肢はいつも先頭)
function playFirst(seed, opts = {}) {
  const rng = E.makeRng(seed);
  const L = E.newLife({ rival: true, ...opts }, rng);
  E.setBoostTargets(L, cohort);
  const evs = [];
  let g = 0;
  while (!L.done && g++ < 90) {
    if (L.pending) { evs.push(...E.choose(L, L.pending.options[0], cohort, rng)); continue; }
    E.spin(L, rng); evs.push(...E.endYear(L, cohort, rng));
  }
  const rv = E.rivalResult(L, cohort, rng);
  return { L, evs, rv };
}

test("今日の運命: 同じ種・同じ選択なら、まったく同じ人生になる", () => {
  for (let s = 1; s <= 30; s++) {
    const a = playFirst(s, { boost: s % 2 === 0 }), b = playFirst(s, { boost: s % 2 === 0 });
    assert.equal(JSON.stringify(a.L), JSON.stringify(b.L));
    assert.deepEqual(a.rv, b.rv);
  }
});

test("ライバルは同い年で1年ずつ進み、最後に勝ち負けが決まる", () => {
  let met = 0, win = 0;
  for (let s = 100; s < 400; s++) {
    const { L, evs, rv } = playFirst(s);
    assert.ok(L.rival.done && rv && typeof rv.win === "boolean");
    if (L.rivalH2H) met++;
    if (rv.win) win++;
    for (const e of evs) if (e.type === "summer" && e.rivalGame) assert.ok(e.games.some(g => g.rival));
  }
  assert.ok(met > 20 && win > 0 && win < 300, `met ${met} win ${win}`);
});

test("転向すると能力の数とポジションが変わり、範囲内に収まる", () => {
  const rng = E.makeRng(3);
  for (const [from, to] of [["batter", "pitcher"], ["pitcher", "batter"], ["batter", "two"], ["two", "pitcher"], ["pitcher", "two"]]) {
    const L = E.newLife({ role: from, pos: "中堅手" }, rng);
    L.vals = L.vals.map(() => 80);
    E.convertRole(L, to);
    assert.equal(L.role, to);
    assert.equal(L.vals.length, E.ABIL[to].length);
    assert.ok(L.vals.every(v => v >= 1 && v <= 99 && v >= 60));
    if (to === "batter") assert.equal(L.pos, from === "pitcher" ? "右翼手" : "中堅手");
  }
});

test("シリーズ・記録ニュース・背番号・実績が起きる", () => {
  const seen = new Set(), achv = new Set();
  for (let s = 500; s < 800; s++) {
    const { L, evs } = playFirst(s, { boost: true });
    for (const e of evs) {
      seen.add(e.type);
      if (e.type === "series") { assert.ok(e.games.length >= 4 && e.games.length <= 7); assert.equal(Math.max(e.w, e.l), 4); }
    }
    if (L.pro) assert.ok(L.num != null);
    if (L.retiredNum != null) assert.ok(L.farewell);
    E.earnedAchievements(L).forEach(k => achv.add(k));
  }
  for (const t of ["series", "news", "number", "rival", "convert"]) assert.ok(seen.has(t), t);
  assert.ok(achv.size >= 20, `achievements ${achv.size}`);
});

test("設定6は99で頭打ちにならず、限界突破して伸び続ける（上限は BOOST.cap）", () => {
  const rng = E.makeRng(99);
  let over = 0, peakSum = 0;
  const N = 200;
  for (let i = 0; i < N; i++) {
    const L = E.newLife({ boost: true, role: i % 2 ? "pitcher" : "batter" }, rng);
    E.setBoostTargets(L, cohort);
    let peak = 0, g = 0;
    while (!L.done && g++ < 80) {
      E.spin(L, rng);
      assert.ok(L.vals.every(v => v >= 1 && v <= E.BOOST.cap));
      peak = Math.max(peak, E.total(L));
      E.endYear(L, cohort, rng);
      while (L.pending && !L.done) E.choose(L, E.autoChoose(L, cohort, rng), cohort, rng);
    }
    if (L.marks.limit) over++;
    peakSum += peak;
  }
  assert.ok(over / N > 0.9, `限界突破した割合 ${over / N}`);
  assert.ok(peakSum / N > 100, `総合のピーク平均 ${peakSum / N}`);
});

test("通常モードは ZONE か覚醒の年だけ99を超えられる", () => {
  assert.equal(E.capOf({ boost: false }), E.NORMAL_CAP);
  const rng = E.makeRng(5);
  const L = E.newLife({ role: "batter" }, rng);
  L.vals = L.vals.map(() => 99); L.age = 25;
  E.spin(L, rng, { tiers: [5, 5, 5, 5, 5], zone: false });
  assert.ok(L.vals.every(v => v === 99), "ZONE でなければ 99 で止まる");
  L.zone = 1;
  E.spin(L, rng, { tiers: [5, 5, 5, 5, 5], zone: false, zoneCont: false });
  assert.ok(L.vals.every(v => v > 99 && v <= E.NORMAL_CAP), "ZONE 中は 99 を超える");
  const kept = L.vals.slice();
  E.spin(L, rng, { tiers: [5, 5, 5, 5, 5], zone: false });
  assert.deepEqual(L.vals, kept, "ZONE が終わっても下がらない(衰えるまでは)");
  assert.equal(E.kmh(99), 165);
  assert.equal(E.kmh(E.BOOST.cap), 185);
  assert.equal(E.gradeOf(100)[1], "SS");
  assert.equal(E.gradeOf(125)[1], "SSS");
  assert.equal(E.gradeOf(99)[1], "S");
});

test("ログインボーナスは7日周期で、次の人生に効く", () => {
  assert.equal(E.loginBonusFor(1).day, 1);
  assert.equal(E.loginBonusFor(7).day, 7);
  assert.equal(E.loginBonusFor(8).day, 1);
  const rng = E.makeRng(8);
  const L = E.newLife({ role: "batter", talent: "D" }, rng);
  const before = L.vals.slice();
  E.applyLoginBonus(L, 7);
  assert.equal(L.talent, "S");
  assert.ok(L.zone > 0);
  assert.ok(L.vals.every((v, i) => v > before[i]));
  const M = E.newLife({ role: "pitcher", talent: "C" }, rng);
  E.applyLoginBonus(M, 3);
  assert.equal(M.talent, "B");
});
