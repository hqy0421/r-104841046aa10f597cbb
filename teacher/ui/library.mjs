import { auditTitles } from "../../inscriptions/audit.mjs";
import { catalogAudit, collectionMemo, toExercise } from "../../practice/library.mjs";
import { shareDay } from "../../practice/views.mjs";
import { article, button, calendarChoices, definitions, download, element, id, options } from "./common.mjs";

const mono = "text/plain;charset=utf-8";

function label(row) {
  return row.source.id + " · " + row.source.title;
}

function evidenceLink(text, axis, calendar) {
  const link = element("a", text);
  link.href = shareDay(calendar, axis);
  return link;
}

function counts(found) {
  const labels = Object.entries(found.totals).flatMap(([code, count]) =>
    count === 0 ? [] : [auditTitles[code] + " " + count]);
  const total = found.selected.length + " / " + found.all + " 件";
  return labels.length ? total + " · " + labels.join(" · ") : total;
}

export function connectLibrary(addDraft) {
  const form = id("library-filter");
  const inputs = form.elements;
  const results = id("library-list");
  const preview = id("source-card");
  let current = null;

  options(inputs.calendar, [["", "全部历法"], ...calendarChoices]);
  options(inputs.status, [["", "全部核对结果"], ...Object.entries(auditTitles)]);

  function open(row) {
    const check = row.check;
    const view = row.period;
    current = row.source.id;
    preview.hidden = false;
    id("source-heading").textContent = label(row);
    id("source-raw").textContent = row.source.raw;
    id("source-witness").textContent = row.source.witness || "未附见证";
    id("source-verdict").textContent = row.verdict + "。" + check.detail;
    definitions(id("source-state"), [
      ["历法", view.calendar ?? "未能确定"], ["有效刻日", view.label ?? "—"], ["历日代码", view.code ?? "—"],
    ]);
    const links = id("source-links");
    links.replaceChildren();
    if (check.axis !== null) links.append(evidenceLink("原盘查看刻日", check.axis, check.date.calendar));
    if (check.witnessAxis !== null) links.append(evidenceLink("原盘查看见证", check.witnessAxis, check.date.calendar));
    id("source-download").onclick = () => download(collectionMemo(row.source, check, view), "eradial-" + row.source.id + ".txt", mono);
    id("source-to-draft").onclick = () => addDraft(toExercise(row));
  }

  function render() {
    const found = catalogAudit({
      calendar: inputs.calendar.value, status: inputs.status.value,
      order: inputs.order.value, text: inputs.lookup.value,
    });
    id("library-count").textContent = counts(found);
    const items = found.selected.map(row => article(label(row), row.verdict, [button("查看原刻", () => open(row))]));
    results.replaceChildren(...items);
    if (!items.length) results.append(element("p", "未找到匹配的馆藏记录。", "quiet"));
    const selected = found.selected.find(row => row.source.id === current);
    if (selected) open(selected);
    else preview.hidden = true;
  }

  form.addEventListener("input", render);
  form.addEventListener("submit", event => event.preventDefault());
  render();
}

