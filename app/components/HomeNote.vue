<script setup lang="ts">
import { inspectReports } from "../../infrastructure/visitReports";
import LabReview from "./LabReview.vue";
import ReportHint from "./ReportHint.vue";
import EntryWhen from "./EntryWhen.vue";
import { Camera, Paperclip, MapPin } from "@lucide/vue";
import { fileDayHint, stageFiles, type HomeFile } from "../../domain/homeFiles";
import { useHealth } from "../store";
import {
  homeDrafts,
  homeKinds,
  countMismatch,
  type HomeDraft,
} from "../../domain/homeEntry";
import type { Intent } from "../../domain/suggest";
import { contentNames } from "../../domain/observationText";
import { now, wall, options } from "../../domain/model";
const s = useHealth(),
  { t, tr } = s;
const petId = s.pet!.id;
import {
  residence,
  deviceZone,
  suggestPlace,
  placeLabel,
} from "../../domain/places";
import { placeSchema, type Place } from "../../domain/model";
const tz = deviceZone();
const home = computed(() => residence(s.pet!));
const localNow = () => wall(now(), home.value?.timezone ?? tz);
const overrides = ref<(Place | null | undefined)[]>([]);
const places = computed(() =>
  items.value.map((d, i) => {
    const suggestion = suggestPlace(
      s.pet!,
      s.rows,
      d.when,
      d.kind === "medical_visit" ? d.clinic : "",
      d.notes,
    );
    const choice = overrides.value[i];
    const selected =
      choice === undefined ? suggestion.selected : (choice ?? undefined);
    return {
      ...suggestion,
      actual: selected,
      blocked:
        (choice === undefined && suggestion.conflict) ||
        !!(selected && !placeSchema.safeParse(selected).success),
    };
  }),
);
const missingPlace = computed(() => places.value.some((p) => p.blocked));
const duplicateCount = ref(0);
const drag = ref(false);
const fileSummary = computed(() => {
  const counts = new Map<string, number>();
  for (const { file: f } of files.value) {
    const name =
      f.documentType !== "other"
        ? t(f.documentType)
        : f.mimeType.startsWith("image/")
          ? tr("照片", "Photo")
          : f.mimeType.startsWith("video/")
            ? tr("影片", "Video")
            : "PDF";
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([k, v]) => k + " × " + v).join(" · ");
});
const notes = ref(""),
  semantic = ref<Intent>(),
  items = ref<HomeDraft[]>([]);
const files = ref<HomeFile[]>([]),
  loading = ref(false);
const adjusted = ref(false),
  editing = ref(false);
import {
  activeCases,
  assignContinuation,
  propose,
  followPhrase,
} from "../../domain/continuity";
const anchor = ref("");
const linked = ref("");
const separate = ref(false);
const proposal = computed(() =>
  propose(
    items.value,
    activeCases(
      s.rows,
      s.episodes,
      s.separate,
      Date.now(),
      home.value?.timezone ?? tz,
    ),
    places.value[0]?.actual?.timezone ?? tz,
    anchor.value,
  ),
);
const joined = computed(() =>
  proposal.value?.target.row.id === linked.value
    ? proposal.value.target
    : undefined,
);
const awaitingChoice = computed(
  () =>
    proposal.value &&
    !joined.value &&
    !separate.value &&
    items.value[0]?.kind === "unknown" &&
    !editing.value,
);
const projected = computed(() => {
  const a = proposal.value?.target;
  if (!a || !proposal.value?.count || separate.value) return;
  const ids = new Set(a.ep?.relatedEventIds ?? [a.row.id]);
  let total = 0;
  for (const row of s.rows) {
    if (
      !ids.has(row.id) ||
      row.category !== "symptom" ||
      row.details.symptomType !== a.kind
    )
      continue;
    if (!row.details.count) return;
    total += row.details.count;
  }
  const extra = joined.value
    ? Number(items.value[0]?.count)
    : proposal.value.count;
  return total && extra ? total + extra : undefined;
});
function continueCase(id: string) {
  if (hasDraft.value && !canLeave()) return;
  reset();
  anchor.value = id;
  document.getElementById("home-note")?.focus();
}
function acceptCase() {
  const target = proposal.value?.target;
  if (!target || !items.value[0]) return;
  linked.value = target.row.id;
  separate.value = false;
  assignContinuation(items.value[0], target.kind);
}
function detach() {
  linked.value = "";
  anchor.value = "";
  separate.value = true;
  arrange();
}
const original = shallowRef<HomeDraft[]>([]);
const suggestedDay = computed(() =>
  !notes.value.trim() &&
  items.value.length === 1 &&
  items.value[0]?.when === base
    ? fileDayHint(files.value)
    : undefined,
);
function adoptDay() {
  const d = items.value[0];
  if (d && suggestedDay.value) {
    d.when = suggestedDay.value;
    adjusted.value = true;
  }
}
function reportCanFill(a: HomeFile) {
  const d = items.value[a.target],
    r = a.report;
  if (!d || !r) return false;
  return (
    d.kind === "other" ||
    d.kind === "unknown" ||
    (d.kind === "medical_visit" &&
      Boolean(
        (r.date && !d.date && d.when === base) ||
        (r.weight && d.weight === "") ||
        (r.temperatureC && d.temperature === "") ||
        (r.clinicName && !d.clinic) ||
        (r.reason && !d.reason),
      ))
  );
}
let base = "";
function arrange() {
  const next = homeDrafts(
    notes.value,
    base || localNow(),
    s.lang,
    semantic.value,
    files.value.length > 0,
  );
  for (const d of next) {
    const phrase = followPhrase(d.notes);
    if (phrase.stopped) assignContinuation(d, phrase.kind ?? "vomit");
    if (phrase.count && !phrase.kind) {
      d.kind = "unknown";
      d.count = "";
    }
  }
  const previous = items.value;
  const prior = original.value;
  if (
    previous.length !== next.length ||
    (next.length > 1 && next.some((d, i) => previous[i]?.notes !== d.notes))
  )
    overrides.value = [];
  if (next.length === 1 && next[0]) {
    const d = next[0];
    const reports = files.value.flatMap((a) => (a.report ? [a.report] : []));
    const r = reports[0];
    // Only fill from a single compatible report. User corrections are applied below.
    if (
      r &&
      reports.length === 1 &&
      (!r.date || !d.date || d.date === r.date) &&
      (!d.clinic || !r.clinicName || d.clinic === r.clinicName) &&
      (d.kind === "medical_visit" ||
        ((d.kind === "other" || d.kind === "unknown") &&
          r.clinicName &&
          r.reason))
    ) {
      d.kind = "medical_visit";
      d.clinic ||= r.clinicName || "";
      d.reason ||= r.reason || "";
      if (d.temperature === "" && r.temperatureC)
        d.temperature = String(r.temperatureC);
      if (d.weight === "" && r.weight) {
        d.weight = String(r.weight.value);
        d.weightUnit = r.weight.unit;
      }
      if (r.date && !d.date && d.when === base) {
        d.date = r.date;
        d.when = r.time ? r.date + "T" + r.time : r.date;
      }
    }
  }
  const drafts = structuredClone(next);
  for (const [index, d] of drafts.entries()) {
    const exact =
      previous[index]?.notes === d.notes
        ? index
        : previous.findIndex((row) => row.notes === d.notes);
    const i = exact >= 0 ? exact : index;
    const row = previous[i],
      before = prior[i];
    if (!row || !before || !adjusted.value) continue;
    if (
      exact < 0 &&
      previous.length !== drafts.length &&
      (index !== 0 || row.kind !== d.kind)
    )
      continue;
    const changed = (k: keyof HomeDraft) =>
      JSON.stringify(row[k]) !== JSON.stringify(before[k]);
    if (changed("kind")) d.kind = row.kind;
    if (
      row.kind === "medical_visit" &&
      d.kind === "unknown" &&
      (changed("clinic") || changed("reason"))
    )
      d.kind = "medical_visit";
    if (changed("date") && !d.date) d.date = row.date;
    if (changed("when")) {
      const time = row.when.split("T")[1];
      d.when =
        d.date && before.date !== d.date
          ? d.date + (time ? "T" + time : "")
          : row.when;
    }
    if (d.kind !== row.kind) continue;
    for (const k of [
      "clinic",
      "reason",
      "weight",
      "weightUnit",
      "temperature",
      "medicine",
      "prescription",
      "treatments",
      "amount",
      "unit",
      "count",
      "phases",
      "appearance",
    ] as const) {
      if (changed(k)) Object.assign(d, { [k]: row[k] });
    }
  }
  for (const f of files.value) {
    if (next.length <= 1) f.target = 0;
    else if (
      previous.length !== next.length ||
      previous[f.target]?.kind !== next[f.target]?.kind ||
      previous[f.target]?.notes !== next[f.target]?.notes
    )
      f.target = -1;
  }
  original.value = next;
  items.value = drafts;
  if (linked.value && !adjusted.value) acceptCase();
}
watch(
  notes,
  (value, old) => {
    linked.value = "";
    separate.value = false;
    if (!value.trim() && !files.value.length) {
      editing.value = false;
      adjusted.value = false;
    }
    if (!old.trim() && !files.value.length) base = localNow();
    semantic.value = undefined;
    arrange();
  },
  { flush: "sync" },
);
function recognize(intent?: Intent) {
  if (!adjusted.value) {
    semantic.value = intent;
    arrange();
  }
}
function reset() {
  linked.value = "";
  anchor.value = "";
  separate.value = false;
  adjusted.value = false;
  editing.value = false;
  files.value = [];
  overrides.value = [];
  duplicateCount.value = 0;
  notes.value = "";
  items.value = [];
  base = "";
}
function resume() {
  if (
    adjusted.value &&
    !confirm(
      tr(
        "重新整理會取代手動調整，繼續嗎？",
        "Replace manual changes with a new draft?",
      ),
    )
  )
    return;
  adjusted.value = false;
  editing.value = false;
  overrides.value = [];
  arrange();
}
const hasDraft = computed(
  () => !!notes.value.trim() || loading.value || !!files.value.length,
);
watch(
  hasDraft,
  (value) => {
    s.homeDraft = value;
  },
  { flush: "sync" },
);
onBeforeUnmount(() => {
  s.homeDraft = false;
});
function canLeave() {
  return !hasDraft.value || confirm(t("discard"));
}
defineExpose({ canLeave, continueCase });
onBeforeRouteLeave(canLeave);
function unload(e: BeforeUnloadEvent) {
  if (hasDraft.value) e.preventDefault();
}
onMounted(() => window.addEventListener("beforeunload", unload));
onUnmounted(() => window.removeEventListener("beforeunload", unload));
const clinics = computed(() =>
  [
    ...new Set(
      s.rows.flatMap((e) =>
        e.category === "medical_visit" ? [e.details.clinicName] : [],
      ),
    ),
  ].slice(0, 5),
);
function units(d: HomeDraft) {
  if (d.kind === "weight") return options.unit;
  if (d.kind === "hydration") return options.waterUnit;
  if (d.kind === "feeding") return options.foodUnit;
}
function title(d: HomeDraft) {
  if (d.kind === "medical_visit")
    return [
      d.reason || t(d.kind),
      d.clinic,
      d.weight !== "" ? d.weight + " " + d.weightUnit : "",
      d.temperature !== "" ? d.temperature + " °C" : "",
    ]
      .filter(Boolean)
      .join(" · ");
  if (d.kind === "other" && !notes.value.trim()) return t("document");
  if (d.kind === "unknown") return tr("請確認類別", "Choose a category");
  return [
    t(d.kind),
    d.amount !== "" ? d.amount + " " + t(d.unit) : "",
    d.count !== "" ? d.count + tr(" 次", " ×") : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
function needs(d: HomeDraft) {
  return (
    !d.when ||
    d.kind === "unknown" ||
    countMismatch(d) ||
    (d.kind === "weight" && (!Number(d.amount) || !d.unit)) ||
    (d.kind === "medical_visit" && (!d.clinic.trim() || !d.reason.trim()))
  );
}
const targetMissing = computed(() =>
  files.value.some((a) => !items.value[a.target]),
);
const pendingLabs = reactive(new Set<string>());
function setPending(id: string, pending: boolean) {
  if (pending) pendingLabs.add(id);
  else pendingLabs.delete(id);
}
const labProblem = computed(() => {
  for (const a of files.value)
    if (a.labText && items.value[a.target]?.kind !== "medical_visit")
      return tr(
        "請將檢驗報告指定給就醫紀錄。",
        "Assign the lab report to a visit.",
      );
  for (const [i] of items.value.entries())
    if (labsFor(i).length > 3000)
      return tr(
        "檢驗文字超過 3,000 字，請分開記錄。",
        "Lab text exceeds 3,000 characters. Split the report.",
      );
  return "";
});
function labsFor(i: number) {
  return files.value
    .filter((a) => a.target === i && a.labText)
    .map((a) => a.labText)
    .join("\n");
}
function acceptLab(
  a: HomeFile,
  text: string,
  fields: NonNullable<HomeFile["report"]>,
) {
  a.labText = text;
  if (!text) return;
  a.report = { ...fields, ...a.report };
  const d = items.value[a.target];
  if (!d || !["other", "unknown", "medical_visit"].includes(d.kind)) return;
  useReport(a);
  d.reason ||= tr("檢查報告", "Laboratory report");
}
async function pick(event: Event, scan = false) {
  const el = event.target as HTMLInputElement;
  const input = Array.from(el.files || []);
  el.value = "";
  await attach(input, scan);
}
function paste(event: ClipboardEvent) {
  const list = Array.from(event.clipboardData?.files ?? []);
  if (!list.length) return;
  event.preventDefault();
  void attach(list);
}
async function attach(input: File[], scan = false) {
  if (loading.value || s.busy || !input.length) return;
  loading.value = true;
  s.error = "";
  try {
    const batch = await stageFiles(
      input,
      s.data.files,
      files.value,
      s.pet!.isDemo,
    );
    duplicateCount.value = 0;
    const accepted: HomeFile[] = [];
    for (const candidate of batch) {
      const f = candidate.file;
      let duplicate = false;
      for (const previous of [...files.value, ...accepted]) {
        if (
          previous.file.size !== f.size ||
          previous.file.mimeType !== f.mimeType
        )
          continue;
        if (await sameBytes(previous.file.blob, f.blob)) {
          duplicate = true;
          break;
        }
      }
      if (duplicate) duplicateCount.value++;
      else accepted.push(candidate);
    }
    await inspectReports(accepted);
    for (const a of accepted)
      a.scan = scan || ["blood", "urinalysis"].includes(a.file.documentType);
    if (!base) base = localNow();
    for (const f of accepted) if (items.value.length > 1) f.target = -1;
    files.value.push(...accepted);
    arrange();
  } catch (e) {
    s.error = e instanceof Error && e.message === "limit" ? "limit" : "format";
  } finally {
    loading.value = false;
  }
}
async function sameBytes(a: Blob, b: Blob) {
  for (let i = 0; i < a.size; i += 1048576) {
    const [x, y] = await Promise.all(
      [a, b].map(
        async (blob) =>
          new Uint8Array(await blob.slice(i, i + 1048576).arrayBuffer()),
      ),
    );
    if (x!.some((v, n) => v !== y![n])) return false;
  }
  return true;
}
function removeFile(index: number) {
  files.value.splice(index, 1);
  if (!files.value.length && !notes.value.trim()) reset();
  else arrange();
}
function useReport(a: HomeFile) {
  const d = items.value[a.target],
    r = a.report;
  if (!r || !d) return;
  d.kind = "medical_visit";
  if (!d.clinic) d.clinic = r.clinicName || "";
  if (!d.reason) d.reason = r.reason || "";
  if (d.temperature === "" && r.temperatureC)
    d.temperature = String(r.temperatureC);
  if (d.weight === "" && r.weight) {
    d.weight = String(r.weight.value);
    d.weightUnit = r.weight.unit;
  }
  if (r.date && !d.date && d.when === base) {
    d.date = r.date;
    d.when = r.time ? r.date + "T" + r.time : r.date;
  }
  adjusted.value = true;
}
function addLook(a: HomeFile, text: string) {
  const d = items.value[a.target];
  if (!d || d.kind !== "vomit") return;
  const value = [d.appearance, text].filter(Boolean).join(" · ");
  if (value.length > 160) {
    s.error = "invalid";
    return;
  }
  d.appearance = value;
  adjusted.value = true;
}
function save() {
  if (
    !s.busy &&
    !loading.value &&
    !pendingLabs.size &&
    !labProblem.value &&
    !targetMissing.value &&
    !missingPlace.value &&
    items.value.length &&
    !items.value.some((d) => needs(d) || d.multiple)
  )
    s.saveHome(
      items.value.map((d, i) => ({ ...d, labText: labsFor(i) })),
      files.value,
      tz,
      places.value.map((p) => p.actual),
      petId,
      reset,
      joined.value ?? (separate.value ? "separate" : undefined),
    );
}
</script>
<template>
  <section
    class="home-composer panel mt-6"
    :inert="!!s.operation"
    :class="{ drag }"
    @paste="paste"
    @dragover.prevent="drag = true"
    @dragleave.self="drag = false"
    @drop.prevent="
      drag = false;
      attach(Array.from($event.dataTransfer?.files ?? []));
    "
  >
    <div class="entry-tools">
      <div v-if="anchor" class="between">
        <strong
          >{{ tr("補充近況", "Follow up") }} ·
          {{ s.rows.find((e) => e.id === anchor)?.notes?.slice(0, 42) }}</strong
        >
        <button type="button" class="textlink" @click="detach">
          {{ tr("取消關聯", "Unlink") }}
        </button>
      </div>
      <QuickNote home v-model="notes" @semantic="recognize" />
      <div class="file-actions">
        <label class="outline"
          ><Camera :size="17" />{{ tr("拍照", "Camera")
          }}<input
            type="file"
            class="sr-only"
            accept="image/*"
            capture="environment"
            @change="pick"
            :disabled="loading || s.busy"
        /></label>
        <label class="outline"
          ><Paperclip :size="17" />{{
            tr("照片、影片或報告", "Photos, video or PDF")
          }}<input
            type="file"
            multiple
            class="sr-only"
            accept=".jpg,.jpeg,.png,.webp,.mov,.mp4,.webm,.pdf"
            @change="pick"
            :disabled="loading || s.busy"
        /></label>
        <label class="outline scan-file" style="grid-column: 1/-1"
          >{{
            tr("辨識檢驗報告（照片或 PDF）", "Read lab report (photo or PDF)")
          }}<input
            class="sr-only"
            type="file"
            accept="image/*,application/pdf"
            @change="pick($event, true)"
            :disabled="loading || s.busy"
        /></label>
      </div>
    </div>
    <div v-if="!items.length && !notes.trim()" class="between location-link">
      <NuxtLink to="/settings?residences=1#residences" class="textlink"
        ><MapPin :size="16" />{{
          home ? placeLabel(home) : tr("設定居住地", "Set residence")
        }}</NuxtLink
      >
      <small>{{ tr("也可拖放或貼上檔案", "Drop or paste files here") }}</small>
    </div>
    <small v-if="duplicateCount" role="status"
      >{{ tr("已略過相同附件", "Skipped identical files") }} ·
      {{ duplicateCount }}</small
    >
    <small v-if="files.length" class="attachment-info">{{ fileSummary }}</small>
    <small v-if="loading" role="status">{{
      tr("正在裝置上整理附件…", "Processing files locally…")
    }}</small>
    <form v-if="notes.trim() || files.length" @submit.prevent="save">
      <p v-if="!items.length || items.some((d) => d.multiple)" role="alert">
        {{
          tr(
            "請一次記錄一個就醫日期，日常觀察最多 10 筆。",
            "Use one visit date or up to 10 observations.",
          )
        }}
      </p>
      <template v-else>
        <div class="between review">
          <strong
            >{{
              awaitingChoice
                ? tr("確認接續的事件", "Choose the episode")
                : items.some(needs) || missingPlace || targetMissing
                  ? tr("請補充標示的資訊", "Complete highlighted details")
                  : tr("確認紀錄", "Review")
            }}
            · {{ items.length }}</strong
          >
          <button type="button" class="textlink" @click="editing = !editing">
            {{ editing ? tr("收合", "Collapse") : tr("調整", "Edit") }}
          </button>
        </div>
        <button
          v-if="suggestedDay"
          type="button"
          class="textlink"
          @click="adoptDay"
        >
          {{ tr("使用檔名中的日期", "Use date from filename") }} ·
          {{ suggestedDay }}
        </button>
        <div
          v-if="proposal && !separate"
          class="continuation"
          aria-live="polite"
        >
          <strong
            >{{
              joined
                ? tr("將加入病程", "Adding to episode")
                : tr("接續上一筆？", "Continue this episode?")
            }}
            · {{ t(proposal.target.kind) }}</strong
          >
          <p>
            {{ s.date(proposal.target.row) }} ·
            {{
              proposal.target.row.notes.slice(0, 80) ||
              s.title(proposal.target.row)
            }}
          </p>
          <p v-if="proposal.stopped">
            {{
              tr(
                "只記錄近況，不增加發作次數。",
                "Update only. No new occurrence.",
              )
            }}
          </p>
          <p v-else-if="proposal.count">
            {{ tr("新增次數", "Additional occurrences") }} ·
            {{ joined ? items[0]?.count || t("unknown") : proposal.count }}
            <strong v-if="projected">
              · {{ tr("加入後合計", "Total after linking") }} {{ projected }}
              {{ tr("次", "occurrences") }}</strong
            >
          </p>
          <p v-if="items.length > 1">
            {{
              tr(
                "只關聯第一筆，其餘照常記錄。",
                "Only the first entry will be linked.",
              )
            }}
          </p>
          <div class="actions">
            <button
              type="button"
              v-if="!joined"
              class="outline"
              @click="acceptCase"
            >
              {{ tr("加入同一事件", "Join episode") }}
            </button>
            <button type="button" class="textlink" @click="detach">
              {{ tr("分開記錄", "Keep separate") }}
            </button>
          </div>
        </div>
        <VomitWarning v-if="items.some((d) => d.kind === 'vomit')" />
        <fieldset
          v-for="(d, i) in items"
          :key="i"
          v-show="i !== 0 || !awaitingChoice"
          class="draft"
          :disabled="s.busy"
          @input="adjusted = true"
          @change="adjusted = true"
        >
          <div aria-live="polite">
            <strong>{{ title(d) }}</strong>
            <p v-if="d.kind === 'vomit' && d.phases.length">
              {{
                d.phases
                  .map(
                    (p) =>
                      p.count +
                      tr(" 次 ", " × ") +
                      tr(
                        contentNames[p.content][0],
                        contentNames[p.content][1],
                      ),
                  )
                  .join(" → ")
              }}
            </p>
            <template v-if="d.kind === 'medical_visit'">
              <p v-if="d.treatments">
                {{ t("treatments") }} · {{ d.treatments }}
              </p>
              <p v-if="d.prescription">
                {{ t("prescriptions") }} · {{ d.prescription }}
              </p>
              <p v-if="d.medicine">
                {{ tr("同次用藥", "Linked medication") }} · {{ d.medicine }}
              </p>
            </template>
            <p v-if="d.kind === 'vomit' && d.appearance">{{ d.appearance }}</p>
            <p v-if="!notes.trim() && d.kind === 'other'">
              {{
                tr(
                  "僅存附件，可在上方補充說明。",
                  "Attachment only. Add context above if needed.",
                )
              }}
            </p>
            <p v-if="items.length > 1">{{ d.notes }}</p>
            <small v-if="d.when"
              >{{ d.when.replace("T", " ") }} ·
              {{
                places[i]?.actual ? placeLabel(places[i]!.actual!) : tz
              }}</small
            >
            <RecordPlace
              v-if="
                editing || places[i]?.conflict || overrides[i] !== undefined
              "
              v-model="overrides[i]"
              :suggestion="places[i]?.selected"
              :conflict="places[i]?.conflict"
            />
          </div>
          <div
            v-if="
              editing ||
              needs(d) ||
              (adjusted && original[i] && needs(original[i]!))
            "
            class="gridform mt-3"
          >
            <label
              v-if="
                editing ||
                original[i]?.kind === 'unknown' ||
                d.kind === 'unknown'
              "
              >{{ t("category")
              }}<select
                v-model="d.kind"
                @change="
                  editing = true;
                  d.amount = '';
                  d.count = '';
                  d.unit = '';
                  d.phases = [];
                "
              >
                <option v-for="k in homeKinds" :key="k" :value="k">
                  {{ k === "unknown" ? tr("請選擇", "Choose") : t(k) }}
                </option>
              </select></label
            >
            <EntryWhen
              v-if="editing || !original[i]?.when || !d.when"
              v-model="d.when"
              @update:model-value="adjusted = true"
            />
            <template v-if="d.kind === 'medical_visit'">
              <label v-if="editing || !original[i]?.clinic || !d.clinic"
                >{{ t("clinicName") }} *<input
                  v-model="d.clinic"
                  required
                  list="home-clinics"
                  maxlength="160"
              /></label>
              <label v-if="editing || !original[i]?.reason || !d.reason"
                >{{ t("reason") }} *<input
                  v-model="d.reason"
                  maxlength="3000"
                  required
              /></label>
              <label v-if="editing"
                >{{ t("temperatureC")
                }}<input
                  type="number"
                  step="any"
                  min="0.01"
                  max="60"
                  inputmode="decimal"
                  v-model="d.temperature"
              /></label>
              <template v-if="editing">
                <label
                  >{{ t("weight")
                  }}<input
                    v-model="d.weight"
                    type="number"
                    min="0.001"
                    :max="
                      d.weightUnit === 'kg'
                        ? 50
                        : d.weightUnit === 'g'
                          ? 50000
                          : 110
                    "
                    step="any"
                /></label>
                <label
                  >{{ t("unit")
                  }}<select v-model="d.weightUnit">
                    <option v-for="u in options.unit" :key="u">{{ u }}</option>
                  </select></label
                >
                <label
                  >{{ t("treatments")
                  }}<input v-model="d.treatments" maxlength="3000"
                /></label>
                <label
                  >{{ t("prescriptions")
                  }}<input v-model="d.prescription" maxlength="3000"
                /></label>
                <label
                  >{{ tr("同次用藥", "Linked medication")
                  }}<input v-model="d.medicine" maxlength="3000"
                /></label>
              </template>
            </template>
            <template v-else-if="units(d)">
              <label
                >{{ t(d.kind === "weight" ? "weightValue" : "amount")
                }}<input
                  type="number"
                  step="any"
                  min="0"
                  v-model="d.amount"
                  :required="d.kind === 'weight'"
              /></label>
              <label
                >{{ t("unit")
                }}<select
                  v-model="d.unit"
                  :required="d.kind === 'weight' || d.amount !== ''"
                >
                  <option value="">—</option>
                  <option v-for="u in units(d)" :key="u" :value="u">
                    {{ t(u) }}
                  </option>
                </select></label
              >
            </template>
            <label
              v-else-if="
                !['unknown', 'medication', 'other', 'behavior'].includes(d.kind)
              "
              >{{ t("count")
              }}<input type="number" min="1" max="9999" v-model="d.count"
            /></label>
            <label v-if="editing && d.kind === 'vomit'"
              >{{ t("appearance")
              }}<input v-model="d.appearance" maxlength="160"
            /></label>
            <p v-if="countMismatch(d)" class="wide" role="alert">
              {{
                tr(
                  "次數和分段不符，請核對。",
                  "Count and sequence differ. Please check.",
                )
              }}
            </p>
            <button
              v-if="d.phases.length"
              class="textlink"
              type="button"
              @click="
                d.phases = [];
                adjusted = true;
              "
            >
              {{ tr("移除分段，保留原文", "Remove sequence, keep note") }}
            </button>
          </div>
        </fieldset>
        <p v-if="labProblem || pendingLabs.size" role="status">
          {{
            labProblem ||
            tr(
              "請先核對下方檢驗數值，或取消核對只留原件。",
              "Review lab values below or cancel to keep only the original.",
            )
          }}
        </p>
        <button
          type="submit"
          class="primary save"
          :disabled="
            s.busy ||
            loading ||
            pendingLabs.size > 0 ||
            !!labProblem ||
            targetMissing ||
            missingPlace ||
            items.some(needs)
          "
        >
          {{ s.saving ? s.t("saving") : tr("確認並儲存", "Confirm and save") }}
        </button>
        <section v-for="(a, i) in files" :key="a.file.id" class="home-file">
          <label v-if="items.length > 1"
            >{{ tr("附件歸屬", "Attach to") }} · {{ a.file.filename }}
            <select v-model.number="a.target" required>
              <option :value="-1">
                {{ tr("選擇一筆紀錄", "Choose entry") }}
              </option>
              <option v-for="(row, j) in items" :key="j" :value="j">
                {{ j + 1 }} · {{ title(row) }}
              </option>
            </select>
          </label>
          <FileItem
            :file="a.file"
            compact
            editable
            :vomit="
              items[a.target]?.kind === 'vomit' &&
              a.file.documentType === 'other'
            "
            :appearance="items[a.target]?.appearance"
            @classify="
              a.file.documentType = $event as typeof a.file.documentType
            "
            @remove="removeFile(i)"
            @record="addLook(a, $event)"
            @food="addLook(a, tr('可見食物顆粒', 'Visible food pieces'))"
          />
          <LabReview
            :a="a"
            :auto="!!a.scan"
            :day="items[a.target]?.when.slice(0, 10) ?? ''"
            :accepted="a.labText"
            @pending="setPending(a.file.id, $event)"
            @accept="(text, info) => acceptLab(a, text, info)"
          />
          <ReportHint
            :a="a"
            :can-apply="reportCanFill(a)"
            @apply="useReport(a)"
          />
          <button
            v-if="
              items[a.target]?.kind === 'other' &&
              a.file.documentType === 'other' &&
              a.file.mimeType !== 'application/pdf'
            "
            class="textlink"
            type="button"
            @click="
              items[a.target]!.kind = 'vomit';
              adjusted = true;
            "
          >
            {{
              tr("這是嘔吐紀錄，分析影像", "Record vomiting and analyze media")
            }}
          </button>
        </section>
        <datalist id="home-clinics">
          <option v-for="c in clinics" :key="c" :value="c" />
        </datalist>
      </template>
      <div class="between">
        <button v-if="adjusted" type="button" class="textlink" @click="resume">
          {{ tr("重設手動調整", "Reset edits") }}
        </button>
        <button
          type="button"
          class="textlink"
          :disabled="s.busy || loading"
          @click="reset"
        >
          {{ tr("清除草稿", "Clear draft") }}
        </button>
      </div>
    </form>
  </section>
</template>
<style scoped>
.continuation {
  background: #e6efe8;
  border-radius: 16px;
  padding: 16px;
  margin-block: 14px;
  overflow-wrap: anywhere;
}
.continuation .actions {
  margin-top: 10px;
}
.entry-tools {
  background: var(--pale);
  padding: 14px;
  border-radius: 16px;
}
.location-link {
  margin-top: 8px;
  color: var(--muted);
  flex-wrap: wrap;
}
.location-link a {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.drag {
  outline: 3px dashed var(--forest);
  outline-offset: -5px;
}
.home-file :deep(.file) {
  margin: 0;
}
.home-file :deep(.file img) {
  width: 58px;
  height: 58px;
  object-fit: contain;
  border-radius: 8px;
}
.home-file :deep(video) {
  max-height: 100px;
}
.home-file :deep(.file a) {
  overflow-wrap: anywhere;
}

.attachment-info {
  display: block;
  color: var(--muted);
  margin-top: 8px;
}
.file-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin: 12px 0 0;
}
.file-actions .scan-file {
  flex: 1 0 100%;
  justify-content: center;
}
.file-actions label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  cursor: pointer;
  position: relative;
  justify-content: center;
  flex: auto;
  padding: 8px;
}
.file-actions label:focus-within {
  outline: 3px solid var(--forest);
  outline-offset: 2px;
}
.home-file {
  margin: 12px 0;
  overflow-wrap: anywhere;
}
.home-composer {
  min-width: 0;
  overflow-wrap: anywhere;
}
.review {
  margin-top: 8px;
}
.draft {
  min-width: 0;
  padding: 12px 14px;
  background: var(--pale);
  border-radius: 12px;
  color: var(--forest);
  margin-bottom: 10px;
}
.draft small {
  display: block;
  margin-top: 2px;
  color: var(--muted);
}
.save {
  width: 100%;
}
</style>
