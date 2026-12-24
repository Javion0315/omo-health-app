<script setup lang="ts">
import {
  clauses,
  drafts,
  keywords,
  kinds,
  type Draft,
  type Kind,
} from "../../domain/diary";
import cues from "../../domain/cues.json";
import { now, wall, options } from "../../domain/model";
import { useHealth } from "../store";
const props = defineProps<{ notes: string }>();
const emit = defineEmits<{ saved: [] }>();
const s = useHealth(),
  { tr, t } = s,
  petId = s.pet!.id;
const parts = computed(() => clauses(props.notes));
const groups = computed(() => parts.value.map(keywords));
const canSend = computed(() =>
  groups.value.every((g) => g.length > 0 && g.length <= 24),
);
const list = ref<Draft[]>([]),
  busy = ref(false),
  model = ref(""),
  failed = ref(false);
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
let controller: AbortController | undefined;
function reset() {
  controller?.abort();
  busy.value = false;
  model.value = "";
  failed.value = false;
  list.value = [];
}
watch(() => props.notes, reset);
onUnmounted(reset);
async function review(cloud = false) {
  reset();
  const base = wall(now(), tz);
  let labels: string[] = [];
  if (cloud) {
    const request = new AbortController();
    controller = request;
    busy.value = true;
    try {
      const result = await s.classifyGroups(groups.value, request.signal);
      if (request.signal.aborted) return;
      model.value = result.model;
      labels = result.intents;
    } catch {
      if (request.signal.aborted) return;
      failed.value = true;
    }
    busy.value = false;
  }
  list.value = drafts(parts.value, base, labels);
}
function units(k: Kind) {
  if (k === "weight") return options.unit;
  if (k === "feeding") return options.foodUnit;
  if (k === "hydration") return options.waterUnit;
}
function save() {
  if (
    list.value.some((d) => d.kind === "unknown" || !d.when || !d.notes.trim())
  )
    return;
  s.saveBatch(list.value, tz, petId, () => emit("saved"));
}
</script>
<template>
  <section class="panel mb-5">
    <h2>{{ tr("拆成多筆紀錄", "Split into entries") }} · {{ s.pet!.name }}</h2>
    <p>
      {{
        tr(
          "用逗號或換行分隔，每次最多 10 筆。只記錄目前這隻貓。",
          "Separate up to 10 observations with commas or new lines. Use one cat per note.",
        )
      }}
    </p>
    <template v-if="parts.length > 0 && parts.length <= 10">
      <template v-if="!list.length">
        <button
          class="outline my-3"
          type="button"
          :disabled="busy"
          @click="review()"
        >
          {{ tr("本機拆分與核對", "Split and review locally") }} ({{
            parts.length
          }})
        </button>
        <details v-if="!s.pet!.isDemo" class="assist">
          <summary>
            {{ tr("選用 Gemini 協助分類", "Optional Gemini classification") }}
          </summary>
          <template v-if="canSend">
            <p>
              {{
                tr(
                  "僅傳送下列詞彙的代碼供 Google 分類。免費服務可能由人工審閱及用於改善產品。請勿傳送個人或敏感資訊。每次需重新同意。",
                  "Only codes for the words below go to Google for classification. Free service inputs may be reviewed by people and used to improve products. Send no personal or sensitive information. Consent applies once.",
                )
              }}
            </p>
            <p v-for="(g, i) in groups" :key="i">
              {{ i + 1 }} · {{ g.map((n) => cues[n]).join(" · ") }}
            </p>
            <button
              type="button"
              class="primary"
              :disabled="busy"
              @click="review(true)"
            >
              {{
                busy
                  ? tr("分類中…", "Classifying…")
                  : tr("同意本次傳送並分類", "Allow once and classify")
              }}
            </button>
            <button type="button" v-if="busy" @click="reset">
              {{ t("cancel") }}
            </button>
          </template>
          <p v-else>
            {{
              tr(
                "部分句子沒有可用的詞彙組合，請使用本機拆分。",
                "Some phrases have no usable keyword group. Use local review.",
              )
            }}
          </p>
        </details>
      </template>
      <form v-else @submit.prevent="save">
        <p v-if="failed" role="status">
          {{
            tr(
              "Gemini 無法使用，已改為本機拆分。",
              "Gemini unavailable. Using local review.",
            )
          }}
        </p>
        <p v-if="model">
          {{ model }} ·
          {{ tr("輔助本機分類", "Assisted local classification") }}
        </p>
        <p>
          {{
            tr(
              "未指定時間預填現在，時間不明請補填。核對後再儲存。",
              "Unspecified times default to now. Fill missing times and check before saving.",
            )
          }}
          · {{ tz }}
        </p>
        <VomitWarning v-if="list.some((d) => d.kind === 'vomit')" />
        <fieldset class="my-4" v-for="(d, i) in list" :key="i">
          <legend>{{ i + 1 }} / {{ list.length }}</legend>
          <div class="gridform">
            <label class="wide"
              >{{ tr("內容", "Observation")
              }}<textarea required v-model="d.notes" rows="2" />
            </label>
            <label
              >{{ t("category")
              }}<select
                v-model="d.kind"
                @change="
                  d.unit = '';
                  d.amount = '';
                  d.count = '';
                "
              >
                <option v-for="k in kinds" :key="k" :value="k">
                  {{
                    k === "unknown" ? tr("請選擇類別", "Choose category") : t(k)
                  }}
                </option>
              </select></label
            >
            <label
              >{{ t("occurredAt")
              }}<input v-model="d.when" required type="datetime-local"
            /></label>
            <template v-if="units(d.kind)">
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
                  <option v-for="u in units(d.kind)" :key="u" :value="u">
                    {{ t(u) }}
                  </option>
                </select></label
              >
            </template>
            <label v-else-if="!['unknown', 'behavior'].includes(d.kind)"
              >{{ t("count")
              }}<input type="number" min="1" max="9999" v-model="d.count"
            /></label>
          </div>
          <button type="button" class="textlink" @click="list.splice(i, 1)">
            {{ tr("移除此筆", "Remove entry") }}
          </button>
        </fieldset>
        <div class="actions">
          <button
            class="primary"
            :disabled="
              s.busy ||
              list.some((d) => d.kind === 'unknown' || !d.notes.trim())
            "
          >
            {{ tr("全部儲存", "Save all") }} ({{ list.length }})
          </button>
          <button type="button" @click="reset">{{ t("cancel") }}</button>
        </div>
      </form>
    </template>
  </section>
</template>
