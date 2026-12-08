import { specimens } from "../../data/specimens.mjs";
import { exerciseView, KINDS } from "../../practice/exercises.mjs";
import { draftExercise } from "../../records/sessions.mjs";
import { article, button, calendarChoices, element, id, needsNumber, options, processForm } from "./common.mjs";

const fieldsFor = {
  axis: "axis-fields",
  year: "year-fields",
  audit: "audit-fields",
};

function labelFor(row) {
  return KINDS.find(([key]) => key === row.type)[1];
}

export function connectEditor(callbacks) {
  const editor = id("lesson-form");
  const fields = editor.elements;
  const exercise = id("exercise-form");
  const specs = exercise.elements;
  const picker = id("edit-picker");
  let selected = "";
  let edited;
  let entries = [];
  let archive = [];

  options(specs.type, KINDS);
  options(specs.from, calendarChoices, "shore");
  options(specs.to, calendarChoices, "prism");
  options(specs.calendar, calendarChoices, "shore");
  options(id("example"), [["", "手录"], ...specimens.map(item => [item.id, item.title])]);

  function formFields() {
    for (const [kind, key] of Object.entries(fieldsFor)) id(key).hidden = specs.type.value !== kind;
  }

  function resetTask() {
    exercise.reset();
    specs.from.value = "shore";
    specs.to.value = "prism";
    specs.axis.value = "0";
    specs.year_axis.value = "0";
    edited = undefined;
    id("commit-exercise").textContent = "加入课程";
    id("cancel-exercise").hidden = true;
    formFields();
  }

  function drawEntries() {
    id("exercise-list").replaceChildren(...entries.map((entry, index) => {
      const record = article((index + 1) + ". " + entry.title, labelFor(entry), [
        button("编辑", () => editExercise(entry)),
        button("前移", () => move(index, -1)),
        button("后移", () => move(index, 1)),
        button("移除", () => {
          entries = entries.filter(item => item.id !== entry.id);
          if (edited === entry.id) resetTask();
          drawEntries();
        }),
      ]);
      record.querySelector(".actions").children[1].disabled = index === 0;
      record.querySelector(".actions").children[2].disabled = index === entries.length - 1;
      return record;
    }));
    if (!entries.length) id("exercise-list").append(element("p", "展开下方编辑器，给课程添加练习。", "quiet"));
  }

  function editExercise(item) {
    edited = item.id;
    exercise.parentElement.open = true;
    specs.type.value = item.type;
    specs.title.value = item.title;
    specs.instruction.value = item.instruction;
    if (item.type === "axis") {
      specs.axis.value = item.axis;
      specs.from.value = item.from;
      specs.to.value = item.to;
    } else if (item.type === "year") {
      specs.year_axis.value = item.axis;
      specs.calendar.value = item.calendar;
    } else {
      specs.raw.value = item.raw;
      specs.witness.value = item.witness;
      id("example").value = "";
    }
    id("commit-exercise").textContent = "更新练习";
    id("cancel-exercise").hidden = false;
    formFields();
    specs.title.focus();
  }

  function move(index, direction) {
    const next = index + direction;
    if (next < 0 || next >= entries.length) return;
    [entries[index], entries[next]] = [entries[next], entries[index]];
    drawEntries();
  }

  function select(key) {
    const item = archive.find(row => row.id === key);
    selected = item?.id ?? "";
    picker.value = selected;
    fields.title.value = item?.title ?? "";
    fields.overview.value = item?.overview ?? "";
    entries = item ? [...item.exercises] : [];
    id("discard-lesson").disabled = !selected;
    resetTask();
    drawEntries();
  }

  function refresh(rows, key = selected) {
    archive = rows;
    options(picker, [["", "新课程"], ...rows.map(item => [item.id, item.title + " · r" + item.revision])], key);
    select(key);
  }

  processForm(exercise, () => {
    const base = {type: specs.type.value, title: specs.title.value, instruction: specs.instruction.value};
    if (base.type === "axis") Object.assign(base, {axis: needsNumber(specs.axis), from: specs.from.value, to: specs.to.value});
    if (base.type === "year") Object.assign(base, {axis: needsNumber(specs.year_axis), calendar: specs.calendar.value});
    if (base.type === "audit") Object.assign(base, {raw: specs.raw.value, witness: specs.witness.value});
    const task = draftExercise(base, edited);
    exerciseView(task);
    if (!edited && entries.length >= 12) throw new Error("每次课程最多 12 道练习。");
    entries = edited ? entries.map(row => row.id === edited ? task : row) : [...entries, task];
    drawEntries();
    resetTask();
    callbacks.status("练习已更新，保存课程后可开始作答。");
  }, callbacks.status);

  processForm(editor, () => {
    callbacks.save({title: fields.title.value, overview: fields.overview.value, exercises: entries}, selected);
  }, callbacks.status);
  specs.type.addEventListener("change", formFields);
  picker.addEventListener("change", () => select(picker.value));
  id("new").addEventListener("click", () => select(""));
  id("cancel-exercise").addEventListener("click", resetTask);
  id("discard-lesson").addEventListener("click", () => {
    if (selected && window.confirm("移除当前课程？已保存作答仍可复查。")) callbacks.remove(selected);
  });
  id("example").addEventListener("change", () => {
    const item = specimens.find(row => row.id === id("example").value);
    if (item) {
      specs.raw.value = item.raw;
      specs.witness.value = item.witness;
    }
  });
  resetTask();
  drawEntries();
  function useOriginal(seed) {
    resetTask();
    exercise.parentElement.open = true;
    specs.type.value = seed.type;
    specs.title.value = seed.title;
    specs.instruction.value = seed.instruction;
    specs.raw.value = seed.raw;
    specs.witness.value = seed.witness;
    formFields();
    specs.title.focus();
  }
  return {refresh, select, useOriginal};
}

