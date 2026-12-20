<script setup lang="ts">
import { describe } from "../../domain/clinical";
import { useHealth, link } from "../store";
import { today, uid, now, type Episode } from "../../domain/model";
const props = defineProps<{ compact?: boolean }>();
const s = useHealth(),
  { t, tr } = s,
  route = useRoute();
const active = computed(() =>
  s.episodes.filter((a) =>
    props.compact
      ? a.status !== "closed"
      : !route.query.ep || a.id === route.query.ep,
  ),
);
const draft = ref<Episode>();
function edit(a?: Episode) {
  draft.value = a
    ? structuredClone(a)
    : {
        id: uid(),
        petId: s.pet!.id,
        title: "",
        description: "",
        ownerNotes: "",
        status: "ongoing",
        relatedEventIds: [],
        startDate: today(),
        endDate: "",
        createdAt: now(),
        updatedAt: now(),
      };
}
async function save(a: Episode, erase = false) {
  if (
    s.busy ||
    (erase &&
      !confirm(
        tr(
          "只刪除病程，保留所有原始紀錄？",
          "Delete episode and keep all records?",
        ),
      ))
  )
    return;
  await s.saveEpisode(
    { ...a, updatedAt: now(), relatedEventIds: [...a.relatedEventIds] },
    erase,
  );
  if (!s.error) {
    draft.value = undefined;
    if (erase) await navigateTo("/timeline");
  }
}
function related(a: Episode) {
  const ids = new Set(a.relatedEventIds);
  return s.rows.filter((e) => ids.has(e.id));
}
function follow(a: Episode) {
  return related(a)
    .flatMap((e) =>
      e.category === "medical_visit"
        ? [e.details.followUpAt, e.details.careInstructions].filter(Boolean)
        : [],
    )
    .join(" · ");
}
</script>
<template>
  <section class="mt-6">
    <div class="between">
      <h2>
        {{
          compact ? tr("追蹤中的健康事件", "Active episodes") : t("episodes")
        }}
      </h2>
      <NuxtLink v-if="compact || route.query.ep" to="/timeline" class="textlink"
        >{{ t("timeline") }} →</NuxtLink
      ><button v-else-if="!draft" class="outline" @click="edit()">
        {{ tr("建立健康事件", "New episode") }}
      </button>
    </div>
    <form v-if="draft" class="panel mt-3" @submit.prevent="save(draft)">
      <div class="gridform">
        <label
          >{{ tr("標題", "Title") }} *<input
            v-model="draft.title"
            required
            maxlength="160" /></label
        ><label
          >{{ tr("追蹤狀態", "Tracking status")
          }}<select v-model="draft.status">
            <option
              v-for="k in ['ongoing', 'improving', 'closed']"
              :key="k"
              :value="k"
            >
              {{ t(k) }}
            </option>
          </select></label
        >
        <label
          >{{ tr("開始日期", "Start date") }} *<input
            type="date"
            required
            v-model="draft.startDate" /></label
        ><label
          >{{ tr("結束日期", "End date")
          }}<input type="date" :min="draft.startDate" v-model="draft.endDate"
        /></label>
        <label
          >{{ tr("描述", "Description")
          }}<textarea maxlength="3000" v-model="draft.description" /></label
        ><label
          >{{ t("notes")
          }}<textarea maxlength="3000" v-model="draft.ownerNotes" />
        </label>
      </div>
      <h3>{{ t("relatedEventIds") }}</h3>
      <EventList
        class="scroll"
        select
        v-model="draft.relatedEventIds"
        :rows="s.rows"
      />
      <div class="actions">
        <button class="primary" :disabled="s.busy">
          {{ t("save") }}</button><button
          type="button"
          @click="draft = undefined"
        >
          {{ t("cancel") }}
        </button>
      </div>
    </form>
    <template v-else
      ><p v-if="!active.length" class="my-4">
        {{ tr("目前沒有符合的健康事件。", "No matching episodes.") }}
      </p>
      <section v-for="a in active" :key="a.id" class="panel mt-3">
        <NuxtLink :to="'/timeline?ep=' + a.id" class="textlink"
          >{{ a.title }} →</NuxtLink
        >
        <p>{{ a.startDate }} {{ a.endDate }} · {{ t(a.status) }}</p>
        <p v-if="related(a)[0]">
          {{ s.date(related(a)[0]!) }} · {{ s.title(related(a)[0]!) }}
        </p>
        <p v-if="follow(a)">{{ t("follow") }} · {{ follow(a) }}</p>
        <template v-if="!compact && route.query.ep"
          ><p>{{ a.description }}</p>
          <p>{{ a.ownerNotes }}</p>
          <div class="actions">
            <button class="outline" @click="edit(a)">
              {{ t("edit") }}</button><NuxtLink
              class="outline"
              :to="'/records/new?ep=' + a.id"
              >{{ t("add") }}</NuxtLink
            ><NuxtLink class="primary" :to="'/vet-visit?ep=' + a.id">{{
              tr("匯出此次病程摘要", "Export episode summary")
            }}</NuxtLink>
          </div>
          <div class="track" v-for="e in related(a).reverse()" :key="e.id">
            <small>{{ s.date(e) }} · {{ e.timezone }}</small
            ><NuxtLink :to="link(e)">{{ s.title(e) }}</NuxtLink>
            <p>{{ describe(e, s.lang) }}</p>
          </div>
          <button class="danger" @click="save(a, true)">
            {{ tr("刪除健康事件", "Delete episode") }}
          </button></template
        >
      </section></template
    >
  </section>
</template>
