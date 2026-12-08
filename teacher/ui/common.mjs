import { calendars } from "../../rules/catalog.mjs";

export const id = name => document.getElementById(name);
export const calendarChoices = calendars.map(rule => [rule.id, rule.name]);

export function element(name, content, css) {
  const out = document.createElement(name);
  if (content !== undefined && content !== null) out.textContent = content;
  if (css) out.className = css;
  return out;
}

export function button(title, action) {
  const control = element("button", title, "light");
  control.type = "button";
  control.addEventListener("click", action);
  return control;
}

export function options(node, pairs, value) {
  node.replaceChildren(...pairs.map(([id, label]) => new Option(label, id)));
  if (pairs.some(row => row[0] === value)) node.value = value;
}

export function labeled(name, text, control) {
  const label = element("label", text);
  control.name = name;
  label.append(control);
  return label;
}

export function definitions(node, entries) {
  node.replaceChildren(...entries.flatMap(([label, text]) => [element("dt", label), element("dd", text)]));
}

export function download(text, filename, type) {
  const objectURL = URL.createObjectURL(new Blob([text], {type}));
  const anchor = element("a");
  anchor.href = objectURL;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectURL), 1700);
}

export function article(title, subtitle, controls) {
  const out = element("article", null, "entry");
  out.append(element("h4", title), element("p", subtitle, "quiet"));
  if (controls.length) {
    const panel = element("div", null, "actions");
    panel.append(...controls);
    out.append(panel);
  }
  return out;
}

export function needsNumber(control) {
  if (!control.reportValidity() || !Number.isSafeInteger(control.valueAsNumber)) {
    throw new Error("请填写可用的整数。");
  }
  return control.valueAsNumber;
}

export function processForm(form, task, failure) {
  form.addEventListener("submit", async event => {
    event.preventDefault();
    try {
      await task(form.elements);
    } catch (error) {
      failure(error.message);
    }
  });
}

