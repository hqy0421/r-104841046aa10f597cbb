function csvCell(value) {
  let text = String(value ?? "");
  if (typeof value === "string" && /^[=+@-]/.test(text.trimStart())) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

function csvLine(values) {
  return values.map(csvCell).join(",");
}

export function cohortCSV(card, scope = "summary") {
  const heading = ["课程", "修订", "练习", "类型"];
  const detailed = scope === "submissions";
  const lines = [csvLine(detailed ? [...heading, "署名", "作答", "结果", "核对说明"] :
    [...heading, "作答数", "正确数", "常见错答", "错答次数"])];
  for (const task of card.tasks) {
    const lead = [card.title, card.revision, task.title, task.kind];
    if (detailed) {
      for (const attempt of task.submissions) {
        lines.push(csvLine([...lead, attempt.student, attempt.display, attempt.passed ? "正确" : "需复核", attempt.details]));
      }
    } else {
      if (!task.mistakes.length) lines.push(csvLine([...lead, task.total, task.pass, "", 0]));
      for (const miss of task.mistakes) {
        lines.push(csvLine([...lead, task.total, task.pass, miss.label, miss.count]));
      }
    }
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

