<script setup lang="ts">
import { residence, locationOf, deviceZone } from "../../domain/places";
import type { Place } from "../../domain/model";
import { documentKind, type HomeFile } from "../../domain/homeFiles";
import { inspectReports } from "../../infrastructure/visitReports";
import LabReview from "./LabReview.vue";
import ReportHint from "./ReportHint.vue";
import EntryWhen from "./EntryWhen.vue";
import { cloud } from "../../infrastructure/cloud";
import { smallerPhoto } from "../../infrastructure/photo";
const compact = ref(false);
import {
  symptomDraft,
  recentSymptoms,
  overview,
  measurements,
} from "../../domain/diary";
import type { suggest } from "../../domain/suggest";
import { Upload, Camera, Trash2, ArrowLeft } from "@lucide/vue";
import { careInfo, purposes } from "../../domain/care";
import { vaccineReason, type VisitDraft } from "../../domain/visitNote";
import { icons, useHealth, repo } from "../store";
import {
  options,
  fields,
  cats,
  eventSchema,
  wall,
  utc,
  now,
  uid,
  checkFile,
  MB,
  type EventRow,
  sourceDay,
  type Cat,
  type FileRow,
} from "../../domain/model";
const props = defineProps<{ id: string; medical: boolean }>();
const s = useHealth(),
  { t, tr } = s,
  query = useRoute().query;
const old = s.rows.find((e) => e.id === props.id);
const rowId = old?.id || uid(),
  category = ref<Cat>(
    old?.category ||
      (props.medical
        ? "medical_visit"
        : cats.find((k) => k === query.cat) || "symptom"),
  );
const timezone = ref(
    old?.timezone || residence(s.pet!)?.timezone || deviceZone(),
  ),
  local = ref(wall(old?.occurredAt || now(), timezone.value)),
  notes = ref(old?.notes || "");
const placeOverride = ref<Place | null>();
const placeDefault = computed(() =>
  old
    ? old.location
      ? { ...old.location, timezone: old.timezone }
      : undefined
    : residence(s.pet!, local.value),
);
const eventPlace = computed(() =>
  placeOverride.value === undefined ? placeDefault.value : placeOverride.value,
);
watch(
  [() => eventPlace.value?.timezone, placeOverride],
  () => {
    timezone.value =
      eventPlace.value?.timezone ?? old?.timezone ?? deviceZone();
  },
  { flush: "sync" },
);
const defaults: Record<string, Record<string, string>> = {
  elimination:
    query.kind === "urine" || query.kind === "stool"
      ? { kind: query.kind }
      : {},
  weight: { unit: "kg" },
  symptom: { symptomType: "vomit" },
  hydration: { waterUnit: "ml" },
  feeding: { foodUnit: "g" },
};
import {
  observation,
  contentNames,
  type Phase,
} from "../../domain/observationText";
import { lines } from "../../domain/handoff";
const phases = ref<Phase[]>(
  old?.category === "symptom" ? structuredClone(old.details.phases ?? []) : [],
);
const intake = ref(
  old?.category === "symptom" ? (old.details.intake ?? "") : "",
);
const mismatch = computed(
  () =>
    vomit.value &&
    !!phases.value.length &&
    !!d.value.count &&
    Number(d.value.count) !== phases.value.reduce((n, p) => n + p.count, 0),
);
type Values = Record<string, string | number | string[] | undefined>;
const drafts = reactive<Partial<Record<Cat, Values>>>({
  ...defaults,
  [category.value]: old
    ? (Object.fromEntries(
        Object.entries(structuredClone(old.details)).filter(
          ([k]) => k !== "phases" && k !== "intake",
        ),
      ) as Values)
    : defaults[category.value] || {},
});
const d = computed(
  () => drafts[category.value] ?? (drafts[category.value] = {}),
);
const vomit = computed(
  () => category.value === "symptom" && d.value.symptomType === "vomit",
);
function appendAppearance(value: string) {
  const before = String(d.value.appearance || "");
  const next = [before, value].filter(Boolean).join(" · ");
  if (next.length > 160) {
    s.error = "invalid";
    return;
  }
  d.value.appearance = next;
}
const files = ref<FileRow[]>(structuredClone(s.files(rowId))),
  loading = ref(false);
const keys = computed(() =>
  fields(category.value, String(d.value.symptomType)),
);
const custom = ref(
  old?.category === "symptom" ? old.details.customSymptom || "" : "",
);
const optionsUsed = computed(() => [
  ...new Set(
    s.rows.flatMap((e) =>
      e.category === "symptom" &&
      e.details.customSymptom &&
      !/^(?:未公開|未記錄|未確認|未知|不詳|not shared|unknown|not recorded)(?:\s*\/\s*(?:not shared|unknown|not recorded|unconfirmed))?$/i.test(
        e.details.customSymptom.trim(),
      )
        ? [e.details.customSymptom.trim()]
        : [],
    ),
  ),
]);
const combine = ref(false),
  clinic = ref(""),
  care = ref(""),
  visitReason = ref(""),
  visitWeight = ref<number | string>(""),
  temp = ref<number | string>(""),
  visitKind = ref("");
const isVisit = computed(() => category.value === "medical_visit");
const careEntry = ref(!old && (props.medical || query.cat === "medication"));
const careDraft = computed(() => careInfo(notes.value));
const manualMode = ref(query.cat === "medication");
const medicine = ref("");
const showCare = ref(false);
const advanced = ref("");
const touched = reactive(new Set<string>());
function chooseMode(meds: boolean) {
  manualMode.value = true;
  category.value = meds ? "medication" : "medical_visit";
  if (!meds) arrangeCare();
}
function chooseReason(reason: string) {
  chooseMode(false);
  touched.add("reason");
  d.value.reason = reason;
}
function arrangeCare() {
  if (!careEntry.value || imported.value) return;
  const info = careDraft.value;
  if (
    !manualMode.value &&
    !touched.size &&
    !showCare.value &&
    !expanded.value &&
    !files.value.length &&
    !pasted.value
  )
    category.value = info.onlyMedication ? "medication" : "medical_visit";
  const parsed = carePreview.value!;
  if (!touched.has("when")) {
    const { date, time } = parsed.fields;
    local.value = date
      ? time
        ? date + "T" + time
        : date
      : time
        ? initialWhen.slice(0, 11) + time
        : initialWhen;
  }
  if (!isVisit.value) return;
  const f = parsed.multiple ? {} : parsed.fields;
  const auto: Values = {
    clinicName: f.clinicName,
    temperatureC: f.temperatureC,
    treatments: f.treatments,
    reason:
      vaccineReason(notes.value) ||
      (info.type
        ? t(info.type)
        : f.reason || (info.prescription ? t("prescriptions") : undefined)),
    prescriptions: info.prescription || undefined,
  };
  for (const [k, v] of Object.entries(auto))
    if (!touched.has(k)) d.value[k] = v;
  if (!touched.has("weight")) {
    visitWeight.value = f.weight?.value ?? "";
    visitUnit.value = f.weight?.unit ?? "kg";
  }
  if (!touched.has("medicine")) medicine.value = info.medication;
}
watch(notes, arrangeCare);
function openCare() {
  careEntry.value = true;
  composing.value = true;
  category.value = "medical_visit";
  arrangeCare();
}
const careExtras = computed(() => showCare.value || imported.value);
const showMeasurements = computed(
  () =>
    !careEntry.value ||
    careExtras.value ||
    touched.has("weight") ||
    visitWeight.value !== "",
);
const carePreview = computed(() =>
  careEntry.value && !imported.value
    ? s.parseVisitNote(notes.value)
    : undefined,
);
const multipleDates = computed(() => !!carePreview.value?.multiple);
const withVisit = computed(
  () =>
    isVisit.value ||
    (!old && combine.value && ["weight", "symptom"].includes(category.value)),
);
const pasted = ref(""),
  imported = ref(false),
  visitDate = ref(""),
  visitTime = ref(""),
  visitUnit = ref("kg");
const initialWhen = local.value;
const occupied = computed(() => ({
  ...d.value,
  weight: visitWeight.value,
  notes: notes.value,
  kind: visitKind.value,
  date: imported.value ? visitDate.value : local.value !== initialWhen,
  time: imported.value ? visitTime.value : local.value !== initialWhen,
}));
watch(
  [visitDate, visitTime],
  () => {
    if (imported.value)
      local.value =
        visitDate.value && visitTime.value
          ? visitDate.value + "T" + visitTime.value
          : visitDate.value;
  },
  { flush: "sync" },
);
function applyVisit(f: VisitDraft & { notes?: string; kind?: string }) {
  const [date, time] = local.value.split("T");
  const keep = local.value !== initialWhen;
  const day = f.date ?? (imported.value ? visitDate.value : keep ? date : "");
  const at = f.time ?? (imported.value ? visitTime.value : keep ? time : "");
  imported.value = true;
  visitDate.value = day || "";
  visitTime.value = at || "";
  local.value = day && at ? day + "T" + at : day || "";
  for (const key of [
    "reason",
    "observedSymptoms",
    "treatments",
    "clinicName",
    "temperatureC",
  ] as const)
    if (f[key] !== undefined) d.value[key] = f[key];
  if (f.weight) {
    visitWeight.value = f.weight.value;
    visitUnit.value = f.weight.unit;
  }
  if (f.notes) notes.value = f.notes;
  if (f.kind) visitKind.value = f.kind;
  pasted.value = "";
}
const visitId = ref(
  old?.category === "weight" ? old.details.relatedEventIds?.[0] || "" : "",
);
const visits = computed(() =>
  s.rows.filter(
    (e) =>
      e.category === "medical_visit" &&
      (sourceDay(e) === local.value.slice(0, 10) || visitId.value === e.id),
  ),
);
const other = computed(
  () =>
    (category.value === "symptom" && d.value.symptomType === "other") ||
    (withVisit.value &&
      category.value !== "symptom" &&
      visitKind.value === "other"),
);
const numeric = [
  "temperatureC",
  "amount",
  "count",
  "durationSeconds",
  "weightValue",
  "dose",
  "cost",
];
const resultFields = [
  "veterinaryAssessment",
  "observedSymptoms",
  "diagnosisStatus",
  "confirmedDiagnosis",
  "suspectedDiagnosis",
  "laboratoryResults",
  "imagingResults",
];
const previousFields = computed(() =>
  resultFields.filter((k) => d.value[k] !== undefined),
);
const large = [
  "vaccination",
  "reason",
  "observed",
  "suspected",
  "unusual",
  "examinations",
  "treatments",
  "prescriptions",
  "careInstructions",
];
const opts = (k: string) =>
  Object.hasOwn(options, k) ? options[k as keyof typeof options] : undefined;
const relations = computed(() =>
  s.rows.filter(
    (e) =>
      e.category ===
      (category.value !== "medical_visit" ? "medical_visit" : "symptom"),
  ),
);
const recent = computed(() =>
  recentSymptoms(s.rows, local.value, timezone.value),
);
const omit = ref<string[]>([]);
const chosenRecent = computed(() =>
  recent.value.filter((e) => !omit.value.includes(e.id)),
);
const clinics = computed(() =>
  [
    ...new Set(
      s.rows.flatMap((e) =>
        e.category === "medical_visit" ? [e.details.clinicName] : [],
      ),
    ),
  ].slice(0, 3),
);
function useRecent() {
  touched.add("reason");
  d.value.reason = overview(chosenRecent.value, s.lang);
  d.value.relatedEventIds = [
    ...new Set([
      ...(Array.isArray(d.value.relatedEventIds)
        ? d.value.relatedEventIds
        : []),
      ...chosenRecent.value.map((e) => e.id),
    ]),
  ];
}
const required = (k: string) =>
  k === "reason"
    ? !visitKind.value
    : ["clinicName", "weightValue", "unit", "symptomType"].includes(k);
const router = useRouter();
const back = props.medical ? "/medical" : "/records";
function returnToSource() {
  const previous = window.history.state?.back;
  if (
    old &&
    typeof previous === "string" &&
    /^(?:\/|\/(?:records|medical|timeline|vet-visit)\/?)(?:[?#].*)?$/.test(
      previous,
    )
  ) {
    router.back();
  } else router.replace(back);
}
const reports = shallowReactive(new Map<string, HomeFile>());
const labResults = reactive(new Map<string, string>());
const pendingLabs = reactive(new Set<string>());
function setPending(id: string, pending: boolean) {
  if (pending) pendingLabs.add(id);
  else pendingLabs.delete(id);
}
const combinedLabs = computed(() =>
  [
    String(d.value.laboratoryResults ?? ""),
    ...files.value.map((f) => labResults.get(f.id)),
  ]
    .filter(Boolean)
    .join("\n"),
);
const labBlocked = computed(
  () =>
    isVisit.value && (pendingLabs.size > 0 || combinedLabs.value.length > 3000),
);
function acceptLab(
  file: FileRow,
  text: string,
  fields: NonNullable<HomeFile["report"]>,
) {
  labResults.set(file.id, text);
  if (!text) return;
  fillReport({ file, target: 0, report: fields });
  if (!d.value.reason && !touched.has("reason"))
    d.value.reason = tr("檢查報告", "Laboratory report");
}
function fillReport(info: HomeFile) {
  const r = info.report;
  if (!r || !isVisit.value) return;
  for (const k of ["clinicName", "reason", "temperatureC"] as const) {
    if (
      r[k] !== undefined &&
      !touched.has(k) &&
      (d.value[k] == null || d.value[k] === "")
    ) {
      d.value[k] = r[k];
      touched.add(k);
    }
  }
  if (!old && r.weight && visitWeight.value === "" && !touched.has("weight")) {
    visitWeight.value = r.weight.value;
    visitUnit.value = r.weight.unit;
    touched.add("weight");
  }
  if (
    !old &&
    r.date &&
    !touched.has("when") &&
    !imported.value &&
    local.value === initialWhen &&
    !carePreview.value?.fields.date &&
    !carePreview.value?.fields.time
  ) {
    local.value = r.date + (r.time ? "T" + r.time : "");
    touched.add("when");
  }
  if (imported.value && r.date && !visitDate.value && !touched.has("when")) {
    visitDate.value = r.date;
    if (!visitTime.value && r.time) visitTime.value = r.time;
    touched.add("when");
  }
}
function removeVisitFile(i: number) {
  const f = files.value[i];
  if (f) reports.delete(f.id);
  files.value.splice(i, 1);
}
async function attach(list: FileList | null) {
  if (!list || loading.value) return;
  const input = Array.from(list);
  loading.value = true;
  s.error = "";
  try {
    let total = [
      ...s.data.files.filter((f) => f.eventId !== rowId),
      ...files.value,
    ].reduce((a, f) => a + f.size, 0);
    if (input.length + files.value.length > 10) throw Error("limit");
    const batch: FileRow[] = [];
    for (const source of input) {
      const file =
        cloud && compact.value && !vomit.value && !isVisit.value && !query.doc
          ? await smallerPhoto(source)
          : source;
      total += file.size;
      if (total > 100 * MB) throw Error("limit");
      const f: FileRow = {
        id: uid(),
        eventId: rowId,
        filename: file.name,
        mimeType: file.type,
        size: file.size,
        blob: file,
        documentType: isVisit.value ? documentKind(file.name) : "other",
        createdAt: now(),
        isDemo: s.pet!.isDemo,
      };
      await checkFile(f);
      batch.push(f);
    }
    if (isVisit.value) {
      const docs = batch.map((file) => ({ file, target: 0 }));
      await inspectReports(docs);
      for (const info of docs) reports.set(info.file.id, info);
    }
    files.value.push(...batch);
  } catch (e) {
    s.error = e instanceof Error && e.message === "limit" ? "limit" : "format";
  } finally {
    loading.value = false;
  }
}
function pick(event: Event) {
  const el = event.target as HTMLInputElement;
  attach(el.files);
  el.value = "";
}
async function save() {
  if (
    s.busy ||
    loading.value ||
    labBlocked.value ||
    pasted.value.trim() ||
    mismatch.value ||
    multipleDates.value
  )
    return;
  const origin = router.currentRoute.value.fullPath;
  try {
    const occurredAt =
      old &&
      timezone.value === old.timezone &&
      local.value === wall(old.occurredAt, old.timezone)
        ? old.occurredAt
        : utc(local.value, timezone.value);
    const details: Record<string, unknown> = Object.fromEntries(
      keys.value
        .filter((k) => d.value[k] !== undefined && d.value[k] !== "")
        .map((k) => [k, d.value[k]]),
    );
    if (isVisit.value && combinedLabs.value)
      details.laboratoryResults = combinedLabs.value;
    if (category.value === "symptom" && other.value && custom.value.trim())
      details.customSymptom = custom.value.trim();
    if (category.value === "weight" && !withVisit.value && visitId.value)
      details.relatedEventIds = [visitId.value];
    const companions: EventRow[] = [];
    if (withVisit.value) {
      const medical = category.value === "medical_visit";
      const visit = medical ? rowId : uid();
      const base = {
        occurredAt,
        timezone: timezone.value,
        ...(eventPlace.value ? { location: locationOf(eventPlace.value) } : {}),
        petId: s.pet!.id,
        isDemo: s.pet!.isDemo,
        notes: "",
        createdAt: now(),
        updatedAt: now(),
      };
      const kind =
        category.value === "symptom"
          ? String(d.value.symptomType)
          : visitKind.value;
      const reason =
        kind === "other"
          ? custom.value.trim() || t("other")
          : kind
            ? t(kind)
            : "";
      const v: Record<string, unknown> = medical
        ? details
        : {
            clinicName: clinic.value.trim(),
            reason: visitReason.value.trim() || reason,
            ...(care.value.trim() ? { treatments: care.value.trim() } : {}),
            ...(temp.value !== "" ? { temperatureC: Number(temp.value) } : {}),
          };
      if (!String(v.reason ?? "").trim()) v.reason = reason;
      if (kind) {
        const id = category.value === "symptom" ? rowId : uid();
        if (category.value !== "symptom")
          companions.push(
            eventSchema.parse({
              ...base,
              id,
              category: "symptom",
              details: {
                symptomType: kind,
                ...(other.value && custom.value.trim()
                  ? { customSymptom: custom.value.trim() }
                  : {}),
              },
            }),
          );
        v.relatedEventIds = [
          ...new Set([
            ...(Array.isArray(v.relatedEventIds) ? v.relatedEventIds : []),
            id,
          ]),
        ];
      }
      if (medical && !old && medicine.value.trim()) {
        companions.push(
          eventSchema.parse({
            ...base,
            id: uid(),
            category: "medication",
            notes: medicine.value.trim(),
            details: { relatedEventIds: [visit] },
          }),
        );
      }
      if (category.value === "weight") details.relatedEventIds = [visit];
      else if (visitWeight.value !== "")
        companions.push(
          eventSchema.parse({
            ...base,
            id: uid(),
            category: "weight",
            details: {
              unit: visitUnit.value,
              weightValue: Number(visitWeight.value),
              relatedEventIds: [visit],
            },
          }),
        );
      if (!medical)
        companions.push(
          eventSchema.parse({
            ...base,
            id: visit,
            category: "medical_visit",
            details: v,
          }),
        );
    }
    if (vomit.value) {
      if (phases.value.length) details.phases = phases.value;
      if (intake.value.trim()) details.intake = intake.value.trim();
    }
    if (
      !Object.keys(details).some(
        (k) => !["foodUnit", "waterUnit", "relatedEventIds"].includes(k),
      ) &&
      !notes.value.trim() &&
      !files.value.length
    )
      throw Error();
    const e = eventSchema.parse({
      id: rowId,
      category: category.value,
      occurredAt,
      timezone: timezone.value,
      ...(eventPlace.value ? { location: locationOf(eventPlace.value) } : {}),
      notes: notes.value,
      ...(old?.originalNote !== undefined
        ? { originalNote: old.originalNote }
        : {}),
      details,
      createdAt: old?.createdAt || now(),
      updatedAt: now(),
      isDemo: s.pet!.isDemo,
      petId: s.pet!.id,
    });
    if (query.doc && !files.value.length) throw Error();
    const ep = !old && typeof query.ep === "string" ? query.ep : undefined;
    const saved = await s.saveRecord(
      e,
      files.value,
      ep,
      companions,
      () => {
        dirty.value = false;
      },
      old ? undefined : ep ? "/timeline?ep=" + ep : "/timeline?view=all",
    );
    if (old && saved && router.currentRoute.value.fullPath === origin)
      returnToSource();
  } catch {
    s.error = "invalid";
  }
}
function erase() {
  if (!s.busy && !loading.value && confirm(t("sure")))
    s.run(
      async () => {
        await repo.delete(rowId);
        dirty.value = false;
      },
      "/timeline?view=all",
      "deleted",
    );
}

const expanded = ref((!!old && !isVisit.value) || !!query.doc),
  dirty = ref(false);
watch(
  [
    local,
    timezone,
    placeOverride,
    notes,
    drafts,
    files,
    category,
    phases,
    intake,
    custom,
    combine,
    clinic,
    care,
    visitReason,
    pasted,
    visitDate,
    visitTime,
    visitUnit,
    visitWeight,
    temp,
    visitKind,
    medicine,
    visitId,
  ],
  () => (dirty.value = true),
  { deep: true },
);
const guard = () => !dirty.value || confirm(t("discard"));
onBeforeRouteUpdate(guard);
onBeforeRouteLeave(guard);
function unload(e: BeforeUnloadEvent) {
  if (dirty.value) e.preventDefault();
}
onMounted(() => window.addEventListener("beforeunload", unload));
onUnmounted(() => window.removeEventListener("beforeunload", unload));
const menu = !old && !props.medical && !query.cat && props.id === "new";
const composing = ref(false);
const quickSymptom = computed(() => !old && category.value === "symptom");
const manualType = ref(false),
  manualCount = ref(false),
  manualSequence = ref(false);
const sequenceOpen = ref(false);
const quickReview = computed(
  () =>
    quickSymptom.value &&
    notes.value.trim() &&
    !other.value &&
    !withVisit.value &&
    !expanded.value &&
    !sequenceOpen.value &&
    !mismatch.value &&
    !files.value.length &&
    !pasted.value.trim() &&
    symptomDraft(notes.value)?.kind === d.value.symptomType,
);
const phaseSummary = computed(() =>
  phases.value
    .map(
      (p) =>
        p.count +
        tr(" 次", " ×") +
        " " +
        tr(contentNames[p.content][0], contentNames[p.content][1]),
    )
    .join(" → "),
);
function updateSymptom() {
  if (!quickSymptom.value || (menu && !composing.value)) return;
  const value = notes.value.trim();
  const draft = value ? symptomDraft(value) : undefined;
  const edited =
    manualCount.value ||
    manualSequence.value ||
    custom.value ||
    d.value.appearance ||
    intake.value ||
    files.value.length;
  if (!manualType.value && !edited)
    d.value.symptomType = draft?.kind ?? (value ? "other" : "vomit");
  const matches = draft && draft.kind === d.value.symptomType;
  if (!manualCount.value) d.value.count = matches ? draft.count : undefined;
  if (!manualSequence.value) phases.value = matches ? draft.phases : [];
}
watch(notes, updateSymptom);
function manualSymptomType() {
  manualType.value = true;
  if (!manualCount.value) d.value.count = undefined;
  if (!manualSequence.value) phases.value = [];
  updateSymptom();
}
watch(mismatch, (diff) => {
  if (diff) sequenceOpen.value = true;
});
function clearSequence() {
  manualSequence.value = true;
  phases.value = [];
  sequenceOpen.value = false;
}
function review(result?: ReturnType<typeof suggest>) {
  category.value = result?.category ?? "other";
  drafts[category.value] = {
    ...defaults[category.value],
    ...result?.details,
  };
  if (result && result.intent !== "vomit") {
    const { count, amount, unit } = measurements(notes.value, result.intent);
    if (count) d.value.count = Number(count);
    if (amount) {
      d.value[result.category === "weight" ? "weightValue" : "amount"] =
        Number(amount);
      d.value[
        result.category === "weight"
          ? "unit"
          : result.category === "feeding"
            ? "foodUnit"
            : "waterUnit"
      ] = unit;
    }
  }
  if (result?.intent === "vomit") {
    const info = observation(notes.value);
    if (!info.ambiguous) {
      d.value.count = info.total;
      phases.value = info.phases;
    }
  }
  expanded.value = category.value !== "symptom";
  composing.value = true;
  nextTick(() => categoryInput.value?.focus());
}
const categoryInput = ref<HTMLSelectElement>();
const choices = [
  "symptom",
  "feeding",
  "hydration",
  "weight",
  "stool",
  "urine",
  "behavior",
  "medical_visit",
  "document",
  "other",
];
function target(k: string) {
  const cat =
    k === "urine" || k === "stool"
      ? "elimination"
      : k === "document"
        ? "other"
        : k;
  return {
    path: k === "medical_visit" ? "/medical/new" : "/records/new",
    query: {
      cat,
      kind: cat === "elimination" ? k : undefined,
      doc: k === "document" ? "1" : undefined,
      ep: query.ep,
    },
  };
}
function visibleField(k: string) {
  if (!careEntry.value) return expanded.value || !extra(k);
  if (!isVisit.value)
    return (
      k === "drug" ||
      (d.value[k] != null && d.value[k] !== "") ||
      (expanded.value && advanced.value === k)
    );
  if (["clinicName", "reason"].includes(k)) return true;
  if (["temperatureC", "treatments", "prescriptions"].includes(k))
    return careExtras.value || !!d.value[k] || touched.has(k);
  return (
    (d.value[k] != null && d.value[k] !== "") ||
    (expanded.value && advanced.value === k)
  );
}
const extra = (k: string) =>
  ![
    "symptomType",
    "appearance",
    "count",
    "amount",
    "foodUnit",
    "waterUnit",
    "weightValue",
    "unit",
    "kind",
    "appetite",
    "activity",
    "drug",
    "dose",
    "doseUnit",
    "clinicName",
    "temperatureC",
    "treatments",
    "reason",
    "foodName",
  ].includes(k);
</script>
<template>
  <section class="narrow">
    <button
      type="button"
      class="textlink"
      :disabled="s.busy || loading"
      @click="returnToSource"
    >
      <ArrowLeft />{{
        old ? tr("返回上一頁", "Back") : t(isVisit ? "medical" : "records")
      }}
    </button>
    <h1 class="my-5">
      {{
        old
          ? t("edit") + " · " + s.title(old)
          : careEntry
            ? tr("就醫與用藥", "Visits & meds")
            : query.doc
              ? t("document")
              : t("add")
      }}
    </h1>
    <QuickNote
      v-if="menu && !composing"
      v-model="notes"
      @review="review"
      @care="openCare"
    />
    <BatchNote
      v-if="
        menu &&
        !composing &&
        !query.ep &&
        notes.trim() &&
        !careDraft.visit &&
        !careDraft.onlyMedication
      "
      :notes="notes"
      @saved="dirty = false"
    />
    <div v-if="menu && !composing" class="choices">
      <NuxtLink
        v-for="k in choices"
        :key="k"
        :to="target(k)"
        custom
        v-slot="{ href, navigate }"
      >
        <a
          :href="href ?? undefined"
          @click="
            k === 'medical_visit' && notes.trim()
              ? ($event.preventDefault(), openCare())
              : navigate($event)
          "
          ><i :class="target(k).query.cat"
            ><component :is="icons[target(k).query.cat as Cat]" /></i
          >{{
            k === "medical_visit" ? tr("就醫與用藥", "Visits & meds") : t(k)
          }}</a
        ></NuxtLink
      >
    </div>
    <p v-else-if="!old && id !== 'new'">{{ t("empty") }}</p>
    <form v-else class="panel" :inert="!!s.operation" @submit.prevent="save">
      <details
        class="assist mb-5"
        v-if="repo.trial && old && s.originals.get(old.id)"
      >
        <summary>{{ tr("查看公開原文", "View original shared text") }}</summary>
        <p style="white-space: pre-wrap; overflow-wrap: anywhere">
          {{ s.originals.get(old.id) }}
        </p>
      </details>
      <section v-if="careEntry" class="care-note">
        <label
          >{{
            isVisit
              ? tr(
                  "就醫筆記（選填） · 今天做了什麼？",
                  "Visit note (optional) · What happened?",
                )
              : tr("今天做了什麼？", "What happened?")
          }}
          <textarea
            v-model="notes"
            rows="2"
            maxlength="3000"
            autocomplete="off"
            spellcheck="false"
            :placeholder="
              tr(
                isVisit
                  ? '例如：到松林動物醫院回診，體重 4.2 kg。醫師說檢查結果下週再確認。'
                  : '例如：晚上餵藥一次',
                isVisit
                  ? 'Pine Clinic follow-up, 4.2 kg. The vet said results are due next week.'
                  : 'One dose this evening',
              )
            "
          />
        </label>
        <div class="purpose">
          <button
            v-for="k in purposes"
            :key="k"
            type="button"
            class="outline"
            :aria-pressed="isVisit && d.reason === t(k)"
            @click="chooseReason(t(k))"
          >
            {{ t(k) }}
          </button>
          <button
            type="button"
            class="outline"
            :disabled="imported || !!pasted.trim()"
            :aria-pressed="!isVisit"
            @click="chooseMode(isVisit)"
          >
            {{
              isVisit
                ? tr("只記用藥", "Meds only")
                : tr("改記就醫", "Record visit")
            }}
          </button>
        </div>
        <div
          role="status"
          class="care-overview"
          v-if="!isVisit || d.reason || d.clinicName"
        >
          <strong>{{
            isVisit ? d.reason || t("medical_visit") : t("medication")
          }}</strong>
          <span v-if="isVisit && d.clinicName"> · {{ d.clinicName }}</span>
          <span v-if="!isVisit && d.drug"> · {{ d.drug }}</span>
          <div v-if="local">
            {{ local.replace("T", " ")
            }}<span v-if="isVisit && visitWeight !== ''">
              · {{ visitWeight }} {{ visitUnit }}</span
            ><span v-if="isVisit && d.temperatureC">
              · {{ d.temperatureC }} °C</span
            >
          </div>
          <div v-if="isVisit && d.prescriptions">
            {{ t("prescriptions") }} · {{ d.prescriptions }}
          </div>
          <div v-if="isVisit && d.treatments">
            {{ t("treatments") }} · {{ d.treatments }}
          </div>
          <div v-if="isVisit && medicine.trim()">
            {{ tr("另記同次用藥", "Linked medication") }} · {{ medicine }}
          </div>
          <small v-if="!isVisit">{{
            tr(
              "只存用藥，不建立就醫紀錄。",
              "Medication only. No visit will be created.",
            )
          }}</small>
        </div>
        <button
          v-if="
            careEntry &&
            !expanded &&
            !imported &&
            !showCare &&
            !files.length &&
            !pasted.trim() &&
            !multipleDates &&
            local &&
            (isVisit
              ? d.clinicName && (d.reason || visitKind)
              : notes.trim() || d.drug)
          "
          type="submit"
          class="primary care-save"
          :disabled="s.busy || loading || labBlocked"
        >
          {{ tr("確認並記錄", "Confirm entry") }}
        </button>
        <p v-if="multipleDates" role="alert">
          {{
            tr(
              "有多個日期，請一次記錄一次就醫。",
              "Multiple dates. Record one visit at a time.",
            )
          }}
        </p>
      </section>
      <section v-if="isVisit" class="visit-report">
        <label v-if="!careEntry"
          >{{ tr("就醫筆記（選填）", "Visit note (optional)") }}
          <textarea
            v-model="notes"
            rows="3"
            maxlength="3000"
            :placeholder="
              tr(
                '寫下觀察、醫師說明或檢查結果。',
                'Describe observations, what the vet said or test results.',
              )
            "
          />
        </label>
        <p>
          {{
            tr(
              "症狀、醫師說明和檢查結果可一起寫。有報告就附上原件，不必重抄。",
              "Keep observations, vet comments and results in one note. Attach reports without retyping.",
            )
          }}
        </p>
        <div
          class="report-actions"
          @dragover.prevent
          @drop.prevent="attach($event.dataTransfer?.files || null)"
        >
          <label class="outline"
            ><Camera />{{ tr("拍紙本報告", "Photograph report")
            }}<input
              class="sr-only"
              type="file"
              capture="environment"
              accept="image/*"
              @change="pick"
          /></label>
          <label class="outline"
            ><Upload />{{
              tr("上傳圖片、PDF 或影片", "Upload images, PDFs or videos")
            }}<input
              class="sr-only"
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.webp,.pdf,.mov,.mp4,.webm"
              @change="pick"
          /></label>
        </div>
        <small
          >{{ files.length }} / 10 · JPEG, PNG, WebP ≤ 10 MB · PDF ≤ 20 MB ·
          MOV, MP4, WebM ≤ 50 MB</small
        >
        <p v-if="loading" role="status">
          {{ tr("正在裝置上讀取附件…", "Reading attachments on this device…") }}
        </p>
        <template v-for="(f, i) in files" :key="f.id">
          <FileItem
            :file="f"
            editable
            @remove="removeVisitFile(i)"
            @classify="f.documentType = $event as FileRow['documentType']"
          />
          <LabReview
            :a="reports.get(f.id) ?? { file: f, target: 0 }"
            :auto="reports.has(f.id)"
            :day="local.slice(0, 10)"
            :accepted="labResults.get(f.id)"
            @pending="setPending(f.id, $event)"
            @accept="(text, info) => acceptLab(f, text, info)"
          />
          <ReportHint
            v-if="reports.has(f.id)"
            :a="reports.get(f.id)!"
            :can-apply="!old"
            @apply="fillReport(reports.get(f.id)!)"
          />
        </template>
        <p v-if="labBlocked" role="status">
          {{
            pendingLabs.size
              ? tr(
                  "請核對檢驗數值或取消核對後再儲存。",
                  "Review or cancel lab values before saving.",
                )
              : tr(
                  "檢驗文字超過 3,000 字，請分開記錄。",
                  "Lab text exceeds 3,000 characters. Split the report.",
                )
          }}
        </p>
        <details v-if="previousFields.length" class="mt-3">
          <summary>
            {{ tr("已記錄的分項內容", "Saved structured details") }} ({{
              previousFields.length
            }})
          </summary>
          <label v-for="k in previousFields" :key="k"
            >{{ t(k) }}
            <textarea
              v-model="d[k]"
              rows="2"
              :maxlength="k === 'diagnosisStatus' ? 160 : 3000"
            />
          </label>
        </details>
      </section>
      <VisitNote
        v-if="isVisit && !old"
        v-model="pasted"
        :occupied="occupied"
        @apply="applyVisit"
      />
      <p v-if="imported" role="status">
        {{
          tr(
            "已帶入，尚未儲存。請核對日期、時間、時區與各欄位。",
            "Draft applied. Check the date, time, time zone and details before saving.",
          )
        }}
        · {{ timezone }}
      </p>
      <div v-if="quickSymptom" class="symptom-note">
        <label for="symptom-observation">
          {{ tr("一句話記錄", "Quick note") }} · {{ t("notes") }}</label
        >
        <textarea
          id="symptom-observation"
          aria-describedby="symptom-help"
          v-model="notes"
          maxlength="3000"
          rows="2"
          autocomplete="off"
          spellcheck="false"
          :placeholder="
            tr(
              '例如：吐了兩次，第一次是食物，第二次是水',
              'Example: Coughed twice after breakfast',
            )
          "
        />
        <div id="symptom-help" role="status">
          <template v-if="quickReview">
            <strong
              >{{ t(String(d.symptomType))
              }}<template v-if="d.count != null && d.count !== ''">
                · {{ d.count }}{{ tr(" 次", " ×") }}</template
              ></strong
            >
            <span> · {{ local.replace("T", " ") }}</span>
            <div v-if="phaseSummary">{{ phaseSummary }}</div>
          </template>
          <small v-else>{{
            tr(
              "可直接描述，系統會在本機整理症狀和次數。",
              "Describe what happened. Symptom and count are filled in on this device.",
            )
          }}</small>
        </div>
      </div>
      <VomitWarning v-if="vomit" />
      <button
        v-if="quickReview"
        class="primary quick-confirm"
        type="submit"
        :disabled="s.busy || loading || labBlocked"
      >
        {{ tr("確認並記錄", "Confirm and save entry") }}
      </button>
      <div v-if="isVisit && !old" class="mb-5">
        <details v-if="recent.length && !d.reason">
          <summary>{{ tr("從近期症狀帶入", "Use recent symptoms") }}</summary>
          <strong>{{
            tr(
              "就醫原因草稿 · 近 72 小時，最多 20 筆",
              "Visit draft · Last 72 hours, up to 20 entries",
            )
          }}</strong>
          <p>{{ overview(chosenRecent, s.lang) }}</p>
          <details>
            <summary>{{ tr("核對症狀來源", "Review observations") }}</summary>
            <label v-for="e in recent" :key="e.id"
              ><input
                type="checkbox"
                :checked="!omit.includes(e.id)"
                @change="
                  omit = omit.includes(e.id)
                    ? omit.filter((id) => id !== e.id)
                    : [...omit, e.id]
                "
              />
              {{ s.date(e) }} · {{ s.title(e) }} · {{ e.notes }}
            </label>
          </details>
          <button
            type="button"
            class="outline"
            :disabled="!chosenRecent.length"
            @click="useRecent"
          >
            {{
              tr("帶入原因並連結上述紀錄", "Use draft and link these records")
            }}
          </button>
        </details>
        <div v-if="clinics.length && !d.clinicName" class="actions">
          <span>{{ tr("近期院所", "Recent clinics") }}</span>
          <button
            type="button"
            v-for="c in clinics"
            :key="c"
            class="outline"
            @click="
              touched.add('clinicName');
              d.clinicName = c;
            "
          >
            {{ c }}
          </button>
        </div>
      </div>
      <p v-if="isVisit && (!careEntry || expanded)" class="mb-5">
        {{ t("source") }}
      </p>
      <p>{{ tr("* 必填，其餘選填", "* Required, other fields optional") }}</p>
      <div class="gridform">
        <label v-if="!careEntry && !isVisit && !query.doc" class="wide"
          >{{ t("category")
          }}<select ref="categoryInput" v-model="category" :disabled="!!old">
            <option
              v-for="k in cats.filter((k) => k !== 'medical_visit')"
              :key="k"
              :value="k"
            >
              {{ t(k) }}
            </option>
          </select></label
        >
        <template v-if="imported"
          ><label
            >{{ tr("就醫日期", "Visit date") }} *<input
              v-model="visitDate"
              @input="touched.add('when')"
              type="date"
              required
          /></label>
          <label
            >{{ tr("就醫時間（選填）", "Visit time (optional)")
            }}<input
              v-model="visitTime"
              @input="touched.add('when')"
              type="time" /></label
        ></template>
        <EntryWhen
          v-else
          v-model="local"
          @update:model-value="touched.add('when')"
        />
        <button
          type="button"
          class="outline wide order-1"
          :aria-expanded="expanded"
          @click="expanded = !expanded"
        >
          {{ expanded ? "−" : "+" }} {{ t("details") }}</button
        ><RecordPlace
          v-show="expanded || s.pet?.residences?.length || old?.location"
          v-model="placeOverride"
          :suggestion="placeDefault"
          :fallback="old?.timezone"
          class="order-2"
        />
        <label v-show="expanded && !eventPlace" class="order-2"
          >{{ t("timezone")
          }}<input
            v-model="timezone"
            list="zones"
            required
            maxlength="80"
          /><datalist id="zones">
            <option v-for="z in Intl.supportedValuesOf('timeZone')" :key="z">
              {{ z }}
            </option>
          </datalist></label
        >
        <label
          v-if="!old && ['weight', 'symptom'].includes(category)"
          class="check wide"
          ><input type="checkbox" v-model="combine" />{{
            tr("同時記錄就醫", "Record a visit too")
          }}</label
        >
        <label
          v-if="category === 'weight' && !withVisit && visits.length"
          class="wide"
          >{{ tr("當日就醫", "Visit on this date") }}
          <select v-model="visitId">
            <option value="">
              {{
                visits.length === 1
                  ? tr("自動關聯當日唯一就醫", "Match the only visit")
                  : tr(
                      "多次就醫，請選擇或保留獨立",
                      "Multiple visits. Choose one or leave separate.",
                    )
              }}
            </option>
            <option v-for="v in visits" :key="v.id" :value="v.id">
              {{ s.date(v) }}
              {{ v.category === "medical_visit" ? v.details.clinicName : "" }}
            </option>
          </select></label
        >
        <button
          v-if="careEntry && isVisit && !careExtras"
          type="button"
          class="outline wide order-1"
          @click="showCare = true"
        >
          {{ tr("＋ 症狀、體重或用藥", "＋ Symptoms, weight or meds") }}
        </button>
        <template v-if="withVisit">
          <label
            v-if="
              careEntry && (careExtras || medicine || touched.has('medicine'))
            "
            class="wide"
            >{{
              tr(
                "同次用藥（另建一筆）",
                "Medication at this visit (separate entry)",
              )
            }}<input
              v-model="medicine"
              @input="touched.add('medicine')"
              maxlength="3000"
              :placeholder="
                tr(
                  '有實際用藥再填，只有開藥請填下方處方',
                  'For medication taken. Use prescriptions below for prescribed drugs.',
                )
              "
          /></label>
          <label v-if="category !== 'symptom' && (!careEntry || careExtras)"
            >{{ tr("一併新增症狀", "Add a symptom")
            }}<select v-model="visitKind">
              <option value="">
                {{ tr("不另新增", "No additional symptom") }}
              </option>
              <option v-for="k in options.symptomType" :key="k" :value="k">
                {{ t(k) }}
              </option>
            </select></label
          >
          <CustomSymptom
            v-if="category !== 'symptom'"
            :active="other"
            v-model="custom"
            :options-used="optionsUsed"
          />
          <template v-if="!isVisit">
            <label
              >{{ t("clinicName") }} *<input
                v-model="clinic"
                required
                maxlength="160"
                list="clinicChoices" /><datalist id="clinicChoices">
                <option v-for="c in clinics" :key="c" :value="c" /></datalist
            ></label>
            <label
              >{{ t("reason")
              }}<input
                v-model="visitReason"
                maxlength="3000"
                :required="category === 'weight' && !visitKind"
                :placeholder="
                  tr('留空時帶入症狀名稱', 'Defaults to symptom name')
                "
            /></label>
            <label
              >{{ t("temperatureC")
              }}<input
                v-model.number="temp"
                type="number"
                inputmode="decimal"
                step="any"
                min="0.01"
                max="60"
            /></label>
            <label class="wide"
              >{{ t("treatments")
              }}<textarea v-model="care" rows="2" maxlength="3000" />
            </label>
          </template>
          <label v-if="category !== 'weight' && showMeasurements"
            >{{
              tr(
                "一併新增體重（" + visitUnit + "）",
                "Add weight (" + visitUnit + ")",
              )
            }}<input
              type="number"
              v-model.number="visitWeight"
              @input="touched.add('weight')"
              inputmode="decimal"
              step="any"
              min="0.001"
              :max="visitUnit === 'g' ? 50000 : visitUnit === 'lb' ? 110 : 50"
          /></label>
          <label v-if="imported || (careEntry && showMeasurements)"
            >{{ t("unit")
            }}<select v-model="visitUnit" @change="touched.add('weight')">
              <option>kg</option>
              <option>g</option>
              <option>lb</option>
            </select></label
          >
          <small v-if="isVisit && visitKind" class="wide">{{
            tr(
              "就醫原因留空時會帶入症狀名稱。",
              "An empty visit reason uses the symptom name.",
            )
          }}</small>
        </template>
        <label v-if="careEntry && expanded" class="wide order-2"
          >{{ tr("再補一項", "Add a detail") }}
          <select v-model="advanced">
            <option value="">
              {{ tr("選擇要補充的資料", "Choose a field") }}
            </option>
            <option
              v-for="k in keys.filter(
                (k) =>
                  !(isVisit && resultFields.includes(k)) &&
                  ![
                    'reason',
                    'clinicName',
                    'relatedEventIds',
                    'drug',
                    'temperatureC',
                    'treatments',
                    'prescriptions',
                  ].includes(k),
              )"
              :key="k"
              :value="k"
            >
              {{ t(k) }}
            </option>
          </select>
        </label>
        <template
          v-for="k in keys.filter((k) => !isVisit || !resultFields.includes(k))"
          :key="category + k"
        >
          <fieldset
            v-show="expanded && (!careEntry || relations.length > 0)"
            class="wide order-2"
            v-if="k === 'relatedEventIds'"
          >
            <legend>
              {{ t(k) }} · {{ t(isVisit ? "symptom" : "medical") }}
            </legend>
            <label v-for="e in relations" :key="e.id" class="check"
              ><input
                type="checkbox"
                :checked="Array.isArray(d[k]) && d[k].includes(e.id)"
                @change="
                  d[k] = Array.isArray(d[k])
                    ? d[k].includes(e.id)
                      ? d[k].filter((v) => v !== e.id)
                      : [...d[k], e.id]
                    : [e.id]
                "
              />{{ s.date(e) }} · {{ s.title(e) }}</label
            ><small v-if="!relations.length">{{ t("empty") }}</small>
          </fieldset>
          <label
            v-else
            v-show="visibleField(k)"
            @input="touched.add(k)"
            @change="touched.add(k)"
            :class="{ 'order-2': extra(k), wide: large.includes(k) }"
            >{{ t(k) }} {{ required(k) ? "*" : "" }}
            <select
              v-if="opts(k)"
              v-model="d[k]"
              :required="required(k)"
              @change="k === 'symptomType' && manualSymptomType()"
            >
              <option v-if="!required(k)" :value="undefined">
                — {{ t("unknown") }}
              </option>
              <option v-for="o in opts(k)" :key="o" :value="o">
                {{ t(o) }}
              </option>
            </select>
            <template
              v-else-if="k === 'appearance' && d.symptomType === 'vomit'"
              ><input v-model="d[k]" maxlength="160" list="looks" /><datalist
                id="looks"
              >
                <option
                  v-for="v in [
                    tr('未消化食物', 'Undigested food'),
                    tr('透明液體', 'Clear liquid'),
                    tr('白色泡沫', 'White foam'),
                    tr('黃色液體', 'Yellow liquid'),
                    tr('毛球', 'Hairball'),
                    t('other'),
                  ]"
                  :key="v"
                >
                  {{ v }}
                </option>
              </datalist></template
            >
            <textarea
              v-else-if="large.includes(k)"
              :rows="careEntry ? 2 : 4"
              v-model="d[k]"
              maxlength="3000"
              :required="required(k)"
            />
            <input
              v-else-if="numeric.includes(k)"
              v-model.number="d[k]"
              @input="
                k === 'count' && category === 'symptom' && (manualCount = true)
              "
              type="number"
              :inputmode="k === 'count' ? 'numeric' : 'decimal'"
              min="0"
              :step="k === 'count' ? 1 : 'any'"
              :required="required(k)"
            />
            <input
              v-else
              v-model="d[k]"
              :type="k === 'followUpAt' ? 'date' : 'text'"
              maxlength="160"
              :required="required(k)"
            />
          </label>
          <CustomSymptom
            v-if="k === 'symptomType'"
            :active="other"
            v-model="custom"
            :options-used="optionsUsed"
          />
        </template>
        <label
          v-if="!quickSymptom && !careEntry && !isVisit"
          v-show="expanded || imported || category === 'other'"
          class="wide order-2"
          >{{ t("notes") }}<textarea v-model="notes" maxlength="3000" />
        </label>
      </div>
      <details v-if="old?.originalNote" data-testid="original-note">
        <summary>
          {{ tr("查看修正前原文", "View original note before correction") }}
        </summary>
        <p style="white-space: pre-wrap; overflow-wrap: anywhere">
          {{ old.originalNote }}
        </p>
      </details>
      <details
        v-if="
          vomit &&
          (expanded || phases.length || intake || sequenceOpen || mismatch)
        "
        class="sequence"
        :open="sequenceOpen || mismatch"
        @toggle="sequenceOpen = ($event.target as HTMLDetailsElement).open"
        @input="manualSequence = true"
      >
        <summary>
          <span v-if="mismatch" class="conflict">{{
            tr("次數不符，請核對", "Check counts")
          }}</span>
          <span v-if="phaseSummary">{{ phaseSummary }}</span>
          {{ tr("順序與就醫卡", "Sequence and handoff") }}
        </summary>
        <div v-for="(p, i) in phases" :key="i" class="actions mb-3">
          <label
            >{{ i + 1 }} · {{ tr("次數", "Count")
            }}<input
              type="number"
              v-model.number="p.count"
              min="1"
              max="9999"
              required
              style="width: 6em"
          /></label>
          <label
            >{{ tr("內容物", "Contents")
            }}<select v-model="p.content">
              <option v-for="(pair, k) in contentNames" :key="k" :value="k">
                {{ tr(pair[0], pair[1]) }}
              </option>
            </select></label
          >
          <button
            v-if="i"
            type="button"
            class="outline"
            @click="
              manualSequence = true;
              phases.splice(i - 1, 2, p, phases[i - 1]!);
            "
          >
            {{ tr("上移", "Move up") }}
          </button>
          <button
            type="button"
            class="outline"
            @click="
              manualSequence = true;
              phases.splice(i, 1);
            "
          >
            {{ tr("移除這段", "Remove phase") }}
          </button>
        </div>
        <button
          v-if="phases.length < 10"
          type="button"
          class="outline"
          @click="
            manualSequence = true;
            phases.push({ count: 1, content: 'unknown' });
          "
        >
          {{ tr("新增一段", "Add phase") }}
        </button>
        <label
          >{{ tr("吃了什麼（選填）", "Food eaten (optional)")
          }}<input v-model="intake" maxlength="160"
        /></label>
        <p v-if="mismatch" role="alert">
          {{
            tr(
              "分段次數和總數不符。請修正或將不明部分列為未確認。",
              "Counts differ. Correct the total or mark unknown phases unconfirmed.",
            )
          }}
        </p>
        <button
          v-if="phases.length"
          type="button"
          class="textlink"
          @click="clearSequence"
        >
          {{ tr("移除分段，保留原文", "Remove sequence, keep note") }}
        </button>
        <div data-testid="handoff">
          <h3>{{ tr("雙語就醫卡預覽", "Bilingual handoff preview") }}</h3>
          <strong
            >{{ s.pet?.name }} · {{ local.replace("T", " ") }} ·
            {{ timezone }}</strong
          >
          <p style="white-space: pre-line; overflow-wrap: anywhere">
            {{
              lines(
                Number(d.count) || undefined,
                phases,
                intake,
                String(d.appearance || ""),
              )
            }}
          </p>
        </div>
      </details>
      <template v-if="!isVisit"
        ><h3 class="mt-6">
          {{
            tr("照片、影片與原始文件", "Photos, videos and original documents")
          }}
          · {{ files.length }} / 10
        </h3>
        <p v-if="vomit">
          {{
            cloud
              ? tr(
                  "影像在裝置上分析。首次下載約 104 MB。儲存後原件加密同步，不交給雲端 AI。",
                  "Images are analyzed on-device after a 104 MB initial download. Files sync encrypted, without cloud AI.",
                )
              : tr(
                  "選取照片或影片後會自動在裝置上分析，首次需下載約 104 MB 的模型與執行檔。原件不會上傳。",
                  "Photos and videos are analyzed automatically on this device. The first download is about 104 MB. Originals stay local.",
                )
          }}
        </p>
        <label
          v-if="cloud && !isVisit && !vomit && !query.doc"
          class="flex gap-2"
          ><input v-model="compact" type="checkbox" style="width: 20px" />{{
            tr(
              "節省空間 · 接下來的生活照自動縮小（最長邊 1600，醫療影像請勿勾選）",
              "Save space · Resize new everyday photos to 1600px. Leave off for clinical images.",
            )
          }}</label
        >
        <div
          class="drop"
          @dragover.prevent
          @drop.prevent="attach($event.dataTransfer?.files || null)"
        >
          <label
            ><Upload />{{ tr("選擇或拖放檔案", "Choose or drop files")
            }}<input
              class="sr-only"
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.webp,.pdf,.mov,.mp4,.webm"
              @change="pick"
          /></label>
          <label
            ><Camera />{{ tr("拍照", "Camera")
            }}<input
              class="sr-only"
              type="file"
              accept="image/*"
              capture="environment"
              @change="pick"
          /></label>
          <small
            >JPEG, PNG, WebP ≤ 10 MB · PDF ≤ 20 MB · MOV, MP4, WebM ≤ 50
            MB</small
          >
        </div>
        <FileItem
          v-for="(f, i) in files"
          :key="f.id"
          :file="f"
          editable
          :vomit="vomit"
          :appearance="String(d.appearance || '')"
          @record="appendAppearance"
          @food="appendAppearance(tr('可見食物顆粒', 'Visible food pieces'))"
          @remove="files.splice(i, 1)"
          @classify="f.documentType = $event as FileRow['documentType']"
        />
      </template>
      <div class="actions">
        <small v-if="pasted.trim()">{{
          tr(
            "請先帶入或清除上方筆記，再儲存。",
            "Apply or clear the pasted note before saving.",
          )
        }}</small>
        <button
          class="primary"
          :disabled="
            s.busy ||
            loading ||
            labBlocked ||
            mismatch ||
            !!pasted.trim() ||
            multipleDates
          "
        >
          {{
            t(s.saving ? "saving" : s.busy || loading ? "loading" : "save")
          }}</button><button
          type="button"
          class="outline"
          :disabled="s.busy || loading"
          @click="returnToSource"
        >
          {{ t("cancel") }}</button
        ><button
          v-if="old"
          type="button"
          class="danger"
          :disabled="s.busy || loading || labBlocked"
          @click="erase"
        >
          <Trash2 />{{ t(s.operation === "deleting" ? "deleting" : "delete") }}
        </button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.visit-report {
  border: 1px solid var(--line);
  background: var(--ivory);
  padding: 14px;
  border-radius: 16px;
  margin-bottom: 18px;
  overflow-wrap: anywhere;
}
.visit-report p {
  color: var(--muted);
  margin: 6px 0;
}
.visit-report summary {
  cursor: pointer;
  color: var(--forest);
  padding: 10px 0;
  font-weight: 600;
}
.report-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin: 10px 0;
}
.report-actions label {
  flex: 1 1 180px;
  background: white;
  cursor: pointer;
  justify-content: center;
}
.report-actions label:focus-within {
  outline: 3px solid var(--forest);
}
.care-overview {
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--pale);
  color: var(--forest);
  overflow-wrap: anywhere;
  font-size: 0.95rem;
  line-height: 1.55;
}
.care-save {
  width: 100%;
  margin-top: 10px;
}
.care-note {
  margin-bottom: 16px;
}
.care-note textarea {
  min-height: 76px;
  margin-top: 6px;
}
.purpose {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin: 12px 0;
}
.purpose button {
  padding: 8px 12px;
  border-radius: 22px;
}
.purpose [aria-pressed="true"] {
  background: var(--forest);
  color: white;
}
details summary {
  cursor: pointer;
}
.symptom-note {
  display: block;
  margin-bottom: 16px;
}
.symptom-note textarea {
  min-height: 80px;
  margin-top: 6px;
}
#symptom-help {
  margin-top: 8px;
  color: var(--forest);
  font-weight: 400;
  overflow-wrap: anywhere;
}
.quick-confirm {
  width: 100%;
  margin: 0 0 16px;
}
.symptom-note small {
  font-weight: 400;
  color: var(--muted);
}
.sequence {
  margin-top: 16px;
  border-top: 1px solid var(--line);
}
.sequence summary {
  cursor: pointer;
  min-height: 44px;
  padding: 12px 0;
  color: var(--forest);
  font-weight: 600;
}
.sequence summary span {
  display: inline;
  margin-right: 12px;
}
.sequence[open] summary {
  margin-bottom: 8px;
}
.sequence .conflict,
.sequence [role="alert"] {
  color: var(--error);
  font-weight: 600;
}
</style>
