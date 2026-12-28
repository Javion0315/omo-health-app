<script setup lang="ts">
import { useHealth } from "../store";
import { symptomSuggestion, type VisitDraft } from "../../domain/visitNote";
import type { Intent } from "../../domain/suggest";
import SemanticWorker from "../../infrastructure/semantic.worker?worker";
import { modelCache } from "../../infrastructure/modelAssets";
const raw = defineModel<string>({ required: true });
type Preview = VisitDraft & { notes?: string; kind?: string };
type Field = keyof Preview;
const props = defineProps<{ occupied: Record<string, unknown> }>();
const emit = defineEmits<{ apply: [fields: Preview] }>();
const s = useHealth(),
  { t, tr } = s;
const box = ref<HTMLDetailsElement>();
const parsed = computed(() => s.parseVisitNote(raw.value));
const reason = computed(
  () =>
    parsed.value.fields.observedSymptoms || parsed.value.fields.reason || "",
);
const semantic = ref<Intent>();
const kind = computed(() => symptomSuggestion(reason.value, semantic.value));
watch(reason, (value, _, cleanup) => {
  semantic.value = undefined;
  if (
    !value ||
    value.length > 300 ||
    kind.value ||
    typeof caches === "undefined"
  )
    return;
  let worker: Worker | undefined,
    cancelled = false;
  const timer = setTimeout(async () => {
    try {
      if (!(await caches.has(modelCache)) || cancelled) return;
      worker = new SemanticWorker();
      worker.onerror = () => worker?.terminate();
      worker.onmessage = ({ data }) => {
        if (cancelled) return;
        if (data.ready) worker?.postMessage({ text: value, id: 1 });
        else {
          semantic.value = data.intent;
          worker?.terminate();
        }
      };
    } catch {
      worker?.terminate();
    }
  }, 450);
  cleanup(() => {
    cancelled = true;
    clearTimeout(timer);
    worker?.terminate();
  });
});
const fields = computed<Preview>(() => ({
  ...parsed.value.fields,
  kind: kind.value,
  notes: raw.value,
}));
const order: Field[] = [
  "date",
  "time",
  "clinicName",
  "reason",
  "observedSymptoms",
  "treatments",
  "weight",
  "temperatureC",
  "kind",
  "notes",
];
function name(key: Field) {
  if (key === "date") return tr("日期", "Date");
  if (key === "time") return tr("時間", "Time");
  if (key === "kind")
    return tr(
      "另建同時間的症狀紀錄",
      "Create a symptom record at the visit time",
    );
  if (key === "notes")
    return tr("將完整原文存入備註", "Keep the original in notes");
  return t(key === "weight" ? "weightValue" : key);
}
function display(key: Field) {
  const v = fields.value[key];
  if (typeof v === "object") return v.value + " " + v.unit;
  return key === "kind" ? t(String(v)) : v;
}
const available = computed(() =>
  order.filter((k) => fields.value[k] !== undefined),
);
const overrides = ref<Partial<Record<Field, boolean>>>({});
watch(raw, () => (overrides.value = {}), { flush: "sync" });
const checked = (k: Field) =>
  overrides.value[k] ?? (!props.occupied[k] && k !== "kind");
function apply() {
  emit(
    "apply",
    Object.fromEntries(
      available.value.filter(checked).map((k) => [k, fields.value[k]]),
    ),
  );
  if (box.value) {
    box.value.open = false;
    box.value.querySelector("summary")?.focus();
  }
}
</script>
<template>
  <details ref="box" class="assist mb-5 visit-note">
    <summary>{{ tr("AI 就醫筆記整理", "AI visit note assistant") }}</summary>
    <p>
      {{
        tr(
          "一次貼一筆。欄位由本機規則整理，症狀分類可搭配已下載的 MiniLM。筆記不會傳給外部 AI。",
          "Paste one visit at a time. Local rules extract fields. Downloaded MiniLM can assist symptom classification. No note is sent to external AI.",
        )
      }}
    </p>
    <label
      >{{ tr("貼上就醫筆記", "Paste visit note") }}
      <textarea
        v-model="raw"
        rows="5"
        autocomplete="off"
        :spellcheck="false"
        :placeholder="
          tr(
            '2025/04/08 14:30 松林動物醫院\n症狀：咳嗽兩次\n處理方式：抽血\n體重：4.2 kg，體溫：38.4°C',
            '2025/04/08 14:30 Pine Clinic\nSymptoms: Coughed twice\nTreatment: Blood test\nWeight: 4.2 kg, temperature: 38.4°C',
          )
        "
      />
    </label>
    <template v-if="raw.trim()">
      <p v-if="raw.length > 3000" role="alert">
        {{
          tr(
            "筆記超過 3000 字，請縮短後再試。",
            "Shorten the note to 3,000 characters or fewer.",
          )
        }}
      </p>
      <p v-else-if="parsed.multiple" role="alert">
        {{
          tr(
            "找到多個日期，請只保留一次就醫的內容。",
            "Multiple dates found. Keep only one visit.",
          )
        }}
      </p>
      <template v-else>
        <p v-if="parsed.warnings.length" role="status">
          {{ tr("未能確認，請手動核對或補填", "Check or fill in manually") }} ·
          {{ parsed.warnings.map(name).join("、") }}
        </p>
        <p>
          {{
            tr(
              "勾選要帶入的欄位。已有內容預設保留，勾選會取代它。",
              "Select fields to apply. Existing values are kept unless selected.",
            )
          }}
        </p>
        <label v-for="key in available" :key="key" class="choice">
          <input
            type="checkbox"
            :checked="checked(key)"
            @change="overrides[key] = !checked(key)"
          />
          <span
            >{{ name(key) }}
            <strong v-if="occupied[key]">{{
              tr("（取代）", "(replace)")
            }}</strong>
            <small v-if="key !== 'notes'">{{ display(key) }}</small></span
          >
        </label>
        <button
          type="button"
          class="primary"
          :disabled="!available.some(checked)"
          @click="apply"
        >
          {{ tr("帶入表單並核對", "Apply and review") }}
        </button>
      </template>
      <button class="outline" type="button" @click="raw = ''">
        {{ tr("清除貼上的筆記", "Clear pasted text") }}
      </button>
    </template>
  </details>
</template>
<style scoped>
.visit-note {
  display: block;
  overflow-wrap: anywhere;
}
summary {
  cursor: pointer;
  font-weight: 700;
  padding: 0.65rem 0;
}
p,
button {
  margin: 0.65rem 0.5rem 0.65rem 0;
}
.choice {
  display: flex;
  flex-direction: row;
  align-items: flex-start;
  gap: 0.75rem;
  min-height: 44px;
  padding: 0.6rem 0;
  border-top: 1px solid #23483829;
}
.choice input {
  flex: 0 0 20px;
  height: 20px;
}
.choice small {
  display: block;
  white-space: pre-wrap;
  font-size: 1rem;
  font-weight: 400;
}
</style>
