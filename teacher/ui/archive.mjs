import { transferDocument, runReport, studentHandout } from "../../practice/reports.mjs";
import { reviewRun } from "../../records/sessions.mjs";
import { answerLabel } from "./learner.mjs";
import { article, button, download, element, id } from "./common.mjs";

const htmlType = "text/html;charset=utf-8";
const jsonType = "application/json;charset=utf-8";
const maxFile = 800000;

function teacherReview(run, row) {
  const h = id("run-detail");
  h.hidden = false;
  id("run-name").textContent = row.lesson.title + " · " + row.student;
  id("run-info").textContent = "课程修订 " + row.lesson.revision + " · 答对 " + row.passCount + " / " + row.answers.length;
  id("run-answers").replaceChildren(...row.answers.map((answer, index) => {
    const section = article(row.lesson.exercises[index].title, answer.passed ? "正确" : "需复核", []);
    section.append(element("p", "作答：" + answerLabel(answer)), element("p", answer.details));
    return section;
  }));
  id("download-review").onclick = () => download(runReport(run), "eradial-review-" + row.id.slice(0, 8) + ".html", htmlType);
}

export function connectArchive(callbacks) {
  let listed = [];
  let runs = [];
  let selected = "";
  let serial = 0;
  const filter = id("run-filter");
  const source = id("backup-source");

  function choose(run) {
    selected = run.id;
    teacherReview(run, reviewRun(run));
  }

  function drawRuns() {
    const text = filter.value.trim().toLocaleLowerCase();
    const entries = runs.filter(row => !text ||
      row.student.toLocaleLowerCase().includes(text) || row.lesson.title.toLocaleLowerCase().includes(text));
    id("past").replaceChildren(...entries.map(run => article(
      run.student + " · " + run.lesson.title,
      "课程修订 " + run.lesson.revision + " · " + run.answers.length + " 道练习",
      [button("查看作答", () => choose(run))],
    )));
    if (!entries.length) id("past").append(element("p", "没有匹配的作答。", "quiet"));
  }

  function refresh(saved) {
    listed = saved.lessons;
    runs = saved.runs;
    const lessonNodes = listed.map(lesson => article(lesson.title,
      "修订 " + lesson.revision + " · " + lesson.exercises.length + " 道练习", [
        button("编辑", () => callbacks.edit(lesson.id)),
        button("下载练习单", () => download(studentHandout(lesson), "eradial-class-" + lesson.id.slice(0, 8) + ".html", htmlType)),
      ]));
    id("lessons").replaceChildren(...lessonNodes);
    if (!lessonNodes.length) id("lessons").append(element("p", "尚未保存课程。", "quiet"));
    if (!runs.some(row => row.id === selected)) {
      selected = "";
      id("run-detail").hidden = true;
    }
    drawRuns();
    id("backup").disabled = !listed.length;
  }

  id("backup").addEventListener("click", () => download(transferDocument(listed), "eradial-lessons.json", jsonType));
  id("archive-refresh").addEventListener("click", callbacks.reload);
  id("remove-review").addEventListener("click", () => {
    if (selected && window.confirm("移除这份已保存的答卷？")) callbacks.remove(selected);
  });
  id("load-backup").addEventListener("click", async event => {
    const file = source.files[0];
    const attempt = ++serial;
    const action = event.currentTarget;
    if (!file || file.size > maxFile) return callbacks.status("请选择小于 800 KB 的课程 JSON。");
    action.disabled = true;
    try {
      const contents = JSON.parse(await file.text());
      if (attempt !== serial) return;
      if (await callbacks.import(contents)) source.value = "";
    } catch {
      callbacks.status("课程 JSON 无法读取。");
    } finally {
      action.disabled = false;
    }
  });
  source.addEventListener("change", () => {serial++;});
  filter.addEventListener("input", drawRuns);
  return {refresh};
}

