import { presentation, stepSlide } from "../../practice/projector.mjs";
import { shareDay } from "../../practice/views.mjs";
import { element, id, options, processForm } from "./common.mjs";

function revealLinks(container, links) {
  container.replaceChildren(...links.map(part => {
    const anchor = element("a", part.label);
    anchor.href = shareDay(part.calendar, part.axis);
    anchor.target = "_blank";
    anchor.rel = "noopener";
    return anchor;
  }));
}

function printSpans(container, spans) {
  container.replaceChildren();
  if (!spans) return;
  const listing = element("dl", null, "projector-months");
  for (const row of spans) {
    const arrangement = row.intercalary ? " · 插入" : row.extra ? " · 延长 " + row.extra + " 日" : "";
    listing.append(element("dt", row.name), element("dd", row.days + " 日" + arrangement));
  }
  container.append(listing);
}

export function connectProjector(status) {
  const form = id("talk-form");
  const output = id("projection");
  const revealKey = id("talk-reveal");
  const answer = id("talk-answer");
  const fullscreen = id("talk-full");
  const prior = id("talk-prev");
  const next = id("talk-next");
  let lessons = [];
  let current;
  let selected = 0;
  let revealed = false;

  function paintAnswer(slide) {
    answer.hidden = !revealed;
    revealKey.setAttribute("aria-expanded", String(revealed));
    revealKey.textContent = revealed ? "隐藏解答" : "揭示解答";
    id("talk-proof").replaceChildren(...(revealed ? slide.answer.messages.map(line => element("p", line)) : []));
    printSpans(id("talk-spans"), revealed && slide.answer.spans);
    revealLinks(id("talk-links"), revealed ? slide.answer.links : []);
  }

  function paint() {
    const slide = current.slides[selected];
    id("talk-caption").textContent = current.title + " · r" + current.revision + " · " + (selected + 1) + " / " + current.slides.length;
    id("talk-title").textContent = slide.title;
    id("talk-kind").textContent = slide.kind;
    id("talk-prompt").replaceChildren(...slide.question.map(item => element("p", item)));
    paintAnswer(slide);
    prior.disabled = selected === 0;
    next.disabled = selected === current.slides.length - 1;
    output.hidden = false;
  }

  function move(delta) {
    if (!current) return;
    const target = stepSlide(current, selected, delta);
    if (target === selected) return;
    selected = target;
    revealed = false;
    paint();
  }

  function setFullscreenLabel() {
    fullscreen.textContent = document.fullscreenElement === output ? "退出全屏" : "全屏";
  }

  processForm(form, fields => {
    const chosen = lessons.find(row => row.id === fields.lesson.value);
    if (!chosen) throw new Error("请选择有练习的课程。");
    current = presentation(chosen);
    selected = 0;
    revealed = false;
    paint();
    status("");
  }, status);
  revealKey.addEventListener("click", () => {
    revealed = !revealed;
    paintAnswer(current.slides[selected]);
  });
  next.addEventListener("click", () => move(1));
  prior.addEventListener("click", () => move(-1));
  output.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    move(event.key === "ArrowRight" ? 1 : -1);
  });
  fullscreen.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement === output) await document.exitFullscreen();
      else await output.requestFullscreen();
    } catch {
      status("当前浏览器无法为投屏进入全屏。");
    }
  });
  document.addEventListener("fullscreenchange", setFullscreenLabel);

  return function refresh(source) {
    lessons = source.filter(row => row.exercises.length > 0);
    const select = form.elements.lesson;
    const choices = lessons.map(row => [row.id, row.title + " · r" + row.revision]);
    options(select, [["", "选择课程"], ...choices], select.value);
    form.querySelector("button").disabled = !lessons.length;
  };
}

