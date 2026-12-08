import { test } from "node:test";
import assert from "node:assert/strict";
import { axisToNative, canonicalDate, MAX_DAY, MIN_DAY, nativeToAxis } from "../chronology/dates.mjs";
import { calendars } from "../rules/catalog.mjs";

test("independent boundary readings across both eras and all leap variants", () => {
  const points = [
    [-1, "shore/before/1/ebb/25"], [0, "shore/beacon/1/swell/1"],
    [576, "shore/beacon/4/foam/28"], [577, "shore/beacon/4/drift/1"],
    [583, "shore/beacon/4/drift/7"], [584, "shore/beacon/4/shell/1"],
    [-19, "prism/dim/1/violet/46"], [-18, "prism/clear/1/red/1"],
    [396, "prism/clear/3/green/1"],
    [202, "lantern/route/1/watch/1"], [204, "lantern/route/1/watch/3"],
    [205, "lantern/route/2/east/1"],
  ];
  for (const [axis, code] of points) {
    const [calendar, era, year, period, day] = code.split("/");
    assert.equal(canonicalDate(axisToNative(axis, calendar)), code);
    assert.equal(nativeToAxis({ calendar, era, year: Number(year), period, day: Number(day) }), axis);
  }
});

test("rejects absent or impossible labels and fractional public days", () => {
  const base = { calendar: "shore", era: "beacon", year: 3, period: "drift", day: 2 };
  assert.throws(() => nativeToAxis(base), { code: "leap" });
  assert.throws(() => nativeToAxis({ ...base, year: 4, day: 8 }), { code: "day" });
  assert.throws(() => nativeToAxis({ ...base, year: 0 }), { code: "year" });
  assert.throws(() => nativeToAxis({ ...base, era: "clear" }), { code: "era" });
  assert.throws(() => axisToNative(0.5, "shore"), { code: "axis" });
});

test("each public day in the sampled band round-trips with no era zero", () => {
  for (const calendar of calendars) {
    for (const axis of [MIN_DAY, MAX_DAY, ...Array.from({ length: 4001 }, (_, index) => index - 2000)]) {
      const date = axisToNative(axis, calendar.id);
      assert.ok(date.year > 0);
      assert.equal(nativeToAxis(date), axis);
    }
  }
});
