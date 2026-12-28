<script setup lang="ts">
import { useHealth } from "../store";
const { tr } = useHealth();
const value = defineModel<string>({ required: true });
const day = computed(() => value.value.slice(0, 10));
const time = computed(() => value.value.slice(11));
function changeDay(e: Event) {
  const next = (e.target as HTMLInputElement).value;
  if (next !== day.value) value.value = next;
}
function changeTime(e: Event) {
  const next = (e.target as HTMLInputElement).value;
  value.value = day.value + (next ? "T" + next : "");
}
</script>
<template>
  <label
    >{{ tr("發生日期", "Event date") }} *<input
      type="date"
      :value="day"
      required
      @input="changeDay"
  /></label>
  <div>
    <label
      >{{ tr("發生時間（選填）", "Event time (optional)")
      }}<input type="time" :value="time" :disabled="!day" @input="changeTime"
    /></label>
    <button type="button" v-if="time" class="textlink" @click="value = day">
      {{ tr("只記日期", "Keep date only") }}
    </button>
  </div>
</template>
