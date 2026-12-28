<script setup lang="ts">
import { orderTime } from "../../domain/model";
import { kg, sourceDay, today } from "../../domain/model";
import { useHealth } from "../store";
import { parseDate } from "@internationalized/date";
const s = useHealth(),
  days = ref(30);
const points = computed(() => {
  const start = parseDate(today())
    .subtract({ days: days.value - 1 })
    .toString();
  const rows = s.rows
    .filter(
      (e) =>
        kg(e) &&
        (!days.value || (sourceDay(e) >= start && sourceDay(e) <= today())),
    )
    .reverse();
  const times = rows.map(orderTime),
    min = times[0] || 0,
    max = times.at(-1) || 0;
  const weights = rows.map(kg),
    low = Math.min(...weights),
    high = Math.max(...weights);
  return rows.map((e, i) => ({
    e,
    x: max === min ? 172 : 38 + (270 * (times[i]! - min)) / (max - min),
    y: high === low ? 70 : 114 - (90 * (kg(e) - low)) / (high - low),
    low,
    high,
  }));
});
</script>
<template>
  <section class="panel mt-4">
    <h3>{{ s.tr("體重趨勢", "Weight trend") }} · kg</h3>
    <div class="chips">
      <button
        v-for="d in [7, 30, 90, 0]"
        :key="d"
        :aria-pressed="days === d"
        @click="days = d"
      >
        {{ d ? d + s.tr(" 天", " d") : s.tr("全部", "All") }}
      </button>
    </div>
    <svg
      v-if="points[0]"
      viewBox="0 0 328 148"
      class="chart"
      role="img"
      :aria-label="s.t('weight')"
    >
      <path d="M35 12V122H315" stroke="currentColor" fill="none" />
      <g font-size="11" fill="currentColor">
        <text x="0" :y="points[0].high === points[0].low ? 74 : 28">
          {{ points[0].high.toFixed(2) }}
        </text>
        <text v-if="points[0].high !== points[0].low" y="118">
          {{ points[0].low.toFixed(2) }}
        </text>
        <text x="32" y="140">{{ sourceDay(points[0].e) }}</text>
        <text v-if="points.length > 1" x="314" text-anchor="end" y="140">
          {{ sourceDay(points.at(-1)!.e) }}
        </text>
      </g>
      <polyline
        :points="points.map((p) => p.x + ',' + p.y).join(' ')"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      />
      <circle
        v-for="p in points"
        :key="p.e.id"
        :cx="p.x"
        :cy="p.y"
        r="4"
        fill="currentColor"
      >
        <title>{{ s.date(p.e) }} · {{ kg(p.e) }} kg</title>
      </circle>
    </svg>
    <p v-if="points.length < 2">
      {{
        s.tr(
          "至少需要兩筆紀錄才能比較。",
          "At least two measurements are needed to compare.",
        )
      }}
    </p>
    <details v-if="points.length">
      <summary>{{ s.t("records") }}</summary>
      <EventList :rows="points.map((p) => p.e)" />
    </details>
  </section>
</template>
