<script setup lang="ts">
import { residence, deviceZone } from "../../domain/places";
import { parseDate } from "@internationalized/date";
import { ArrowRight, ChevronRight, Plus, ClipboardList } from "@lucide/vue";
import { activeCases } from "../../domain/continuity";
import { link, useHealth } from "../store";
import { age } from "../../domain/observations";
import { wall, today, sourceDay, kg } from "../../domain/model";
const s = useHealth(),
  { t, tr } = s;
const weights = computed(() => s.rows.filter(kg)),
  visit = computed(() => s.rows.find((e) => e.category === "medical_visit"));
const instant = ref(Date.now());
let refresh: ReturnType<typeof setInterval>;
onMounted(() => {
  refresh = setInterval(() => (instant.value = Date.now()), 60000);
});
onUnmounted(() => clearInterval(refresh));
const home = computed(() => residence(s.pet!));
const active = computed(() =>
  activeCases(
    s.rows,
    s.episodes,
    s.separate,
    instant.value,
    home.value?.timezone ?? deviceZone(),
  ).slice(0, 3),
);
const appointments = computed(() => {
  const end = parseDate(localDay.value).add({ days: 6 }).toString();
  return s.rows
    .flatMap((row) =>
      row.category === "medical_visit" &&
      row.details.followUpAt &&
      row.details.followUpAt >= localDay.value &&
      row.details.followUpAt <= end
        ? [{ row, day: row.details.followUpAt, clinic: row.details.clinicName }]
        : [],
    )
    .sort((a, b) => a.day.localeCompare(b.day));
});
const localDay = computed(() =>
  wall(
    new Date(instant.value).toISOString(),
    residence(s.pet!)?.timezone ?? deviceZone(),
  ).slice(0, 10),
);
const weekly = computed(
  () =>
    s.rows.filter((e) => {
      if (e.occurredAt.length === 10) {
        const day = wall(
          new Date(instant.value).toISOString(),
          e.timezone,
        ).slice(0, 10);
        return (
          e.occurredAt <= day &&
          e.occurredAt >= parseDate(day).subtract({ days: 6 }).toString()
        );
      }
      const diff = Date.now() - Date.parse(e.occurredAt);
      return diff >= 0 && diff < 604800000;
    }).length,
);
const composer = ref<{
  canLeave: () => boolean;
  continueCase: (id: string) => void;
}>();
function changePet(id: string) {
  if (composer.value?.canLeave()) s.switchPet(id);
}
function createPet() {
  if (composer.value?.canLeave()) s.creating = true;
}
</script>
<template>
  <div class="heading">
    <h1>{{ t("home") }}</h1>
    <NuxtLink to="/records/new" class="primary desktop"
      ><Plus />{{ t("add") }}</NuxtLink
    >
  </div>
  <div v-if="!s.pet!.isDemo" class="actions mb-5">
    <PetSwitcher class="w-full" @choose="changePet" />
    <button
      class="outline"
      v-if="s.personalPets.length < 20"
      :disabled="s.busy"
      @click="createPet"
    >
      ＋ {{ tr("新增貓咪", "Add cat") }}
    </button>
  </div>
  <section class="hero">
    <div>
      <h2>{{ s.pet!.name }}</h2>
      <NuxtLink class="textlink" to="/settings"
        ><span
          >{{
            [
              t(s.pet!.species),
              s.pet!.breed || t("unknown"),
              t(s.pet!.sex || "unknown"),
              age(s.pet!.birthDate, today(), s.lang),
            ]
              .filter(Boolean)
              .join(" · ")
          }} </span
        ><ChevronRight
      /></NuxtLink>
    </div>
    <img
      :src="s.pet!.avatar === 'tabby' ? '/omo.webp' : s.pet!.avatar"
      :class="{ 'own-photo': s.pet!.avatar !== 'tabby' }"
      alt=""
    />
    <div class="stats">
      <div>
        <small>{{ tr("最近體重", "Last weight") }}</small><b>{{
          weights[0] ? kg(weights[0]).toFixed(2) + " kg" : "—"
        }}</b>
      </div>
      <div>
        <small>{{ tr("近七日紀錄", "Last 7 days") }}</small><b>{{ weekly }}</b>
      </div>
      <div>
        <small>{{ tr("上次就醫", "Last visit") }}</small><b>{{
          visit ? s.date(visit, false) : "—"
        }}</b>
      </div>
    </div>
  </section>
  <div class="today between">
    <div>
      <h2>{{ tr("今日照護", "Today’s care") }}</h2>
      <small>{{ localDay }} · {{ home?.city || deviceZone() }}</small>
    </div>
    <NuxtLink v-if="s.rows.length" class="primary" to="/vet-visit?prepare=1"
      ><ClipboardList :size="18" />{{
        tr("準備就醫", "Prepare for a visit")
      }}</NuxtLink
    >
  </div>
  <HomeNote ref="composer" :key="s.pet!.id" />
  <section
    v-if="active.length || appointments.length"
    class="panel mt-5 care-list"
  >
    <h3 v-if="appointments.length">
      {{ tr("七日內回診", "Follow-ups in the next 7 days") }}
    </h3>
    <NuxtLink
      class="between"
      v-for="a in appointments"
      :key="a.row.id"
      :to="link(a.row)"
    >
      <strong
        >{{ a.day === localDay ? tr("今天", "Today") : a.day }} ·
        {{ a.clinic }}</strong
      ><ChevronRight />
    </NuxtLink>
    <h3 v-if="active.length">{{ tr("近期觀察", "Recent observations") }}</h3>
    <div class="between" v-for="a in active" :key="a.row.id">
      <div>
        <NuxtLink :to="a.ep ? '/timeline?ep=' + a.ep.id : link(a.row)"
          ><strong>{{ t(a.kind) }} · {{ s.date(a.row) }}</strong></NuxtLink
        >
        <p class="muted">{{ a.row.notes.slice(0, 65) || s.title(a.row) }}</p>
      </div>
      <button
        class="outline"
        type="button"
        @click="composer?.continueCase(a.row.id)"
      >
        {{ tr("補充近況", "Add update") }}
      </button>
    </div>
  </section>
  <h2 class="mt-7">{{ tr("今日健康觀察", "Today’s observations") }}</h2>
  <ObservationGrid
    :rows="s.rows.filter((e) => sourceDay(e) === localDay)"
  /><EpisodePanel compact />
  <div class="columns mt-7">
    <section>
      <div class="between">
        <h2>{{ tr("近期紀錄", "Recent records") }}</h2>
        <NuxtLink class="textlink" to="/timeline?view=all"
          >{{ t("full") }}<ArrowRight
        /></NuxtLink>
      </div>
      <EventList :rows="s.rows.slice(0, 5)" />
    </section>
    <aside>
      <NuxtLink class="callout" to="/vet-visit"
        ><ClipboardList />
        <h2>{{ tr("準備下次就醫", "Prepare for a visit") }}</h2>
        <p>
          {{
            tr(
              "挑選相關紀錄，整理成中英文摘要。",
              "Choose records for a bilingual summary.",
            )
          }}
        </p>
        <span>{{ t("createSummary") }} <ArrowRight /></span
      ></NuxtLink>
      <TrendPanel />
    </aside>
  </div>
</template>
<style scoped>
.today {
  margin: 24px 0 -8px;
  flex-wrap: wrap;
  gap: 12px;
}
.today h2 {
  margin: 0;
}
.care-list .between {
  padding: 12px 0;
  gap: 12px;
  flex-wrap: wrap;
  border-top: 1px solid var(--sage);
}
.care-list .between > div {
  flex: 1 1 175px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.care-list h3 {
  margin: 0 0 12px;
}
.care-list p {
  margin: 4px 0;
}

.hero img.own-photo {
  width: min(31%, 180px);
  height: auto;
  aspect-ratio: 1;
  border-radius: 50%;
  top: 50%;
  transform: translateY(-50%);
  right: 4%;
  object-fit: cover;
}
@media (max-width: 760px) {
  .hero img.own-photo {
    width: min(30%, 96px);
    top: 12px;
    transform: none;
  }
}
</style>
