import { axisToNative, describeDate, MAX_DAY, MIN_DAY, requireAxis, requireRule, yearStart } from "../chronology/dates.mjs";
import { modulo, periodsFor } from "../rules/catalog.mjs";

function oneYear(rule, member) {
  const model = periodsFor(rule, member);
  const size = model.reduce((count, item) => count + item.days, 0);
  const begin = yearStart(rule, member);
  const end = begin + size - 1;
  const firstReadable = Math.max(begin, MIN_DAY);
  const lastReadable = Math.min(end, MAX_DAY);
  const at = firstReadable <= lastReadable ? axisToNative(firstReadable, rule.id) : null;
  return {
    member, size, begin, end, firstReadable, lastReadable,
    era: rule.eras[member < 0 ? 0 : 1].name,
    year: member < 0 ? -member : member + 1,
    phase: modulo(member, rule.leap.cycle) + 1,
    first: at ? describeDate(at) : null,
    changes: model.flatMap(period => {
      const normal = rule.months.find(item => item.key === period.key);
      if (!normal) return [{name: period.name, days: period.days, reason:"插入"}];
      if (period.days !== normal.days) return [{name: period.name, days: period.days - normal.days, reason:"延长"}];
      return [];
    }),
    multiple: model.length,
  };
}

export function cycleGuide(calendar, axis, shift = 0) {
  const rule = requireRule(calendar);
  const position = axisToNative(requireAxis(axis), calendar);
  if (!Number.isSafeInteger(shift) || Math.abs(shift) > 1) throw new Error("可查看相邻一个周期。");
  const number = Math.floor(position.index / rule.leap.cycle) + shift;
  const base = number * rule.leap.cycle;
  const members = Array.from({length: rule.leap.cycle}, (_, i) => oneYear(rule, base + i));
  return {
    rule, position, number, members, shift,
    days: members.reduce((sum, item) => sum + item.size, 0),
  };
}

export function phaseText(row) {
  return row.changes.length ? row.changes.map(entry =>
    entry.name + " " + entry.reason + " " + entry.days + " 日").join("、") : "常规年";
}

export function cycleMemo(guide) {
  return [
    "纪轮 · 馆校周期讲义",
    guide.rule.name + " · 周期 " + guide.number,
    guide.rule.note,
    "共 " + guide.members.length + " 年、" + guide.days + " 日。",
    "",
    ...guide.members.map(row => [
      row.era + " " + row.year + " 年（第 " + row.phase + " 相）",
      "区间 " + row.begin + " – " + row.end,
      row.multiple + " 期 · " + row.size + " 日",
      phaseText(row),
    ].join("，")),
  ].join("\n") + "\n";
}

