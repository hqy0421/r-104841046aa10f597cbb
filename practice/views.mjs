import {
  axisToNative, canonicalDate, describeDate, MAX_DAY, MIN_DAY, requireAxis, requireRule, yearStart,
} from "../chronology/dates.mjs";
import { ringLayout } from "../dial/ring.mjs";
import { periodsFor } from "../rules/catalog.mjs";

export function describeYear(calendar, axis) {
  const date = axisToNative(requireAxis(axis), calendar);
  const rule = requireRule(calendar);
  const spans = periodsFor(rule, date.index);
  const chart = ringLayout(spans);
  const first = yearStart(rule, date.index);
  const last = first + chart.length - 1;
  return {
    name: rule.name, first, last, date, chart,
    canGoEarlier: first - 1 >= MIN_DAY,
    canGoLater: last + 1 <= MAX_DAY,
    monthNotes: chart.spans.map(part => {
      const ordinary = rule.months.find(month => month.key === part.period.key);
      const difference = ordinary ? part.period.days - ordinary.days : part.period.days;
      const from = first + part.start;
      const to = first + part.end - 1;
      return {...part, difference, from, to, canRead: from >= MIN_DAY && from <= MAX_DAY};
    }),
  };
}

export function inspection(view, key) {
  const span = view.monthNotes.find(item => item.period.key === key);
  if (!span) return null;
  const start = Math.max(MIN_DAY, span.from);
  const end = Math.min(MAX_DAY, span.to);
  if (start > end) return {...span, available: false};
  const nativeStart = axisToNative(start, view.date.calendar);
  const nativeEnd = axisToNative(end, view.date.calendar);
  return {
    ...span, available: true,
    firstNative: describeDate(nativeStart),
    lastNative: describeDate(nativeEnd),
    firstCode: canonicalDate(nativeStart),
    lastCode: canonicalDate(nativeEnd),
    start, end,
  };
}

export function shareDay(calendar, axis) {
  const params = new URLSearchParams({
    calendar: requireRule(calendar).id,
    axis: String(requireAxis(axis)),
  });
  return "../index.html?" + params;
}

export function loadDay(query) {
  if (!query) return null;
  const params = new URLSearchParams(query);
  const a = params.getAll("axis");
  const c = params.getAll("calendar");
  if (a.length !== 1 || c.length !== 1 || !/^[+-]?\d+$/.test(a[0])) return null;
  try {
    return {axis: requireAxis(Number(a[0])), calendar: requireRule(c[0]).id};
  } catch {
    return null;
  }
}

