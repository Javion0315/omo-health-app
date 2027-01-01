<script setup lang="ts">
import { duplicateGroups } from "../../domain/duplicates";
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
          "拆開後保留原始紀錄，並暫停這些紀錄的自動分組。確定繼續？",
          "Keep the original records and pause automatic grouping for them?",
        ),
      ))
  )
    return;
  await s.saveEpisode(
    { ...a, updatedAt: now(), relatedEventIds: [...a.relatedEventIds] },
    erase,
  );
  if (!s.error) {
    s.missingStatus.delete(a.id);
    draft.value = undefined;
    if (erase) await navigateTo("/timeline");
  }
}
const index = computed(() => new Map(s.rows.map((e, i) => [e.id, { e, i }])));
function repeatedWeight(a: Episode) {
  return duplicateGroups(
    related(a).filter((e) => e.category === "weight"),
  )[0]?.[0]?.id;
}
function related(a: Episode) {
  return a.relatedEventIds
    .map((id) => index.value.get(id)!)
    .filter(Boolean)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.e);
}
const options = computed(() => {
  const selected = new Set(draft.value?.relatedEventIds);
  return [
    ...s.rows.filter((e) => selected.has(e.id)),
    ...s.rows.filter((e) => !selected.has(e.id)),
  ];
});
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
    <template v-if="!compact && !route.query.ep && !draft">
      <p class="my-4">
        {{
          tr(
            "本機會自動整理已連結的紀錄，以及 72 小時內症狀相符的觀察與就醫紀錄。關聯僅供核對，原始紀錄都在完整時間軸。",
            "On this device, linked records and matching observations or visits within 72 hours are grouped for review. All originals remain on the full timeline.",
          )
        }}
      </p>
      <button
        v-if="s.separate.length"
        class="outline"
        :disabled="s.busy"
        @click="s.resetGrouping"
      >
        {{
          tr(
            "恢復所有已拆開紀錄的自動分組",
            "Resume grouping for all separated records",
          )
        }}
        ({{ s.separate.length }})
      </button>
    </template>
    <form v-if="draft" class="panel mt-3" @submit.prevent="save(draft)">
      <p v-if="s.automatic.has(draft.id)">
        {{
          tr(
            "儲存後這組將改由你管理。取消勾選的紀錄會暫停自動分組。",
            "Saving makes this a manual episode. Unchecked records will stay separate.",
          )
        }}
      </p>
      <div class="gridform">
        <label
          >{{ tr("標題", "Title") }} *<input
            v-model="draft.title"
            required
            maxlength="160" /></label
        ><label
          >{{ tr("追蹤狀態", "Tracking status")
          }}<small v-if="s.missingStatus.has(draft.id)">{{
            tr(
              "原狀態未公開，請為副本選擇狀態。",
              "Original status not shared. Choose one for this copy.",
            )
          }}</small
          ><select v-model="draft.status">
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
        :rows="options"
      />
      <div class="actions">
        <button class="primary" :disabled="s.busy">
          {{ t(s.saving ? "saving" : "save") }}</button><button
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
        <p>
          {{ a.startDate }} {{ a.endDate }} ·
          {{
            s.missingStatus.has(a.id)
              ? tr("狀態未公開", "Status not shared")
              : t(s.automatic.has(a.id) ? "autoGroup" : a.status)
          }}
        </p>
        <p v-if="s.automatic.has(a.id)">
          {{ t(s.automatic.get(a.id)!.reason) }} ·
          {{ a.relatedEventIds.length }} {{ tr("筆紀錄", "records") }}
        </p>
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
              v-if="!s.automatic.has(a.id)"
              class="outline"
              :to="'/records/new?ep=' + a.id"
              >{{ t("add") }}</NuxtLink
            ><NuxtLink class="primary" :to="'/vet-visit?ep=' + a.id">{{
              tr("匯出此次病程摘要", "Export episode summary")
            }}</NuxtLink>
          </div>
          <NuxtLink
            v-if="repeatedWeight(a)"
            class="textlink"
            :to="{ path: '/records', query: { review: repeatedWeight(a) } }"
            >{{
              tr(
                "同日體重可能重複，前往核對",
                "Review possible duplicate weights",
              )
            }}</NuxtLink
          >
          <div class="track" v-for="e in related(a).reverse()" :key="e.id">
            <small>{{ s.date(e) }} · {{ e.timezone }}</small
            ><NuxtLink :to="link(e)">{{ s.title(e) }}</NuxtLink>
            <p>{{ describe(e, s.lang) }}</p>
          </div>
          <button class="danger" :disabled="s.busy" @click="save(a, true)">
            {{
              s.automatic.has(a.id)
                ? tr("拆開此組", "Separate records")
                : tr("刪除健康事件", "Delete episode")
            }}
          </button></template
        >
      </section></template
    >
  </section>
</template>
