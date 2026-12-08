import { test } from "node:test";
import assert from "node:assert/strict";
import { specimens } from "../data/specimens.mjs";
import { ringLayout, ringPointer, ringPosition } from "../dial/ring.mjs";
import { buildCard, cardText } from "../exhibit/card.mjs";
import { Reading } from "../session/reading.mjs";

test("the comparison and rejected lookup preserve the shared cursor", () => {
  const reading = new Reading();
  reading.step(-1);
  assert.deepEqual([reading.date.era, reading.date.day], ["before", 25]);
  reading.switchCalendar("prism");
  assert.equal(reading.axis, -1);
  assert.throws(() => reading.seekDate("clear", 0, "red", 1), { code: "year" });
  assert.equal(reading.axis, -1);
  assert.equal(buildCard(reading).lines.length, 3);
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
  const text = cardText(buildCard(reading));
  assert.match(text, /读盘轴日 0/);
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
