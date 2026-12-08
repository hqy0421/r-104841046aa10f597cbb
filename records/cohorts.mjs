import { ExerciseError } from "../practice/exercises.mjs";
import { reviewRun } from "./sessions.mjs";

function rowKey(lesson) {
  return lesson.id + ":" + lesson.revision;
}

export function cohorts(runs) {
  const groups = new Map();
  for (const raw of runs) {
    const checked = reviewRun(raw);
    if (!checked.completed) continue;
    const key = rowKey(checked.lesson);
    if (!groups.has(key)) groups.set(key, {
      key, label: checked.lesson.title, revision: checked.lesson.revision, attempts: 0,
    });
    groups.get(key).attempts++;
  }
  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label) || b.revision - a.revision);
}

function checkedAttempts(runs, key, query) {
  const chosen = [];
  const input = query.trim().toLocaleLowerCase();
  for (const raw of runs) {
    if (rowKey(raw.lesson) !== key || (input && !raw.student.toLocaleLowerCase().includes(input))) continue;
    const checked = reviewRun(raw);
    if (checked.completed) chosen.push(checked);
  }
  return chosen.sort((a,b) => b.started.localeCompare(a.started) || a.id.localeCompare(b.id));
}

function displayInput(answer) {
  if (answer.type === "axis") return answer.input.era + " " + answer.input.year + " / " + answer.input.period + " / " + answer.input.day;
  if (answer.type === "year") return answer.input + " 期";
  return answer.input;
}

function mistakesFor(outcomes) {
  const counts = new Map();
  for (const {answer} of outcomes) {
    if (answer.passed) continue;
    const extract = displayInput(answer);
    counts.set(extract, (counts.get(extract) ?? 0) + 1);
  }
  return [...counts].map(([label, count]) => ({label, count}))
    .sort((a,b) => b.count - a.count || a.label.localeCompare(b.label));
}

function taskSummary(task, index, accepted) {
  const outcomes = accepted.map(attempt => ({
    id: attempt.id, student: attempt.student, answer: attempt.answers[index],
  }));
  if (outcomes.some(row => row.answer.id !== task.id)) {
    throw new ExerciseError("同修订课程中有不一致的练习布局，无法合并。");
  }
  const pass = outcomes.filter(row => row.answer.passed).length;
  return {
    id: task.id, title: task.title, kind: task.type, pass, total: outcomes.length,
    mistakes: mistakesFor(outcomes),
    submissions: outcomes.map(row => ({
      id: row.id, student: row.student, passed: row.answer.passed,
      display: displayInput(row.answer), details: row.answer.details,
    })),
  };
}

export function cohortDetail(runs, key, query = "") {
  const accepted = checkedAttempts(runs, key, query);
  if (!accepted.length) return null;
  const template = accepted[0].lesson;
  const example = JSON.stringify(template.exercises);
  if (accepted.some(attempt => JSON.stringify(attempt.lesson.exercises) !== example)) {
    throw new ExerciseError("同修订课程中有不一致的题目，无法合并。");
  }
  const tasks = template.exercises.map((task, index) => taskSummary(task, index, accepted));
  const correct = tasks.reduce((sum, row) => sum + row.pass, 0);
  const touched = tasks.length * accepted.length;
  return {
    title: template.title, revision: template.revision, attempts: accepted.length, correct, touched,
    tasks,
  };
}

