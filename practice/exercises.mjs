import { axisToNative, canonicalDate, describeDate, nativeToAxis, requireAxis, requireRule } from "../chronology/dates.mjs";
import { auditInscription, auditTitles } from "../inscriptions/audit.mjs";
import { calendars, periodsFor } from "../rules/catalog.mjs";

export const KINDS = [
  ["axis", "找同一个轴日"],
  ["year", "辨认大小期"],
  ["audit", "核对原刻与见证"],
];

const VERDICTS = Object.keys(auditTitles);

export class ExerciseError extends Error {
  constructor(message) {
    super(message);
    this.name = "ExerciseError";
  }
}

export function phrase(raw, label, limit, optional = false) {
  if (typeof raw !== "string") throw new ExerciseError(label + "应填写文字。");
  const text = raw.trim();
  if ((!optional && !text) || [...text].length > limit || /[\x00-\x08\x0b-\x1f\x7f]/.test(text)) {
    throw new ExerciseError(label + "长度或字符不合要求。");
  }
  return text;
}

export function integer(raw, caption) {
  const value = typeof raw === "string" && /^[+-]?\d+$/.test(raw.trim()) ? Number(raw) : raw;
  if (!Number.isSafeInteger(value)) throw new ExerciseError(caption + "须填写整数。");
  return value;
}

function makeCommon(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new ExerciseError("练习内容应为对象。");
  if (!KINDS.some(([key]) => key === data.type)) throw new ExerciseError("请选择一种可用的历法练习。");
  return {
    type: data.type,
    title: phrase(data.title, "题目名称", 65),
    instruction: phrase(data.instruction ?? "", "讲解提示", 400, true),
  };
}

export function normalizeExercise(data) {
  const common = makeCommon(data);
  if (data.type === "axis") {
    const from = requireRule(data.from).id;
    const to = requireRule(data.to).id;
    const axis = requireAxis(integer(data.axis, "出题轴日"));
    if (from === to) throw new ExerciseError("同日练习应选择两个不同的历法。");
    return {...common, from, to, axis};
  }
  if (data.type === "year") {
    return {
      ...common,
      calendar: requireRule(data.calendar).id,
      axis: requireAxis(integer(data.axis, "该年的定位轴日")),
    };
  }
  const raw = phrase(data.raw, "原刻", 200);
  const witness = phrase(data.witness ?? "", "见证", 18, true);
  return {...common, raw, witness};
}

export function exerciseView(exercise) {
  const task = normalizeExercise(exercise);
  if (task.type === "axis") {
    const source = axisToNative(task.axis, task.from);
    const result = axisToNative(task.axis, task.to);
    return {
      ...task, source: describeDate(source), sourceCode: canonicalDate(source),
      sourceName: requireRule(task.from).name, answerName: requireRule(task.to).name,
      target: result, expected: canonicalDate(result),
    };
  }
  if (task.type === "year") {
    const date = axisToNative(task.axis, task.calendar);
    const spans = periodsFor(requireRule(task.calendar), date.index);
    const unusual = spans.filter(period => period.intercalary);
    return {
      ...task, date, source: describeDate(date), sourceName: requireRule(task.calendar).name,
      spans, total: spans.reduce((counts, period) => counts + period.days, 0),
      extra: unusual.map(period => period.name), expected: spans.length,
    };
  }
  const result = auditInscription(task);
  return {...task, audit: result, expected: result.status, choices: VERDICTS.map(code => [code, auditTitles[code]])};
}

function report(task, input, extra) {
  return {type: task.type, passed: extra.passed, input, expected: task.expected, ...extra};
}

export function evaluate(exercise, answer) {
  const task = exerciseView(exercise);
  if (task.type === "axis") {
    if (!answer || typeof answer !== "object") throw new ExerciseError("请选择历日并填写期内日。");
    const candidate = {
      calendar: task.to, era: answer.era, year: integer(answer.year, "作答纪年"),
      period: answer.period, day: integer(answer.day, "作答期内日"),
    };
    const given = nativeToAxis(candidate);
    return report(task, candidate, {
      passed: given === task.axis,
      details: "给出的历日是轴日 " + given + "，练习目标是轴日 " + task.axis + "。",
      givenAxis: given,
    });
  }
  if (task.type === "year") {
    const periods = integer(answer, "作答期数");
    if (periods < 1 || periods > 20) throw new ExerciseError("实际期数应在 1 到 20 之间。");
    return report(task, periods, {
      passed: periods === task.expected,
      details: "该年有 " + task.expected + " 期、共 " + task.total + " 日。" +
        (task.extra.length ? "单独插入的期：" + task.extra.join("、") + "。" : "没有独立插入的期。"),
    });
  }
  if (!VERDICTS.includes(answer)) throw new ExerciseError("请选择一个原刻核对结果。");
  return report(task, answer, {
    passed: answer === task.audit.status,
    details: auditTitles[task.audit.status] + "。" + task.audit.detail,
    result: task.audit,
  });
}

export function yearsFor(task) {
  const rule = requireRule(task.to ?? task.calendar);
  return {rule, options: calendars.map(calendar => [calendar.id, calendar.name])};
}

