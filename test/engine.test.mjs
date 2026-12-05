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

test("能力は 1〜99 に収まり、人生は必ず終わる", () => {
  const rng = E.makeRng(42);
  for (let i = 0; i < 2000; i++) {
    const L = E.autoPlay(cohort, rng);
    assert.ok(L.done, "人生が終わっていない");
    assert.ok(L.vals.every(v => v >= 1 && v <= 99));
    assert.ok(L.age <= 43);
    const S = E.summary(L, cohort);
    assert.ok(S.title && S.tier >= 0 && S.tier <= 4);
  }
});

test("プロ入りは数百人に1人ぐらい", () => {
  const o = E.estimateOdds(cohort, 20000, 9);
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

test("設定6はプロ入りしやすい", () => {
  const a = E.estimateOdds(cohort, 5000, 3), b = E.estimateOdds(cohort, 5000, 3, { boost: true });
  assert.ok(b.pro > a.pro * 5, `normal ${a.pro} boost ${b.pro}`);
});
