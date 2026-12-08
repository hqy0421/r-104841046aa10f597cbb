import { auditTitles } from "../inscriptions/audit.mjs";
import { reviewLesson } from "../records/sessions.mjs";
import { promptBody } from "./answers.mjs";
import { exerciseView, KINDS } from "./exercises.mjs";
import { describeYear } from "./views.mjs";

function auditReveal(view) {
  const evidence = view.audit;
  const messages = [auditTitles[evidence.status] + "。" + evidence.detail];
  if (evidence.axis !== null) messages.push("原刻轴日 " + evidence.axis);
  if (evidence.witnessAxis !== null) messages.push("独立见证轴日 " + evidence.witnessAxis);
  return {messages, links:evidence.axis !== null ? [
    {label:"看原刻的历日", calendar:evidence.date.calendar, axis:evidence.axis},
    ...(evidence.witnessAxis === null ? [] : [{label:"看见证的历日", calendar:evidence.date.calendar, axis:evidence.witnessAxis}]),
  ] : []};
}

function axisReveal(view) {
  return {
    messages: ["公共轴日 " + view.axis, "目标历日 " + view.expected],
    links: [
      {label:"看起始历法", calendar:view.from, axis:view.axis},
      {label:"看目标历法", calendar:view.to, axis:view.axis},
    ],
  };
}

function yearReveal(view) {
  const year = describeYear(view.calendar, view.axis);
  return {
    messages: ["全年 " + view.total + " 日，分 " + view.expected + " 期。"],
    spans: year.monthNotes.map(row => ({
      name: row.period.name,
      days: row.period.days,
      extra: row.difference || 0,
      intercalary: row.period.intercalary,
    })),
    links: [{label:"看真实的读盘", calendar:view.calendar, axis:view.axis}],
  };
}

function reveal(view) {
  switch (view.type) {
    case "audit": return auditReveal(view);
    case "axis": return axisReveal(view);
    case "year": return yearReveal(view);
  }
}

export function presentation(lesson) {
  const current = reviewLesson(lesson);
  if (!current.exercises.length) throw new Error("课程尚无可投屏的练习。");
  const slides = current.exercises.map(row => {
    const view = exerciseView(row);
    const kind = KINDS.find(([code]) => code === row.type)[1];
    return {id:row.id, title:row.title, kind, question:promptBody(view), answer:reveal(view)};
  });
  return {title:current.title, revision:current.revision, slides};
}

export function stepSlide(talk, active, delta) {
  if (!Number.isSafeInteger(active) || !Number.isSafeInteger(delta)) throw new Error("投屏页码无效。");
  return Math.min(Math.max(0, active + delta), talk.slides.length - 1);
}

