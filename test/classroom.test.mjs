import assert from "node:assert/strict";
import { test } from "node:test";
import { axisToNative } from "../chronology/dates.mjs";
import { answerPeriods } from "../practice/answers.mjs";
import { cycleGuide } from "../practice/cycles.mjs";
import { evaluate, exerciseView } from "../practice/exercises.mjs";
import { catalogAudit } from "../practice/library.mjs";
import { presentation, stepSlide } from "../practice/projector.mjs";
import { runReport, studentHandout } from "../practice/reports.mjs";
import { describeYear, inspection } from "../practice/views.mjs";
import { ActiveAttempt } from "../records/active.mjs";
import { ArchiveQueue } from "../records/locks.mjs";
import { cohortDetail, cohorts } from "../records/cohorts.mjs";
import { cohortCSV } from "../records/report_csv.mjs";
import { appendAnswer, draftExercise, makeLesson, reviewRun, startRun } from "../records/sessions.mjs";
import { LessonStore } from "../records/store.mjs";

function memory() {
  const byKey = new Map();
  return {
    getItem(key) {return byKey.get(key) ?? null;},
    setItem(key, value) {byKey.set(key, value);},
    removeItem(key) {byKey.delete(key);},
  };
}

function exercise(type = "axis") {
  if (type === "axis") return draftExercise({type, title:"双历", from:"shore", to:"prism", axis:577});
  if (type === "year") return draftExercise({type, title:"年期", calendar:"shore", axis:577});
  return draftExercise({type, title:"校样", raw:"prism/dim/1/violet/46", witness:"-18"});
}

test("Exercises use native day conversions, valid phases and actual witness checks", () => {
  const source = exercise();
  const native = axisToNative(577, "prism");
  assert.equal(evaluate(source, native).passed, true);
  assert.equal(evaluate(source, {...native, day:native.day - 1}).passed, false);
  assert.equal(exerciseView(exercise("year")).expected, 7);
  assert.ok(answerPeriods("shore","beacon","4").some(part => part.id === "drift"));
  assert.equal(exerciseView(exercise("audit")).expected, "mismatch");
});

test("Course saves retain earlier answer context and handle stale versions", () => {
  const medium = memory();
  const store = new LessonStore(medium);
  const source = {title:"原课 <一>", exercises:[exercise()]};
  const lesson = store.save(0, source).lessons[0];
  let run = startRun(lesson, "馆员 <甲>");
  run = appendAnswer(run, run.lesson.exercises[0].id, axisToNative(577, "prism"));
  assert.equal(reviewRun(run).passCount, 1);
  assert.equal(store.record(1, run).runs.length, 1);
  assert.throws(() => store.save(1, source, lesson.id), /重读/);
  const revision = store.save(2, {...source, exercises:[exercise("year")]}, lesson.id);
  assert.equal(revision.lessons[0].revision, 2);
  assert.equal(new LessonStore(medium).list().runs[0].lesson.revision, 1);
  const printable = runReport(run);
  assert.ok(printable.includes("馆员 &lt;甲&gt;") && !printable.includes("年期"));
  assert.ok(!studentHandout(lesson).includes("目标历日"));
});

test("Year ruler, negative cycle and catalog all read the original data", () => {
  const show = describeYear("shore", 577);
  const intercalary = inspection(show, "drift");
  assert.equal(intercalary.end - intercalary.start + 1, 7);
  assert.equal(intercalary.firstCode, "shore/beacon/4/drift/1");
  const earlier = cycleGuide("prism", -19);
  assert.equal(earlier.number, -1);
  assert.equal(earlier.members.at(-1).end, -19);
  assert.equal(earlier.members.at(-1).changes[0].days, 2);
  const found = catalogAudit({calendar:"prism",status:"mismatch"});
  assert.equal(found.selected[0].period.displacement, -1);
});

test("Projection shows native reference answers and resets to valid slide bounds", () => {
  const talk = presentation(makeLesson({title:"阶段课", exercises:[exercise(), exercise("year"), exercise("audit")]}));
  assert.equal(stepSlide(talk, 2, 1), 2);
  assert.equal(talk.slides[0].answer.links[0].axis, 577);
  assert.ok(talk.slides[1].answer.spans.some(row => row.intercalary && row.days === 7));
  assert.equal(talk.slides[2].answer.links.length, 2);
});

test("Cohort summaries use the captured revision and preserve repeated wrong answers", () => {
  const y = exercise("year");
  const lesson = makeLesson({title:"月期课", exercises:[y]});
  const submissions = ["=名字", "观众乙", "观众丙"].map((name, i) => appendAnswer(startRun(lesson, name), y.id, i === 2 ? "7":"6"));
  const grouped = cohorts(submissions);
  assert.equal(grouped[0].attempts, 3);
  const card = cohortDetail(submissions, grouped[0].key);
  assert.equal(card.correct, 1);
  assert.deepEqual(card.tasks[0].mistakes, [{label:"6 期",count:2}]);
  assert.ok(cohortCSV(card, "submissions").includes("'=名字"));
  assert.equal(cohortDetail(submissions, grouped[0].key, "丙").correct, 1);
});

test("Draft recovery restores both the captured exercise and feedback phase", () => {
  const medium = memory();
  const active = new ActiveAttempt(medium);
  const draft = exercise("year");
  const lesson = makeLesson({title:"待完成", exercises:[draft]});
  const run = appendAnswer(startRun(lesson, "试填"), draft.id, 6);
  active.save(run, true);
  const restored = new ActiveAttempt(medium).read();
  assert.equal(restored.feedback, true);
  assert.equal(restored.run.answers[0].submitted, 6);
  active.forget();
  assert.equal(active.read(), null);
});

test("Archive serialization proceeds after a failed operation", async () => {
  const queue = new ArchiveQueue();
  const steps = [];
  const prior = queue.write(() => {
    steps.push(1);
    throw new Error("stale");
  });
  const following = queue.write(() => steps.push(2));
  await assert.rejects(prior, /stale/);
  await following;
  assert.deepEqual(steps,[1,2]);
});

