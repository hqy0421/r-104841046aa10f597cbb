import { canonicalDate } from "../chronology/dates.mjs";
import { auditTitles } from "../inscriptions/audit.mjs";
import { exerciseView } from "./exercises.mjs";
import { promptBody } from "./answers.mjs";
import { reviewLesson, reviewRun } from "../records/sessions.mjs";

function escape(text) {
  return String(text).replace(/[&<>"']/g, token => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[token]);
}

function markup(tag, content, style = "") {
  const attribute = style ? ' class="' + style + '"' : "";
  return "<" + tag + attribute + ">" + escape(content) + "</" + tag + ">";
}

function documentBody(title, type, header, main) {
  return [
    "<!doctype html><html lang='zh-Hans'><meta charset='utf-8'>",
    "<meta name='viewport' content='width=device-width,initial-scale=1'>",
    "<meta http-equiv='Content-Security-Policy' content=\"default-src 'none'; style-src 'unsafe-inline'\">",
    "<title>" + escape(title) + "</title>",
    "<style>",
    "body{color:#1d3131;font:16px/1.5 system-ui,sans-serif;margin:0 auto;max-width:52rem;padding:1rem}",
    "header{border-bottom:2px solid #4b7471;margin-bottom:1rem}",
    "h1,h2,h3,p{margin:0 0 .5rem} h1{font-size:1.8rem} h2{font-size:1.15rem}",
    "article{border:1px solid #abc3c3;padding:.66rem;margin:.55rem 0;overflow-wrap:anywhere}",
    ".writing{min-height:1.5rem;border-bottom:1px solid #798b8b;margin-top:.9rem}",
    ".note{white-space:pre-wrap}.label{color:#354e4e;font-weight:700}",
    "@media print{body{padding:0;max-width:none}article{break-inside:avoid}h1{font-size:17pt}}",
    "</style><main><header>",
    markup("p", type, "label"),
    markup("h1", title),
    ...header.map(item => markup("p", item, "note")),
    "</header>",
    ...main,
    "</main></html>",
  ].join("\n");
}

export function studentHandout(source) {
  const lesson = reviewLesson(source);
  return documentBody(lesson.title, "馆校练习单",
    ["课程修订 " + lesson.revision, lesson.overview, "署名：________________"],
    lesson.exercises.map((entry, index) => {
      const task = exerciseView(entry);
      return [
        "<article>", markup("h2", (index + 1) + ". " + entry.title),
        ...promptBody(task).map(item => markup("p", item, "note")),
        markup("p", "作答：", "writing"),
        "</article>",
      ].join("\n");
    }),
  );
}

function originalAnswer(row) {
  if (row.type === "axis") return canonicalDate(row.input);
  if (row.type === "year") return row.input + " 期";
  return auditTitles[row.input];
}

export function runReport(raw) {
  const review = reviewRun(raw);
  const expected = "答对 " + review.passCount + " / " + review.answers.length + " 题";
  return documentBody(review.lesson.title, "馆校作答复核",
    [review.student, "课程修订 " + review.lesson.revision, expected],
    review.answers.map((part, i) => {
      const original = review.lesson.exercises[i];
      return [
        "<article>", markup("h2", (i + 1) + ". " + original.title),
        markup("p", (part.passed ? "正确" : "需复核") + " · 作答 " + originalAnswer(part), "label"),
        markup("p", part.details, "note"),
        "</article>",
      ].join("\n");
    }),
  );
}

export function transferDocument(lessons) {
  return JSON.stringify({schema:"eradial-class/1", version:0, lessons, runs:[]}, null, 2) + "\n";
}

