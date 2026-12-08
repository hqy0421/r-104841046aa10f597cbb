import { ExerciseError } from "../practice/exercises.mjs";
import { reviewRun } from "./sessions.mjs";

const sessionKey = "eradial.class.in-progress.1";
const maxBytes = 100_000;

export class ActiveAttempt {
  constructor(storage) {
    this.storage = storage;
  }

  read() {
    const data = this.storage.getItem(sessionKey);
    if (!data) return null;
    if (data.length > maxBytes) throw new ExerciseError("未保存的作答超出可恢复大小。");
    let raw;
    try {
      raw = JSON.parse(data);
    } catch {
      throw new ExerciseError("未保存的作答格式无法读取。");
    }
    if (typeof raw?.feedback !== "boolean" || raw.feedback && !raw.run?.answers.length) {
      throw new ExerciseError("未保存的作答需要先移除。");
    }
    reviewRun(raw.run);
    return raw;
  }

  save(run, feedback) {
    const data = JSON.stringify({run, feedback});
    if (data.length > maxBytes) throw new ExerciseError("这份正在作答的课程超出可暂存大小。");
    try {
      this.storage.setItem(sessionKey, data);
    } catch {
      throw new ExerciseError("无法暂存作答，提交的答案尚未继续。");
    }
  }

  forget() {
    this.storage.removeItem(sessionKey);
  }
}

