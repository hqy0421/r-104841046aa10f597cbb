import { describeDate } from "../../chronology/dates.mjs";
import { describeYear, inspection, loadDay, shareDay } from "../../practice/views.mjs";
import { button, calendarChoices, definitions, element, id, needsNumber, options, processForm } from "./common.mjs";

const svgNS = "http://www.w3.org/2000/svg";

function svg(name, props, content) {
  const graphic = document.createElementNS(svgNS, name);
  for (const [key, value] of Object.entries(props)) graphic.setAttribute(key, value);
  if (content) graphic.textContent = content;
  return graphic;
}

function proof(year, key) {
  const selected = inspection(year, key);
  if (!selected) return;
  id("period-name").textContent = selected.period.name;
  const size = selected.period.days + " 日";
  const type = selected.period.intercalary ? "单独插入" : selected.difference ? "常规期延长 " + selected.difference + " 日" : "常规期";
  const lines = [["类型", type], ["真实长度", size], ["轴日区间（含边界）", selected.from + " – " + selected.to]];
  if (selected.available) {
    lines.push(["可读首日", selected.firstNative], ["可读末日", selected.lastNative], ["首日代码", selected.firstCode]);
    id("open-period").href = shareDay(year.date.calendar, selected.start);
  }
  id("open-period").hidden = !selected.available;
  definitions(id("period-detail"), lines);
  for (const control of id("year-periods").querySelectorAll("button")) {
    control.setAttribute("aria-pressed", String(control.dataset.key === key));
  }
}

function yearChart(value, choose) {
  const width = 860;
  const drawing = svg("svg", {
    viewBox: "0 0 " + width + " 100", role: "group",
    "aria-label": "按各期真实天数绘制的年内切片",
  });
  const x = day => 15 + day * (width - 30) / value.chart.length;
  for (const part of value.monthNotes) {
    const left = x(part.start);
    const w = x(part.end) - left;
    const group = svg("g", {tabindex: 0, role:"button", "aria-label": part.period.name + "，" + part.period.days + " 日"});
    group.append(svg("rect", {
      x: left, y: 43, width: w - 1, height: 31, fill: part.color, rx:4,
    }));
    group.append(svg("title", {}, part.period.name + " " + part.period.days + " 日"));
    if (w > 45) group.append(svg("text", {x: left + w / 2, y: 62, "text-anchor":"middle", class:"slice-title"}, part.period.name));
    group.addEventListener("click", () => choose(part.period.key));
    group.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        choose(part.period.key);
      }
    });
    drawing.append(group);
  }
  const point = x(value.date.yearDay + .5);
  drawing.append(svg("line", {x1:point, x2:point, y1:24, y2:80, class:"date-marker"}));
  drawing.append(svg("text", {x:15, y:21, class:"chart-label"}, "轴日 " + value.first));
  drawing.append(svg("text", {x:width - 15, y:21, "text-anchor":"end", class:"chart-label"}, "轴日 " + value.last));
  return drawing;
}

export function connectYearRoom(status) {
  const form = id("year-scope");
  const fields = form.elements;
  const initial = loadDay(location.search);
  options(fields.calendar, calendarChoices, initial?.calendar ?? "shore");
  fields.axis.value = initial?.axis ?? 0;
  let current;

  function redraw(calendar, axis) {
    current = describeYear(calendar, axis);
    const year = current;
    fields.axis.value = axis;
    id("year-heading").textContent = year.name + " · " + describeDate(year.date) + " · 全年 " + year.chart.length + " 日";
    id("earlier-year").disabled = !year.canGoEarlier;
    id("later-year").disabled = !year.canGoLater;
    const choose = key => proof(year, key);
    id("year-chart").replaceChildren(yearChart(year, choose));
    id("year-periods").replaceChildren(...year.monthNotes.map(span => {
      const title = span.period.name + " · " + span.period.days + " 日";
      const control = button(title, () => choose(span.period.key));
      control.dataset.key = span.period.key;
      const row = element("p", null, "month-link");
      row.append(control);
      if (span.difference) row.append(element("small", span.period.intercalary ? "闰期" : "延长 " + span.difference + " 日"));
      return row;
    }));
    id("open-day").href = shareDay(calendar, axis);
    choose(year.date.period);
    status("");
  }

  processForm(form, values => redraw(values.calendar.value, needsNumber(values.axis)), status);
  id("earlier-year").addEventListener("click", () => redraw(current.date.calendar, current.first - 1));
  id("later-year").addEventListener("click", () => redraw(current.date.calendar, current.last + 1));
  redraw(fields.calendar.value, needsNumber(fields.axis));
}

