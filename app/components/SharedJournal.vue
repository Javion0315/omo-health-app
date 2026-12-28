<script setup lang="ts">
import {
  House,
  History,
  Stethoscope,
  Paperclip,
  ChevronRight,
  ArrowLeft,
  Layers,
} from "@lucide/vue";
import { icons } from "../store";
import { wall } from "../../domain/model";
import { label } from "../../domain/words";
import type { Card } from "../../infrastructure/vault";
const props = defineProps<{
  rows: Card[];
  en: boolean;
  found: string | null;
}>();
const emit = defineEmits<{ reset: [] }>();
const t = (zh: string, en: string) => (props.en ? en : zh);
const titles = computed(() => [
  t("總覽", "Overview"),
  t("時間軸", "Timeline"),
  t("就醫", "Visits"),
  t("附件", "Files"),
]);
const tabs = [House, History, Stethoscope, Paperclip];
const tab = ref(0),
  pet = ref(props.rows[0]?.pet || ""),
  bundle = ref(""),
  category = ref(""),
  day = ref("");
const pets = computed(() => [...new Set(props.rows.map((r) => r.pet))]);
const records = computed(() => props.rows.filter((r) => r.pet === pet.value));
const date = (r: Card) => wall(r.time, r.zone).replace("T", " ");
const title = (r: Card) => label(r.category, props.en ? "en" : "zh-TW");
const groups = computed(() => {
  const map = new Map<string, Card[]>();
  for (const r of records.value) {
    if (!r.bundle) continue;
    const entries = map.get(r.bundle) || [];
    entries.push(r);
    map.set(r.bundle, entries);
  }
  return map;
});
const visits = computed(() =>
  records.value.filter((r) => r.category === "medical_visit"),
);
const files = computed(() => records.value.filter((r) => r.files.length));
const categories = computed(() => [
  ...new Set(records.value.map((r) => r.category)),
]);
const days = computed(() => [
  ...new Set(records.value.map((r) => date(r).slice(0, 10))),
]);
const list = computed(() => {
  if (bundle.value)
    return [...(groups.value.get(bundle.value) || [])].reverse();
  if (props.found) return records.value.filter((r) => r.id === props.found);
  if (tab.value === 2) return visits.value;
  if (tab.value === 3) return files.value;
  if (tab.value === 0) return records.value.slice(0, 5);
  return records.value.filter(
    (r) =>
      (!category.value || r.category === category.value) &&
      (!day.value || date(r).startsWith(day.value)),
  );
});
const panel = ref<HTMLElement>();
function focusPanel() {
  nextTick(() => panel.value?.focus());
}
function go(n: number) {
  tab.value = n;
  bundle.value = "";
  category.value = "";
  day.value = "";
  emit("reset");
  if (window.matchMedia("(max-width: 900px)").matches) {
    nextTick(() => panel.value?.closest(".journal")?.scrollIntoView());
  }
}
function episode(id: string) {
  bundle.value = id;
  focusPanel();
}
function back() {
  if (bundle.value) bundle.value = "";
  else emit("reset");
  focusPanel();
}
watch(
  () => props.found,
  (id) => {
    bundle.value = "";
    const match = props.rows.find((r) => r.id === id);
    if (match) {
      pet.value = match.pet;
      tab.value = 1;
      day.value = "";
      category.value = "";
    }
  },
);
</script>
<template>
  <section class="journal">
    <div class="profile">
      <select
        v-if="pets.length > 1"
        v-model="pet"
        :aria-label="t('選擇寵物', 'Select pet')"
        @change="go(0)"
      >
        <option v-for="name in pets" :key="name">{{ name }}</option>
      </select>
      <h2 v-else>{{ pet }}</h2>
      <small>{{ t("飼主公開的紀錄", "Shared by the caregiver") }}</small>
      <div class="metrics">
        <button
          v-for="(n, i) in [
            records.length,
            visits.length,
            files.reduce((sum, r) => sum + r.files.length, 0),
          ]"
          :key="i"
          @click="go(i + 1)"
        >
          <b>{{ n }}</b>{{
            [t("紀錄", "Records"), t("就醫", "Visits"), t("附件", "Files")][i]
          }}
        </button>
      </div>
    </div>
    <nav :aria-label="t('展示導覽', 'Shared journal navigation')">
      <button
        v-for="(icon, i) in tabs"
        :key="i"
        :aria-current="tab === i && !bundle && !found ? 'page' : undefined"
        @click="go(i)"
      >
        <component :is="icon" :size="19" />{{ titles[i] }}
      </button>
    </nav>
    <div ref="panel" tabindex="-1" class="content">
      <template v-if="bundle || found">
        <button class="link" @click="back">
          <ArrowLeft :size="18" />{{ t("返回", "Back") }}
        </button>
        <h3>
          {{
            bundle
              ? t("事件經過", "Episode history")
              : t("搜尋結果", "Search result")
          }}
        </h3>
      </template>
      <template v-else-if="tab === 0">
        <h3 v-if="groups.size">{{ t("健康事件", "Health episodes") }}</h3>
        <button
          v-for="[id, group] of groups"
          :key="id"
          class="episode"
          @click="episode(id)"
        >
          <Layers /><span
            ><strong>{{
              group[0]?.text.split("\n")[0] || t("健康事件", "Health episode")
            }}</strong>
            <small
              >{{ date(group[group.length - 1]!).slice(0, 10) }} ·
              {{ group.length }} {{ t("筆紀錄", "records") }}</small
            ></span
          ><ChevronRight />
        </button>
        <div class="heading">
          <h3>{{ t("近期紀錄", "Recent records") }}</h3>
          <button class="link" @click="go(1)">
            {{ t("查看全部", "View all") }}<ChevronRight :size="16" />
          </button>
        </div>
      </template>
      <template v-else>
        <h3>{{ titles[tab] }}</h3>
        <div v-if="tab === 1" class="filters">
          <select
            v-model="category"
            :aria-label="t('篩選類別', 'Filter category')"
          >
            <option value="">{{ t("全部類別", "All categories") }}</option>
            <option v-for="k in categories" :key="k" :value="k">
              {{ label(k, en ? "en" : "zh-TW") }}
            </option>
          </select>
          <select v-model="day" :aria-label="t('篩選日期', 'Filter date')">
            <option value="">{{ t("全部日期", "All dates") }}</option>
            <option v-for="d in days" :key="d">{{ d }}</option>
          </select>
        </div>
      </template>
      <p v-if="!list.length">
        {{ t("這裡還沒有符合的公開紀錄。", "No matching shared entries.") }}
      </p>
      <article v-for="r in list" :key="[tab, bundle, found, r.id].join(':')">
        <details :open="!!bundle || !!found || tab === 3 || list.length === 1">
          <summary>
            <component :is="icons[r.category]" :size="21" />
            <span
              ><strong>{{ title(r) }}</strong
              ><small>{{ date(r) }} · {{ r.zone }}</small></span
            >
            <Paperclip v-if="r.files.length" :size="16" /><ChevronRight
              class="arrow"
              :size="18"
            />
          </summary>
          <div class="body">
            <p>{{ r.text }}</p>
            <FileItem
              v-for="file in r.files"
              :key="file.id"
              :file="file"
              :display-lang="en ? 'en' : 'zh-TW'"
            />
          </div>
        </details>
        <button
          v-if="r.bundle && !bundle"
          class="link"
          @click="episode(r.bundle)"
        >
          {{ t("查看同一事件", "View episode") }} ({{
            groups.get(r.bundle)?.length
          }})<ChevronRight :size="16" />
        </button>
      </article>
    </div>
  </section>
</template>
<style scoped>
.journal {
  margin-top: 1rem;
  --pine: #244e41;
}
.profile {
  padding: 1.25rem;
  border-radius: 24px;
  background: linear-gradient(115deg, #e2eee4, #f5f3e6);
}
h2 {
  font:
    600 2rem Georgia,
    serif;
}
h3 {
  font-size: 1.2rem;
  font-weight: 700;
  margin: 1.15rem 0 0.75rem;
}
small {
  display: block;
  color: #49695c;
  font-size: 0.87rem;
}
button,
select,
summary {
  cursor: pointer;
  min-height: 44px;
  color: inherit;
}
select {
  padding: 8px;
  border: 1px solid #aac1b6;
  border-radius: 12px;
  min-width: 0;
  max-width: 100%;
  background: white;
}
.metrics,
nav,
.filters {
  display: flex;
  gap: 6px;
  margin-top: 1rem;
}
.metrics button,
nav button,
.filters select {
  flex: 1;
  min-width: 0;
}
.metrics button {
  flex-direction: column;
  gap: 2px;
  border-radius: 14px;
  background: #ffffffb5;
  padding: 8px;
  font-size: 0.9rem;
}
.metrics b {
  display: block;
  font-size: 1.45rem;
}
nav {
  margin-bottom: 1rem;
  background: white;
  border: 1px solid #d7e4da;
  border-radius: 16px;
  padding: 5px;
}
@media (max-width: 900px) {
  nav {
    margin: 0;
    padding-bottom: calc(5px + env(safe-area-inset-bottom));
    border-radius: 16px 16px 0 0;
  }
  .journal {
    padding-bottom: 55px;
  }
  .content {
    scroll-margin-bottom: 90px;
  }
}
nav button {
  display: grid;
  justify-items: center;
  gap: 4px;
  font-size: 0.88rem;
  border-radius: 12px;
  padding: 8px 0;
}
nav [aria-current] {
  background: var(--pine);
  color: white;
}
.episode,
article {
  border: 1px solid #d5e2d9;
  border-radius: 18px;
  background: white;
  width: 100%;
  margin: 10px 0;
  box-shadow: 0 5px 18px #143b2507;
}
.episode,
summary,
.link,
.heading {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  text-align: left;
}
.episode,
summary {
  padding: 1rem;
  list-style: none;
}
summary::-webkit-details-marker {
  display: none;
}
span {
  flex: 1;
  min-width: 0;
}
svg {
  flex-shrink: 0;
}
.episode strong {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.heading {
  justify-content: space-between;
}
.link {
  font-size: 0.9rem;
  font-weight: 600;
  padding: 6px;
  color: #35644f;
}
article .link {
  padding: 0 1rem 6px;
  margin-left: auto;
}
details[open] .arrow {
  transform: rotate(90deg);
}
.body {
  padding: 0 1rem 1rem;
  white-space: pre-wrap;
  color: #263d34;
}
.body p {
  margin-bottom: 0.65rem;
}
.content {
  scroll-margin-top: 12px;
}
button:hover,
summary:hover {
  box-shadow: inset 0 0 0 2px #82a694;
  border-radius: 14px;
}
:focus-visible {
  outline: 3px solid #568474;
  outline-offset: 2px;
}
</style>
