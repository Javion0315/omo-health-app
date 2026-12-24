<script setup lang="ts">
import { ArrowRight, ChevronRight, Plus, ClipboardList } from "@lucide/vue";
import { useHealth, icons } from "../store";
import { age } from "../../domain/observations";
import { today, sourceDay, kg } from "../../domain/model";
const s = useHealth(),
  { t, tr } = s;
const weights = computed(() => s.rows.filter(kg)),
  visit = computed(() => s.rows.find((e) => e.category === "medical_visit"));
const weekly = computed(
  () =>
    s.rows.filter((e) => {
      const diff = Date.now() - Date.parse(e.occurredAt);
      return diff >= 0 && diff < 604800000;
    }).length,
);
const quick = ["symptom", "feeding", "medication", "medical_visit"] as const;
</script>
<template>
  <div class="heading">
    <h1>{{ t("home") }}</h1>
    <NuxtLink to="/records/new" class="primary desktop"
      ><Plus />{{ t("add") }}</NuxtLink
    >
  </div>
  <div v-if="!s.pet!.isDemo" class="actions mb-5">
    <PetSwitcher class="w-full" @choose="s.switchPet" />
    <button
      class="outline"
      v-if="s.personalPets.length < 20"
      :disabled="s.busy"
      @click="s.creating = true"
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
  <h2 class="mt-7 mb-3">{{ tr("快速記錄", "Quick entry") }}</h2>
  <div class="quick">
    <NuxtLink
      v-for="k in quick"
      :key="k"
      :to="k === 'medical_visit' ? '/medical/new' : '/records/new?cat=' + k"
      ><i :class="k"><component :is="icons[k]" /></i
      >{{ k === "feeding" ? tr("日常", "Daily") : t(k) }}<Plus
    /></NuxtLink>
  </div>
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
