<script setup lang="ts">
import {
  inspectFrame,
  useVisionSession,
} from "../../infrastructure/visionClient";
import type { Look } from "../../domain/vision";
import { ScanSearch } from "@lucide/vue";
import { inspectPatch } from "../../domain/visual";
import { useHealth } from "../store";
const props = defineProps<{
  media?: HTMLVideoElement | HTMLImageElement;
  appearance: string;
}>();
const emit = defineEmits<{ food: []; record: [text: string] }>();
const { tr } = useHealth();
const video = computed(() => props.media instanceof HTMLVideoElement);
const canvas = ref<HTMLCanvasElement>();
const selected = ref(4);
const result = ref<ReturnType<typeof inspectPatch>>();
const failed = ref(false);
const active = ref(false);
const time = ref(0);
const release = useVisionSession();
const pending = ref(false),
  unavailable = ref(false),
  look = ref<Look>(),
  red = ref(false);
let request: AbortController | undefined;
const description = computed(() => ({
  food: tr(
    "疑似可見飼料或食物塊，外觀像未完全消化的食物。",
    "Possible kibble or food chunks resembling incompletely digested food.",
  ),
  red: tr(
    "外觀像紅色液體或血色痕跡。",
    "Possible red fluid or blood-colored streaks.",
  ),
  grounds: tr(
    "疑似深色顆粒，外觀近似咖啡渣。",
    "Possible dark granules resembling coffee grounds.",
  ),
  foam: tr("外觀接近白色泡沫。", "The material resembles white foam."),
  yellow: tr("外觀接近黃色液體。", "The material resembles yellow liquid."),
  hair: tr("疑似有聚集的毛髮。", "Possible clumps of hair."),
  other: tr(
    "無法可靠辨識內容，不能因此排除急症。",
    "Unclear contents. This cannot rule out an emergency.",
  ),
}));
const alertColor = computed(
  () => red.value || look.value === "red" || look.value === "grounds",
);
async function analyze(image: HTMLCanvasElement) {
  request?.abort();
  const current = new AbortController();
  request = current;
  pending.value = true;
  unavailable.value = false;
  look.value = undefined;
  red.value = false;
  try {
    const frame = document.createElement("canvas");
    frame.width = frame.height = 224;
    const ctx = frame.getContext("2d")!;
    ctx.drawImage(image, 0, 0, 224, 224);
    const full = inspectPatch(ctx.getImageData(0, 0, 224, 224).data, 224);
    if (!full) {
      look.value = "other";
      return;
    }
    red.value = full.red;
    const edge = Math.min(image.width, image.height);
    ctx.clearRect(0, 0, 224, 224);
    ctx.drawImage(
      image,
      (image.width - edge) / 2,
      (image.height - edge) / 2,
      edge,
      edge,
      0,
      0,
      224,
      224,
    );
    const value = await inspectFrame(
      ctx.getImageData(0, 0, 224, 224).data,
      current.signal,
    );
    if (!current.signal.aborted) {
      look.value = value;
      unavailable.value = !value;
    }
  } catch {
    if (!current.signal.aborted) unavailable.value = true;
  } finally {
    if (!current.signal.aborted) pending.value = false;
  }
}
function autoCapture() {
  if (!active.value) capture();
}
onMounted(() => {
  const el = props.media;
  if (el instanceof HTMLImageElement) {
    if (el.complete) autoCapture();
    else el.addEventListener("load", autoCapture, { once: true });
  } else if (el instanceof HTMLVideoElement) {
    if (el.readyState >= 2) autoCapture();
    else el.addEventListener("loadeddata", autoCapture, { once: true });
  }
});
onBeforeUnmount(() => {
  props.media?.removeEventListener("load", autoCapture);
  props.media?.removeEventListener("loadeddata", autoCapture);
  request?.abort();
  release();
});
const showGrid = ref(false);
const tone = computed(() => ({
  red: tr("紅色", "Red"),
  yellow: tr("黃色", "Yellow"),
  brown: tr("棕色", "Brown"),
  light: tr("偏亮", "Light"),
  dark: tr("偏暗", "Dark"),
  mixed: tr("其他或混合色", "Other or mixed colors"),
}));
function inspect(n: number) {
  const image = canvas.value!;
  selected.value = n;
  const size = Math.floor(Math.min(image.width, image.height) / 3);
  const x = Math.floor((((n % 3) + 0.5) * image.width) / 3 - size / 2);
  const y = Math.floor(
    ((Math.floor(n / 3) + 0.5) * image.height) / 3 - size / 2,
  );
  const data = image.getContext("2d")!.getImageData(x, y, size, size);
  result.value = inspectPatch(data.data, size);
}
function capture() {
  const source = props.media;
  failed.value = false;
  active.value = false;
  result.value = undefined;
  try {
    if (!source) throw Error();
    const movie = source instanceof HTMLVideoElement;
    if (movie) {
      if (showGrid.value) source.pause();
      if (source.seeking || source.readyState < 2) throw Error();
      time.value = source.currentTime;
    }
    const w = movie ? source.videoWidth : source.naturalWidth;
    const h = movie ? source.videoHeight : source.naturalHeight;
    const factor = Math.min(1, 540 / Math.max(w, h));
    if (Math.min(w, h) * factor < 48) throw Error();
    const image = canvas.value!;
    image.width = Math.round(w * factor);
    image.height = Math.round(h * factor);
    image
      .getContext("2d", { willReadFrequently: true })!
      .drawImage(source, 0, 0, image.width, image.height);
    inspect(4);
    active.value = true;
    void analyze(image);
  } catch {
    request?.abort();
    failed.value = true;
  }
}
const foodRecorded = computed(() =>
  /食物顆粒|未消化|food pieces|undigested/i.test(props.appearance),
);
</script>
<template>
  <section class="visual">
    <div v-if="active" class="ai-observation" aria-live="polite">
      <strong>{{
        tr("AI 外觀初判 · 本機 CLIP", "AI appearance estimate · On-device CLIP")
      }}</strong>
      <small v-if="video">
        · {{ time.toFixed(1) }}
        {{ tr("秒，僅此影格", "s, this frame only") }}</small
      >
      <p v-if="pending">
        {{
          tr(
            "正在本機分析，首次載入可能需要一些時間。",
            "Analyzing on this device. First load may take a moment.",
          )
        }}
      </p>
      <p v-if="unavailable">
        {{
          tr(
            "模型無法載入或分析失敗，可重試或使用下方局部查看。",
            "Model unavailable or analysis failed. Retry or inspect a tile below.",
          )
        }}
      </p>
      <p v-if="look" class="prediction">{{ description[look] }}</p>
      <p v-if="alertColor" class="urgent">
        <b>{{
          tr(
            "需留意疑似血色或深色顆粒",
            "Check for possible blood or dark granules",
          )
        }}</b><br />{{
          tr(
            "食物色素或背景也可能造成誤判。若疑似有血或咖啡渣狀物，請立即前往動物急診。",
            "Food coloring or the background may mislead. If you suspect blood or coffee-ground material, go to an emergency vet now.",
          )
        }}
      </p>
      <p v-if="look === 'food'">
        {{
          tr(
            "若剛吃完就被動流出、腹部沒有明顯用力，可能是食物逆流。記下進食時間及是否有乾嘔或腹部收縮。",
            "Food coming up passively soon after eating may be regurgitation. Note meal timing, retching and abdominal effort.",
          )
        }}
      </p>
      <small>{{
        tr(
          "實驗性外觀比對，主要看畫面中央。可能漏判出血或異物，不能判定消化程度或排除急症。",
          "Experimental visual matching, mainly at the center. It may miss blood or foreign objects and cannot determine digestion or rule out an emergency.",
        )
      }}</small>
      <button v-if="unavailable" type="button" class="outline" @click="capture">
        {{ tr("重試本機分析", "Retry local analysis") }}
      </button>
      <button
        v-if="
          look && look !== 'other' && !appearance.includes(description[look])
        "
        type="button"
        class="outline mt-3"
        @click="
          emit(
            'record',
            tr('AI 外觀推測（未確認）', 'AI appearance estimate (unverified)') +
              ' · ' +
              description[look],
          )
        "
      >
        {{ tr("將未確認的 AI 描述加入外觀", "Add unverified AI description") }}
      </button>
    </div>
    <button
      type="button"
      class="outline"
      @click="
        showGrid = true;
        capture();
      "
    >
      <ScanSearch :size="18" />{{
        video
          ? tr("暫停並查看這一格", "Pause and inspect frame")
          : tr("查看嘔吐物外觀", "Inspect vomit appearance")
      }}
    </button>
    <small v-if="video">{{
      tr(
        "先播放影片，移到想看的畫面。只分析所選的一格。",
        "Play and seek first. Only the selected frame is inspected.",
      )
    }}</small>
    <p v-if="failed" role="status">
      {{
        tr(
          "無法讀取這個畫面。請等預覽載入、播放影片或換一張清晰照片。仍可手動記錄。",
          "Cannot read this frame. Wait for the preview, play the video or choose a clearer photo. Manual entry is available.",
        )
      }}
    </p>
    <div v-show="active && showGrid" class="inspection">
      <p>
        <strong>{{ tr("本機外觀觀察", "On-device visual check") }}</strong><span
          v-if="video"
        >
          · {{ time.toFixed(1) }} {{ tr("秒", "s") }}</span
        >
      </p>
      <p>
        {{
          tr(
            "點選最能看到嘔吐物的一格。只取該格中央的顏色與明暗變化，背景和光線會影響結果。",
            "Choose the tile showing the material. Only color and contrast at its center are sampled. Lighting and background affect results.",
          )
        }}
      </p>
      <div class="frame">
        <canvas ref="canvas" aria-hidden="true" />
        <div class="tiles">
          <button
            v-for="i in 9"
            :key="i"
            type="button"
            :aria-label="tr('區域', 'Tile') + ' ' + i"
            :aria-pressed="selected === i - 1"
            @click="inspect(i - 1)"
          ></button>
        </div>
      </div>
      <div aria-live="polite">
        <template v-if="result">
          <p class="reading">
            {{ tr("區域", "Tile") }} {{ selected + 1 }} ·
            {{ tone[result.tone] }} ·
            {{
              result.textured
                ? tr("明暗變化明顯", "High local contrast")
                : tr("明暗變化較少", "Low local contrast")
            }}
          </p>
          <p v-if="result.red || result.tone === 'dark'" class="danger">
            <b>{{
              result.red
                ? tr("局部偏紅。", "Some areas appear red.")
                : tr("此處偏暗。", "This area appears dark.")
            }}</b>{{
              tr(
                "無法確認是否有血。若疑似血液或咖啡渣狀物，請立即前往動物急診。",
                "Blood cannot be confirmed. If you suspect blood or coffee-ground material, go to an emergency vet now.",
              )
            }}
          </p>
        </template>
        <p v-else>
          {{
            tr(
              "這一格的可見內容不足，請改選其他位置。",
              "Not enough visible material in this tile. Select another.",
            )
          }}
        </p>
      </div>
      <p>
        {{
          tr(
            "影像不能確認成分、消化程度或是否安全。",
            "Images cannot establish contents, digestion or safety.",
          )
        }}
      </p>
      <details>
        <summary>
          {{
            tr("還看得出飼料或食物顆粒？", "Can you still see pieces of food?")
          }}
        </summary>
        <p>
          {{
            tr(
              "能辨認出食物，不代表知道牠為什麼吐。若剛吃完就流出食物、腹部沒有明顯用力，可能是食物逆流。嘔吐時通常可見腹部用力。請記下距離進食多久、有沒有乾嘔及腹部收縮，讓獸醫看原始影片。",
              "Food pieces alone do not explain the cause. Food coming up passively just after eating may be regurgitation. Vomiting usually involves abdominal effort. Note the time since eating, retching and abdominal contractions, and show the original video to your vet.",
            )
          }}
        </p>
        <button
          v-if="!foodRecorded"
          class="outline"
          type="button"
          @click="emit('food')"
        >
          {{
            tr(
              "我看到食物顆粒，加入外觀",
              "I see food pieces. Add to appearance",
            )
          }}
        </button>
        <p v-else role="status">
          {{
            tr(
              "外觀欄位已記錄，儲存前請核對。",
              "Recorded in Appearance. Review before saving.",
            )
          }}
        </p>
      </details>
    </div>
  </section>
</template>
<style scoped>
.ai-observation {
  background: var(--pale);
  border-radius: 14px;
  padding: 14px 16px;
  margin-bottom: 12px;
}
.ai-observation strong {
  color: var(--forest);
}
.prediction {
  font-size: 1.08rem;
  font-weight: 600;
  color: var(--ink);
}
.urgent {
  color: var(--error);
  background: var(--warn);
  padding: 12px;
  border-radius: 10px;
}
.visual {
  flex: 1 0 100%;
  min-width: 0;
}
.inspection {
  padding: 14px;
  background: var(--ivory);
  border-radius: 14px;
  margin-top: 10px;
}
.frame {
  position: relative;
  width: fit-content;
  max-width: 100%;
  margin: 12px auto;
}
canvas {
  display: block;
  max-height: 360px;
  max-width: 100%;
  width: auto;
  height: auto;
}
.tiles {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(3, 1fr);
}
.tiles button {
  min-height: 0;
  padding: 0;
  border-radius: 0;
  border: 1px solid #ffffff80;
  background: transparent;
}
.tiles button[aria-pressed="true"] {
  box-shadow:
    inset 0 0 0 3px white,
    inset 0 0 0 6px var(--forest);
}
.tiles button:focus-visible {
  outline: 3px dashed black;
  outline-offset: -8px;
}
.reading {
  color: var(--forest);
  font-weight: 600;
}
p {
  margin: 8px 0;
}
summary {
  color: var(--forest);
  font-weight: 600;
  cursor: pointer;
}
</style>
