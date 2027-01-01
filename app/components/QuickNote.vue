<script setup lang="ts">
import { useHealth } from "../store";
import demo from "../../domain/demo.json";
import {
  abstain,
  suggest,
  suggestion,
  type Intent,
} from "../../domain/suggest";
import { assets, modelCache } from "../../infrastructure/modelAssets";
import SemanticWorker from "../../infrastructure/semantic.worker?worker";
import { Mic } from "@lucide/vue";
const props = defineProps<{ home?: boolean }>();
const notes = defineModel<string>({ required: true });
import { careInfo } from "../../domain/care";
const care = computed(() => {
  const info = careInfo(notes.value);
  return info.visit || info.onlyMedication;
});
const emit = defineEmits<{
  care: [];
  semantic: [intent?: Intent];
  review: [value?: ReturnType<typeof suggest>];
}>();
const s = useHealth(),
  { tr, t } = s;
import { useDictation } from "../dictation";
import { uncertain } from "../../domain/observationText";
import { clauses, drafts, measurements } from "../../domain/diary";
const message = ref("");
const { voice, stop: stopVoice } = useDictation(
  computed(() => s.lang === "en"),
  tr,
  message,
  (v) => {
    if (s.busy) return;
    if (v && notes.value.length + v.length < 3000)
      notes.value = [notes.value, v].filter(Boolean).join(" ");
    else
      message.value = tr(
        "請改用文字，並確認長度。",
        "Check length and type instead.",
      );
  },
);
const multiple = computed(() => {
  const parts = clauses(notes.value);
  return (
    parts.length > 1 &&
    new Set(
      drafts(parts, new Date().toISOString().slice(0, 16))
        .map((d) => d.kind)
        .filter((k) => k !== "unknown"),
    ).size > 1
  );
});
const state = ref<"off" | "loading" | "ready" | "failed">("off");
const status = ref<"idle" | "waiting" | "fallback" | "done">("idle");
const model = ref("");
const index = ref(s.lang === "en" ? 3 : 0);
const cloud = ref<Intent | "unknown">();
const local = ref<Intent>();
watch(local, (intent) => emit("semantic", intent));
watch(
  () => s.busy,
  (locked) => {
    if (locked) {
      stopVoice();
      message.value = "";
    }
  },
);
const result = computed(() => {
  if (
    multiple.value ||
    !notes.value.trim() ||
    abstain(notes.value) ||
    cloud.value === "unknown"
  )
    return;
  return cloud.value
    ? suggestion(cloud.value)
    : suggest(notes.value, local.value);
});
const prefill = computed(() => {
  const kind = result.value?.intent;
  if (!kind) return "";
  const { amount, count, unit } = measurements(notes.value, kind);
  if (amount) return amount + " " + t(unit);
  if (count) return count + tr(" 次", count === "1" ? " time" : " times");
  return "";
});
let worker: Worker | undefined,
  serial = 0,
  controller: AbortController | undefined;
let timer: ReturnType<typeof setTimeout>,
  timeout: ReturnType<typeof setTimeout>;
function schedule() {
  clearTimeout(timer);
  const id = ++serial;
  local.value = undefined;
  if (
    state.value !== "ready" ||
    !notes.value.trim() ||
    abstain(notes.value) ||
    notes.value.trim().length < 4 ||
    notes.value.length > 300 ||
    status.value === "waiting" ||
    cloud.value
  )
    return;
  timer = setTimeout(() => worker?.postMessage({ id, text: notes.value }), 300);
}
function stop() {
  clearTimeout(timeout);
  clearTimeout(timer);
  worker?.terminate();
  worker = undefined;
  local.value = undefined;
}
async function removeModel(failed = false) {
  stop();
  state.value = failed ? "failed" : "off";
  try {
    await caches.delete(modelCache);
  } catch {
    state.value = "failed";
  }
}
function start() {
  if (worker) return;
  state.value = "loading";
  const fail = () => (props.home ? stop() : removeModel(true));
  try {
    worker = new SemanticWorker();
    timeout = setTimeout(fail, 180000);
    worker.onerror = fail;
    worker.onmessage = ({ data }) => {
      if (data.error) return fail();
      if (data.ready) {
        clearTimeout(timeout);
        state.value = "ready";
        schedule();
      } else if (serial === data.id && demo.intents.includes(data.intent))
        local.value = data.intent;
    };
  } catch {
    fail();
  }
}
let disposed = false;
onMounted(async () => {
  try {
    if (!(await caches.has(modelCache))) return;
    const cache = await caches.open(modelCache);
    const keys = await cache.keys();
    if (
      !disposed &&
      state.value === "off" &&
      assets.every((a) => keys.some((k) => new URL(k.url).pathname === a))
    )
      start();
  } catch {
    /* Basic recognition works without Cache Storage. */
  }
});
function reset() {
  controller?.abort();
  cloud.value = undefined;
  status.value = "idle";
  model.value = "";
  schedule();
}
watch(notes, reset, { flush: "sync" });
onBeforeUnmount(() => {
  disposed = true;
  controller?.abort();
  stop();
});
async function runDemo() {
  if (!s.pet?.isDemo || status.value === "waiting") return;
  const id = index.value;
  const text = demo.samples[id]!;
  if (
    notes.value &&
    notes.value !== text &&
    !confirm(
      tr("要用範例取代目前的筆記嗎？", "Replace this note with the sample?"),
    )
  )
    return;
  notes.value = text;
  await nextTick();
  if (disposed || notes.value !== text) return;
  reset();
  status.value = "waiting";
  schedule();
  const current = new AbortController();
  controller = current;
  try {
    const answer = await s.demoIntent(id, current.signal);
    if (current.signal.aborted) return;
    if (!answer) throw Error();
    cloud.value = answer.intent;
    model.value = answer.model;
    status.value = "done";
  } catch {
    if (!current.signal.aborted) {
      status.value = "fallback";
      schedule();
    }
  }
}
</script>
<template>
  <section v-if="home" class="home-input">
    <div class="between">
      <label for="home-note"
        >{{ tr("一句話記錄", "Quick note") }} · {{ s.pet?.name }}</label
      >
      <button type="button" class="outline" :disabled="s.busy" @click="voice">
        <Mic :size="17" />{{ tr("口述", "Dictate") }}
      </button>
    </div>
    <textarea
      id="home-note"
      v-model="notes"
      rows="2"
      maxlength="3000"
      :readonly="s.busy"
      autocomplete="off"
      spellcheck="false"
      :placeholder="
        tr(
          '說說今天的狀況、貼上筆記，或直接加入照片與報告',
          'Describe what happened, paste notes or add photos and reports',
        )
      "
    />
    <small role="status">{{
      message ||
      tr(
        "在裝置上整理，確認後才儲存。",
        "Processed on this device. Save after review.",
      )
    }}</small>
  </section>
  <section v-else class="panel mb-5">
    <label
      >{{ tr("一句話記錄", "Quick note") }}
      <textarea
        v-model="notes"
        maxlength="3000"
        rows="2"
        spellcheck="false"
        :placeholder="
          tr(
            '例如：吃完沒多久，早餐全吐回來了',
            'Example: She brought her breakfast back up',
          )
        "
      />
    </label>
    <p>
      {{
        tr(
          "在裝置上辨識。儲存前請核對分類、時間和數量。",
          "Recognized on your device. Check the category, time and amounts before saving.",
        )
      }}
    </p>
    <button class="outline" type="button" @click="voice">
      {{ tr("裝置端口述", "Dictate on device") }}
    </button>
    <p role="status">{{ message }}</p>
    <div aria-live="polite">
      <p v-if="multiple && !care">
        {{
          tr("有多個事件，請分筆核對。", "Review multiple events separately.")
        }}
      </p>
      <p v-if="uncertain(notes)">
        {{
          tr(
            "語氣不確定，請保留原文並核對。",
            "Uncertain wording. Keep and verify the original.",
          )
        }}
      </p>
      <p v-if="status === 'waiting'">
        {{
          tr(
            "Gemini 正在分析內建範例…",
            "Gemini is analyzing the built-in sample…",
          )
        }}
      </p>
      <p v-if="status === 'fallback'">
        {{
          tr(
            "Gemini 暫時無法使用，已改用本機辨識。",
            "Gemini unavailable. Using on-device recognition.",
          )
        }}
      </p>
      <template v-if="!care && notes.trim() && status !== 'waiting'">
        <p v-if="result">
          <strong
            >{{ tr("建議分類", "Suggested category") }} ·
            {{ t(result.intent) }}</strong
          ><span v-if="prefill">
            · {{ tr("待核對", "Check") }} {{ prefill }}</span
          ><br />
          <small>
            <span v-if="model">{{ model }}</span>
            <template v-else>
              <span v-if="result.matches.length || !local">{{
                tr("本機字詞比對", "Local word matching")
              }}</span>
              <template v-if="result.matches.length">
                · {{ result.matches.join(" · ") }}</template
              >
              <template v-if="local === result.intent"
                ><template v-if="result.matches.length"> · </template
                ><span>MiniLM</span></template
              >
            </template>
          </small>
        </p>
        <p v-else-if="!multiple && !uncertain(notes)">
          {{ model }}
          {{
            tr(
              "無法確定分類。可以保留原文，手動選擇類別。",
              "No clear match. Keep the note and choose a category manually.",
            )
          }}
        </p>
      </template>
    </div>
    <div v-if="notes.trim()" class="actions">
      <button v-if="care" type="button" class="primary" @click="emit('care')">
        {{ tr("整理就醫與用藥", "Review visit and meds") }}
      </button>
      <button
        v-else-if="result && status !== 'waiting'"
        type="button"
        class="primary"
        @click="emit('review', result)"
      >
        {{ tr("套用並核對", "Apply and review") }}
      </button>
      <button type="button" class="outline" @click="emit('review')">
        {{ tr("保留原文手動分類", "Choose manually with note") }}
      </button>
    </div>
    <div class="assist">
      <strong
        >{{ tr("離線語意辨識", "Offline semantic recognition") }} ·
        MiniLM</strong
      >
      <p v-if="state === 'failed'" role="status">
        {{
          tr(
            "模型載入失敗，仍可使用字詞比對。請確認網路與可用空間。",
            "Model unavailable. Word matching still works. Check your connection and free space.",
          )
        }}
      </p>
      <button
        v-if="state === 'off' || state === 'failed'"
        type="button"
        class="textlink"
        @click="start"
      >
        {{
          tr(
            "下載到此裝置（約 150 MB）",
            "Download to this device (about 150 MB)",
          )
        }}
      </button>
      <template v-else
        ><p role="status">
          {{
            state === "ready"
              ? tr("已啟用，可離線使用", "Ready for offline use")
              : tr("正在準備語意模型…", "Preparing the model…")
          }}
        </p>
        <button type="button" class="textlink" @click="removeModel()">
          {{
            state === "ready"
              ? tr("移除本機模型", "Remove local model")
              : tr("取消下載", "Cancel download")
          }}
        </button></template
      >
    </div>
    <details v-if="s.pet?.isDemo" class="assist">
      <summary>
        {{ tr("試用 Gemini 內建範例", "Try Gemini with a sample") }}
      </summary>
      <p>
        {{
          tr(
            "只會將選定的合成範例交給 Google，編輯後的文字留在本機。",
            "Only the selected synthetic example goes to Google. Edits stay on this device.",
          )
        }}
      </p>
      <label
        >{{ tr("選擇範例", "Choose a sample")
        }}<select v-model="index" :disabled="status === 'waiting'">
          <option v-for="(text, i) in demo.samples" :key="i" :value="i">
            {{ text }}
          </option>
        </select></label
      >
      <button
        type="button"
        class="outline mt-3"
        :disabled="status === 'waiting'"
        @click="runDemo"
      >
        {{ tr("用 Gemini 分析範例", "Analyze sample with Gemini") }}
      </button>
    </details>
  </section>
</template>
<style scoped>
.home-input textarea {
  min-height: 78px;
  margin: 10px 0 2px;
}
.home-input label {
  font-weight: 700;
  min-width: 0;
  overflow-wrap: anywhere;
}
.home-input button {
  flex-shrink: 0;
}
.home-input small {
  color: var(--muted);
}

.assist {
  border-top: 1px solid var(--line);
  padding-top: 12px;
  margin-top: 14px;
  overflow-wrap: anywhere;
}
.assist select {
  width: 100%;
  min-width: 0;
}
.assist button {
  display: block;
  white-space: normal;
  text-align: start;
}
</style>
