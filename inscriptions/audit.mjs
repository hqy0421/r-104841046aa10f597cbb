import { DateProblem, nativeToAxis, requireAxis } from "../chronology/dates.mjs";

const syntax = /^([a-z]+)\/([a-z]+)\/([0-9]+)\/([a-z]+)\/([0-9]+)$/;

export const auditTitles = Object.freeze({
  match: "吻合", mismatch: "日期不符", invalid: "原刻无有效日期",
  unverified: "刻日合法，未填见证", "invalid-witness": "见证轴日无效",
});

export function parseInscription(raw) {
  const match = syntax.exec(raw.trim());
  if (!match) {
    throw new DateProblem("syntax", "请按 历法/纪元/年/期/日 的格式输入原刻。");
  }
  const [, calendar, era, year, period, day] = match;
  return { calendar, era, year: Number(year), period, day: Number(day) };
}

export function auditInscription({ id = "", title = "手录刻字", raw, witness = "" }) {
  const audit = { id, title, raw, witness, date: null, axis: null, witnessAxis: null };
  try {
    audit.date = parseInscription(raw);
    audit.axis = nativeToAxis(audit.date);
  } catch (problem) {
    if (!(problem instanceof DateProblem)) throw problem;
    return { ...audit, status: "invalid", code: problem.code, detail: problem.message };
  }
  if (witness.trim() === "") {
    return { ...audit, status: "unverified", detail: `刻字对应轴日 ${audit.axis}。` };
  }
  try {
    const normalized = witness.trim();
    audit.witnessAxis = requireAxis(/^[+-]?[0-9]+$/.test(normalized) ? Number(normalized) : NaN);
  } catch (problem) {
    if (!(problem instanceof DateProblem)) throw problem;
    return { ...audit, status: "invalid-witness", code: problem.code, detail: problem.message };
  }
  return audit.axis === audit.witnessAxis
    ? { ...audit, status: "match", detail: `刻字与见证均对应轴日 ${audit.axis}。` }
    : { ...audit, status: "mismatch", detail: `刻字是轴日 ${audit.axis}，见证是轴日 ${audit.witnessAxis}。` };
}
