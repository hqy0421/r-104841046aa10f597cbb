import { LessonStore } from "../records/store.mjs";
import { ActiveAttempt } from "../records/active.mjs";
import { ArchiveQueue, safeStorage } from "../records/locks.mjs";
import { connectArchive } from "./ui/archive.mjs";
import { id } from "./ui/common.mjs";
import { connectCohorts } from "./ui/cohorts.mjs";
import { connectCycleRoom } from "./ui/cycles.mjs";
import { connectLibrary } from "./ui/library.mjs";
import { connectProjector } from "./ui/projector.mjs";
import { connectEditor } from "./ui/editor.mjs";
import { connectLearner } from "./ui/learner.mjs";
import { connectYearRoom } from "./ui/year.mjs";

const storage = safeStorage("localStorage");
const store = new LessonStore(storage);
const attemptStore = new ActiveAttempt(safeStorage("sessionStorage"));
const queue = new ArchiveQueue(navigator.locks);
const status = text => {id("status").textContent = text;};
const tabs = [...document.querySelectorAll(".tabs button")];
let current;

function navigate(panel) {
  for (const tab of tabs) {
    const visible = panel === tab.dataset.panel;
    id(tab.dataset.panel).hidden = !visible;
    if (visible) tab.setAttribute("aria-current", "true");
    else tab.removeAttribute("aria-current");
  }
}

function paint(next, edit, preserveEditor = false) {
  current = next;
  if (!preserveEditor) editor.refresh(next.lessons, edit);
  learner.refresh(next.lessons);
  archive.refresh(next);
  cohorts(next.runs);
  projector(next.lessons);
}

async function change(operation, message, getFocus, preserveEditor = false) {
  try {
    if (!current) throw new Error("请先重读本地课程档案。");
    const expected = current.version;
    const latest = await queue.write(() => operation(expected));
    paint(latest, getFocus?.(latest), preserveEditor);
    status(message + (storage.sessionOnly ? " 本浏览器只提供临时存储，关闭页面前请导出。" : ""));
    return true;
  } catch (error) {
    status(error.message);
    return false;
  }
}

function reload() {
  try {
    paint(store.list());
    status("课程和作答已从本机档案重读。");
  } catch (error) {
    status(error.message);
  }
}

const editor = connectEditor({
  status,
  save: (draft, chosen) => change(version => store.save(version, draft, chosen), "课程已保存。", fresh => fresh.lessons[0].id),
  remove: id => change(version => store.removeLesson(version, id), "课程已移除。", () => ""),
});
const learner = connectLearner({
  status,
  save: run => change(version => store.record(version, run), "作答已保存，可以到复核页打开。", null, true),
}, attemptStore);
const archive = connectArchive({
  status,
  reload,
  edit: lesson => {
    editor.select(lesson);
    navigate("editor");
  },
  remove: run => change(version => store.removeRun(version, run), "已移除此作答。", null, true),
  import: raw => change(version => store.importLessons(version, raw), "已导入课程副本。"),
});
const cohorts = connectCohorts(status);
const projector = connectProjector(status);
connectCycleRoom(status);
connectLibrary(seed => {
  navigate("editor");
  editor.useOriginal(seed);
  status("已带入原刻和见证，审阅后可加入课程。");
});
for (const tab of tabs) tab.addEventListener("click", () => navigate(tab.dataset.panel));
try {
  paint(store.list());
  connectYearRoom(status);
} catch (error) {
  status(error.message);
  connectYearRoom(() => {});
}

