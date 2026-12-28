import { sourceDay, type EventRow } from "./model";
import { label, type Lang } from "./words";
import { parseDate } from "@internationalized/date";
export function age(birth: string, date: string, l: Lang) {
  if (!birth || birth > date) return label("unknown", l);
  const b = parseDate(birth),
    d = parseDate(date);
  const m = (d.year - b.year) * 12 + d.month - b.month - Number(d.day < b.day);
  return [
    l !== "en" ? Math.floor(m / 12) + " 歲 " + (m % 12) + " 個月" : "",
    l !== "zh-TW" ? Math.floor(m / 12) + " y " + (m % 12) + " mo" : "",
  ]
    .filter(Boolean)
    .join(" / ");
}
export function observations(
  rows: EventRow[],
  l: Lang,
  text: (k: string, v: string) => string = (_, v) => v,
) {
  const t = (k: string) => label(k, l);
  const metrics = [
    ["appetite", "feeding"],
    ["hydration", "hydration"],
    ["activity", "behavior"],
    ["weight", "weight"],
    ["stool", "elimination"],
    ["urine", "elimination"],
  ] as const;
  return metrics.map(([key, cat]) => {
    const entries = rows.flatMap((e) => {
      const d: Record<string, unknown> = e.details;
      let value = "";
      if (
        key === "appetite" &&
        e.category === "symptom" &&
        d.symptomType === "appetiteLoss"
      )
        value = t("appetiteLoss");
      else if (e.category === cat) {
        if (key === "appetite" || key === "activity")
          value = text(key, String(d[key] || ""));
        else if (key === "weight") value = d.weightValue + " " + d.unit;
        else if (key === "hydration")
          value =
            d.amount != null
              ? d.amount + " " + (d.waterUnit || t("unknown"))
              : text("notes", e.notes);
        else if (d.kind === key)
          value =
            [
              d.count ? t("count") + " " + d.count : "",
              text("appearance", String(d.appearance ?? "")),
              text("notes", e.notes),
            ]
              .filter(Boolean)
              .join(" · ") || t(key);
      }
      return value ? [{ e, value, date: sourceDay(e) }] : [];
    });
    return { key, cat, entries, last: entries[0] };
  });
}
