<script setup lang="ts">
import { reconcileLabs } from "../../domain/labs";
import { useHealth } from "../store";
import {
  emptyLab,
  labText,
  parseLabs,
  reportDay,
  type LabBatch,
} from "../../domain/labs";
import { reportFields, type HomeFile } from "../../domain/homeFiles";
const props = defineProps<{
  a: HomeFile;
  auto: boolean;
  day: string;
  accepted?: string;
}>();
const emit = defineEmits<{
  accept: [text: string, fields: ReturnType<typeof reportFields>];
  pending: [state: boolean];
}>();
const { tr } = useHealth();
const form = ref<LabBatch>({ date: "", method: "", sample: "", rows: [] });
const visible = ref(false),
  busy = ref(false),
  failed = ref(false),
  progress = ref(0);
const raw = ref("");
let controller: AbortController | undefined;
const formatted = computed(() => labText(form.value));
const pictures = ref<string[]>([]);
function clearPics() {
  for (const p of pictures.value) URL.revokeObjectURL(p);
  pictures.value = [];
}
function show(text: string, check?: string) {
  raw.value = text;
  const rows =
    check === undefined ? parseLabs(text) : reconcileLabs(text, check);
  const urine =
    props.a.file.documentType === "urinalysis" ||
    /urinalysis|尿液|尿檢/i.test(text);
  const blood =
    props.a.file.documentType === "blood" ||
    /blood (?:test|panel)|血檢|血液|\bCBC\b/i.test(text);
  form.value = {
    date:
      check === undefined || reportDay(text) === reportDay(check)
        ? reportDay(text)
        : "",
    sample: blood === urine ? "" : urine ? "Urine" : "Blood",
    method: "",
    rows: rows.length ? rows : [emptyLab()],
  };
  visible.value = true;
  emit("pending", true);
}
async function scan() {
  if (busy.value) return;
  failed.value = false;
  busy.value = true;
  progress.value = 0;
  emit("pending", true);
  const job = (controller = new AbortController());
  try {
    const { scanReport } = await import("../../infrastructure/labOcr");
    const { text, check, pages } = await scanReport(
      props.a.file.blob,
      job.signal,
      (n) => (progress.value = n),
    );
    if (!job.signal.aborted) {
      clearPics();
      pictures.value = props.a.file.mimeType.startsWith("image/")
        ? [URL.createObjectURL(props.a.file.blob)]
        : pages.map((b) => URL.createObjectURL(b));
      if (parseLabs(text).length || parseLabs(check).length) show(text, check);
      else {
        raw.value = text;
        failed.value = true;
        emit("pending", false);
      }
    }
  } catch {
    if (!job.signal.aborted) {
      failed.value = true;
      emit("pending", visible.value);
    }
  } finally {
    busy.value = false;
  }
}
function skip() {
  controller?.abort();
  visible.value = false;
  failed.value = false;
  emit("pending", false);
}
function confirmRows() {
  if (!formatted.value) return;
  const fields = reportFields(raw.value);
  if (fields.date && fields.date !== form.value.date) {
    delete fields.date;
    delete fields.time;
  }
  emit("accept", formatted.value, fields);
  visible.value = false;
  emit("pending", false);
}
onMounted(() => {
  if (props.accepted) return;
  const text = props.a.labSource;
  if (text && parseLabs(text).length) show(text);
  else if (
    (props.a.file.mimeType.startsWith("image/") ||
      props.a.file.mimeType === "application/pdf") &&
    props.auto &&
    (!text ||
      props.a.file.documentType === "blood" ||
      props.a.file.documentType === "urinalysis")
  )
    void scan();
});
onBeforeUnmount(() => {
  clearPics();
  controller?.abort();
  emit("pending", false);
});
</script>
<template>
  <div
    class="lab-review"
    v-if="
      a.file.mimeType.startsWith('image/') ||
      a.file.mimeType === 'application/pdf'
    "
  >
    <template v-if="busy">
      <p role="status">
        {{
          progress
            ? tr("本機辨識中", "Reading on device") + " " + progress + "%"
            : tr("正在載入裝置端文字辨識…", "Loading on-device OCR…")
        }}
      </p>
      <button type="button" class="textlink" @click="skip">
        {{ tr("停止辨識", "Stop OCR") }}
      </button></template
    >
    <template v-else>
      <p v-if="failed" role="alert">
        {{
          tr(
            "未讀到可用檢驗列，可重試、手動輸入或只留原件。",
            "No usable lab rows. Retry, enter manually or keep the original.",
          )
        }}
      </p>
      <template v-if="visible">
        <h3>{{ tr("核對檢驗數值", "Review lab values") }}</h3>
        <p>
          {{
            tr(
              "請逐列對照原件，尤其是小數點、單位與日期。PDF 只讀前三頁，未辨識的項目可自行補上。",
              "Check decimals, units and dates against the original. Only the first three PDF pages are read. Add missing rows manually.",
            )
          }}
        </p>
        <details v-if="pictures.length">
          <summary>{{ tr("對照掃描原頁", "Check scanned pages") }}</summary>
          <div class="scans">
            <img
              v-for="(url, i) in pictures"
              :key="url"
              :src="url"
              :alt="tr('掃描頁', 'Scanned page') + ' ' + (i + 1)"
            />
          </div>
        </details>
        <details v-if="raw">
          <summary>{{ tr("查看辨識文字", "View extracted text") }}</summary>
          <pre>{{ raw }}</pre>
        </details>
        <p v-if="!form.rows.some((r) => r.raw)">
          {{ tr("未找到可辨識的檢驗列。", "No lab rows detected.") }}
        </p>
        <button
          v-if="!form.date && day"
          type="button"
          class="outline"
          @click="form.date = day"
        >
          {{ tr("採用就醫日期", "Use visit date") }} {{ day }}
        </button>
        <div class="lab-grid">
          <label
            >{{ tr("檢驗日期", "Test date")
            }}<input type="date" v-model="form.date"
          /></label>
          <label
            >{{ tr("檢體", "Specimen")
            }}<select v-model="form.sample">
              <option value="">—</option>
              <option value="Blood">{{ tr("血液", "Blood") }}</option>
              <option value="Urine">{{ tr("尿液", "Urine") }}</option>
              <option value="Other">{{ tr("其他", "Other") }}</option>
            </select></label
          >
        </div>
        <label
          >{{ tr("檢驗方法或儀器（選填）", "Method or instrument (optional)")
          }}<input v-model="form.method" maxlength="60"
        /></label>
        <div v-for="(r, i) in form.rows" :key="i" class="lab-entry">
          <strong v-if="r.uncertain">{{
            tr(
              "兩次辨識未能一致，請對照原件手填結果。",
              "Readings disagree or are incomplete. Enter the result from the original.",
            )
          }}</strong>
          <small v-if="r.raw">{{ r.raw }}</small>
          <div class="lab-grid">
            <label
              >{{ tr("項目", "Test") }}<input v-model="r.name" maxlength="60"
            /></label>
            <label
              >{{ tr("結果", "Value") }}<input v-model="r.value" maxlength="24"
            /></label>
            <label
              >{{ tr("單位", "Unit") }}<input v-model="r.unit" maxlength="60"
            /></label>
            <label
              >{{ tr("參考範圍", "Reference interval")
              }}<input v-model="r.range" maxlength="60"
            /></label>
          </div>
          <button
            type="button"
            class="textlink"
            @click="form.rows.splice(i, 1)"
          >
            {{ tr("略過這列", "Skip row") }}
          </button>
        </div>
        <button
          v-if="form.rows.length < 60"
          type="button"
          class="outline"
          @click="form.rows.push(emptyLab())"
        >
          {{ tr("補一項", "Add row") }}
        </button>
        <p v-if="!formatted">
          {{
            tr(
              "請確認日期、檢體、項目及數值，避免使用 | 或超過 3,000 字。",
              "Check the date, specimen, test and value. Avoid | and stay within 3,000 characters.",
            )
          }}
        </p>
        <div class="actions">
          <button
            type="button"
            class="primary"
            :disabled="!formatted"
            @click="confirmRows"
          >
            {{ tr("核對完成，帶入草稿", "Apply reviewed values") }}
          </button>
          <button type="button" class="textlink" @click="skip">
            {{ tr("取消核對", "Cancel review") }}
          </button>
        </div>
      </template>
      <template v-else-if="accepted">
        <strong>{{ tr("已核對，待儲存", "Reviewed, not yet saved") }}</strong>
        <pre>{{ accepted }}</pre>
        <button
          type="button"
          class="textlink"
          @click="
            visible = true;
            emit('pending', true);
          "
        >
          {{ tr("修改數值", "Revise values") }}
        </button>
        <button type="button" class="textlink" @click="emit('accept', '', {})">
          {{ tr("只留原件", "Keep original only") }}
        </button>
      </template>
      <div v-else class="actions">
        <button class="textlink" type="button" @click="scan">
          {{ tr("辨識檢驗報告", "Scan lab report") }}
        </button>
        <button class="textlink" type="button" @click="show('')">
          {{ tr("手動填入數值", "Enter values") }}
        </button>
      </div>
    </template>
  </div>
</template>
<style scoped>
.scans {
  max-height: 340px;
  overflow: auto;
}
.scans img {
  width: 780px;
  max-width: none;
}
.lab-entry small {
  display: block;
}
@media (max-width: 490px) {
  .lab-review > .lab-grid {
    grid-template-columns: 1fr;
  }
}

.lab-review {
  min-width: 0;
  overflow-wrap: anywhere;
  margin: 8px 0;
  grid-column: 1/-1;
}
.lab-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.lab-grid label,
.lab-grid input,
.lab-grid select {
  min-width: 0;
  width: 100%;
}
.lab-entry {
  margin: 12px 0;
  padding: 12px;
  background: var(--ivory);
  border: 1px solid var(--line);
  border-radius: 14px;
}
pre {
  white-space: pre-wrap;
  max-height: 200px;
  overflow: auto;
  font: inherit;
}
.actions {
  margin-top: 10px;
}
</style>
