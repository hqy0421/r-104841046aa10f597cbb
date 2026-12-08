import { canonicalDate, describeDate } from "../chronology/dates.mjs";
import { auditTitles } from "../inscriptions/audit.mjs";
import { ruleFor } from "../rules/catalog.mjs";

export function buildCard(reading) {
  return {
    title: "同一轴日的三种读法",
    axis: reading.axis,
    lines: reading.comparisons.map(date => ({
      name: ruleFor(date.calendar).name, label: describeDate(date), canonical: canonicalDate(date),
    })),
    audit: reading.audit ? {
      ...reading.audit, verdict: auditTitles[reading.audit.status],
    } : null,
  };
}

export function cardText(card) {
  const lines = [
    card.title, "纪轮 · 虚构历法展项", "", `读盘轴日 ${card.axis}`,
    ...card.lines.map(row => `${row.name}　${row.label} [${row.canonical}]`),
  ];
  if (card.audit) {
    const { title, id, raw, witness, verdict, detail } = card.audit;
    lines.push("", `原刻核对 · ${title}${id ? ` [${id}]` : ""}`, "原刻起", raw, "原刻止",
      `独立见证轴日：${witness.trim() === "" ? "未填" : witness}`, `${verdict}。 ${detail}`);
  }
  return lines.join("\n") + "\n";
}
