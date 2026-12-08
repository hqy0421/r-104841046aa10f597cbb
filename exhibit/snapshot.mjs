// 一次正查或反查生成一份独立展签：内嵌原输入、结果与复算所需的全部历法依据。
// 展签是纯数据（可 JSON 序列化），生成后不再受当前读盘游标或规则目录影响。
import {
  axisToNative, describeDate, nativeToAxis, requireRule, yearIndexFor, yearStart,
} from "../chronology/dates.mjs";
import { modulo, periodsFor } from "../rules/catalog.mjs";

// 一份可离线复算的规则快照：平年期表、闰型定义、纪元交界，
// 以及一个完整闰型周期内每个相位的年初累计偏移与总日数。
function ruleBundle(rule) {
  const ends = [0];
  for (let phase = 0; phase < rule.leap.cycle; phase++) {
    const length = periodsFor(rule, phase).reduce((sum, period) => sum + period.days, 0);
    ends.push(ends.at(-1) + length);
  }
  const leap = { cycle: rule.leap.cycle, residues: [...rule.leap.residues] };
  if (rule.leap.extend) {
    leap.extend = rule.leap.extend;
    leap.extraDays = rule.leap.extraDays;
  } else {
    leap.after = rule.leap.after;
    leap.period = { ...rule.leap.period };
  }
  return {
    id: rule.id,
    name: rule.name,
    epoch: rule.epoch,
    eras: rule.eras.map(era => ({ ...era })),
    months: rule.months.map(month => ({ ...month })),
    leap,
    cycleDays: ends.at(-1),
    cycleEnds: ends,
    note: rule.note,
  };
}

// 该年索引（负数＝纪元前）实际使用的期表与年首依据，负轴日核对走同一组量。
function yearEvidence(rule, bundle, index) {
  const phase = modulo(index, rule.leap.cycle);
  const periods = periodsFor(rule, index);
  const start = yearStart(rule, index);
  return {
    index,
    phase,
    isLeap: rule.leap.residues.includes(phase),
    periods: periods.map(period => ({
      key: period.key,
      name: period.name,
      days: period.days,
      intercalary: Boolean(period.intercalary),
    })),
    yearStart: {
      epoch: rule.epoch,
      cycle: Math.floor(index / rule.leap.cycle),
      phase,
      cycleLength: bundle.cycleDays,
      offset: start - rule.epoch - Math.floor(index / rule.leap.cycle) * bundle.cycleDays,
      value: start,
    },
  };
}

// 反查：公共轴日 → 该历历日。
export function snapshotReverse(axis, calendar) {
  const rule = requireRule(calendar);
  const bundle = ruleBundle(rule);
  const date = axisToNative(axis, calendar);
  const relative = axis - rule.epoch;
  const year = yearEvidence(rule, bundle, date.index);
  const position = year.periods.findIndex(period => period.key === date.period);
  const prior = year.periods.slice(0, position).reduce((sum, period) => sum + period.days, 0);
  return {
    kind: "exhibit-card",
    direction: "reverse",
    generatedFrom: { calendar: rule.id, axis },
    input: { axis },
    rule: bundle,
    work: {
      relative,
      block: Math.floor(relative / bundle.cycleDays),
      offset: modulo(relative, bundle.cycleDays),
      year,
      priorDays: prior,
    },
    result: {
      axis,
      era: date.era,
      year: date.year,
      period: date.period,
      day: date.day,
      yearIndex: date.index,
      phase: year.phase,
      yearStart: year.yearStart.value,
      yearDay: date.yearDay,
      label: describeDate(date),
      canonical: `${calendar}/${date.era}/${date.year}/${date.period}/${date.day}`,
    },
    audit: null,
  };
}

// 正查：该历历日 → 公共轴日。
export function snapshotForward({ calendar, era, year, period, day }) {
  const rule = requireRule(calendar);
  const bundle = ruleBundle(rule);
  const index = yearIndexFor(rule, era, year);
  const yearInfo = yearEvidence(rule, bundle, index);
  const axis = nativeToAxis({ calendar, era, year, period, day });
  const periods = periodsFor(rule, index);
  const position = periods.findIndex(entry => entry.key === period);
  const entry = periods[position];
  const prior = periods.slice(0, position).reduce((sum, item) => sum + item.days, 0);
  const date = axisToNative(axis, calendar);
  return {
    kind: "exhibit-card",
    direction: "forward",
    generatedFrom: { calendar: rule.id, era, year, period, day },
    input: { calendar: rule.id, era, year, period, day },
    rule: bundle,
    work: {
      year: yearInfo,
      priorDays: prior,
      periodDays: entry.days,
    },
    result: {
      axis,
      era: date.era,
      year: date.year,
      period: date.period,
      day: date.day,
      yearIndex: index,
      phase: yearInfo.phase,
      yearStart: yearInfo.yearStart.value,
      priorDays: prior,
      label: describeDate(date),
      canonical: `${calendar}/${date.era}/${date.year}/${date.period}/${date.day}`,
    },
    audit: null,
  };
}
