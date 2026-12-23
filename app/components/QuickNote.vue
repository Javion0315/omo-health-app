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
const notes = defineModel<string>({ required: true });
const emit = defineEmits<{ review: [value?: ReturnType<typeof suggest>] }>();
const s = useHealth(),
  { tr, t } = s;
const state = ref<"off" | "loading" | "ready" | "failed">("off");
const status = ref<"idle" | "waiting" | "fallback" | "done">("idle");
const model = ref("");
const index = ref(s.lang === "en" ? 3 : 0);
const cloud = ref<Intent | "unknown">();
const local = ref<Intent>();
const result = computed(() => {
  if (!notes.value.trim() || abstain(notes.value) || cloud.value === "unknown")
    return;
  return cloud.value
    ? suggestion(cloud.value)
    : suggest(notes.value, local.value);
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
  const fail = () => removeModel(true);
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
  <section class="panel mb-5">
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
          "自己輸入的文字只在裝置上處理。請核對分類、時間和數量。",
          "Your own notes stay on this device. Check the category, time and quantities.",
        )
      }}
    </p>
    <div aria-live="polite">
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
      <template v-if="notes.trim() && status !== 'waiting'">
        <p v-if="result">
          <strong
            >{{ tr("建議分類", "Suggested category") }} ·
            {{ t(result.intent) }}</strong
          ><br />
          <small
            >{{
              model ||
              (local ? "MiniLM" : tr("本機字詞比對", "Local word matching"))
            }}
            <template v-if="result.matches.length">
              · {{ result.matches.join(" · ") }}</template
            ></small
          >
        </p>
        <p v-else>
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
      <button
        v-if="result && status !== 'waiting'"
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
