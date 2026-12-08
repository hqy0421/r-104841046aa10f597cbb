import { cycleGuide, cycleMemo, phaseText } from "../../practice/cycles.mjs";
import { shareDay } from "../../practice/views.mjs";
import { button, calendarChoices, definitions, download, element, id, needsNumber, options, processForm } from "./common.mjs";

function rangeLink(title, calendar, value) {
  const link = element("a", title);
  link.href = shareDay(calendar, value);
  return link;
}

function details(data, row) {
  const view = id("cycle-member");
  view.hidden = false;
  id("cycle-member-heading").textContent = row.era + " " + row.year + " 年";
  definitions(id("cycle-member-values"), [
    ["相位", "第 " + row.phase + " 相"],
    ["历法", data.rule.name],
    ["全年的轴日", row.begin + " – " + row.end],
    ["月期和年长", row.multiple + " 期 · " + row.size + " 日"],
    ["闰量", phaseText(row)],
  ]);
  const controls = id("cycle-member-actions");
  controls.replaceChildren();
  if (row.first) controls.append(rangeLink("原盘看首日", data.rule.id, row.firstReadable),
    rangeLink("原盘看末日", data.rule.id, row.lastReadable));
  if (!controls.children.length) controls.append(element("span", "该年在公共轴日可读范围之外。", "quiet"));
}

function drawMembers(model, pick) {
  return model.members.map(row => {
    const record = element("article", null, "cycle-year");
    const title = row.era + " " + row.year + " 年";
    const action = button(title, () => pick(row));
    action.setAttribute("aria-label", "查看第 " + row.phase + " 相，" + title);
    const gauge = element("meter");
    Object.assign(gauge, {min:0, max:Math.max(...model.members.map(item => item.size)), value:row.size});
    gauge.setAttribute("aria-label", row.size + " 日");
    record.append(element("small", "相位 " + row.phase), action, gauge,
      element("span", row.size + " 日"), element("p", phaseText(row)));
    return record;
  });
}

export function connectCycleRoom(status) {
  const form = id("cycle-scope");
  const fields = form.elements;
  const prev = id("prev-cycle");
  const next = id("next-cycle");
  let data;
  let selectedAxis;
  options(fields.calendar, calendarChoices);
  fields.calendar.value = "shore";

  function choose(calendar, axis, step) {
    data = cycleGuide(calendar, axis, step);
    selectedAxis = axis;
    fields.calendar.value = calendar;
    fields.axis.value = axis;
    id("cycle-note").textContent = data.rule.note;
    id("cycle-heading").textContent = data.rule.name + " · 周期 " + data.number + " · " + data.days + " 日";
    prev.disabled = step <= -1;
    next.disabled = step >= 1;
    id("cycle-grid").replaceChildren(...drawMembers(data, row => details(data, row)));
    details(data, data.members.find(row => row.member === data.position.index) ?? data.members[0]);
    status("");
  }

  prev.addEventListener("click", () => choose(data.rule.id, selectedAxis, data.shift - 1));
  next.addEventListener("click", () => choose(data.rule.id, selectedAxis, data.shift + 1));
  id("cycle-download").addEventListener("click", () => {
    download(cycleMemo(data), "eradial-" + data.rule.id + "-cycle-" + data.number + ".txt", "text/plain;charset=utf-8");
  });
  processForm(form, () => choose(fields.calendar.value, needsNumber(fields.axis), 0), status);
  choose(fields.calendar.value, 0, 0);
}

