// 独立展签的离线复算。
// 本模块不导入 rules/catalog：复算只能使用展签自身内嵌的历法依据，
// 绝不能回退到眼前正在查看的盘。依据缺失或被改动时，明确指出哪一步不能复算。

function fail(step, reason) {
  return { ok: false, step, reason };
}

function validInteger(value) {
  return typeof value === "number" && Number.isSafeInteger(value);
}

// 与 rules/catalog.mjs 的 modulo 同一定义：非负余数，负轴日同样适用。
function modulo(value, divisor) {
  return ((value % divisor) + divisor) % divisor;
}

function checkRule(rule) {
  if (!rule || typeof rule !== "object") return fail("规则快照", "展签未内嵌历法规则，无法复算。");
  const { id, name, epoch, eras, leap, months, cycleDays, cycleEnds } = rule;
  if (typeof id !== "string" || typeof name !== "string") return fail("规则快照", "缺少历法代码或名称。");
  if (!validInteger(epoch)) return fail("纪元交界", "缺少纪元交界轴日。");
  if (!Array.isArray(eras) || eras.length !== 2 || !eras.every(e => e && typeof e.id === "string" && typeof e.name === "string")) {
    return fail("纪元表", "缺少两个纪元的代码与名称。");
  }
  if (!leap || !validInteger(leap.cycle) || leap.cycle < 1 || !Array.isArray(leap.residues)) {
    return fail("闰型周期", "缺少闰型周期长度或闰年相位。");
  }
  if (!Array.isArray(months) || months.length === 0 || !months.every(m => m && typeof m.key === "string" && validInteger(m.days))) {
    return fail("月份表", "缺少平年各期的名称与长度。");
  }
  if (!validInteger(cycleDays) || cycleDays < 1) return fail("周期总日数", "缺少一个完整闰型周期的总日数。");
  if (!Array.isArray(cycleEnds) || cycleEnds.length !== leap.cycle + 1 || cycleEnds[0] !== 0
    || !cycleEnds.every(validInteger)) {
    return fail("周期累计表", "缺少各相位年初在周期内的累计偏移。");
  }
  return null;
}

// 用展签内嵌的闰型，重建指定年索引（负数＝纪元前）的实际期表。
function periodsFromSnapshot(rule, yearIndex) {
  const phase = modulo(yearIndex, rule.leap.cycle);
  if (!rule.leap.residues.includes(phase)) {
    return { phase, periods: rule.months, leapApplied: false };
  }
  const leap = rule.leap;
  if (leap.extend) {
    const extra = validInteger(leap.extraDays) ? leap.extraDays : null;
    if (extra === null) return { error: fail("延长月份", "缺少延长月份的追加日数。") };
    return {
      phase, leapApplied: true,
      periods: rule.months.map(month => month.key === leap.extend
        ? { ...month, days: month.days + extra } : month),
    };
  }
  if (!leap.period || typeof leap.period.key !== "string" || !validInteger(leap.period.days)
    || typeof leap.after !== "string") {
    return { error: fail("插入闰期", "缺少闰期的位置、名称或长度。") };
  }
  const insertion = rule.months.findIndex(month => month.key === leap.after);
  if (insertion < 0) return { error: fail("插入闰期", "闰期所紧随的期名不在内嵌月份表中。") };
  return {
    phase, leapApplied: true,
    periods: [...rule.months.slice(0, insertion + 1), leap.period, ...rule.months.slice(insertion + 1)],
  };
}

// 年首轴日：yearStart = epoch + floor(index/cycle)*cycleDays + cycleEnds[phase]
// 负年索引由向零取整与非负余数共同定位，负轴日核对走的是同一条公式。
function yearStartFromSnapshot(rule, yearIndex) {
  const cycle = Math.floor(yearIndex / rule.leap.cycle);
  const phase = modulo(yearIndex, rule.leap.cycle);
  return rule.epoch + cycle * rule.cycleDays + rule.cycleEnds[phase];
}

export function recomputeCard(card) {
  if (!card || typeof card !== "object") return fail("展签", "没有可复算的展签。");
  const ruleError = checkRule(card.rule);
  if (ruleError) return ruleError;
  const rule = card.rule;

  if (card.direction === "reverse") {
    // 反查：公共轴日 → 历日
    if (!validInteger(card.input?.axis)) return fail("原输入", "缺少原轴日输入。");
    const axis = card.input.axis;
    const relative = axis - rule.epoch;
    const block = Math.floor(relative / rule.cycleDays);
    const offset = modulo(relative, rule.cycleDays);
    const phaseIndex = rule.cycleEnds.findIndex(end => end > offset) - 1;
    if (phaseIndex < 0 || phaseIndex >= rule.leap.cycle) {
      return fail("周期定位", `周期内偏移 ${offset} 无法落在任一相位区间内。`);
    }
    const yearIndex = block * rule.leap.cycle + phaseIndex;
    const built = periodsFromSnapshot(rule, yearIndex);
    if (built.error) return built.error;
    const yearStart = yearStartFromSnapshot(rule, yearIndex);
    const yearDay = offset - rule.cycleEnds[phaseIndex];
    let remaining = yearDay;
    let found = null;
    for (const period of built.periods) {
      if (remaining < period.days) {
        found = { period: period.key, day: remaining + 1 };
        break;
      }
      remaining -= period.days;
    }
    if (!found) return fail("期内定位", "年内偏移超出内嵌期表的总长度。");
    const era = rule.eras[yearIndex < 0 ? 0 : 1];
    const year = yearIndex < 0 ? -yearIndex : yearIndex + 1;
    const result = {
      axis, relative, block, offset, phase: phaseIndex, yearIndex, yearStart,
      yearDay, era: era.id, year, period: found.period, day: found.day,
      leapApplied: built.leapApplied,
    };
    const expected = card.result;
    if (!expected) return fail("原结果", "展签未记录原结果，无法比对。");
    const checks = [
      ["轴日", expected.axis, result.axis],
      ["年首轴日", expected.yearStart, result.yearStart],
      ["年内第几日（0 起）", expected.yearDay, result.yearDay],
      ["纪元", expected.era, result.era],
      ["纪年", expected.year, result.year],
      ["期名", expected.period, result.period],
      ["期内日", expected.day, result.day],
    ];
    for (const [step, recorded, actual] of checks) {
      if (recorded === undefined || recorded === null) return fail(step, "展签缺少该步的原始记录。");
      if (recorded !== actual) return fail(step, `复算得 ${actual}，展签记录为 ${recorded}。`);
    }
    return { ok: true, direction: "reverse", steps: result };
  }

  if (card.direction === "forward") {
    // 正查：历日 → 公共轴日
    const input = card.input;
    if (!input || typeof input.era !== "string" || !validInteger(input.year)
      || typeof input.period !== "string" || !validInteger(input.day)) {
      return fail("原输入", "缺少完整的纪元、纪年、期名或期内日输入。");
    }
    const side = rule.eras.findIndex(candidate => candidate.id === input.era);
    if (side < 0) return fail("纪元", `输入纪元 ${input.era} 不属于内嵌历法。`);
    if (input.year < 1) return fail("纪年", "纪年必须从 1 开始（没有纪年 0）。");
    const yearIndex = side === 0 ? -input.year : input.year - 1;
    const built = periodsFromSnapshot(rule, yearIndex);
    if (built.error) return built.error;
    const position = built.periods.findIndex(entry => entry.key === input.period);
    if (position < 0) {
      const knownLeap = rule.leap.period?.key === input.period;
      return fail(knownLeap ? "闰期" : "期名",
        knownLeap ? `该年（相位 ${built.phase}）没有这个闰期，不能复算。` : "内嵌期表中没有这个期名。");
    }
    const period = built.periods[position];
    if (input.day < 1 || input.day > period.days) {
      return fail("期内日", `${period.key} 在该年只有 ${period.days} 日，输入 ${input.day} 日不存在。`);
    }
    const prior = built.periods.slice(0, position).reduce((sum, entry) => sum + entry.days, 0);
    const yearStart = yearStartFromSnapshot(rule, yearIndex);
    const axis = yearStart + prior + input.day - 1;
    const result = {
      era: input.era, year: input.year, yearIndex, phase: built.phase,
      leapApplied: built.leapApplied, yearStart, priorDays: prior,
      period: input.period, periodDays: period.days, axis,
    };
    const expected = card.result;
    if (!expected) return fail("原结果", "展签未记录原结果，无法比对。");
    const checks = [
      ["年索引", expected.yearIndex, result.yearIndex],
      ["闰年相位", expected.phase, result.phase],
      ["年首轴日", expected.yearStart, result.yearStart],
      ["期前累计日", expected.priorDays, result.priorDays],
      ["轴日", expected.axis, result.axis],
    ];
    for (const [step, recorded, actual] of checks) {
      if (recorded === undefined || recorded === null) return fail(step, "展签缺少该步的原始记录。");
      if (recorded !== actual) return fail(step, `复算得 ${actual}，展签记录为 ${recorded}。`);
    }
    return { ok: true, direction: "forward", steps: result };
  }

  return fail("查询方向", "展签未记录这是正查还是反查，无法选择复算路径。");
}
