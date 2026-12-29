<script setup lang="ts">
import { inspectReports } from "../../infrastructure/visitReports";
import ReportHint from "./ReportHint.vue";
import EntryWhen from "./EntryWhen.vue";
import { Camera, Paperclip } from "@lucide/vue";
import { stageFiles, type HomeFile } from "../../domain/homeFiles";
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
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const notes = ref(""),
  semantic = ref<Intent>(),
  items = ref<HomeDraft[]>([]);
const files = ref<HomeFile[]>([]),
  loading = ref(false);
const adjusted = ref(false),
  editing = ref(false);
const original = shallowRef<HomeDraft[]>([]);
let base = "";
function arrange() {
  const next = homeDrafts(
    notes.value,
    base || wall(now(), tz),
    s.lang,
    semantic.value,
    files.value.length > 0,
  );
  const previous = items.value;
  const prior = original.value;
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
      previous[f.target]?.kind !== next[f.target]?.kind
    )
      f.target = -1;
  }
  original.value = next;
  items.value = drafts;
}
watch(
  notes,
  (value, old) => {
    if (!value.trim() && !files.value.length) {
      editing.value = false;
      adjusted.value = false;
    }
    if (!old.trim() && !files.value.length) base = wall(now(), tz);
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
  adjusted.value = false;
  editing.value = false;
  files.value = [];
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
  arrange();
}
function canLeave() {
  return (
    (!notes.value.trim() && !loading.value && !files.value.length) ||
    confirm(t("discard"))
  );
}
defineExpose({ canLeave });
onBeforeRouteLeave(canLeave);
function unload(e: BeforeUnloadEvent) {
  if (notes.value.trim() || loading.value || files.value.length)
    e.preventDefault();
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
async function pick(event: Event) {
  const el = event.target as HTMLInputElement;
  const input = Array.from(el.files || []);
  el.value = "";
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
    await inspectReports(batch);
    if (!base) base = wall(now(), tz);
    for (const f of batch) if (items.value.length > 1) f.target = -1;
    files.value.push(...batch);
    arrange();
  } catch (e) {
    s.error = e instanceof Error && e.message === "limit" ? "limit" : "format";
  } finally {
    loading.value = false;
  }
}
function removeFile(index: number) {
  files.value.splice(index, 1);
  if (!files.value.length && !notes.value.trim()) reset();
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
    !targetMissing.value &&
    items.value.length &&
    !items.value.some((d) => needs(d) || d.multiple)
  )
    s.saveHome(items.value, files.value, tz, petId, reset);
}
</script>
<template>
  <section class="home-composer panel mt-6">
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
    </div>
    <small v-if="files.length" class="attachment-info">{{
      tr(
        "原件會隨紀錄保存。照片上限 10 MB、影片 50 MB、PDF 20 MB。",
        "Originals are saved with this entry. Photos up to 10 MB, video 50 MB, PDF 20 MB.",
      )
    }}</small>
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
          <strong>{{ tr("確認紀錄", "Review") }} · {{ items.length }}</strong>
          <button type="button" class="textlink" @click="editing = !editing">
            {{ editing ? tr("收合", "Collapse") : tr("調整", "Edit") }}
          </button>
        </div>
        <VomitWarning v-if="items.some((d) => d.kind === 'vomit')" />
        <fieldset
          v-for="(d, i) in items"
          :key="i"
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
            <small v-if="d.when">{{ d.when.replace("T", " ") }}</small>
          </div>
          <div
            v-if="
              d.kind === 'medical_visit' ||
              d.date ||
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
            <label
              v-if="
                !editing &&
                d.date &&
                d.when &&
                (!original[i]?.when || original[i]?.when.length === 10)
              "
              >{{ tr("時間（選填）", "Time (optional)") }}
              <input
                type="time"
                :value="d.when.slice(11)"
                @input="
                  d.when = ($event.target as HTMLInputElement).value
                    ? d.when.slice(0, 10) +
                      'T' +
                      ($event.target as HTMLInputElement).value
                    : d.when.slice(0, 10)
                "
            /></label>
            <EntryWhen
              v-else-if="editing || !original[i]?.when || !d.when"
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
              <label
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
          <ReportHint
            :a="a"
            :can-apply="
              ['medical_visit', 'other', 'unknown'].includes(
                items[a.target]?.kind || '',
              )
            "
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
        <button
          type="submit"
          class="primary save"
          :disabled="s.busy || loading || targetMissing || items.some(needs)"
        >
          {{ s.saving ? s.t("saving") : tr("確認並儲存", "Confirm and save") }}
        </button>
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
