<script setup lang="ts">
import { presets } from "../../domain/places";
import type { Place } from "../../domain/model";
import { useHealth } from "../store";
const { tr, t } = useHealth();
const props = defineProps<{ place: Place }>();
const emit = defineEmits<{ changePlace: [value: Place] }>();
function field(k: keyof Place) {
  return computed({
    get: () => props.place[k],
    set: (value: string) => emit("changePlace", { ...props.place, [k]: value }),
  });
}
const country = field("country"),
  city = field("city"),
  timeZone = field("timezone");
const zones = Intl.supportedValuesOf("timeZone");
function usePreset(p: Place) {
  const i = presets.indexOf(p);
  emit("changePlace", {
    ...p,
    city: tr(p.city, ["Taipei", "Toronto", "Vancouver"][i]!),
    country: tr(p.country, i === 0 ? "Taiwan" : "Canada"),
  });
}
</script>
<template>
  <div class="wide">
    <div class="actions">
      <button
        v-for="(p, i) in presets"
        :key="p.timezone"
        type="button"
        class="outline"
        @click="usePreset(p)"
      >
        {{ tr(p.city, ["Taipei", "Toronto", "Vancouver"][i]!) }}
      </button>
    </div>
    <div class="gridform mt-3">
      <label
        >{{ tr("國家或地區", "Country or region")
        }}<input required maxlength="80" v-model.trim="country"
      /></label>
      <label
        >{{ tr("城市", "City")
        }}<input required maxlength="80" v-model.trim="city"
      /></label>
      <label class="wide"
        >{{ t("timezone")
        }}<select required v-model="timeZone">
          <option v-for="z in new Set([place.timezone, ...zones])" :key="z">
            {{ z }}
          </option>
        </select></label
      >
    </div>
  </div>
</template>
