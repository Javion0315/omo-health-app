<script setup lang="ts">
import { recentSymptoms, overview } from "../../domain/diary";
import type { suggest } from "../../domain/suggest";
import { Upload, Camera, Trash2, ArrowLeft } from "@lucide/vue";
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
    old?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
  ),
  local = ref(wall(old?.occurredAt || now(), timezone.value)),
  notes = ref(old?.notes || "");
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
type Values = Record<string, string | number | string[] | undefined>;
const drafts = reactive<Partial<Record<Cat, Values>>>({
  ...defaults,
  [category.value]: old
    ? structuredClone(old.details)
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
const numeric = [
  "amount",
  "count",
  "durationSeconds",
  "weightValue",
  "dose",
  "cost",
];
const large = [
  "laboratoryResults",
  "imagingResults",
  "observedSymptoms",
  "confirmedDiagnosis",
  "suspectedDiagnosis",
  "vaccination",
  "reason",
  "observed",
  "suspected",
  "unusual",
  "veterinaryAssessment",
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
  ["clinicName", "reason", "weightValue", "unit", "symptomType"].includes(k);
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
    for (const file of input) {
      total += file.size;
      if (total > 100 * MB) throw Error("limit");
      const f: FileRow = {
        id: uid(),
        eventId: rowId,
        filename: file.name,
        mimeType: file.type,
        size: file.size,
        blob: file,
        documentType: "other",
        createdAt: now(),
        isDemo: s.pet!.isDemo,
      };
      await checkFile(f);
      batch.push(f);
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
  if (s.busy || loading.value) return;
  const origin = router.currentRoute.value.fullPath;
  try {
    const occurredAt =
      old &&
      timezone.value === old.timezone &&
      local.value === wall(old.occurredAt, old.timezone)
        ? old.occurredAt
        : utc(local.value, timezone.value);
    const details = Object.fromEntries(
      keys.value
        .filter((k) => d.value[k] !== undefined && d.value[k] !== "")
        .map((k) => [k, d.value[k]]),
    );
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
      notes: notes.value,
      details,
      createdAt: old?.createdAt || now(),
      updatedAt: now(),
      isDemo: s.pet!.isDemo,
      petId: s.pet!.id,
    });
    if (query.doc && !files.value.length) throw Error();
    const ep = !old && typeof query.ep === "string" ? query.ep : undefined;
    await s.run(
      async () => {
        await repo.save(e, files.value, ep);
        dirty.value = false;
      },
      old ? undefined : ep ? "/timeline?ep=" + ep : "/timeline?view=all",
      "saved",
    );
    if (old && !s.error && router.currentRoute.value.fullPath === origin)
      returnToSource();
  } catch {
    s.error = "invalid";
  }
}
function erase() {
  if (confirm(t("sure")))
    s.run(
      async () => {
        await repo.delete(rowId);
        dirty.value = false;
      },
      "/timeline?view=all",
      "deleted",
    );
}

const expanded = ref(!!old || !!query.doc),
  dirty = ref(false);
watch(
  [local, timezone, notes, drafts, files, category],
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
function review(result?: ReturnType<typeof suggest>) {
  category.value = result?.category ?? "other";
  drafts[category.value] = {
    ...defaults[category.value],
    ...result?.details,
  };
  expanded.value = true;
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
  "medication",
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
    "reason",
    "foodName",
  ].includes(k);
</script>
<template>
  <section class="narrow">
    <button type="button" class="textlink" @click="returnToSource">
      <ArrowLeft />{{
        old ? tr("返回上一頁", "Back") : t(medical ? "medical" : "records")
      }}
    </button>
    <h1 class="my-5">
      {{
        old
          ? t("edit") + " · " + s.title(old)
          : medical
            ? tr("新增就醫紀錄", "Add vet visit")
            : query.doc
              ? t("document")
              : t("add")
      }}
    </h1>
    <QuickNote v-if="menu && !composing" v-model="notes" @review="review" />
    <BatchNote
      v-if="menu && !composing && !query.ep && notes.trim()"
      :notes="notes"
      @saved="dirty = false"
    />
    <div v-if="menu && !composing" class="choices">
      <NuxtLink v-for="k in choices" :key="k" :to="target(k)"
        ><i :class="target(k).query.cat"
          ><component :is="icons[target(k).query.cat as Cat]" /></i
        >{{ t(k) }}</NuxtLink
      >
    </div>
    <p v-else-if="!old && id !== 'new'">{{ t("empty") }}</p>
    <form v-else class="panel" @submit.prevent="save">
      <VomitWarning v-if="vomit" />
      <div v-if="medical && !old" class="assist mb-5">
        <template v-if="recent.length && !d.reason">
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
        </template>
        <div v-if="clinics.length && !d.clinicName" class="actions">
          <span>{{ tr("近期院所", "Recent clinics") }}</span>
          <button
            type="button"
            v-for="c in clinics"
            :key="c"
            class="outline"
            @click="d.clinicName = c"
          >
            {{ c }}
          </button>
        </div>
      </div>
      <p v-if="medical" class="mb-5">{{ t("source") }}</p>
      <p>{{ tr("* 必填，其餘選填", "* Required, other fields optional") }}</p>
      <div class="gridform">
        <label v-if="!medical && !query.doc" class="wide"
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
        <label
          >{{ t("occurredAt") }} *<input
            v-model="local"
            type="datetime-local"
            required
        /></label>
        <button
          type="button"
          class="outline wide order-1"
          :aria-expanded="expanded"
          @click="expanded = !expanded"
        >
          {{ expanded ? "−" : "+" }} {{ t("details") }}</button
        ><label v-show="expanded" class="order-2"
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
        <template v-for="k in keys" :key="category + k">
          <fieldset
            v-show="expanded"
            class="wide order-2"
            v-if="k === 'relatedEventIds'"
          >
            <legend>
              {{ t(k) }} · {{ t(medical ? "symptom" : "medical") }}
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
            v-show="expanded || !extra(k)"
            :class="{ 'order-2': extra(k), wide: large.includes(k) }"
            >{{ t(k) }} {{ required(k) ? "*" : "" }}
            <select v-if="opts(k)" v-model="d[k]" :required="required(k)">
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
              v-model="d[k]"
              maxlength="3000"
              :required="required(k)"
            />
            <input
              v-else-if="numeric.includes(k)"
              v-model.number="d[k]"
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
            /> </label
        ></template>
        <label v-show="expanded || category === 'other'" class="wide order-2"
          >{{ t("notes") }}<textarea v-model="notes" maxlength="3000" />
        </label>
      </div>
      <h3 class="mt-6">
        {{
          tr("照片、影片與原始文件", "Photos, videos and original documents")
        }}
        · {{ files.length }} / 10
      </h3>
      <p v-if="vomit">
        {{
          tr(
            "選取照片或影片後會自動在裝置上分析，首次需下載約 104 MB 的模型與執行檔。原件不會上傳。",
            "Photos and videos are analyzed automatically on this device. The first download is about 104 MB. Originals stay local.",
          )
        }}
      </p>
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
          >JPEG, PNG, WebP ≤ 10 MB · PDF ≤ 20 MB · MOV, MP4, WebM ≤ 50 MB</small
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
      <div class="actions">
        <button class="primary" :disabled="s.busy || loading">
          {{ t(s.busy || loading ? "loading" : "save") }}</button><button
          type="button"
          class="outline"
          @click="returnToSource"
        >
          {{ t("cancel") }}</button
        ><button v-if="old" type="button" class="danger" @click="erase">
          <Trash2 />{{ t("delete") }}
        </button>
      </div>
    </form>
  </section>
</template>
