import { test } from "node:test";
import assert from "node:assert/strict";
import { specimens } from "../data/specimens.mjs";
import { ringLayout, ringPointer, ringPosition } from "../dial/ring.mjs";
import { cardText } from "../exhibit/card.mjs";
import { recomputeCard } from "../exhibit/recompute.mjs";
import { snapshotForward, snapshotReverse } from "../exhibit/snapshot.mjs";
import { Reading } from "../session/reading.mjs";

test("the comparison and rejected lookup preserve the shared cursor", () => {
  const reading = new Reading();
  reading.step(-1);
  assert.deepEqual([reading.date.era, reading.date.day], ["before", 25]);
  reading.switchCalendar("prism");
  assert.equal(reading.axis, -1);
  assert.throws(() => reading.seekDate("clear", 0, "red", 1), { code: "year" });
  assert.equal(reading.axis, -1);
  assert.equal(reading.comparisons.length, 3);
});

test("a frozen reverse card recomputes after switching dials and other lookups", () => {
  const reading = new Reading("shore", 577);
  // 讲解员在潮汐历上做一次反查并冻结展签。
  const card = snapshotReverse(reading.axis, reading.calendar);
  assert.equal(card.direction, "reverse");
  assert.equal(card.input.axis, 577);
  assert.equal(card.result.canonical, "shore/beacon/4/drift/1");
  // 换盘、翻日、再做另一方向查询：冻结展签保持原输入与原结果。
  reading.switchCalendar("prism");
  reading.seekAxis(-19);
  reading.seekDate("dim", 1, "violet", 46);
  assert.equal(reading.axis, -19);
  assert.equal(card.input.axis, 577);
  assert.equal(card.result.axis, 577);
  const outcome = recomputeCard(card);
  assert.equal(outcome.ok, true);
  assert.equal(outcome.steps.period, "drift");
  const text = cardText(card);
  assert.match(text, /公共轴日：577/);
  assert.match(text, /浮汐/);
  assert.match(text, /年首轴日复算式/);
});

test("negative-axis cards carry the modulo evidence and recompute across the epoch", () => {
  const card = snapshotReverse(-19, "prism");
  assert.equal(card.result.canonical, "prism/dim/1/violet/46");
  assert.equal(card.result.yearIndex, -1);
  const text = cardText(card);
  assert.match(text, /负轴核对/);
  assert.match(text, /年索引 -1 为负表示纪元前 1 年/);
  const outcome = recomputeCard(card);
  assert.equal(outcome.ok, true);
  assert.equal(outcome.steps.era, "dim");
  assert.equal(outcome.steps.year, 1);
  // 负轴下取整与非负余数必须自洽：relative = block*cycle + offset。
  const s = outcome.steps;
  assert.equal(s.relative, s.block * card.rule.cycleDays + s.offset);
  assert.ok(s.offset >= 0);
});

test("specimen audits retain provenance and the inspected day can open separately", () => {
  const reading = new Reading();
  const expected = ["match", "match", "invalid", "mismatch", "match", "unverified"];
  for (const [index, specimen] of specimens.entries()) {
    const verdict = reading.inspect(specimen);
    assert.equal(verdict.status, expected[index], specimen.id);
    assert.equal(verdict.raw, specimen.raw);
  }
  reading.inspect(specimens[2]);
  assert.equal(reading.openInscription(), false);
  assert.equal(reading.axis, 0);
  reading.inspect(specimens[3]);
  const card = snapshotReverse(reading.axis, reading.calendar);
  card.audit = { ...reading.audit, verdict: reading.audit.status };
  const text = cardText(card);
  assert.match(text, /读盘|公共轴日：0|轴日/);
  assert.match(text, /见证是轴日 -18/);
  assert.match(text, /prism\/dim\/1\/violet\/46/);
  assert.equal(reading.openInscription(), true);
  assert.equal(reading.axis, -19);
  assert.equal(reading.calendar, "prism");
  assert.equal(reading.inspect({ raw: specimens[0].raw, witness: "0x0" }).status, "invalid-witness");
});

test("each center angle hits the corresponding day including a seven-day leap sector", () => {
  const reading = new Reading("shore", 577);
  const layout = ringLayout(reading.periods("beacon", 4));
  assert.equal(layout.length, 180);
  for (const span of layout.spans) {
    for (let day = 1; day <= span.period.days; day++) {
      const angle = (span.start + day - 0.5) * 360 / layout.length;
      assert.deepEqual(ringPosition(layout, angle), { period: span.period.key, day });
    }
  }
  const ordinary = ringLayout(reading.periods("beacon", 3));
  for (const span of ordinary.spans) {
    assert.deepEqual(ringPosition(ordinary, span.from), { period: span.period.key, day: 1 });
  }
  const rect = { left: 0, top: 0, width: 200, height: 200 };
  assert.deepEqual(ringPointer(layout, rect, 100, 20), { period: "swell", day: 1 });
  assert.equal(ringPointer(layout, rect, 100, 100), null);
});
