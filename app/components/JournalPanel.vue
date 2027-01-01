<script setup lang="ts">
import LabHistory from "./LabHistory.vue";
import HistoryReview from "./HistoryReview.vue";
import { Plus, ArrowDownUp } from "@lucide/vue";
import { cats, filterRows, type EventRow } from "../../domain/model";

import { useHealth } from "../store";
const { part } = defineProps<{ part: string }>();
const route = useRoute();
const view = computed(() => route.query.view),
  med = part === "medical",
  log = part === "records";
const s = useHealth(),
  { t, tr } = s;
const from = ref(""),
  to = ref(""),
  cat = ref(""),
  clinic = ref(""),
  asc = ref(false),
  kind = ref("medical_visit");
const clinics = computed(() => [
  ...new Set(
    s.rows.flatMap((e) =>
      e.category === "medical_visit" ? [e.details.clinicName] : [],
    ),
  ),
]);

function medical(e: EventRow) {
  const types = s.files(e.id).map((f) => f.documentType);
  const visit = e.category === "medical_visit" ? e.details : undefined;
  switch (kind.value) {
    case "document":
      return (
        !!types.length &&
        (!!visit || e.category === "other" || types.some((k) => k !== "other"))
      );
    case "blood":
      return (
        !!visit?.laboratoryResults ||
        types.some((k) => k === "blood" || k === "urinalysis")
      );
    case "xray":
      return (
        !!visit?.imagingResults ||
        types.some((k) => k === "xray" || k === "ultrasound")
      );
    case "vaccine":
      return !!visit?.vaccination || types.includes("vaccine");
    case "medication":
      return (
        !!visit?.prescriptions ||
        e.category === "medication" ||
        types.includes("prescription")
      );
    default:
      return !!visit;
  }
}
const rows = computed(() => {
  const arr = filterRows(
    s.rows.filter((e) =>
      med ? medical(e) : log ? e.category !== "medical_visit" : true,
    ),
    from.value,
    to.value,
    cat.value,
    clinic.value,
  );
  return asc.value ? arr.reverse() : arr;
});
function reset() {
  from.value = to.value = cat.value = clinic.value = "";
  asc.value = false;
}
</script>
<template>
  <div class="no-print">
    <div class="heading">
      <h1>
        {{ t(med ? "medical" : log ? "records" : "timeline") }}
      </h1>
      <NuxtLink class="primary" :to="med ? '/medical/new' : '/records/new'"
        ><Plus />{{ med ? tr("新增就醫", "Add visit") : t("add") }}</NuxtLink
      >
    </div>

    <div v-if="med" class="actions">
      <NuxtLink class="outline" to="/records/new?cat=other&doc=1">{{
        tr("上傳醫療文件", "Add medical document")
      }}</NuxtLink><NuxtLink class="textlink" to="/vet-visit"
        >{{ t("createSummary") }} →</NuxtLink
      >
    </div>
    <LabHistory v-if="med" :key="s.pet!.id" />
    <div v-if="med" class="chips">
      <button
        v-for="(k, i) in [
          'medical_visit',
          'blood',
          'xray',
          'medication',
          'vaccine',
          'document',
        ]"
        :key="k"
        :aria-pressed="kind === k"
        @click="
          kind = k;
          reset();
        "
      >
        {{
          [
            tr("門診", "Visits"),
            tr("檢驗", "Lab tests"),
            tr("影像", "Imaging"),
            t("medication"),
            t("vaccine"),
            t("document"),
          ][i]
        }}
      </button>
    </div>
    <div v-else class="actions">
      <NuxtLink
        :class="view !== 'all' ? 'primary' : 'outline'"
        :to="'/' + part"
        >{{ log ? tr("月曆", "Calendar") : t("episodes") }}</NuxtLink><NuxtLink
        :class="view === 'all' ? 'primary' : 'outline'"
        :to="'/' + part + '?view=all'"
        >{{ log ? tr("歷史紀錄", "History") : t("full") }}</NuxtLink
      >
    </div>
    <HistoryReview v-if="log" :key="s.pet?.id" />
    <CalendarPanel v-if="log && view !== 'all'" /><EpisodePanel
      v-else-if="!med && view !== 'all'"
    /><template v-else>
      <NuxtLink
        v-if="!med && !log && s.automatic.size"
        to="/timeline"
        class="textlink"
        >{{
          tr("查看自動整理的健康事件", "Review automatically grouped episodes")
        }}
        ({{ s.automatic.size }}) →</NuxtLink
      >
      <div v-if="!med" class="chips">
        <button
          v-for="k in [
            '',
            ...cats.filter((k) => !log || k !== 'medical_visit'),
          ]"
          :key="k"
          :aria-pressed="cat === k"
          @click="cat = k"
        >
          {{ k ? t(k) : tr("全部", "All") }}
        </button>
      </div>
      <div class="filters">
        <label
          >{{ tr("開始日期", "From")
          }}<input v-model="from" type="date" /></label
        ><label
          >{{ tr("結束日期", "To") }}<input v-model="to" type="date"
        /></label>
        <label v-if="!log && (!med || kind === 'medical_visit')"
          >{{ t("clinicName")
          }}<select v-model="clinic">
            <option value="">{{ tr("全部", "All") }}</option>
            <option v-for="c in clinics" :key="c">{{ c }}</option>
          </select></label
        >
        <button @click="asc = !asc">
          <ArrowDownUp />{{
            asc ? tr("由舊到新", "Oldest") : tr("由新到舊", "Newest")
          }}</button
        ><button @click="reset">{{ tr("重設", "Reset") }}</button>
      </div>
      <EventList :rows="rows"
    /></template>
  </div>
</template>
