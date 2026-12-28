<script setup lang="ts">
import { parseDate } from "@internationalized/date";
import { ArrowRight, ChevronRight, Plus, ClipboardList } from "@lucide/vue";
import { useHealth } from "../store";
import { age } from "../../domain/observations";
import { wall, today, sourceDay, kg } from "../../domain/model";
const s = useHealth(),
  { t, tr } = s;
const weights = computed(() => s.rows.filter(kg)),
  visit = computed(() => s.rows.find((e) => e.category === "medical_visit"));
const weekly = computed(
  () =>
    s.rows.filter((e) => {
      if (e.occurredAt.length === 10) {
        const day = wall(new Date().toISOString(), e.timezone).slice(0, 10);
        return (
          e.occurredAt <= day &&
          e.occurredAt >= parseDate(day).subtract({ days: 6 }).toString()
        );
      }
      const diff = Date.now() - Date.parse(e.occurredAt);
      return diff >= 0 && diff < 604800000;
    }).length,
);
const composer = ref<{ canLeave: () => boolean }>();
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
  <HomeNote ref="composer" :key="s.pet!.id" />
  <h2 class="mt-7">{{ tr("今日健康觀察", "Today’s observations") }}</h2>
  <ObservationGrid
    :rows="s.rows.filter((e) => sourceDay(e) === today())"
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
