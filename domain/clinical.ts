import { noteConflict } from "./noteReview";
import { linkedMedication } from "./medicationMemory";
import { reportEnglish, type Translate } from "./reportEnglish";
import { orderTime } from "./model";
import { contentNames } from "./observationText";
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
  translate: Translate = (_, v) => v,
) {
  const t = (k: string) => label(k, l);
  const text = (k: string, v: unknown) =>
    l === "en" && typeof v === "string"
      ? translate(
          k,
          v,
          e.category === "medical_visit" ? e.details.clinicName : undefined,
        )
      : String(v);
  const pending = noteConflict(e);
  const result = Object.entries({ ...e.details, notes: pending ? "" : e.notes })
    .filter(
      ([k, v]) =>
        !["relatedEventIds", ...omit].includes(k) &&
        v !== undefined &&
        String(v) !== "",
    )
    .map(([k, v]) =>
      k === "phases" && e.category === "symptom"
        ? (l === "en" ? "Sequence" : "順序") +
          " — " +
          e.details.phases
            ?.map(
              (p) =>
                p.count + " × " + contentNames[p.content][l === "en" ? 1 : 0],
            )
            .join(" → ")
        : k === "intake"
          ? (l === "en" ? "Food eaten" : "吃了什麼") + " — " + text(k, v)
          : t(k) +
            " — " +
            (Object.hasOwn(options, k) ? t(String(v)) : text(k, v)),
    )
    .join(separator);
  return pending
    ? result +
        separator +
        (l === "en"
          ? "Conflicting note withheld. Review the original in the journal."
          : "補充觀察與欄位不符，請回日誌核對原文。")
    : result;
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
    translate?: Translate,
  ): {
    profile: string;
    history: string[];
    visits: string[];
    daily: string[];
    meds: string[][];
    docs: string[];
  };
}
export const clinical: SummaryService = (
  p,
  selected,
  files,
  l,
  mode,
  date,
  translate = reportEnglish,
) => {
  const text: Translate = l === "en" ? translate : (_, v) => v;
  const details = (row: EventRow, omit: string[] = [], separator = " · ") =>
    describe(row, l, omit, separator, text);
  const t = (k: string) => label(k, l);
  const events = new Map(selected.map((e) => [e.id, e]));
  const rows = [...events.values()].sort((a, b) => orderTime(b) - orderTime(a));
  const stamp = (e: EventRow) =>
    wall(e.occurredAt, e.timezone).replace("T", " ") +
    (e.occurredAt.length === 10
      ? l === "en"
        ? " Time not recorded"
        : " 時間未記錄"
      : "") +
    " " +
    e.timezone;
  const daily = observations(rows, l, text).map((m) => {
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
    (p.breed && text("breed", p.breed)) || t("unknown"),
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
    "\n" +
      t("allergies") +
      " — " +
      ((p.allergies && text("allergies", p.allergies)) || t("unknown")),
  ]
    .filter(Boolean)
    .reduce((a, b) => a + (b.startsWith("\n") ? "" : " · ") + b);
  const history = new Map<string, string[]>(),
    visits: string[] = [],
    groups = new Map<string, string[]>();
  for (const e of rows.reverse()) {
    if (e.category === "medical_visit") {
      visits.push(stamp(e) + "\n" + details(e, ["cost", "currency"], "\n"));
      continue;
    }
    if (e.category === "medication") {
      const d = e.details;
      const linked = linkedMedication(e);
      const name = d.drug || linked?.name;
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
        (name && text("drug", name)) || t("unknown"),
        d.dose == null
          ? t("unknown")
          : d.dose + " " + (d.doseUnit || t("insufficient")),
        d.route ? t(d.route) : t("unknown"),
        [
          d.course && text("course", d.course),
          d.frequency && t("frequency") + " " + text("frequency", d.frequency),
          d.period && text("period", d.period),
          d.medicationStatus &&
            t("medicationStatus") +
              " " +
              text("medicationStatus", d.medicationStatus),
        ]
          .filter(Boolean)
          .join(" · ") || t("unknown"),
        "",
      ];
      item[4] +=
        [
          stamp(e),
          details(linked ? { ...e, notes: linked.rest } : e, [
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
    const entryText =
      e.category === "symptom" || e.category === "other"
        ? details(e) +
          (e.category === "symptom" &&
          e.details.symptomType === "vomit" &&
          e.details.phases?.length &&
          !e.details.intake?.trim()
            ? l === "en"
              ? " · Food eaten — Not recorded"
              : " · 吃了什麼 — 未記錄"
            : "")
        : [
            (e.category === "elimination" && e.details.kind) ||
            (e.category === "hydration" && e.details.amount == null)
              ? ""
              : text("notes", e.notes),
            e.category === "behavior" && e.details.unusual
              ? text("unusual", e.details.unusual)
              : "",
            e.category === "elimination" && !e.details.kind
              ? text("appearance", e.details.appearance ?? "")
              : "",
            mode !== "quick"
              ? details(e, [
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
    if (entryText) {
      if (!history.has(day)) history.set(day, []);
      history
        .get(day)!
        .push(stamp(e).slice(11) + " · " + t(e.category) + " · " + entryText);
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
