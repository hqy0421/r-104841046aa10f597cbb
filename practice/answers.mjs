import { requireRule, yearIndexFor } from "../chronology/dates.mjs";
import { periodsFor } from "../rules/catalog.mjs";
import { integer } from "./exercises.mjs";

export function answerPeriods(id, era, value) {
  const rule = requireRule(id);
  const index = yearIndexFor(rule, era, integer(value, "作答纪年"));
  return periodsFor(rule, index).map(item => ({
    id: item.key,
    label: item.name + (item.intercalary ? "（闰期）" : ""),
    limit: item.days,
  }));
}

export function promptBody(task) {
  const lines = [];
  switch (task.type) {
    case "axis":
      lines.push("起始历法：" + task.sourceName, "给定历日：" + task.source,
        "用 " + task.answerName + " 写出同一轴日对应的历日。");
      break;
    case "year":
      lines.push("历法：" + task.sourceName, "该年的一个历日：" + task.source,
        "判断这一整年有几个期。延长期只算同一期，单独插入的期另算。");
      break;
    case "audit":
      lines.push("原刻：" + task.raw, "独立见证：" + (task.witness || "未提供"),
        "请判断原刻和独立见证之间的核对结果。");
      break;
  }
  if (task.instruction) lines.push(task.instruction);
  return lines;
}

