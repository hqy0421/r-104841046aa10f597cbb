import { ExerciseError } from "../practice/exercises.mjs";
import { checkedEnvelope, identity, makeLesson, reviewRun } from "./sessions.mjs";

const KEY = "eradial.class.archive.1";
const MAX_SIZE = 800_000;

function empty() {
  return {schema: "eradial-class/1", version: 0, lessons: [], runs: []};
}

export class LessonStore {
  constructor(storage, clock = () => new Date()) {
    this.storage = storage;
    this.clock = clock;
  }

  list() {
    const text = this.storage.getItem(KEY);
    if (text === null) return empty();
    if (text.length > MAX_SIZE) throw new ExerciseError("当前课程档案太大，无法打开。");
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new ExerciseError("当前课程档案无法读回。");
    }
    return checkedEnvelope(parsed);
  }

  change(version, mutate) {
    const archive = this.list();
    if (archive.version !== version) throw new ExerciseError("课程档案已在另一标签更新，请重读。");
    const next = checkedEnvelope({...mutate(archive), version: archive.version + 1});
    const staticData = JSON.stringify(next);
    if (staticData.length > MAX_SIZE) throw new ExerciseError("档案已满，可先导出并移除不再使用的课。");
    try {
      this.storage.setItem(KEY, staticData);
    } catch {
      throw new ExerciseError("浏览器未能保存课程，请检查本地存储空间。");
    }
    return next;
  }

  save(version, draft, selected) {
    return this.change(version, archive => {
      const previous = selected ? archive.lessons.find(lesson => lesson.id === selected) : null;
      if (selected && !previous) throw new ExerciseError("这份课程已被移除。");
      const stamped = makeLesson(draft, {
        id: previous?.id,
        revision: previous ? previous.revision + 1 : 1,
        changedAt: this.clock().toISOString(),
      });
      return {...archive, lessons: [stamped, ...archive.lessons.filter(lesson => stamped.id !== lesson.id)]};
    });
  }

  removeLesson(version, selected) {
    identity(selected);
    return this.change(version, archive => {
      if (!archive.lessons.some(lesson => lesson.id === selected)) throw new ExerciseError("这份课程已被移除。");
      return {...archive, lessons: archive.lessons.filter(lesson => lesson.id !== selected)};
    });
  }

  record(version, raw) {
    const checked = reviewRun(raw);
    if (!checked.completed) throw new ExerciseError("完成全部练习后才能保存作答。");
    return this.change(version, archive => {
      if (archive.runs.some(run => run.id === raw.id)) throw new ExerciseError("这次作答已经保存。");
      return {...archive, runs: [raw, ...archive.runs]};
    });
  }

  removeRun(version, target) {
    identity(target);
    return this.change(version, archive => {
      if (!archive.runs.some(run => run.id === target)) throw new ExerciseError("找不到这次作答。");
      return {...archive, runs: archive.runs.filter(run => run.id !== target)};
    });
  }

  importLessons(version, source) {
    const validated = checkedEnvelope(source);
    return this.change(version, archive => {
      const proposed = validated.lessons.map(row => makeLesson(row, {changedAt: this.clock().toISOString()}));
      return {...archive, lessons: [...proposed, ...archive.lessons]};
    });
  }
}

