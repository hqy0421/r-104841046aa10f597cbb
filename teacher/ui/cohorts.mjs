import { cohortDetail, cohorts } from "../../records/cohorts.mjs";
import { cohortCSV } from "../../records/report_csv.mjs";
import { KINDS } from "../../practice/exercises.mjs";
import { article, download, element, id, options } from "./common.mjs";

function ratio(correct, total) {
  const gauge = element("meter");
  Object.assign(gauge, {min:0, max:total, value:correct});
  gauge.setAttribute("aria-label", correct + " 次正确，共 " + total + " 次作答");
  return gauge;
}

function taskReport(record) {
  const source = KINDS.find(([key]) => key === record.kind)[1];
  const card = article(record.title, source + " · " + record.pass + " / " + record.total + " 次作答正确", []);
  card.append(ratio(record.pass, record.total));
  if (record.mistakes.length) {
    const panel = element("details");
    panel.append(element("summary", "查看错答（" + record.mistakes.length + " 种）"));
    const list = element("ul");
    list.append(...record.mistakes.map(row => element("li", row.label + " · " + row.count + " 次")));
    panel.append(list);
    card.append(panel);
  }
  return card;
}

export function connectCohorts(status) {
  let archive = [];
  let selected = null;
  const picker = id("cohort-select");
  const filter = id("cohort-query");
  const downloadSummary = id("cohort-summary");
  const downloadDetails = id("cohort-details");
  const header = id("cohort-top");
  const host = id("cohort-body");

  function render() {
    try {
      selected = picker.value ? cohortDetail(archive, picker.value, filter.value) : null;
      header.textContent = selected ?
        selected.title + " · r" + selected.revision + " · " + selected.attempts + " 份作答" :
        "还没有匹配的已完成答卷。";
      host.replaceChildren(...(selected ? selected.tasks.map(taskReport) : []));
      downloadSummary.disabled = !selected;
      downloadDetails.disabled = !selected;
    } catch (error) {
      host.replaceChildren();
      downloadSummary.disabled = true;
      downloadDetails.disabled = true;
      status(error.message);
    }
  }

  function save(mode) {
    if (selected) download(cohortCSV(selected, mode), "eradial-r" + selected.revision + "-" + mode + ".csv",
      "text/csv;charset=utf-8");
  }

  picker.addEventListener("change", render);
  filter.addEventListener("input", render);
  downloadSummary.addEventListener("click", () => save("summary"));
  downloadDetails.addEventListener("click", () => save("submissions"));
  return function refresh(runs) {
    archive = runs;
    const choices = cohorts(archive).map(item => [item.key, item.label + " · r" + item.revision + " · " + item.attempts + " 份"]);
    options(picker, choices.length ? choices : [["", "暂无作答"]], picker.value);
    render();
  };
}

