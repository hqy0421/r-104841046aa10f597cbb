import { modulo } from "../rules/catalog.mjs";

const palette = ["#216663", "#a24630", "#3d6796", "#6b5187", "#386241", "#87552d"];

export function ringLayout(periods) {
  let length = 0;
  const spans = periods.map(period => {
    const start = length;
    length += period.days;
    return { period, start, end: length };
  });
  let ordinary = 0;
  return {
    length,
    spans: spans.map(span => ({
      ...span,
      color: span.period.intercalary ? "#bb741e" : palette[ordinary++ % palette.length],
      from: 360 * span.start / length,
      to: 360 * span.end / length,
    })),
  };
}

export function ringPosition(layout, degrees) {
  if (!Number.isFinite(degrees)) return null;
  const dayOffset = modulo(degrees, 360) * layout.length / 360;
  const boundary = Math.round(dayOffset);
  const index = Math.abs(dayOffset - boundary) < 1e-10 && boundary < layout.length
    ? boundary
    : Math.min(layout.length - 1, Math.floor(dayOffset));
  const span = layout.spans.find(candidate => index < candidate.end);
  return span ? { period: span.period.key, day: index - span.start + 1 } : null;
}

export function ringPointer(layout, rect, clientX, clientY) {
  const x = clientX - (rect.left + rect.width / 2);
  const y = clientY - (rect.top + rect.height / 2);
  const radius = Math.hypot(x, y) / (Math.min(rect.width, rect.height) / 2);
  if (radius < 0.62 || radius > 1) return null;
  return ringPosition(layout, Math.atan2(x, -y) * 180 / Math.PI);
}

export function paintRing(element, legend, layout, date, onSelect) {
  const sweep = layout.spans.map(span =>
    `${span.color} ${span.from}deg ${span.to}deg`).join(", ");
  element.style.setProperty("--sweep", `conic-gradient(${sweep})`);
  element.style.setProperty("--marker", `${(date.yearDay + 0.5) * 360 / layout.length}deg`);
  const focused = legend.contains(document.activeElement) ? document.activeElement.dataset.period : null;
  legend.replaceChildren(...layout.spans.map(({ period, color }) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.period = period.key;
    button.className = "period-button";
    button.style.setProperty("--period-color", color);
    button.textContent = `${period.name}${period.intercalary ? "（闰）" : ""} · ${period.days} 日`;
    button.setAttribute("aria-pressed", String(date.period === period.key));
    button.addEventListener("click", () => onSelect(period.key, 1));
    return button;
  }));
  if (focused) [...legend.children].find(button => button.dataset.period === focused)?.focus();
}
