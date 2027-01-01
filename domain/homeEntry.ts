import { careInfo } from "./care";
import { clauses, drafts, entry, measurements, kinds } from "./diary";
import { eventSchema, now, uid, utc, type EventRow, type Pet } from "./model";
import { observation, type Phase } from "./observationText";
import { suggest, abstain, type Intent } from "./suggest";
import { parseVisitNote, vaccineReason } from "./visitNote";
import { label, type Lang } from "./words";

export const homeKinds = [
  ...kinds,
  "medical_visit",
  "medication",
  "other",
] as const;
export type HomeKind = (typeof homeKinds)[number];
export function homeDrafts(
  text: string,
  base: string,
  lang: Lang,
  semantic?: Intent,
  hasFiles = false,
) {
  const fileOnly = hasFiles && !text.trim();
  const care = careInfo(text);
  const medical = care.visit || care.onlyMedication;
  const appearanceNote =
    /^(?:剛剛|剛才|今天|早上|下午|晚上)?又(?:嘔吐|吐)了?(?:[一二兩三四五六七八九十1-9]次)?[，,]這次是([^，,。！？]{1,160})[。]?$/.exec(
      text.trim(),
    );
  const parts = medical || appearanceNote ? [text] : clauses(text);
  if ((!text.trim() && !fileOnly) || parts.length > 10 || text.length > 3000)
    return [];
  const rows = drafts(parts.length > 1 ? parts : [text], base);
  return rows.map((row) => {
    const parsed = parseVisitNote(row.notes);
    const f = parsed.fields;
    const hit = suggest(row.notes, rows.length === 1 ? semantic : undefined);
    const single = careInfo(row.notes);
    let kind: HomeKind = row.kind;
    if (fileOnly) kind = "other";
    else if (care.visit) kind = "medical_visit";
    else if (single.onlyMedication) kind = "medication";
    else if (kind === "unknown" && hit) kind = hit.intent;
    if (!medical && abstain(row.notes) && kind !== "appetiteLoss")
      kind = "unknown";
    const fields = measurements(
      row.notes,
      kind === "medical_visit" || kind === "medication" || kind === "other"
        ? "unknown"
        : kind,
    );
    const phase = observation(row.notes);
    const phases: Phase[] =
      kind === "vomit" && !phase.ambiguous ? phase.phases : [];
    if (kind === "vomit" && phase.ambiguous) kind = "unknown";
    let when = row.when;
    if (
      !when &&
      /今天|today/i.test(row.notes) &&
      !/上午|晚上|早上|中午|下午|凌晨|早晨|morning|night|afternoon|evening|[:：點時]|昨天|昨日|前天|yesterday/i.test(
        row.notes,
      )
    )
      when = base;
    if (f.date) when = f.time ? f.date + "T" + f.time : f.date;
    if (parsed.multiple || (!f.date && /\d{4}[./年-]\d/.test(row.notes)))
      when = "";
    return {
      ...row,
      ...fields,
      kind: kind as HomeKind,
      when,
      phases,
      date: f.date || "",
      multiple: parsed.multiple,
      clinic: f.clinicName || "",
      reason:
        vaccineReason(row.notes) ||
        (care.type
          ? label(care.type, lang)
          : f.reason ||
            (care.prescription ? label("prescriptions", lang) : "")),
      appearance: kind === "vomit" ? (appearanceNote?.[1] ?? "") : "",
      weight: f.weight ? String(f.weight.value) : "",
      weightUnit: f.weight?.unit ?? "kg",
      temperature: f.temperatureC ? String(f.temperatureC) : "",
      treatments: f.treatments || "",
      labText: "",
      prescription: single.prescription,
      medicine: single.medication,
    };
  });
}
export type HomeDraft = ReturnType<typeof homeDrafts>[number];
export function countMismatch(d: HomeDraft) {
  return (
    d.kind === "vomit" &&
    !!d.phases.length &&
    Number(d.count) !== d.phases.reduce((n, p) => n + p.count, 0)
  );
}
export function homeEntries(
  d: HomeDraft,
  pet: Pet,
  tz: string,
  hasFile = false,
): EventRow[] {
  if ((!d.notes.trim() && !hasFile) || d.multiple || countMismatch(d))
    throw Error("invalid");
  const kind = d.kind;
  if (kind !== "medical_visit" && kind !== "medication" && kind !== "other") {
    const e = entry(
      { ...d, kind, notes: d.notes.trim() ? d.notes : "" },
      pet,
      tz,
      hasFile,
    );
    if (
      e.category === "symptom" &&
      kind === "vomit" &&
      (d.phases.length || d.appearance)
    )
      return [
        eventSchema.parse({
          ...e,
          details: {
            ...e.details,
            ...(d.phases.length ? { phases: d.phases } : {}),
            ...(d.appearance ? { appearance: d.appearance } : {}),
          },
        }),
      ];
    return [e];
  }
  const base = {
    petId: pet.id,
    isDemo: pet.isDemo,
    occurredAt: utc(d.when, tz),
    timezone: tz,
    createdAt: now(),
    updatedAt: now(),
  };
  const id = uid();
  if (kind !== "medical_visit")
    return [
      eventSchema.parse({
        ...base,
        id,
        category: kind,
        notes: d.notes,
        details: {},
      }),
    ];
  const rows = [
    eventSchema.parse({
      ...base,
      id,
      category: kind,
      notes: d.notes,
      details: {
        clinicName: d.clinic,
        ...(d.labText ? { laboratoryResults: d.labText } : {}),
        reason: d.reason,
        ...(d.temperature !== ""
          ? { temperatureC: Number(d.temperature) }
          : {}),
        ...(d.prescription.trim() ? { prescriptions: d.prescription } : {}),
        ...(d.treatments.trim() ? { treatments: d.treatments } : {}),
      },
    }),
  ];
  if (d.weight !== "")
    rows.push(
      eventSchema.parse({
        ...base,
        id: uid(),
        category: "weight",
        notes: "",
        details: {
          relatedEventIds: [id],
          weightValue: Number(d.weight),
          unit: d.weightUnit,
        },
      }),
    );
  if (d.medicine.trim())
    rows.push(
      eventSchema.parse({
        ...base,
        id: uid(),
        category: "medication",
        notes: d.medicine,
        details: { relatedEventIds: [id] },
      }),
    );
  return rows;
}
