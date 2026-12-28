import { contentNames, type Phase } from "./observationText";
import { wall, type EventRow } from "./model";
export function lines(
  total?: number,
  phases: Phase[] = [],
  intake = "",
  appearance = "",
) {
  const sum = phases.reduce((n, p) => n + p.count, 0);
  return [
    "嘔吐 / Vomiting · " +
      (total
        ? total + " 次 / " + total + (total === 1 ? " episode" : " episodes")
        : "未記錄 / Not recorded"),
    ...phases.map(
      (p, i) =>
        i +
        1 +
        ". " +
        p.count +
        " × " +
        contentNames[p.content][0] +
        " / " +
        contentNames[p.content][1],
    ),
    total && sum && sum !== total ? "次數不符，請核對 / Check counts" : "",
    "吃了什麼 / Food eaten · " + (intake.trim() || "未記錄 / Not recorded"),
    appearance ? "外觀原文 / Appearance (original) · " + appearance : "",
  ]
    .filter(Boolean)
    .join("\n");
}
export function handoff(e: EventRow) {
  if (e.category !== "symptom" || e.details.symptomType !== "vomit") return "";
  const d = e.details;
  return (
    wall(e.occurredAt, e.timezone).replace("T", " ") +
    " · " +
    e.timezone +
    "\n" +
    lines(d.count, d.phases, d.intake, d.appearance)
  );
}
