import { canonicalDate } from "../../chronology/dates.mjs";
import { answerPeriods, promptBody } from "../../practice/answers.mjs";
import { exerciseView, yearsFor } from "../../practice/exercises.mjs";
import { appendAnswer, reviewRun, startRun } from "../../records/sessions.mjs";
import { element, id, labeled, options, processForm } from "./common.mjs";
import { drawProgress } from "./progress.mjs";

function num(name, min, max) {
  const field = element("input");
  Object.assign(field, {name, type:"number", min, max, required:true});
  return field;
}

function select(name) {
  const field = element("select");
  Object.assign(field, {name, required:true});
  return field;
}

function axisFields(task, node) {
  const {rule} = yearsFor(task);
  const era = select("era");
  const year = num("year", 1, 6000);
  const period = select("period");
  const day = num("day", 1, 99);
  options(era, rule.eras.map(item => [item.id, item.name]));
  year.value = 1;
  day.value = 1;
  function validDay() {
    const selected = period.selectedOptions[0];
    day.max = selected?.dataset.limit ?? 99;
  }
  function availablePeriods() {
    try {
      const list = answerPeriods(task.to, era.value, year.value);
      options(period, list.map(item => [item.id, item.label]), period.value);
      list.forEach((row, index) => {period.options[index].dataset.limit = row.limit;});
    } catch {
      period.replaceChildren();
    }
    validDay();
  }
  era.addEventListener("change", availablePeriods);
  year.addEventListener("input", availablePeriods);
  period.addEventListener("change", validDay);
  node.className = "fields";
  node.replaceChildren(
    labeled("era", "纪元", era), labeled("year", "纪年", year),
    labeled("period", "期或闰期", period), labeled("day", "期内日", day),
  );
  availablePeriods();
  return () => ({era: era.value, year: year.value, period: period.value, day: day.value});
}

function answerBox(task) {
  const field = id("answer-fields");
  if (task.type === "axis") return axisFields(task, field);
  field.className = "";
  if (task.type === "year") {
    const amount = num("answer", 1, 20);
    field.replaceChildren(labeled("answer", "实际期数", amount));
    return () => amount.value;
  }
  const choice = select("answer");
  options(choice, [["", "请选择"], ...task.choices]);
  field.replaceChildren(labeled("answer", "核对结果", choice));
  return () => choice.value;
}

function showOutcome(result) {
  id("feedback-heading").textContent = result.passed ? "正确" : "请再对照";
  const text = result.type === "axis" ? result.details + " 目标历日是 " + result.expected + "。" : result.details;
  id("feedback-text").textContent = text;
  id("feedback-card").dataset.outcome = result.passed ? "pass" : "review";
  id("feedback-card").hidden = false;
  id("answer-form").hidden = true;
  id("continue").focus();
}

export function answerLabel(result) {
  if (result.type === "axis") return canonicalDate(result.input);
  if (result.type === "year") return String(result.input) + " 期";
  const labels = {
    match: "吻合", mismatch: "日期不符", invalid: "原刻无有效日期",
    unverified: "刻日合法，未填见证", "invalid-witness": "见证轴日无效",
  };
  return labels[result.input] ?? result.input;
}

export function connectLearner(callbacks, attemptStore) {
  let rows = [];
  let run;
  let readAnswer;
  const start = id("start-form");
  const clear = id("forget-attempt");
  const resume = id("resume-attempt");
  function setResume(active) {
    resume.hidden = !active;
    clear.hidden = !active;
  }
  function refreshDraft() {
    try {
      const data = attemptStore.read();
      setResume(Boolean(data));
      id("attempt-recovery").textContent = data ?
        "可继续 " + data.run.student + " 的未保存作答 · " + data.run.lesson.title +
        " · 已答 " + data.run.answers.length + " 题。" : "";
    } catch (error) {
      id("attempt-recovery").textContent = error.message;
      resume.hidden = true;
      clear.hidden = false;
    }
  }

  function refresh(lessons) {
    rows = lessons.filter(row => row.exercises.length);
    const picker = start.elements.lesson;
    options(picker, [["", "选择课程"], ...rows.map(row => [row.id, row.title + " · r" + row.revision])], picker.value);
    start.querySelector("button").disabled = !rows.length;
  }

  function showStep() {
    drawProgress(run);
    id("feedback-card").hidden = true;
    id("attempt").hidden = run.answers.length === run.lesson.exercises.length;
    if (id("attempt").hidden) {
      const result = reviewRun(run);
      id("score").textContent = "答对 " + result.passCount + " / " + result.answers.length + " 题。";
      id("completed").hidden = false;
      id("record-run").disabled = false;
      return;
    }
    const selected = exerciseView(run.lesson.exercises[run.answers.length]);
    id("step").textContent = run.lesson.title + " · 第 " + (run.answers.length + 1) + " / " + run.lesson.exercises.length + " 题";
    id("practice-title").textContent = selected.title;
    id("practice-question").replaceChildren(...promptBody(selected).map(line => element("p", line)));
    id("answer-form").hidden = false;
    readAnswer = answerBox(selected);
  }

  processForm(start, fields => {
    const lesson = rows.find(item => item.id === fields.lesson.value);
    if (!lesson) throw new Error("请选择有内容的课程。");
    if ((run || !clear.hidden) && !window.confirm("开始新作答？当前未保存的作答将结束。")) return;
    const fresh = startRun(lesson, fields.student.value);
    attemptStore.save(fresh, false);
    run = fresh;
    setResume(false);
    id("attempt-recovery").textContent = "";
    id("completed").hidden = true;
    showStep();
    callbacks.status("");
  }, callbacks.status);

  processForm(id("answer-form"), () => {
    const task = run.lesson.exercises[run.answers.length];
    const advanced = appendAnswer(run, task.id, readAnswer());
    attemptStore.save(advanced, true);
    run = advanced;
    showOutcome(reviewRun(run).answers.at(-1));
    drawProgress(run);
    callbacks.status("");
  }, callbacks.status);
  id("continue").addEventListener("click", () => {
    try {
      attemptStore.save(run, false);
    } catch (error) {
      return callbacks.status(error.message);
    }
    showStep();
    id("answer-fields").querySelector("input,select")?.focus();
  });
  id("record-run").addEventListener("click", async event => {
    const action = event.currentTarget;
    if (!run) return;
    action.disabled = true;
    if (!await callbacks.save(run)) {
      action.disabled = false;
      return;
    }
    run = null;
    attemptStore.forget();
    refreshDraft();
  });
  clear.addEventListener("click", () => {
    attemptStore.forget();
    refreshDraft();
    callbacks.status("已清除这份未保存的作答。");
  });
  resume.addEventListener("click", () => {
    try {
      const draft = attemptStore.read();
      if (!draft) return refreshDraft();
      run = draft.run;
      setResume(false);
      id("attempt-recovery").textContent = "";
      if (draft.feedback) {
        const position = run.answers.length - 1;
        const selected = exerciseView(run.lesson.exercises[position]);
        id("completed").hidden = true;
        id("attempt").hidden = false;
        id("practice-title").textContent = selected.title;
        id("practice-question").replaceChildren(...promptBody(selected).map(line => element("p", line)));
        id("step").textContent = run.lesson.title + " · 第 " + (position + 1) + " / " + run.lesson.exercises.length + " 题";
        showOutcome(reviewRun(run).answers.at(-1));
        drawProgress(run);
      } else {
        id("completed").hidden = true;
        showStep();
      }
    } catch (error) {
      callbacks.status(error.message);
    }
  });
  refreshDraft();
  return {refresh};
}

