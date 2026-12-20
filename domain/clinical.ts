import {
  options,
  wall,
  sourceDay,
  type EventRow,
  type Pet,
  type FileRow,
} from "./model";
import { label, type Lang } from "./words";
import { age, observations } from "./observations";
export function describe(
  e: EventRow,
  l: Lang,
  omit: string[] = [],
  separator = " · ",
) {
  const t = (k: string) => label(k, l);
  return Object.entries({ ...e.details, notes: e.notes })
    .filter(
      ([k, v]) =>
        !["relatedEventIds", ...omit].includes(k) &&
        v !== undefined &&
        String(v) !== "",
    )
    .map(
      ([k, v]) =>
        t(k) + " — " + (Object.hasOwn(options, k) ? t(String(v)) : String(v)),
    )
    .join(separator);
}
export type Mode = "quick" | "comprehensive" | "episode";
export interface SummaryService {
  (
    p: Pet,
    selected: EventRow[],
    files: FileRow[],
    l: Lang,
    mode: Mode,
    date: string,
  ): {
    profile: string;
    history: string[];
    visits: string[];
    daily: string[];
    meds: string[][];
    docs: string[];
  };
}
export const clinical: SummaryService = (p, selected, files, l, mode, date) => {
  const t = (k: string) => label(k, l);
  const events = new Map(selected.map((e) => [e.id, e]));
  const rows = [...events.values()].sort(
    (a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt),
  );
  const stamp = (e: EventRow) =>
    wall(e.occurredAt, e.timezone).replace("T", " ") + " " + e.timezone;
  const daily = observations(rows, l).map((m) => {
    const list =
      mode === "quick" ? m.entries.slice(0, 1) : [...m.entries].reverse();
    return (
      t(m.key) +
      " — " +
      (list.map((a) => a.value + " (" + stamp(a.e) + ")").join("\n") ||
        t("unknown"))
    );
  });
  const totals = new Map<string, { count: number; missing: boolean }>();
  for (const e of rows)
    if (e.category === "symptom") {
      const key = e.details.symptomType;
      const value = totals.get(key) || { count: 0, missing: false };
      if (e.details.count == null) value.missing = true;
      else value.count += e.details.count;
      totals.set(key, value);
    }
  for (const [k, v] of totals)
    daily.push(
      t(k) +
        " · " +
        t("count") +
        " — " +
        (v.missing ? t("insufficient") : v.count),
    );
  const w = rows.find((e) => e.category === "weight");
  const profile = [
    p.name,
    t(p.species),
    p.breed || t("unknown"),
    t(p.sex || "unknown"),
    "\n" + t("age") + " — " + age(p.birthDate, date, l),
    w
      ? t("weight") +
        " " +
        w.details.weightValue +
        " " +
        w.details.unit +
        " (" +
        sourceDay(w) +
        ")"
      : "",
    "\n" + t("allergies") + " — " + (p.allergies || t("unknown")),
  ]
    .filter(Boolean)
    .reduce((a, b) => a + (b.startsWith("\n") ? "" : " · ") + b);
  const history = new Map<string, string[]>(),
    visits: string[] = [],
    groups = new Map<string, string[]>();
  for (const e of rows.reverse()) {
    if (e.category === "medical_visit") {
      visits.push(stamp(e) + "\n" + describe(e, l, ["cost", "currency"], "\n"));
      continue;
    }
    if (e.category === "medication") {
      const d = e.details;
      const key =
        d.drug && d.course && d.dose != null && d.doseUnit && d.route
          ? JSON.stringify([
              d.drug,
              d.course,
              d.dose,
              d.doseUnit,
              d.route,
              d.frequency,
              d.period,
              d.medicationStatus,
              d.relatedEventIds,
            ])
          : e.id;
      const item = groups.get(key) || [
        d.drug || t("unknown"),
        d.dose == null
          ? t("unknown")
          : d.dose + " " + (d.doseUnit || t("insufficient")),
        d.route ? t(d.route) : t("unknown"),
        [
          d.course,
          d.frequency && t("frequency") + " " + d.frequency,
          d.period,
          d.medicationStatus &&
            t("medicationStatus") + " " + d.medicationStatus,
        ]
          .filter(Boolean)
          .join(" · ") || t("unknown"),
        "",
      ];
      item[4] +=
        [
          stamp(e),
          describe(e, l, [
            "drug",
            "dose",
            "doseUnit",
            "route",
            "course",
            "frequency",
            "period",
            "medicationStatus",
          ]),
        ]
          .filter(Boolean)
          .join(" · ") + "\n";
      groups.set(key, item);
      continue;
    }
    const day = sourceDay(e);
    const text =
      e.category === "symptom" || e.category === "other"
        ? describe(e, l)
        : [
            (e.category === "elimination" && e.details.kind) ||
            (e.category === "hydration" && e.details.amount == null)
              ? ""
              : e.notes,
            e.category === "behavior" ? e.details.unusual : "",
            e.category === "elimination" && !e.details.kind
              ? e.details.appearance
              : "",
            mode !== "quick"
              ? describe(e, l, [
                  "notes",
                  "unusual",
                  "appearance",
                  "activity",
                  "appetite",
                  "weightValue",
                  "unit",
                ])
              : "",
          ]
            .filter(Boolean)
            .join(" · ");
    if (text) {
      if (!history.has(day)) history.set(day, []);
      history
        .get(day)!
        .push(stamp(e).slice(11) + " · " + t(e.category) + " · " + text);
    }
  }
  return {
    profile,
    daily,
    history: [...history].map(([day, v]) => day + "\n" + v.join("\n")),
    visits,
    meds: [...groups.values()],
    docs: files
      .filter((f) => events.has(f.eventId))
      .map(
        (f) =>
          sourceDay(events.get(f.eventId)!) +
          " · " +
          t(f.documentType) +
          " · " +
          f.filename,
      ),
  };
};
