import { reviewRun } from "../../records/sessions.mjs";
import { element, id } from "./common.mjs";

export function drawProgress(run) {
  const target = id("progress-cards");
  const checks = reviewRun(run).answers;
  const counts = checks.filter(item => item.passed).length;
  id("progress-totals").textContent = checks.length + " / " + run.lesson.exercises.length +
    " 已作答" + (checks.length ? " · " + counts + " 题正确" : "");
  target.replaceChildren(...run.lesson.exercises.map((task, i) => {
    const checked = checks[i];
    const item = element("li", (i + 1) + ". " + task.title);
    if (checked) {
      item.append(element("span", checked.passed ? "正确" : "已核对", checked.passed ? "good" : "reviewed"));
    } else {
      item.append(element("span", i === checks.length ? "当前" : "未作答", "quiet"));
    }
    if (i === checks.length) item.setAttribute("aria-current", "step");
    return item;
  }));
  id("run-progress").hidden = false;
}

