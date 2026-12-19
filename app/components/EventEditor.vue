<script setup lang="ts">
import { Upload, Camera, Trash2, ArrowLeft } from "@lucide/vue";
import { useHealth, repo } from "../store";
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
const timezone = ref(old?.timezone || s.data.settings.displayTimezone),
  local = ref(wall(old?.occurredAt || now(), timezone.value)),
  notes = ref(old?.notes || "");
const defaults: Record<string, Record<string, string>> = {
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
      (category.value === "medication" ? "medical_visit" : "symptom"),
  ),
);
const required = (k: string) =>
  ["clinicName", "reason", "weightValue", "unit", "symptomType"].includes(k);
const back = props.medical ? "/medical" : "/records";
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
function save() {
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
      !Object.keys(details).length &&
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
    s.run(() => repo.save(e, files.value), "/timeline", "saved");
  } catch {
    s.error = "invalid";
  }
}
function erase() {
  if (confirm(t("sure")))
    s.run(() => repo.delete(rowId), "/timeline", "deleted");
}
</script>
<template>
  <section class="narrow">
    <NuxtLink class="textlink" :to="back"
      ><ArrowLeft />{{ t(medical ? "medical" : "records") }}</NuxtLink
    >
    <h1 class="my-5">
      {{
        old
          ? t("edit") + " · " + s.title(old)
          : medical
            ? tr("新增就醫紀錄", "Add vet visit")
            : t("add")
      }}
    </h1>
    <p v-if="!old && id !== 'new'">{{ t("empty") }}</p>
    <form v-else class="panel" @submit.prevent="save">
      <p v-if="medical" class="mb-5">{{ t("source") }}</p>
      <div class="gridform">
        <label v-if="!medical" class="wide"
          >{{ t("category")
          }}<select v-model="category" :disabled="!!old">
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
        <label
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
          <fieldset v-if="k === 'relatedEventIds'" class="wide">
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
          <label v-else :class="{ wide: large.includes(k) }"
            >{{ t(k) }} {{ required(k) ? "*" : "" }}
            <select v-if="opts(k)" v-model="d[k]" :required="required(k)">
              <option v-if="!required(k)" :value="undefined">
                — {{ t("unknown") }}
              </option>
              <option v-for="o in opts(k)" :key="o" :value="o">
                {{ t(o) }}
              </option>
            </select>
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
        <label class="wide"
          >{{ t("notes") }}<textarea v-model="notes" maxlength="3000" />
        </label>
      </div>
      <h3 class="mt-6">
        {{
          tr("照片、影片與原始文件", "Photos, videos and original documents")
        }}
        · {{ files.length }} / 10
      </h3>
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
        @remove="files.splice(i, 1)"
        @classify="f.documentType = $event as FileRow['documentType']"
      />
      <div class="actions">
        <button class="primary" :disabled="s.busy || loading">
          {{ t("save") }}</button
        ><NuxtLink class="outline" :to="back">{{ t("cancel") }}</NuxtLink
        ><button v-if="old" type="button" class="danger" @click="erase">
          <Trash2 />{{ t("delete") }}
        </button>
      </div>
    </form>
  </section>
</template>
