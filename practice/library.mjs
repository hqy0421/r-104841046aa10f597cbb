import { canonicalDate, describeDate, requireRule } from "../chronology/dates.mjs";
import { specimens } from "../data/specimens.mjs";
import { auditInscription, auditTitles } from "../inscriptions/audit.mjs";

function evidenceDates(check) {
  return {
    source: check.date?.calendar ?? "",
    calendar: check.date && requireRule(check.date.calendar).name,
    label: check.axis === null ? null : describeDate(check.date),
    code: check.axis === null ? null : canonicalDate(check.date),
    displacement: check.axis !== null && check.witnessAxis !== null ? check.axis - check.witnessAxis : null,
  };
}

function compareRaw(a,b) {
  if (a.check.axis === null) return b.check.axis === null ? a.source.id.localeCompare(b.source.id) : 1;
  if (b.check.axis === null) return -1;
  return a.check.axis - b.check.axis || a.source.id.localeCompare(b.source.id);
}

function picked(row, options) {
  if (options.status && row.check.status !== options.status) return false;
  if (options.calendar && row.period.source !== options.calendar) return false;
  const text = options.text?.trim().toLowerCase();
  if (!text) return true;
  return [row.source.id, row.source.title, row.source.raw, row.source.witness]
    .some(term => term.toLowerCase().includes(text));
}

export function catalogAudit(options = {}, collection = specimens) {
  const rows = collection.map(source => {
    const check = auditInscription(source);
    return {
      source,
      check,
      verdict: auditTitles[check.status],
      period: evidenceDates(check),
    };
  });
  const totals = Object.fromEntries(Object.keys(auditTitles).map(code => [code, 0]));
  const selected = rows.filter(row => picked(row, options));
  selected.forEach(row => totals[row.check.status]++);
  if (options.order === "day") selected.sort(compareRaw);
  return {all: rows.length, selected, totals};
}

export function toExercise(record) {
  return {
    type: "audit",
    title: "核对「" + record.source.title + "」",
    instruction: "",
    raw: record.source.raw,
    witness: record.source.witness,
  };
}

export function collectionMemo(source, check, dates) {
  const lines = [
    "纪轮 · 馆藏校对摘记", source.id + " · " + source.title, "",
    "原刻", source.raw, "", "独立见证", source.witness || "未附见证",
    "", "核对结果：" + auditTitles[check.status], check.detail,
  ];
  if (dates.label !== null) {
    lines.push("原刻历日：" + dates.calendar + " / " + dates.label);
    lines.push("历日代码：" + dates.code);
  }
  if (dates.displacement !== null) {
    lines.push("刻日减见证：" + dates.displacement + " 日");
  }
  return lines.join("\n") + "\n";
}

