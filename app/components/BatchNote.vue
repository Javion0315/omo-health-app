<script setup lang="ts">
import { residence, deviceZone } from "../../domain/places";
import EntryWhen from "./EntryWhen.vue";
import { observation } from "../../domain/observationText";
import {
  clauses,
  drafts,
  kinds,
  type Draft,
  type Kind,
} from "../../domain/diary";

import { now, wall, options } from "../../domain/model";
import { useHealth } from "../store";
const props = defineProps<{ notes: string }>();
const emit = defineEmits<{ saved: [] }>();
const s = useHealth(),
  { tr, t } = s,
  petId = s.pet!.id;
const parts = computed(() => clauses(props.notes));
const list = ref<Draft[]>([]);
const tz = deviceZone();
function reset() {
  list.value = [];
}
watch(() => props.notes, reset);
function review() {
  list.value = drafts(
    parts.value,
    wall(now(), residence(s.pet!)?.timezone ?? tz),
  );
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
  <section
    v-if="parts.length > 1 || observation(props.notes).phases.length === 0"
    class="panel mb-5"
  >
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
        <button class="outline my-3" type="button" @click="review()">
          {{ tr("本機拆分與核對", "Split and review locally") }} ({{
            parts.length
          }})
        </button>
      </template>
      <form v-else @submit.prevent="save">
        <p>
          {{
            tr(
              "日期必填，時間不確定可選「只記日期」。核對後再儲存。",
              "Check dates before saving. Choose “Keep date only” if the time is unknown.",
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
            <EntryWhen v-model="d.when" />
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
            {{ s.saving ? s.t("saving") : tr("全部儲存", "Save all") }} ({{
              list.length
            }})
          </button>
          <button type="button" @click="reset">{{ t("cancel") }}</button>
        </div>
      </form>
    </template>
  </section>
</template>
