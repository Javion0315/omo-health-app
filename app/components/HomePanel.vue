<script setup lang="ts">
import { ArrowRight, ChevronRight, Plus, ClipboardList } from "@lucide/vue";
import { useHealth, icons } from "../store";
import { kg } from "../../domain/model";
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
  <section class="hero">
    <div>
      <h2>{{ s.pet!.name }}</h2>
      <NuxtLink class="textlink" to="/settings"
        ><span
          >{{ [s.pet!.breed, t(s.pet!.sex)].filter(Boolean).join(" · ") }}
          <span v-if="s.pet!.birthDate" class="inline-block">{{
            s.pet!.birthDate
          }}</span>{{
            !s.pet!.birthDate && !s.pet!.sex && !s.pet!.breed
              ? t("profile")
              : ""
          }}</span
        ><ChevronRight
      /></NuxtLink>
    </div>
    <img src="/omo.webp" alt="" />
    <div class="stats">
      <div>
        <small>{{ tr("最近體重", "Last weight") }}</small
        ><b>{{ weights[0] ? kg(weights[0]).toFixed(2) + " kg" : "—" }}</b>
      </div>
      <div>
        <small>{{ tr("近七日紀錄", "Last 7 days") }}</small
        ><b>{{ weekly }}</b>
      </div>
      <div>
        <small>{{ tr("上次就醫", "Last visit") }}</small
        ><b>{{ visit ? s.date(visit, false) : "—" }}</b>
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
  <div class="columns mt-7">
    <section>
      <div class="between">
        <h2>{{ tr("近期紀錄", "Recent records") }}</h2>
        <NuxtLink class="textlink" to="/timeline"
          >{{ tr("查看全部", "View all") }}<ArrowRight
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
        <span>{{ t("vet") }} <ArrowRight /></span
      ></NuxtLink>
      <div class="panel mt-4">
        <h3>{{ tr("體重趨勢", "Weight trend") }} · kg</h3>
        <div v-for="e in weights.slice(0, 5)" :key="e.id" class="between mt-3">
          <small>{{ s.date(e, false) }}</small
          ><meter
            min="0"
            :max="Math.max(...weights.map(kg))"
            :value="kg(e)"
            :aria-label="t('weight')"
          />{{ kg(e).toFixed(2) }}
        </div>
        <p v-if="!weights.length">{{ t("empty") }}</p>
      </div>
    </aside>
  </div>
</template>
