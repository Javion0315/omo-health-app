<script setup lang="ts">
import { deviceZone, placeLabel, places } from "../../domain/places";
import type { Place } from "../../domain/model";
import { useHealth } from "../store";
const s = useHealth(),
  { tr } = s;
const props = defineProps<{
  suggestion?: Place;
  conflict?: boolean;
  fallback?: string;
}>();
const chosen = defineModel<Place | null | undefined>();
const custom = ref(false);
watch(chosen, (v) => {
  if (!v) custom.value = false;
});
const choices = computed(() => places(s.pet!, s.rows));
const same = (a: Place, b: Place) =>
  a.city === b.city && a.country === b.country && a.timezone === b.timezone;
const selection = computed(() =>
  custom.value
    ? "custom"
    : chosen.value === null
      ? "none"
      : !chosen.value
        ? "auto"
        : String(choices.value.findIndex((p) => same(p, chosen.value!))),
);
function change(v: string) {
  custom.value = v === "custom";
  chosen.value =
    v === "auto"
      ? undefined
      : v === "none"
        ? null
        : custom.value
          ? {
              country: "",
              city: "",
              timezone: props.suggestion?.timezone || deviceZone(),
            }
          : choices.value[Number(v)];
}
</script>
<template>
  <div class="place wide">
    <label
      ><span>{{ tr("紀錄地點", "Record location") }}</span>
      <select
        :value="selection"
        @change="change(($event.target as HTMLSelectElement).value)"
      >
        <option value="auto">
          {{ tr("自動", "Auto") }} ·
          {{ suggestion ? placeLabel(suggestion) : fallback || deviceZone() }}
        </option>
        <option v-for="(p, i) in choices" :key="i" :value="String(i)">
          {{ placeLabel(p) }} · {{ p.timezone }}
        </option>
        <option value="custom">
          {{ tr("其他地點（僅這次）", "Other place (this entry)") }}
        </option>
        <option value="none">
          {{ tr("不記地點", "No location") }} · {{ fallback || deviceZone() }}
        </option>
      </select></label
    >
    <PlaceFields
      v-if="custom && chosen"
      :place="chosen"
      @change-place="chosen = $event"
    />
    <p v-if="conflict && chosen === undefined" role="alert">
      {{
        tr(
          "紀錄與居住歷程可能不一致，請選擇本次地點。",
          "Location clues disagree. Choose the location for this entry.",
        )
      }}
    </p>
  </div>
</template>
<style scoped>
.place {
  min-width: 0;
  margin: 8px 0;
}
.place select {
  width: 100%;
  min-width: 0;
  text-overflow: ellipsis;
}
.place p {
  color: var(--error);
}
</style>
