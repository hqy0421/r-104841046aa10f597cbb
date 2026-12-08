// 独立展签的文本渲染。展签数据由 exhibit/snapshot.mjs 冻结生成，
// 本模块只负责把原输入、历法依据与复算步骤写成可下载的 UTF-8 文本。

const directionTitle = {
  forward: "正查（历日 → 公共轴日）",
  reverse: "反查（公共轴日 → 历日）",
};

function periodLine(period) {
  const tag = period.intercalary ? "（闰期）" : "";
  return `    · ${period.name} ${period.key} ${period.days} 日${tag}`;
}

function leapText(rule) {
  const leap = rule.leap;
  const residues = leap.residues.join("、");
  if (leap.extend) {
    const month = rule.months.find(item => item.key === leap.extend);
    return `每 ${leap.cycle} 年一轮；年索引除以 ${leap.cycle} 的非负余数为 ${residues} 时，${month?.name ?? leap.extend}由 ${month?.days ?? "?"} 日延长 ${leap.extraDays} 日。`;
  }
  const anchor = rule.months.find(item => item.key === leap.after);
  return `每 ${leap.cycle} 年一轮；年索引除以 ${leap.cycle} 的非负余数为 ${residues} 时，在${anchor?.name ?? leap.after}之后插入${leap.period.name}（${leap.period.key}）${leap.period.days} 日。`;
}

function formatSigned(value) {
  return value < 0 ? `(${value})` : String(value);
}

function evidenceLines(card) {
  const { rule, work } = card;
  const lines = [
    "历法依据（随本签冻结，不随读盘切换改变）",
    `  历法：${rule.name}（代码 ${rule.id}）`,
    `  纪元交界轴日：${rule.epoch}；纪年无 0，纪元前年索引为负数（如前 1 年＝−1）。`,
    `  纪元：${rule.eras.map(era => `${era.name} ${era.id}`).join("、")}`,
    `  闰型：${leapText(rule)}`,
    `  规则说明：${rule.note}`,
    `  一个完整闰型周期共 ${rule.cycleDays} 日；各相位年初的周期内累计偏移：${rule.cycleEnds.join("、")}`,
    `  本次落在年索引 ${work.year.index}（相位 ${work.year.phase}，${work.year.isLeap ? "闰年相位" : "平年相位"}），该年期表：`,
    ...work.year.periods.map(periodLine),
    "  年首轴日复算式：年首 ＝ 纪元交界 + 周期序号 × 周期总日数 + 相位累计偏移",
    `    ＝ ${formatSigned(work.year.yearStart.epoch)} ＋ ${work.year.yearStart.cycle} × ${work.year.yearStart.cycleLength} ＋ ${work.year.yearStart.offset} ＝ ${work.year.yearStart.value}`,
  ];
  return lines;
}

function forwardLines(card) {
  const { input, work, result } = card;
  return [
    "原输入",
    `  历法 ${input.calendar}；${labelOf(card, input.era)} ${input.year} 年；期 ${input.period}；期内日 ${input.day}`,
    ...evidenceLines(card),
    "换算步骤（可用上列依据逐步复算）",
    `  1. 年索引：纪元前取 −年、纪元后取 年−1 → ${result.yearIndex}`,
    `  2. 该年实际期表见上（相位 ${result.phase}，${work.year.isLeap ? "含闰型变化" : "平年"}）。`,
    `  3. 期前各期累计日数：${work.priorDays} 日；本期该年长 ${work.periodDays} 日（输入第 ${input.day} 日合法）。`,
    `  4. 轴日 ＝ 年首 ${result.yearStart} ＋ 期前 ${work.priorDays} ＋ 期内序 ${input.day} − 1 ＝ ${result.axis}`,
    "结果",
    `  公共轴日：${result.axis}`,
    `  历日读法：${result.label}`,
    `  手录代码：${result.canonical}`,
  ];
}

function reverseLines(card) {
  const { input, work, result } = card;
  const negative = input.axis < 0 || work.relative < 0 || result.yearIndex < 0;
  return [
    "原输入",
    `  公共轴日：${input.axis}`,
    ...evidenceLines(card),
    "换算步骤（可用上列依据逐步复算）",
    `  1. 相对纪元的偏移：${input.axis} − ${formatSigned(card.rule.epoch)} ＝ ${work.relative}`,
    `  2. 周期序号（向负无穷取整）：${work.block}；周期内偏移（非负余数）：${work.offset}`,
    ...(negative ? [
      "  负轴核对：本结果经过负轴。整数除法向负无穷取整、余数恒为非负，",
      `    故 ${work.relative} ＝ ${work.block} × ${card.rule.cycleDays} ＋ ${work.offset}，年索引 ${result.yearIndex} 为负表示纪元前 ${result.year} 年。`,
    ] : []),
    `  3. 由累计偏移 ${card.rule.cycleEnds.join("、")} 定位相位 ${result.phase}，年索引 ＝ ${work.block} × ${card.rule.leap.cycle} ＋ ${result.phase} ＝ ${result.yearIndex}`,
    `  4. 年首轴日：${result.yearStart}；年内第 ${result.yearDay} 日（0 起），期前累计 ${work.priorDays} 日。`,
    `  5. 落在 ${result.period} 第 ${result.day} 日。`,
    "结果",
    `  历日读法：${result.label}`,
    `  手录代码：${result.canonical}`,
    `  公共轴日：${result.axis}`,
  ];
}

function labelOf(card, eraId) {
  return card.rule.eras.find(era => era.id === eraId)?.name ?? eraId;
}

function auditLines(card) {
  if (!card.audit) return [];
  const { title, id, raw, witness, verdict, detail } = card.audit;
  return [
    "",
    `原刻核对 · ${title}${id ? ` [${id}]` : ""}`,
    "原刻起", raw, "原刻止",
    `独立见证轴日：${witness.trim() === "" ? "未填" : witness}`,
    `${verdict}。 ${detail}`,
    "注：原刻与见证是独立于本次读盘的核对对象，其依据不在本签换算依据内。",
  ];
}

export function cardText(card) {
  const lines = [
    "纪轮 · 独立展签（一次查询一份，随查冻结）",
    `查询类型：${directionTitle[card.direction] ?? card.direction}`,
    `所用历法：${card.rule.name}（代码 ${card.rule.id}）`,
    "",
    ...(card.direction === "forward" ? forwardLines(card) : reverseLines(card)),
    ...auditLines(card),
  ];
  return lines.join("\n") + "\n";
}
