import { calendars, modulo, periodsFor, ruleFor } from "../rules/catalog.mjs";

export const MIN_DAY = -1_000_000;
export const MAX_DAY = 1_000_000;
export const MAX_YEAR = 6000;

const cycles = new Map(calendars.map(rule => {
  const ends = [0];
  for (let phase = 0; phase < rule.leap.cycle; phase++) {
    const length = periodsFor(rule, phase).reduce((sum, period) => sum + period.days, 0);
    ends.push(ends.at(-1) + length);
  }
  return [rule.id, { ends, days: ends.at(-1) }];
}));

export class DateProblem extends Error {
  constructor(code, message) {
    super(message);
    this.name = "DateProblem";
    this.code = code;
  }
}

export function requireAxis(day) {
  if (!Number.isSafeInteger(day) || day < MIN_DAY || day > MAX_DAY) {
    throw new DateProblem("axis", "请输入 −1000000 至 1000000 之间的整数轴日。");
  }
  return day;
}

export function requireRule(id) {
  const rule = ruleFor(id);
  if (!rule) throw new DateProblem("calendar", "没有这个历法。");
  return rule;
}

export function yearIndexFor(rule, era, year) {
  const side = rule.eras.findIndex(candidate => candidate.id === era);
  if (side < 0) throw new DateProblem("era", "该纪元不属于所选历法。");
  if (!Number.isSafeInteger(year) || year < 1 || year > MAX_YEAR) {
    throw new DateProblem("year", "纪年必须是 1 至 6000 之间的整数。");
  }
  return side === 0 ? -year : year - 1;
}

export function yearStart(rule, index) {
  const { days, ends } = cycles.get(rule.id);
  const cycle = Math.floor(index / rule.leap.cycle);
  const phase = modulo(index, rule.leap.cycle);
  return rule.epoch + cycle * days + ends[phase];
}

export function nativeToAxis(date) {
  const rule = requireRule(date.calendar);
  const index = yearIndexFor(rule, date.era, date.year);
  const periods = periodsFor(rule, index);
  const position = periods.findIndex(period => period.key === date.period);
  if (position < 0) {
    const knownLeap = date.period === rule.leap.period?.key;
    throw new DateProblem(knownLeap ? "leap" : "period", knownLeap ? "该年没有这个闰期。" : "该历法没有这个期名。");
  }
  const period = periods[position];
  if (!Number.isSafeInteger(date.day) || date.day < 1 || date.day > period.days) {
    throw new DateProblem("day", `${period.name}在该年只有 ${period.days} 日。`);
  }
  const prior = periods.slice(0, position).reduce((sum, entry) => sum + entry.days, 0);
  return requireAxis(yearStart(rule, index) + prior + date.day - 1);
}

export function axisToNative(day, calendar) {
  requireAxis(day);
  const rule = requireRule(calendar);
  const cycle = cycles.get(calendar);
  const relative = day - rule.epoch;
  const block = Math.floor(relative / cycle.days);
  const offset = modulo(relative, cycle.days);
  const phase = cycle.ends.findIndex(end => end > offset) - 1;
  const index = block * rule.leap.cycle + phase;
  const yearDay = offset - cycle.ends[phase];
  let remaining = yearDay;
  for (const period of periodsFor(rule, index)) {
    if (remaining < period.days) {
      return {
        calendar, index, era: rule.eras[index < 0 ? 0 : 1].id,
        year: index < 0 ? -index : index + 1,
        period: period.key, day: remaining + 1, yearDay,
      };
    }
    remaining -= period.days;
  }
  throw new Error("历法周期与月份表不一致。");
}

export function describeDate(date) {
  const rule = requireRule(date.calendar);
  const index = yearIndexFor(rule, date.era, date.year);
  const era = rule.eras.find(candidate => candidate.id === date.era);
  const period = periodsFor(rule, index).find(candidate => candidate.key === date.period);
  return `${era.name} ${date.year} 年 · ${period.name} ${date.day} 日`;
}

export function canonicalDate({ calendar, era, year, period, day }) {
  return `${calendar}/${era}/${year}/${period}/${day}`;
}
