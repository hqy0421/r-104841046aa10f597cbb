import { test } from "node:test";
import assert from "node:assert/strict";
import { cardText } from "../exhibit/card.mjs";
import { recomputeCard } from "../exhibit/recompute.mjs";
import { snapshotForward, snapshotReverse } from "../exhibit/snapshot.mjs";
import { calendars } from "../rules/catalog.mjs";

test("forward cards embed the original input and every basis needed to recompute", () => {
  const card = snapshotForward({
    calendar: "shore", era: "beacon", year: 4, period: "drift", day: 1,
  });
  assert.equal(card.direction, "forward");
  assert.equal(card.result.axis, 577);
  // 原输入逐字段保留。
  assert.deepEqual(card.input, {
    calendar: "shore", era: "beacon", year: 4, period: "drift", day: 1,
  });
  // 历法依据完整冻结。
  assert.equal(card.rule.epoch, 0);
  assert.equal(card.rule.cycleDays, 4 * 173 + 7);
  assert.equal(card.rule.cycleEnds.length, 5);
  assert.ok(card.rule.months.some(m => m.key === "foam"));
  assert.deepEqual(card.rule.leap.residues, [3]);
  assert.equal(card.work.year.isLeap, true);
  const outcome = recomputeCard(card);
  assert.equal(outcome.ok, true);
  assert.equal(outcome.steps.axis, 577);
  const text = cardText(card);
  assert.match(text, /正查（历日 → 公共轴日）/);
  assert.match(text, /原输入/);
  assert.match(text, /历法依据（随本签冻结/);
  assert.match(text, /轴日 ＝ 年首/);
});

test("every calendar round-trips through a frozen card on both sides of the epoch", () => {
  const axes = [-1000, -19, -1, 0, 1, 577, 203, 99999];
  for (const rule of calendars) {
    for (const axis of axes) {
      const reverse = snapshotReverse(axis, rule.id);
      const back = recomputeCard(reverse);
      assert.equal(back.ok, true, `${rule.id} reverse ${axis}: ${back.reason ?? ""}`);
      const forward = snapshotForward({
        calendar: rule.id,
        era: reverse.result.era,
        year: reverse.result.year,
        period: reverse.result.period,
        day: reverse.result.day,
      });
      const again = recomputeCard(forward);
      assert.equal(again.ok, true, `${rule.id} forward ${axis}: ${again.reason ?? ""}`);
      assert.equal(again.steps.axis, axis);
    }
  }
});

test("recompute never consults the live catalog: removed basis stops at the named step", () => {
  const card = snapshotReverse(-19, "prism");
  // 删掉周期累计表——即使眼前 catalog 里仍有棱镜历，也不能拿来补。
  const stripped = structuredClone(card);
  delete stripped.rule.cycleEnds;
  const outcome = recomputeCard(stripped);
  assert.equal(outcome.ok, false);
  assert.equal(outcome.step, "周期累计表");
  // 删掉延长月份的追加日数——延长结构还在，但缺了关键日数依据。
  const noLeap = structuredClone(card);
  delete noLeap.rule.leap.extraDays;
  const leapOutcome = recomputeCard(noLeap);
  assert.equal(leapOutcome.ok, false);
  assert.equal(leapOutcome.step, "延长月份");
  // 缺少查询方向时拒绝选择复算路径。
  const noDirection = structuredClone(card);
  delete noDirection.direction;
  assert.equal(recomputeCard(noDirection).step, "查询方向");
});

test("tampered evidence is detected instead of silently confirmed", () => {
  const card = snapshotForward({
    calendar: "lantern", era: "route", year: 1, period: "watch", day: 2,
  });
  assert.equal(card.result.axis, 203);
  const tampered = structuredClone(card);
  tampered.result.yearStart += 10;
  const outcome = recomputeCard(tampered);
  assert.equal(outcome.ok, false);
  assert.equal(outcome.step, "年首轴日");
  assert.match(outcome.reason, /展签记录为/);
  // 篡改期表：守灯在原表为 3 日，压成 1 日后输入第 2 日越界。
  const brokenTable = structuredClone(card);
  brokenTable.rule.leap.period = { ...brokenTable.rule.leap.period, days: 1 };
  const tableOutcome = recomputeCard(brokenTable);
  assert.equal(tableOutcome.ok, false);
  assert.equal(tableOutcome.step, "期内日");
});

test("forward recompute rejects a leap period that the embedded year does not have", () => {
  // 灯塔纪 3 年是平年（相位 2，不在闰年相位 [3] 内），展签依据里没有浮汐。
  const card = snapshotForward({
    calendar: "shore", era: "beacon", year: 3, period: "ebb", day: 25,
  });
  const forged = structuredClone(card);
  forged.input.period = "drift";
  const outcome = recomputeCard(forged);
  assert.equal(outcome.ok, false);
  assert.equal(outcome.step, "闰期");
  assert.match(outcome.reason, /没有这个闰期/);
});

test("frozen cards are plain JSON data and survive serialization unchanged", () => {
  const card = snapshotReverse(-1, "shore");
  const revived = JSON.parse(JSON.stringify(card));
  assert.equal(recomputeCard(revived).ok, true);
  assert.equal(recomputeCard(revived).steps.era, "before");
});
