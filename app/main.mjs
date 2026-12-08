import {
  canonicalDate, DateProblem, describeDate, MAX_DAY, MIN_DAY, requireRule,
} from "../chronology/dates.mjs";
import { specimens } from "../data/specimens.mjs";
import { paintRing, ringLayout, ringPointer } from "../dial/ring.mjs";
import { cardText } from "../exhibit/card.mjs";
import { recomputeCard } from "../exhibit/recompute.mjs";
import { snapshotForward, snapshotReverse } from "../exhibit/snapshot.mjs";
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
// 当前冻结展签：只在一次正查或反查成功时生成，之后换盘、翻日、
// 改做另一方向查询都不改写它，保证收件人拿到的依据可复算原结果。
let frozenCard = null;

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
}

function cardStatusText(card) {
  const direction = card.direction === "forward" ? "正查" : "反查";
  if (card.direction === "forward") {
    const { era, year, period, day } = card.input;
    return `已冻结一份${direction}展签：${card.rule.name} ${era} ${year} 年 ${period} ${day} 日 → 轴日 ${card.result.axis}。换盘或再查不会改写本签。`;
  }
  return `已冻结一份${direction}展签：轴日 ${card.input.axis} → ${card.rule.name} ${card.result.canonical}。换盘或再查不会改写本签。`;
}

function renderCard() {
  if (!frozenCard) {
    byId("card").textContent = "完成一次正查（按历日查）或反查（按轴日查）后，这里会生成一份独立展签，内嵌原输入与可复算的历法依据。";
    byId("card-status").textContent = "";
    return;
  }
  byId("card").textContent = cardText(frozenCard);
  byId("card-status").textContent = cardStatusText(frozenCard);
}

// 只把核对结论附加到当前冻结展签的副本上；不重新生成展签、不动换算依据。
function attachAuditToCard() {
  if (!frozenCard || !reading.audit) return;
  frozenCard = {
    ...frozenCard,
    audit: { ...reading.audit, verdict: auditTitles[reading.audit.status] },
  };
  renderCard();
}

function freezeCard(card) {
  frozenCard = card;
  renderCard();
}

function runRecheck() {
  if (!frozenCard) {
    showError("还没有已生成的展签，无法复算。");
    return;
  }
  // 复算只读取展签内嵌依据；即使眼前已经换了另一部历法的盘，也不参与计算。
  const outcome = recomputeCard(frozenCard);
  if (outcome.ok) {
    const s = outcome.steps;
    const detail = outcome.direction === "forward"
      ? `复算通过：年首轴日 ${s.yearStart}，期前 ${s.priorDays} 日，轴日 ${s.axis}。`
      : `复算通过：周期序号 ${s.block}、周期内偏移 ${s.offset}，年首轴日 ${s.yearStart}，年内第 ${s.yearDay} 日，落在 ${s.era} ${s.year} 年 ${s.period} ${s.day} 日。`;
    byId("card-status").textContent = `本签复算通过（仅用签内依据，未使用当前盘）。${detail}`;
  } else {
    byId("card-status").textContent = `无法完整复算：止步于「${outcome.step}」——${outcome.reason}（未改用眼前的盘）。`;
  }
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
  attachAuditToCard();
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
  if (frozenCard?.audit) {
    frozenCard = { ...frozenCard, audit: null };
    renderCard();
  }
}

byId("native-form").addEventListener("submit", event => {
  event.preventDefault();
  act(() => {
    const input = {
      calendar: reading.calendar,
      era: era.value,
      year: integer(year.value),
      period: period.value,
      day: integer(day.value),
    };
    reading.seekDate(input.era, input.year, input.period, input.day);
    // 正查成功：冻结一份带原历日输入与全部依据的独立展签。
    freezeCard(snapshotForward(input));
  });
});
byId("axis-form").addEventListener("submit", event => {
  event.preventDefault();
  act(() => {
    const axis = integer(axisInput.value, true);
    reading.seekAxis(axis);
    // 反查成功：冻结一份带原轴日输入与全部依据的独立展签。
    freezeCard(snapshotReverse(axis, reading.calendar));
  });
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
  if (!frozenCard) {
    showError("还没有已生成的展签，请先完成一次正查或反查。");
    return;
  }
  const url = URL.createObjectURL(new Blob([cardText(frozenCard)], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `eradial-${frozenCard.direction}-${frozenCard.result.axis}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
byId("recheck").addEventListener("click", runRecheck);

// 打开页面时若链接带入了轴日，先冻结一份反查展签作为可复算起点；
// 否则不预生成，等讲解员主动做一次查询。
if (startingDay) {
  freezeCard(snapshotReverse(startingDay.axis, startingDay.calendar));
}
renderReading();
