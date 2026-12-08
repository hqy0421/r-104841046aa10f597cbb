import {
  canonicalDate, DateProblem, describeDate, MAX_DAY, MIN_DAY, requireRule,
} from "../chronology/dates.mjs";
import { specimens } from "../data/specimens.mjs";
import { paintRing, ringLayout, ringPointer } from "../dial/ring.mjs";
import { buildCard, cardText } from "../exhibit/card.mjs";
import { auditTitles } from "../inscriptions/audit.mjs";
import { calendars } from "../rules/catalog.mjs";
import { Reading } from "../session/reading.mjs";
import { loadDay } from "../practice/views.mjs";

const byId = id => document.getElementById(id);
const startingDay = loadDay(location.search);
const reading = new Reading(startingDay?.calendar, startingDay?.axis);
const era = byId("era");
const year = byId("year");
const period = byId("period");
const day = byId("day");
const axisInput = byId("axis");
const ring = byId("ring");
const legend = byId("legend");
const errorMessage = byId("lookup-error");
const specimenSelect = byId("specimen");
const raw = byId("raw");
const witness = byId("witness");
const auditOutput = byId("audit-output");
const openInscription = byId("open-inscription");

let activeLayout;

function setOptions(select, entries) {
  select.replaceChildren(...entries.map(([value, label]) => new Option(label, value)));
}

function integer(text, signed = false) {
  const pattern = signed ? /^[+-]?[0-9]+$/ : /^[0-9]+$/;
  return pattern.test(text.trim()) ? Number(text.trim()) : NaN;
}

function refreshPeriodOptions(preferred = period.value) {
  try {
    const choices = reading.periods(era.value, integer(year.value));
    setOptions(period, choices.map(entry => [entry.key, entry.name]));
    if (choices.some(entry => entry.key === preferred)) period.value = preferred;
    else if (preferred) {
      const rule = requireRule(reading.calendar);
      if (preferred === rule.leap.period?.key) {
        period.add(new Option(`${rule.leap.period.name}（该年无此闰期）`, preferred));
        period.value = preferred;
      }
    }
  } catch (problem) {
    if (!(problem instanceof DateProblem)) throw problem;
  }
}

function showError(message = "") {
  errorMessage.textContent = message;
  errorMessage.hidden = !message;
}

function act(action) {
  try {
    action();
    showError();
    renderReading();
  } catch (problem) {
    if (!(problem instanceof DateProblem)) throw problem;
    showError(problem.message);
  }
}

function selectPeriod(key, date) {
  act(() => reading.selectPeriod(key, date));
}

const calendarButtons = calendars.map(rule => {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = rule.name;
  button.addEventListener("click", () => act(() => reading.switchCalendar(rule.id)));
  return button;
});
byId("calendars").append(...calendarButtons);

function renderReading() {
  const rule = requireRule(reading.calendar);
  const current = reading.date;
  calendarButtons.forEach((button, index) => {
    button.setAttribute("aria-pressed", String(calendars[index].id === reading.calendar));
  });
  setOptions(era, rule.eras.map(entry => [entry.id, entry.name]));
  era.value = current.era;
  year.value = current.year;
  refreshPeriodOptions(current.period);
  day.value = current.day;
  axisInput.value = reading.axis;
  byId("axis-number").textContent = reading.axis;
  const selection = new URLSearchParams({calendar: reading.calendar, axis: reading.axis});
  byId("teacher-room").href = "./teacher/?" + selection;
  byId("date-output").textContent = `轴日 ${reading.axis} · ${describeDate(current)}`;
  byId("previous").disabled = reading.axis === MIN_DAY;
  byId("next").disabled = reading.axis === MAX_DAY;

  activeLayout = ringLayout(reading.periods(current.era, current.year));
  paintRing(ring, legend, activeLayout, current, selectPeriod);
  const keys = [...rule.months, ...(rule.leap.period ? [rule.leap.period] : [])];
  byId("rule-note").textContent = `${rule.note} 纪元交界在轴日 ${rule.epoch}，纪年无 0。历法代码 ${rule.id}。纪元代码 ${rule.eras.map(entry => `${entry.name} ${entry.id}`).join("、")}。期名代码 ${keys.map(entry => `${entry.name} ${entry.key}`).join("、")}。`;

  const rows = reading.comparisons.map(date => {
    const item = document.createElement("li");
    const heading = document.createElement("strong");
    const label = document.createElement("span");
    const code = document.createElement("code");
    heading.textContent = requireRule(date.calendar).name;
    label.textContent = describeDate(date);
    code.textContent = canonicalDate(date);
    item.append(heading, label, code);
    return item;
  });
  byId("comparison").replaceChildren(...rows);
  renderCard();
}

function renderCard() {
  byId("card").textContent = cardText(buildCard(reading));
}

function currentSpecimen() {
  return specimens.find(item => item.id === specimenSelect.value);
}

function inspect() {
  const item = currentSpecimen();
  const fromCollection = item && item.raw === raw.value && item.witness === witness.value;
  const result = reading.inspect({
    id: fromCollection ? item.id : "",
    title: fromCollection ? item.title : item ? `手录刻字 · 参照 ${item.title}` : "手录刻字",
    raw: raw.value,
    witness: witness.value,
  });
  auditOutput.textContent = `${auditTitles[result.status]}。 ${result.detail}`;
  auditOutput.dataset.status = result.status;
  openInscription.disabled = result.axis == null;
  renderCard();
}

function specimenChanged() {
  const item = currentSpecimen();
  raw.value = item?.raw ?? "";
  witness.value = item?.witness ?? "";
  if (item) inspect();
  else clearAudit();
}

function clearAudit() {
  reading.audit = null;
  auditOutput.textContent = "请核对当前原刻。";
  delete auditOutput.dataset.status;
  openInscription.disabled = true;
  renderCard();
}

byId("native-form").addEventListener("submit", event => {
  event.preventDefault();
  act(() => reading.seekDate(era.value, integer(year.value), period.value, integer(day.value)));
});
byId("axis-form").addEventListener("submit", event => {
  event.preventDefault();
  act(() => reading.seekAxis(integer(axisInput.value, true)));
});
era.addEventListener("change", () => refreshPeriodOptions());
year.addEventListener("input", () => refreshPeriodOptions());
byId("previous").addEventListener("click", () => act(() => reading.step(-1)));
byId("next").addEventListener("click", () => act(() => reading.step(1)));
ring.addEventListener("click", event => {
  const hit = ringPointer(activeLayout, ring.getBoundingClientRect(), event.clientX, event.clientY);
  if (hit) selectPeriod(hit.period, hit.day);
});
byId("audit-form").addEventListener("submit", event => {
  event.preventDefault();
  inspect();
});
raw.addEventListener("input", clearAudit);
witness.addEventListener("input", clearAudit);
setOptions(specimenSelect, [["", "手录刻字"], ...specimens.map(item => [item.id, `${item.id} · ${item.title}`])]);
specimenSelect.addEventListener("change", specimenChanged);
openInscription.addEventListener("click", () => {
  act(() => reading.openInscription());
  byId("read-heading").scrollIntoView({ block: "start" });
});
byId("save").addEventListener("click", () => {
  const card = buildCard(reading);
  const url = URL.createObjectURL(new Blob([cardText(card)], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `eradial-${card.axis}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

renderReading();
