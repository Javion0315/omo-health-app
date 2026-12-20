<script setup lang="ts">
import { parseDate, getDayOfWeek } from "@internationalized/date";
import { today, sourceDay, cats, type EventRow } from "../../domain/model";
import { useHealth, link } from "../store";
import { describe } from "../../domain/clinical";
const s = useHealth(),
  { tr, t } = s,
  cat = ref(""),
  day = ref(parseDate(today()));
const first = computed(() => day.value.set({ day: 1 }));
const groups = computed(() => {
  const map = new Map<string, EventRow[]>();
  for (const e of s.rows) {
    const k = sourceDay(e);
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(e);
  }
  return map;
});
const entries = computed(() => groups.value.get(String(day.value)) || []);
const dates = computed(() =>
  Array.from(
    { length: first.value.calendar.getDaysInMonth(first.value) },
    (_, i) => first.value.add({ days: i }),
  ),
);
const markers = (d: string) => [
  ...new Set(
    groups.value
      .get(d)
      ?.map((e) =>
        e.category === "medical_visit"
          ? "care"
          : e.category === "symptom"
            ? "sign"
            : "daily",
      ),
  ),
];
</script>
<template>
  <div class="columns calendar-layout mt-5">
    <section class="panel self-start">
      <div class="between">
        <button
          :aria-label="tr('上個月', 'Previous month')"
          @click="day = day.subtract({ months: 1 })"
        >
          ‹
        </button>
        <h3>
          {{
            day.toDate("UTC").toLocaleDateString(s.lang, {
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            })
          }}
        </h3>
        <button
          :aria-label="tr('下個月', 'Next month')"
          @click="day = day.add({ months: 1 })"
        >
          ›</button
        ><button @click="day = parseDate(today())">
          {{ tr("今天", "Today") }}
        </button>
      </div>
      <div class="calendar">
        <small v-for="i in 7" :key="i">{{
          new Date(2023, 0, i).toLocaleDateString(s.lang, { weekday: "narrow" })
        }}</small>
        <div v-for="j in getDayOfWeek(first, 'en-US')" :key="'gap' + j" />
        <button
          v-for="d in dates"
          :key="String(d)"
          :aria-label="
            String(d) +
            ' · ' +
            (groups.get(String(d))?.length || 0) +
            ' ' +
            t('records')
          "
          :aria-pressed="day.compare(d) === 0"
          @click="day = d"
        >
          {{ d.day
          }}<span
            ><b v-for="m in markers(String(d))" :key="m" :class="m"
          /></span>
        </button>
      </div>
      <small>{{
        tr(
          "依發生地日期，綠點為日常、紅點為症狀、棕點為就醫。",
          "Local event dates. Green for daily care, red for symptoms, brown for visits.",
        )
      }}</small>
    </section>
    <section>
      <h2>{{ String(day) }}</h2>
      <ObservationGrid :rows="entries" /><label
        >{{ t("category")
        }}<select v-model="cat">
          <option value="">{{ tr("全部", "All") }}</option>
          <option v-for="c in cats" :key="c" :value="c">{{ t(c) }}</option>
        </select></label
      >
      <p v-if="!entries.some((e) => !cat || cat === e.category)">
        {{ t("empty") }}
      </p>
      <section
        v-for="e in entries.filter((e) => !cat || e.category === cat)"
        :key="e.id"
        class="panel mt-3"
      >
        <NuxtLink class="textlink" :to="link(e)">{{ s.title(e) }} →</NuxtLink
        ><small class="block">{{ s.date(e) }} · {{ e.timezone }}</small
        ><template v-if="e.category !== 'medical_visit'"
          ><p>{{ describe(e, s.lang) }}</p>
          <FileItem v-for="f in s.files(e.id)" :key="f.id" :file="f"
        /></template>
      </section>
    </section>
  </div>
</template>
