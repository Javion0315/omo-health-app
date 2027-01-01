import { z } from "zod";
import {
  parseDateTime,
  toZoned,
  fromDate,
  toCalendarDateTime,
} from "@internationalized/date";
export const zone = z
  .string()
  .max(80)
  .refine((v) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: v });
      return true;
    } catch {
      return false;
    }
  });
export const wall = (iso: string, tz: string) =>
  iso.length === 10
    ? z.iso.date().parse(iso)
    : toCalendarDateTime(fromDate(new Date(iso), tz))
        .toString()
        .slice(0, 16);
export const utc = (local: string, tz: string) =>
  local.length === 10
    ? z.iso.date().parse(local)
    : toZoned(parseDateTime(local), tz, "reject").toDate().toISOString();
// Calendar boundary for display ordering only. Never use it for elapsed time.
export const orderTime = (e: EventRow) =>
  e.occurredAt.length === 10
    ? toZoned(parseDateTime(e.occurredAt + "T00:00"), e.timezone)
        .toDate()
        .getTime()
    : Date.parse(e.occurredAt);
export const now = () => new Date().toISOString();
export const uid = () => crypto.randomUUID();
const iso = z.iso.datetime(),
  id = z.uuid(),
  short = z.string().trim().max(160),
  required = short.min(1),
  note = z.string().max(3000),
  day = z.union([z.iso.date(), z.literal("")]);
const translationEntry = z.strictObject({
  field: z.string().regex(/^[a-zA-Z]{1,64}$/),
  source: z.string().min(1).max(3000),
  clinic: short.optional(),
  english: z.string().trim().min(1).max(4000),
});
export type TranslationEntry = z.infer<typeof translationEntry>;
export function translationKey({
  field,
  source,
  clinic,
}: Omit<TranslationEntry, "english">) {
  return JSON.stringify([
    field,
    source,
    field === "notes" ? clinic : undefined,
  ]);
}
const locationName = z.string().trim().min(1).max(80);
export const locationSchema = z.strictObject({
  country: locationName,
  city: locationName,
});
export const placeSchema = locationSchema.extend({ timezone: zone });
export type Place = z.infer<typeof placeSchema>;
export const residenceSchema = z
  .array(placeSchema.extend({ from: z.iso.date().or(z.literal("")) }))
  .max(100)
  .refine((rows) => new Set(rows.map((r) => r.from)).size === rows.length);
export const petSchema = z.strictObject({
  residences: residenceSchema.optional(),
  id,
  name: required,
  species: z.literal("cat"),
  breed: short,
  translations: z
    .array(translationEntry)
    .max(500)
    .refine(
      (rows) =>
        new Set(rows.map(translationKey)).size === rows.length &&
        JSON.stringify(rows).length <= 250000,
    )
    .optional(),
  sex: z.enum(["", "female", "male"]),
  birthDate: day,
  neuteredStatus: z.enum(["", "yes", "no"]),
  allergies: note,
  medicalHistory: note,
  avatar: z.union([
    z.literal("tabby"),
    z
      .string()
      .max(260000)
      .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/)
      .refine((value) => {
        try {
          return atob(value.slice(23)).endsWith("\xff\xd9");
        } catch {
          return false;
        }
      }),
  ]),
  createdAt: iso,
  updatedAt: iso,
  isDemo: z.boolean(),
});
export type Pet = z.infer<typeof petSchema>;
export function blankPet(): Pet {
  return {
    id: uid(),
    name: "",
    species: "cat",
    breed: "",
    sex: "",
    birthDate: "",
    neuteredStatus: "",
    allergies: "",
    medicalHistory: "",
    avatar: "tabby",
    createdAt: now(),
    updatedAt: now(),
    isDemo: false,
  };
}
export const settings = z.strictObject({
  locale: z.enum(["zh-TW", "en"]),
  displayTimezone: zone,
  demoMode: z.boolean(),
  activePetId: id.optional(),
  schemaVersion: z.literal(11),
  preferences: z.strictObject({
    separateEventIds: z.array(id).max(10000),
    demoEpisodesSeeded: z.boolean().optional(),
  }),
});
export const cats = [
  "symptom",
  "feeding",
  "hydration",
  "elimination",
  "weight",
  "medication",
  "behavior",
  "medical_visit",
  "other",
] as const;
export type Cat = (typeof cats)[number];
export const options = {
  symptomType: [
    "vomit",
    "movement",
    "diarrhea",
    "appetiteLoss",
    "cough",
    "sneeze",
    "other",
  ],
  sex: ["female", "male"],
  neuteredStatus: ["yes", "no"],
  method: ["measured", "estimated"],
  kind: ["urine", "stool"],
  visitType: ["routine", "emergency", "follow", "other"],
  foodType: ["wet", "dry", "other"],
  meal: ["before", "after", "unrelated"],
  currency: ["TWD", "CAD", "USD", "EUR", "JPY", "GBP", "HKD", "AUD"],
  unit: ["kg", "lb", "g"],
  waterUnit: ["ml", "L"],
  foodUnit: ["g", "oz", "can"],
  doseUnit: ["mg", "ml", "tablet", "g", "drop"],
  route: ["oral", "topical", "injection", "other"],
  response: ["yes", "no"],
  documentType: [
    "receipt",
    "prescription",
    "blood",
    "urinalysis",
    "xray",
    "ultrasound",
    "vaccine",
    "clinical",
    "discharge",
    "surgery",
    "referral",
    "other",
  ],
} as const;
const opt = (k: keyof typeof options) => z.enum(options[k]).optional();
const num = z.number().nonnegative().max(1e7).optional(),
  count = z.number().int().positive().max(9999).optional(),
  txt = short.optional(),
  long = note.optional(),
  links = z.array(id).max(500).optional();
const shapes = {
  symptom: {
    symptomType: z.enum(options.symptomType),
    customSymptom: required.optional(),
    count,
    appearance: txt,
    intake: txt,
    phases: z
      .array(
        z.strictObject({
          count: count.unwrap(),
          content: z.enum([
            "undigested",
            "food",
            "liquid",
            "foam",
            "hair",
            "unknown",
          ]),
        }),
      )
      .min(1)
      .max(10)
      .optional(),
    context: txt,
    meal: opt("meal"),
    durationSeconds: num,
    bodyPart: txt,
    response: opt("response"),
  },
  feeding: {
    foodName: txt,
    foodType: opt("foodType"),
    amount: num,
    foodUnit: opt("foodUnit"),
    appetite: txt,
  },
  hydration: {
    amount: num,
    waterUnit: opt("waterUnit"),
    method: opt("method"),
  },
  elimination: { kind: opt("kind"), count, appearance: txt },
  weight: {
    relatedEventIds: z.array(id).max(1).optional(),
    weightValue: z.number().positive().max(100000),
    unit: z.enum(options.unit),
  },
  medication: {
    drug: txt,
    course: txt,
    frequency: txt,
    period: txt,
    medicationStatus: txt,
    dose: num,
    doseUnit: opt("doseUnit"),
    route: opt("route"),
    relatedEventIds: links,
    observed: long,
    suspected: long,
  },
  behavior: { activity: txt, sleep: txt, unusual: long },
  medical_visit: {
    clinicName: required,
    temperatureC: z.number().finite().positive().max(60).optional(),
    country: txt,
    city: txt,
    veterinarianName: txt,
    visitType: opt("visitType"),
    reason: note.trim().min(1),
    veterinaryAssessment: long,
    examinations: long,
    observedSymptoms: long,
    diagnosisStatus: txt,
    confirmedDiagnosis: long,
    suspectedDiagnosis: long,
    laboratoryResults: long,
    imagingResults: long,
    vaccination: long,
    treatments: long,
    prescriptions: long,
    cost: num,
    currency: opt("currency"),
    followUpAt: z.iso.date().optional(),
    careInstructions: long,
    relatedEventIds: links,
  },
  other: { relatedEventIds: links },
};
export function fields(c: Cat, s?: string) {
  return Object.keys(shapes[c]).filter(
    (k) =>
      (c !== "weight" || k !== "relatedEventIds") &&
      (c !== "symptom" ||
        ["symptomType", "context"].includes(k) ||
        (s === "movement"
          ? ["durationSeconds", "bodyPart", "response"]
          : s === "vomit"
            ? ["count", "appearance", "meal"]
            : s === "diarrhea"
              ? ["count", "appearance"]
              : ["count"]
        ).includes(k)),
  );
}
const variant = <C extends Cat>(c: C) =>
  z.strictObject({
    id,
    petId: id,
    category: z.literal(c),
    occurredAt: iso.or(z.iso.date()),
    timezone: zone,
    location: locationSchema.optional(),
    notes: note,
    originalNote: note.optional(),
    createdAt: iso,
    updatedAt: iso,
    isDemo: z.boolean(),
    details: z.strictObject(shapes[c]),
  });
const base = z.discriminatedUnion("category", [
  variant("symptom"),
  variant("feeding"),
  variant("hydration"),
  variant("elimination"),
  variant("weight"),
  variant("medication"),
  variant("behavior"),
  variant("medical_visit"),
  variant("other"),
]);
export const eventSchema = base
  .refine((e) => {
    if (e.category !== "symptom") return e.originalNote === undefined;
    const d = e.details;
    if (d.customSymptom && d.symptomType !== "other") return false;
    if (d.symptomType !== "vomit") return !d.phases && !d.intake;
    return (
      !d.phases ||
      !d.count ||
      d.phases.reduce((n, p) => n + p.count, 0) === d.count
    );
  })
  .refine((e) => e.category !== "weight" || kg(e) <= 50);
export type EventRow = z.infer<typeof base>;
export function kg(e: EventRow): number {
  return e.category === "weight"
    ? e.details.weightValue *
        { kg: 1, g: 0.001, lb: 0.45359237 }[e.details.unit]
    : 0;
}
export const related = (e: EventRow) =>
  "relatedEventIds" in e.details ? e.details.relatedEventIds || [] : [];
export const attachment = z.strictObject({
  id,
  eventId: id,
  filename: z
    .string()
    .min(1)
    .max(240)
    .regex(/^[^/\\\p{Cc}\u202e]+$/u),
  mimeType: required,
  size: z.number().int().positive(),
  blob: z.instanceof(Blob),
  documentType: z.enum(options.documentType),
  createdAt: iso,
  isDemo: z.boolean(),
});
export type FileRow = z.infer<typeof attachment>;
export const MB = 1_000_000;
const formats: Record<string, [string, number, string, number]> = {
  jpg: ["image/jpeg", 10, "ÿØÿ", 0],
  jpeg: ["image/jpeg", 10, "ÿØÿ", 0],
  png: ["image/png", 10, "\x89PNG\r\n\x1a\n", 0],
  webp: ["image/webp", 10, "WEBP", 8],
  mp4: ["video/mp4", 50, "ftyp", 4],
  mov: ["video/quicktime", 50, "ftyp", 4],
  webm: ["video/webm", 50, "\x1aEß£", 0],
  pdf: ["application/pdf", 20, "%PDF-", 0],
};
export async function checkFile(f: FileRow) {
  attachment.parse(f);
  await checkBytes(f);
}
export async function checkBytes(
  f: Pick<FileRow, "filename" | "mimeType" | "blob" | "size">,
) {
  const fmt = formats[f.filename.split(".").pop()!.toLowerCase()];
  if (
    !f.filename.includes(".") ||
    !Array.isArray(fmt) ||
    f.mimeType !== fmt[0] ||
    f.blob.type !== fmt[0] ||
    f.size !== f.blob.size
  )
    throw Error("format");
  if (f.size > fmt[1] * MB) throw Error("limit");
  const bytes = String.fromCharCode(
    ...new Uint8Array(await f.blob.slice(0, 24).arrayBuffer()),
  );
  if (
    !bytes.startsWith(fmt[2], fmt[3]) ||
    (fmt[2] === "WEBP" && !bytes.startsWith("RIFF")) ||
    /ftyp(heic|heix|mif1|avif)/.test(bytes)
  )
    throw Error("format");
}
export function filterRows(
  rows: EventRow[],
  from = "",
  to = "",
  cat = "",
  clinic = "",
) {
  return rows
    .filter((e) => {
      const d = wall(e.occurredAt, e.timezone).slice(0, 10);
      return (
        (!from || d >= from) &&
        (!to || d <= to) &&
        (!cat || cat === e.category) &&
        (!clinic ||
          (e.category === "medical_visit" && e.details.clinicName === clinic))
      );
    })
    .sort((a, b) => orderTime(b) - orderTime(a));
}

export const episodeSchema = z
  .strictObject({
    id,
    petId: id,
    title: required,
    description: note,
    startDate: z.iso.date(),
    endDate: day,
    status: z.enum(["ongoing", "improving", "closed"]),
    relatedEventIds: z.array(id).max(10000),
    ownerNotes: note,
    createdAt: iso,
    updatedAt: iso,
  })
  .refine((e) => !e.endDate || e.endDate >= e.startDate);
export type Episode = z.infer<typeof episodeSchema>;
export const sourceDay = (e: EventRow) =>
  wall(e.occurredAt, e.timezone).slice(0, 10);
export const today = () =>
  wall(now(), Intl.DateTimeFormat().resolvedOptions().timeZone).slice(0, 10);
