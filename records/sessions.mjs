import { ExerciseError, evaluate, normalizeExercise, phrase } from "../practice/exercises.mjs";

export const LESSON_LIMIT = 24;
const TASK_LIMIT = 12;
const RUN_LIMIT = 24;

function freshId() {
  return crypto.randomUUID();
}

function singleTime(value) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) ||
      !Number.isFinite(Date.parse(value))) {
    throw new ExerciseError("记录时间无效。");
  }
  return value;
}

export function identity(input) {
  if (typeof input !== "string" || !/^[a-f0-9-]{36}$/.test(input)) throw new ExerciseError("练习记录编号无效。");
  return input;
}

export function makeLesson(source, metadata = {}) {
  const entries = source.exercises;
  if (!Array.isArray(entries) || entries.length > TASK_LIMIT) throw new ExerciseError("每次课程最多 12 道练习。");
  const tasks = entries.map(entry => ({
    id: identity(entry.id),
    ...normalizeExercise(entry),
  }));
  if (new Set(tasks.map(task => task.id)).size !== tasks.length) {
    throw new ExerciseError("练习编号重复。");
  }
  return {
    id: metadata.id ?? freshId(),
    revision: metadata.revision ?? 1,
    title: phrase(source.title, "课程标题", 80),
    overview: phrase(source.overview ?? "", "课程说明", 500, true),
    exercises: tasks,
    changedAt: singleTime(metadata.changedAt ?? new Date().toISOString()),
  };
}

export function draftExercise(values, id = freshId()) {
  return {id: identity(id), ...normalizeExercise(values)};
}

export function reviewLesson(source) {
  const {id, revision, changedAt} = source;
  if (!Number.isSafeInteger(revision) || revision < 1) throw new ExerciseError("课程修订无效。");
  return makeLesson(source, {id: identity(id), revision, changedAt});
}

export function startRun(lesson, student) {
  const source = reviewLesson(lesson);
  if (!source.exercises.length) throw new ExerciseError("请先为课程添加一道练习。");
  return {
    id: freshId(),
    lesson: source,
    student: phrase(student, "作答署名", 45),
    started: new Date().toISOString(),
    answers: [],
  };
}

export function appendAnswer(run, id, submitted) {
  if (run.answers.length >= run.lesson.exercises.length) throw new ExerciseError("课程已经作答完毕。");
  const current = run.lesson.exercises[run.answers.length];
  if (current.id !== id) throw new ExerciseError("请按当前练习继续作答。");
  const result = evaluate(current, submitted);
  const row = {id, submitted: result.input, at: new Date().toISOString()};
  return {...run, answers: [...run.answers, row]};
}

export function reviewRun(raw) {
  const lesson = reviewLesson(raw.lesson);
  if (!Array.isArray(raw.answers) || raw.answers.length > lesson.exercises.length) {
    throw new ExerciseError("作答与原课程不匹配。");
  }
  const rows = raw.answers.map((answer, index) => {
    const spec = lesson.exercises[index];
    if (answer.id !== spec.id) throw new ExerciseError("作答次序与原课程不匹配。");
    return {id: spec.id, at: singleTime(answer.at), ...evaluate(spec, answer.submitted)};
  });
  return {
    id: identity(raw.id), lesson, student: phrase(raw.student, "作答署名", 45),
    started: singleTime(raw.started), answers: rows,
    passCount: rows.filter(row => row.passed).length,
    completed: rows.length === lesson.exercises.length,
  };
}

export function checkedEnvelope(payload) {
  if (!payload || payload.schema !== "eradial-class/1" || !Array.isArray(payload.lessons) ||
      !Array.isArray(payload.runs) || !Number.isSafeInteger(payload.version) || payload.version < 0) {
    throw new ExerciseError("课程档案格式无效。");
  }
  if (payload.lessons.length > LESSON_LIMIT || payload.runs.length > RUN_LIMIT) {
    throw new ExerciseError("课程档案已达到容量上限。");
  }
  const lessons = payload.lessons.map(reviewLesson);
  const runs = payload.runs.map(run => {
    const row = reviewRun(run);
    return {...run, lesson: row.lesson, student: row.student};
  });
  const deduped = [lessons, runs].every(items => new Set(items.map(row => row.id)).size === items.length);
  if (!deduped) throw new ExerciseError("课程档案有重复编号。");
  return {schema: payload.schema, version: payload.version, lessons, runs};
}

