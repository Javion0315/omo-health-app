<script setup lang="ts">
import { Plus, Printer, Copy, ArrowDownUp } from "@lucide/vue";
import { cats, filterRows, type EventRow } from "../../domain/model";
import { label, report, type Lang } from "../../domain/words";
import { useHealth } from "../store";
const { part } = defineProps<{ part: string }>();
const vet = part === "vet-visit",
  med = part === "medical",
  log = part === "records";
const s = useHealth(),
  { t, tr } = s;
const from = ref(""),
  to = ref(""),
  cat = ref(""),
  clinic = ref(""),
  asc = ref(false),
  lang = ref<Lang>("both");
const clinics = computed(() => [
  ...new Set(
    s.rows.flatMap((e) =>
      e.category === "medical_visit" ? [e.details.clinicName] : [],
    ),
  ),
]);
const rows = computed(() => {
  const arr = filterRows(
    s.rows.filter((e) =>
      med
        ? e.category === "medical_visit"
        : log
          ? e.category !== "medical_visit"
          : true,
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
const chosen = ref<string[]>([]);
const all = () => (chosen.value = rows.value.map((e) => e.id));
all();
const selected = computed(() =>
  rows.value.filter((e) => chosen.value.includes(e.id)),
);
const docs = computed(() =>
  selected.value.flatMap((e: EventRow) => s.files(e.id)),
);
const sections = computed(() =>
  report(s.pet!, selected.value, docs.value, lang.value),
);
const heading = computed(() =>
  [
    "OMO HEALTH · " + label("vet", lang.value),
    s.pet!.isDemo ? "DEMO / SYNTHETIC DATA" : "",
    label("source", lang.value),
  ]
    .filter(Boolean)
    .join("\n"),
);
async function copy() {
  try {
    await navigator.clipboard.writeText(
      [heading.value, ...sections.value.map((a) => a.join("\n"))].join("\n\n"),
    );
    s.flash("copied");
  } catch {
    s.error = "error";
  }
}
function print() {
  window.print();
}
</script>
<template>
  <div class="no-print">
    <div class="heading">
      <h1>
        {{ t(vet ? "vet" : med ? "medical" : log ? "records" : "timeline") }}
      </h1>
      <NuxtLink
        v-if="!vet"
        class="primary"
        :to="med ? '/medical/new' : '/records/new'"
        ><Plus />{{ med ? tr("新增就醫", "Add visit") : t("add") }}</NuxtLink
      >
    </div>
    <div v-if="log" class="between">
      <NuxtLink class="textlink" to="/medical">{{ t("medical") }} →</NuxtLink
      ><NuxtLink class="textlink" to="/medical/new"
        ><Plus />{{ tr("新增就醫", "Add visit") }}</NuxtLink
      >
    </div>
    <div v-if="!med" class="chips">
      <button
        v-for="k in ['', ...cats.filter((k) => !log || k !== 'medical_visit')]"
        :key="k"
        :aria-pressed="cat === k"
        @click="cat = k"
      >
        {{ k ? t(k) : tr("全部", "All") }}
      </button>
    </div>
    <div class="filters">
      <label
        >{{ tr("開始日期", "From") }}<input v-model="from" type="date" /></label
      ><label
        >{{ tr("結束日期", "To") }}<input v-model="to" type="date"
      /></label>
      <label v-if="!log"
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
    <p v-if="vet">
      {{
        tr(
          "摘要僅包含目前篩選且已勾選的事件。分享前請確認檔案、病史、過敏及原文內容。",
          "Only checked records matching the filters appear. Review profile, history, allergies and original text before sharing.",
        )
      }}
    </p>
    <div v-if="vet" class="between">
      <strong
        >{{ tr("選擇要分享的紀錄", "Select records") }} ({{
          selected.length
        }}/{{ rows.length }})</strong
      ><button @click="selected.length === rows.length ? (chosen = []) : all()">
        {{
          selected.length === rows.length
            ? tr("取消全選", "None")
            : tr("全選", "Select all")
        }}
      </button>
    </div>
    <EventList
      v-model="chosen"
      :class="{ scroll: vet }"
      :rows="rows"
      :select="vet"
    />
  </div>
  <template v-if="vet && selected.length">
    <div class="actions no-print">
      <select v-model="lang" :aria-label="tr('摘要語言', 'Report language')">
        <option value="both">中文 + English</option>
        <option value="zh-TW">繁體中文</option>
        <option value="en">English</option></select
      ><button class="outline" @click="copy">
        <Copy />{{ tr("複製文字", "Copy") }}</button
      ><button class="primary" @click="print">
        <Printer />{{ tr("列印 / 儲存 PDF", "Print / Save PDF") }}
      </button>
    </div>
    <article class="panel mt-5">
      <h2>{{ heading.split("\n")[0] }}</h2>
      <p>{{ heading.split("\n").slice(1).join("\n") }}</p>
      <section v-for="a in sections" :key="a[0]">
        <h3>{{ a[0] }}</h3>
        <p v-for="(block, i) in a[1]?.split('\n\n')" :key="i" class="entry">
          {{ block }}
        </p>
      </section>
    </article>
    <div class="no-print">
      <FileItem v-for="f in docs" :key="f.id" :file="f" />
    </div>
  </template>
</template>
