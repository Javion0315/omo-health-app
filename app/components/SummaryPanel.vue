<script setup lang="ts">
import { translationMemory } from "../../domain/medicationMemory";
import { translationKey, type TranslationEntry } from "../../domain/model";
import { genericPhrase } from "../../domain/geminiText";
import GeminiReview from "./GeminiReview.vue";
import { trial } from "../../infrastructure/cloud";
import { reportEnglish, type Translate } from "../../domain/reportEnglish";
import {
  checkedDraft,
  eligible,
  medicalField,
  displayTranslation,
} from "../../domain/translation";
import { handoff } from "../../domain/handoff";
import { overview } from "../../domain/diary";
import { parseDate } from "@internationalized/date";
import { today, filterRows, sourceDay } from "../../domain/model";
import { label, type Lang } from "../../domain/words";
import { clinical, type Mode } from "../../domain/clinical";
import { courseLines, recent } from "../../domain/continuity";
import { deviceZone, residence } from "../../domain/places";
import { kg } from "../../domain/model";
import { link, useHealth } from "../store";
const s = useHealth(),
  { tr, t } = s,
  q = useRoute().query;
const prepare = q.prepare === "1";
const zone = residence(s.pet!)?.timezone ?? deviceZone();
const canada =
  /加拿大|canada/i.test(residence(s.pet!)?.country ?? "") ||
  /^America\/(Toronto|Vancouver)$/.test(zone);
const mode = ref<Mode>(q.ep ? "episode" : "quick"),
  epId = ref(String(q.ep || "")),
  ep = computed(() =>
    mode.value === "episode"
      ? s.episodes.find((e) => e.id === epId.value)
      : undefined,
  );
const auto = computed(() => s.automatic.get(epId.value));
const reason = ref(""),
  questions = ref(""),
  past = ref(""),
  lang = ref<Lang>(prepare ? "both" : s.lang),
  docs = ref(prepare),
  draft = ref(false),
  confirmed = ref(false),
  paper = ref<HTMLElement>();
const from = ref(""),
  to = ref(today()),
  span = ref(7);
watch(
  span,
  (n) => {
    if (n) {
      to.value = today();
      from.value = parseDate(to.value)
        .subtract({ days: n - 1 })
        .toString();
    }
  },
  { immediate: true },
);
const rows = computed(() => {
  if (mode.value !== "episode") return filterRows(s.rows, from.value, to.value);
  const ids = new Set(ep.value?.relatedEventIds);
  return s.rows.filter((e) => ids.has(e.id));
});
const chosen = ref<string[]>([]);
function all() {
  chosen.value = rows.value.map((e) => e.id);
}
all();
if (prepare) {
  const week = recent(s.rows, Date.now(), zone, 7 * 24);
  const scope = week.length ? week : s.rows.slice(0, 1);
  const dates = scope.map(sourceDay).sort();
  if (dates.length) {
    span.value = 0;
    from.value = dates[0]!;
    to.value = dates.at(-1)!;
    chosen.value = scope.map((e) => e.id);
  }
}
watch([from, to, epId, mode], all);
const selected = computed(() => {
  const ids = new Set(chosen.value);
  return rows.value.filter((e) => ids.has(e.id));
});
const files = computed(() =>
  docs.value ? selected.value.flatMap((e) => s.files(e.id)) : [],
);

const router = useRouter();
const fastLinks = computed(() =>
  selected.value.filter((e) => s.files(e.id).length),
);
const sourceEpisode = typeof q.ep === "string" ? q.ep : "";
const returnPath = computed(() => {
  if (sourceEpisode)
    return s.episodes.some((a) => a.id === sourceEpisode)
      ? "/timeline?ep=" + sourceEpisode
      : "/timeline";
  const previous = window.history.state?.back;
  return typeof previous === "string" &&
    /^\/(?:medical|timeline)?(?:[?].*)?$/.test(previous)
    ? previous
    : "/";
});
const returnLabel = computed(() =>
  returnPath.value.startsWith("/timeline?ep=")
    ? tr("返回病程詳情", "Back to episode")
    : returnPath.value.startsWith("/timeline")
      ? tr("返回健康時間軸", "Back to timeline")
      : returnPath.value.startsWith("/medical")
        ? tr("返回就醫紀錄", "Back to medical records")
        : tr("返回健康總覽", "Back to overview"),
);
function goBack() {
  if (window.history.state?.back === returnPath.value) router.back();
  else router.replace(returnPath.value);
}
const bilingual = computed(() => lang.value === "both");
const primary = computed(() => (lang.value === "en" ? "en" : "zh-TW"));
const l = (k: string) => label(k, primary.value);
const en = (k: string) => label(k, "en");
const privatePet = computed(() => !!s.pet && !s.pet.isDemo && !trial);
const remembered = computed(
  () =>
    new Map(
      [
        ...translationMemory(
          privatePet.value ? (s.pet?.translations ?? []) : [],
          s.rows,
        ).values(),
      ].map((item) => [translationKey(item), item.english]),
    ),
);
const remember = ref(true);
const saving = ref(false);
const originalOnly = ref(new Set<string>());
const edits = ref(new Map<string, string>());
watch(
  () => s.pet?.id,
  () => {
    remember.value = true;
    originalOnly.value.clear();
    edits.value.clear();
    machine.value.clear();
    stopTranslation();
  },
);
function revise(key: string, event: Event) {
  edits.value.set(key, (event.target as HTMLTextAreaElement).value);
  confirmed.value = false;
}
const machine = ref(new Map<string, string>());
const running = ref(false),
  progress = ref(0),
  total = ref(0),
  failed = ref(false);
let worker: Worker | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
const automatic = ref(true);
const previewGemini = ref(false);
const geminiMessage = ref("");
const panel = ref<HTMLElement>();
const cloudFields = computed(() =>
  privatePet.value && draft.value && lang.value !== "zh-TW"
    ? reports.value.translations.filter(
        (f) =>
          [
            "reason",
            "followup",
            "notes",
            "behavior",
            "appearance",
            "intake",
            "foodName",
          ].includes(f.field) &&
          genericPhrase(f.source) &&
          !s.personalPets.some((p) => p.name && f.source.includes(p.name)) &&
          !remembered.value.has(f.key) &&
          !originalOnly.value.has(f.key) &&
          !edits.value.get(f.key)?.trim() &&
          (machine.value.has(f.key) ||
            f.suggestion.startsWith("Original (untranslated):")),
      )
    : [],
);
const phrases = computed(() =>
  Array.from(new Set(cloudFields.value.map((f) => f.source))),
);
const reviewing = computed(
  () => previewGemini.value && phrases.value.length > 0,
);
function finishGemini(
  result: Map<string, string>,
  state: "quota" | "fallback" | "success" | "local",
) {
  const fields = cloudFields.value;
  for (const f of fields) {
    const value = result.get(f.source);
    if (value) machine.value.set(f.key, value);
  }
  confirmed.value = false;
  geminiMessage.value = {
    quota: tr(
      "Gemini 額度不足或已達使用限制，剩餘文字改用本機翻譯。",
      "Gemini limit reached. Using on-device translation.",
    ),
    fallback: tr(
      "Gemini 未能完成翻譯，剩餘文字改用本機處理。",
      "Gemini could not finish. Remaining text is handled on device.",
    ),
    success: tr(
      "已帶入 Gemini 英文草稿，其餘內容由本機處理。請核對原文。",
      "Gemini drafts added. Other text is handled locally. Check the originals.",
    ),
    local: "",
  }[state];
  automatic.value = true;
  previewGemini.value = false;
}
watch([lang, draft, () => s.pet?.id], () => {
  if (!draft.value || lang.value === "zh-TW" || !privatePet.value)
    previewGemini.value = false;
});
watch([lang, draft, selected, reason, questions, past], () => {
  geminiMessage.value = "";
});
watch(previewGemini, () => {
  confirmed.value = false;
});

const scheduled = ref(false);
let autoTimer: ReturnType<typeof setTimeout> | undefined;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
let generation = 0;
function resetJob() {
  generation++;
  clearTimeout(autoTimer);
  clearTimeout(timer);
  clearTimeout(idleTimer);
  scheduled.value = false;
  running.value = false;
  failed.value = false;
  total.value = 0;
  if (worker) {
    worker.postMessage({ id: generation, items: [] });
    idleTimer = setTimeout(() => stopTranslation(), 60000);
  }
}
function stopTranslation(error = false) {
  worker?.terminate();
  worker = undefined;
  resetJob();
  failed.value = error;
}
onBeforeUnmount(() => stopTranslation());
function translator() {
  const fields = new Map<
    string,
    {
      key: string;
      field: string;
      source: string;
      clinic?: string;
      suggestion: string;
    }
  >();
  const translate: Translate = (field, source, clinic) => {
    if (field !== "drug" && !/\p{Script=Han}/u.test(source)) return source;
    if (field === "treatments" && /[\r\n]/.test(source)) {
      return source
        .split(/\r\n?|\n/)
        .map((line) => translate(field, line, clinic))
        .join("\n");
    }
    if (
      field === "treatments" &&
      reportEnglish(field, source).startsWith("Original (untranslated):")
    ) {
      const clauses = source.split(/([，、；;]|(?<!\d),|,(?!\d))/);
      if (clauses.length > 1 && clauses.length <= 41)
        return clauses
          .map((part, i) => (i % 2 ? part : translate(field, part, clinic)))
          .join("");
    }
    const key = translationKey({ field, source, clinic });
    const local =
      remembered.value.get(key) ??
      machine.value.get(key) ??
      reportEnglish(field, source, clinic);
    const clinicKey = translationKey({
      field: "clinicName",
      source: clinic ?? "",
    });
    const clinicEdit =
      clinic &&
      !originalOnly.value.has(clinicKey) &&
      (edits.value.get(clinicKey)?.trim() || remembered.value.get(clinicKey));
    const suggestion =
      clinicEdit &&
      field === "notes" &&
      !local.startsWith("Original (untranslated):")
        ? local.replaceAll(
            reportEnglish("clinicName", clinic!),
            () => clinicEdit,
          )
        : local;
    fields.set(key, {
      key,
      field,
      source,
      suggestion,
      clinic: field === "notes" ? clinic : undefined,
    });
    const edit = edits.value.get(key)?.trim();
    const keep = originalOnly.value.has(key);
    if (field === "drug" && !edit && suggestion === source && !keep)
      return source;
    return displayTranslation(
      field,
      source,
      keep ? "Original (untranslated): " + source : edit || suggestion,
      bilingual.value,
      !edit && !remembered.value.has(key) && machine.value.has(key),
    );
  };
  return { fields, translate };
}
// Typing a follow-up question must not regenerate the clinical history.
const clinicalDraft = computed(() => {
  const date = today();
  const { fields, translate } = translator();
  const render = (locale: Lang) =>
    clinical(
      s.pet!,
      selected.value,
      files.value,
      locale,
      mode.value,
      date,
      translate,
    );
  const main = render(primary.value);
  const english = bilingual.value ? render("en") : undefined;
  return { main, english, fields };
});
const reports = computed(() => {
  const { main, english, fields: clinicalFields } = clinicalDraft.value;
  const { fields, translate } = translator();
  const extra = (key: string, value?: string) =>
    lang.value === "zh-TW" || !value ? "" : translate(key, value);
  const custom = {
    reason: extra("reason", reason.value),
    title: extra(
      "episodes",
      auto.value?.titleKey ? undefined : ep.value?.title,
    ),
    description: extra("details", ep.value?.description),
    owner: extra("notes", ep.value?.ownerNotes),
    medicalHistory: extra("medicalHistory", past.value),
    followup: extra("followup", questions.value),
  };
  const translations = [...new Map([...clinicalFields, ...fields]).values()];
  const pending = translations.filter(
    (f) =>
      originalOnly.value.has(f.key) ||
      (f.suggestion.startsWith("Original (untranslated):") &&
        !edits.value.get(f.key)?.trim()),
  ).length;
  return { main, english, translations, pending, custom };
});
const changes = computed(() => {
  const values: TranslationEntry[] = [];
  if (!privatePet.value) return values;
  for (const f of reports.value.translations) {
    const english = edits.value.get(f.key)?.trim();
    if (english && !originalOnly.value.has(f.key) && english !== f.suggestion)
      values.push({
        field: f.field,
        source: f.source,
        ...(f.clinic ? { clinic: f.clinic } : {}),
        english,
      });
  }
  return values;
});
async function approve(event: Event) {
  const checked = (event.target as HTMLInputElement).checked;
  if (!checked || !remember.value || !changes.value.length) {
    confirmed.value = checked;
    return;
  }
  const id = s.pet!.id,
    before = paper.value?.innerText;
  saving.value = true;
  try {
    await s.updateTranslations(id, changes.value);
    await nextTick();
    confirmed.value =
      !s.error &&
      s.pet?.id === id &&
      before === paper.value?.innerText &&
      !changes.value.length;
  } finally {
    saving.value = false;
  }
}
async function forget(key: string) {
  confirmed.value = false;
  await s.updateTranslations(s.pet!.id, [], key);
  if (!s.error && !remembered.value.has(key)) edits.value.delete(key);
}
const candidates = computed(() =>
  reports.value.translations.filter(
    (f) =>
      eligible(f.field) &&
      !originalOnly.value.has(f.key) &&
      f.suggestion.startsWith("Original (untranslated):") &&
      !edits.value.get(f.key)?.trim(),
  ),
);
const aiCount = computed(
  () =>
    reports.value.translations.filter(
      (f) =>
        !originalOnly.value.has(f.key) &&
        !remembered.value.has(f.key) &&
        machine.value.has(f.key) &&
        !edits.value.get(f.key)?.trim(),
    ).length,
);
function translateDraft() {
  scheduled.value = false;
  const list = candidates.value;
  if (!list.length || running.value || confirmed.value) return;
  clearTimeout(idleTimer);
  const id = ++generation;
  running.value = true;
  progress.value = 0;
  total.value = list.length;
  failed.value = false;
  const timeout = () => {
    clearTimeout(timer);
    timer = setTimeout(() => stopTranslation(true), 120000);
  };
  try {
    const current = (worker ??= new Worker(
      new URL("../../infrastructure/translation.worker.ts", import.meta.url),
      { type: "module" },
    ));
    current.onerror = () => {
      if (worker === current) stopTranslation(true);
    };
    current.onmessage = ({ data }) => {
      if (worker !== current || id !== generation) return;
      if (data.error) {
        stopTranslation(true);
        return;
      }
      if (data.id !== id) return;
      const f = list[progress.value++]!;
      const value = checkedDraft(f.source, data.value);
      if (
        value &&
        !originalOnly.value.has(f.key) &&
        !edits.value.get(f.key)?.trim() &&
        !remembered.value.has(f.key)
      ) {
        machine.value.set(f.key, value);
        confirmed.value = false;
      }
      if (progress.value === list.length) {
        clearTimeout(timer);
        running.value = false;
        idleTimer = setTimeout(() => {
          worker?.terminate();
          worker = undefined;
        }, 60000);
      } else timeout();
    };
    timeout();
    current.postMessage({
      id,
      items: list.map(({ field, source }) => ({ field, source })),
    });
  } catch {
    stopTranslation(true);
  }
}
watch(
  [
    draft,
    lang,
    selected,
    reason,
    questions,
    past,
    docs,
    mode,
    automatic,
    reviewing,
  ],
  (values, previous) => {
    if (
      reviewing.value ||
      !automatic.value ||
      !draft.value ||
      lang.value === "zh-TW"
    ) {
      stopTranslation();
      return;
    }
    resetJob();
    if (!candidates.value.length || confirmed.value) return;
    const typing =
      previous[0] && [3, 4, 5].some((i) => values[i] !== previous[i]);
    if (typing) {
      scheduled.value = true;
      autoTimer = setTimeout(translateDraft, 280);
    } else translateDraft();
  },
  { flush: "post" },
);
const blocks = computed(() => {
  const { main, english } = clinicalDraft.value;
  return (["history", "daily", "visits", "docs"] as const).map((field, i) => ({
    key: ["recent", "measure", "visits", "docs"][i]!,
    rows: main[field].map((text, j) => ({
      text,
      english: english?.[field][j],
    })),
  }));
});
const courses = (en: boolean) =>
  courseLines(
    selected.value,
    ep.value ? [ep.value] : s.episodes,
    (k) => label(k, en ? "en" : "zh-TW"),
    en,
  );
const mainCourse = computed(() => courses(primary.value === "en"));
const englishCourse = computed(() => (bilingual.value ? courses(true) : []));
const quickFacts = computed(() => {
  const weight = selected.value.find((e) => kg(e));
  const temp = selected.value.find(
    (e) => e.category === "medical_visit" && e.details.temperatureC,
  );
  const meds = selected.value.flatMap((e) =>
    e.category === "medication" && e.details.drug ? [e.details.drug] : [],
  );
  return [
    [
      weight ? kg(weight).toFixed(2) + " kg · " + sourceDay(weight) : "",
      "體重",
      "Weight",
    ],
    [
      temp?.category === "medical_visit"
        ? temp.details.temperatureC + " °C · " + sourceDay(temp)
        : "",
      "體溫",
      "Temperature",
    ],
    [[...new Set(meds)].join(" / "), "用藥原文", "Medicines (original)"],
  ] as const;
});
const reviewOnly = ref(false);
function issue(f: { key: string; source: string; suggestion: string }) {
  if (originalOnly.value.has(f.key)) return "";
  const value = edits.value.get(f.key)?.trim() || f.suggestion;
  if (value.startsWith("Original (untranslated):"))
    return tr("尚無英文，請對照原文", "English missing. Check original");
  if (!checkedDraft(f.source, value))
    return tr(
      "請核對數字、單位、時間與語意",
      "Check numbers, units, timing and meaning",
    );
  if (
    !remembered.value.has(f.key) &&
    !edits.value.get(f.key)?.trim() &&
    /又|再|沒|未|否認|但|不|可能|疑似|好像|[0-9]/.test(f.source)
  )
    return tr(
      "核對次數、否定或不確定語氣",
      "Check counts, negation or uncertainty",
    );
  return "";
}
const flags = computed(() => reports.value.translations.filter(issue));
const medicineKeys = ["drug", "dose", "route", "period", "detailsLabel"];
const period = computed(() => {
  const days = selected.value.map(sourceDay).sort();
  return ep.value
    ? [days[0], days.at(-1)].join(" – ")
    : from.value + " – " + to.value;
});
watch([selected, mode, lang, reason, questions, docs, past], () => {
  confirmed.value = false;
});
watch([mode, from, to, epId, chosen], () => (draft.value = false), {
  deep: true,
});
async function expandReport() {
  const ids = chosen.value;
  mode.value = mode.value === "quick" ? "comprehensive" : "quick";
  await nextTick();
  chosen.value = rows.value.filter((e) => ids.includes(e.id)).map((e) => e.id);
  await nextTick();
  await generate();
}
async function generate() {
  draft.value = true;
  await nextTick();
  (reviewing.value
    ? panel.value
    : (document.getElementById("fast-actions") ?? paper.value)
  )?.scrollIntoView();
}
onMounted(() => {
  if (prepare && selected.value.length) void generate();
});
async function copy() {
  try {
    await navigator.clipboard.writeText(paper.value!.innerText);
    s.flash("copied");
  } catch {
    s.error = "error";
  }
}
function openReview() {
  const details = document.querySelector<HTMLDetailsElement>(
    "details.translations",
  );
  if (details) {
    reviewOnly.value = true;
    details.open = true;
    details.scrollIntoView();
  }
}
function print() {
  window.print();
}
</script>
<template>
  <div class="no-print narrow">
    <button class="textlink back" @click="goBack">← {{ returnLabel }}</button>
    <h1>{{ t("vet") }}</h1>
    <p v-if="prepare">
      {{
        tr(
          "已選近七天的紀錄，若無則選最近一筆。可調整範圍，附件只列索引。",
          "Last seven days or the latest entry if empty. Adjust as needed. Attachments are listed only.",
        )
      }}
    </p>
    <form id="report-settings" class="panel mt-5" @submit.prevent="generate">
      <div class="gridform">
        <label
          >{{ tr("摘要類型", "Summary type")
          }}<select v-model="mode">
            <option
              v-for="k in ['quick', 'comprehensive', 'episode']"
              :value="k"
              :key="k"
            >
              {{ t(k) }}
            </option>
          </select></label
        >
        <label v-if="mode === 'episode'"
          >{{ t("episodes")
          }}<select required v-model="epId">
            <option value="">—</option>
            <option v-for="a in s.episodes" :value="a.id" :key="a.id">
              {{ a.title }} · {{ a.startDate }}
              {{ s.automatic.has(a.id) ? t("autoGroup") : "" }}
            </option>
          </select></label
        >
        <label class="wide"
          >{{ t("reason") }}<textarea v-model="reason" maxlength="3000" />
        </label>
        <template v-if="mode !== 'episode'"
          ><label class="wide"
            >{{ t("periodLabel")
            }}<select v-model="span">
              <option v-for="n in [7, 14, 30, 0]" :value="n" :key="n">
                {{
                  n ? n + tr(" 天", " days") : tr("自訂日期", "Custom dates")
                }}
              </option>
            </select></label
          >
          <label
            >{{ tr("開始日期", "From")
            }}<input
              type="date"
              required
              v-model="from"
              :max="to"
              @input="span = 0" /></label
          ><label
            >{{ tr("結束日期", "To")
            }}<input
              type="date"
              required
              v-model="to"
              :min="from"
              @input="span = 0" /></label
        ></template>
        <label
          >{{ tr("摘要語言", "Report language")
          }}<select v-model="lang">
            <option value="zh-TW">繁體中文</option>
            <option value="en">English</option>
            <option value="both">中文 + English</option>
          </select></label
        >
        <label class="check"
          ><input type="checkbox" v-model="docs" />{{
            tr(
              "列出原件並分開下載（不併入 PDF）",
              "List and download originals separately (outside PDF)",
            )
          }}</label
        >
      </div>
      <label v-if="lang !== 'zh-TW'" class="check mt-3">
        <input type="checkbox" v-model="automatic" :disabled="previewGemini" />
        {{
          tr(
            "自動翻譯中文內容。預設使用本機模型，首次需要時下載約 130 MB。",
            "Translate Chinese automatically. On-device by default, with a download of about 130 MB on first use.",
          )
        }}
      </label>
      <label class="check mt-3" v-if="privatePet && lang !== 'zh-TW'">
        <input
          type="checkbox"
          v-model="previewGemini"
          @change="automatic = true"
        />
        {{
          tr(
            "本次可選用 Gemini（自動篩選，確認後一次翻譯）",
            "Use Gemini for this draft (review automatically selected phrases once)",
          )
        }}
      </label>
      <details>
        <summary>
          {{
            tr("進階設定 · 查看原始紀錄", "Advanced · Review source records")
          }}
          ({{ selected.length }}/{{ rows.length }})
        </summary>
        <button
          type="button"
          @click="selected.length === rows.length ? (chosen = []) : all()"
        >
          {{
            selected.length === rows.length
              ? tr("取消全選", "None")
              : tr("全選", "Select all")
          }}</button><EventList
          class="scroll"
          select
          v-model="chosen"
          :rows="rows"
        />
      </details>
      <p v-if="!selected.length">{{ t("empty") }}</p>
      <button class="primary" :disabled="!selected.length">
        {{ tr("產生摘要草稿", "Generate draft") }}
      </button>
    </form>
    <section v-if="draft" class="panel mt-4">
      <label
        >{{ t("medicalHistory")
        }}<textarea v-model="past" maxlength="3000" /></label
      ><button
        v-if="s.pet!.medicalHistory"
        @click="past = s.pet!.medicalHistory"
      >
        {{
          tr(
            "帶入病史，請保留相關內容",
            "Import history and keep relevant details",
          )
        }}</button
      ><label
        >{{ t("followup") }}<textarea v-model="questions" maxlength="3000" />
      </label>
      <p>
        {{
          tr(
            "請在原始紀錄修正來源資料，再重新產生。",
            "Correct source data in the original records and regenerate.",
          )
        }}
      </p>
      <div ref="panel">
        <GeminiReview
          v-if="reviewing"
          :phrases="phrases"
          @finish="finishGemini"
        />
        <p v-else-if="previewGemini" role="status">
          {{
            tr(
              "目前沒有符合條件的文字，未送出資料。使用本機翻譯。",
              "No eligible text. Nothing sent. Using on-device translation.",
            )
          }}
        </p>
        <p v-if="geminiMessage" role="status">{{ geminiMessage }}</p>
      </div>
      <div
        v-if="!reviewing && (candidates.length || running || aiCount || failed)"
        class="ai-review"
      >
        <button
          v-if="running || scheduled"
          type="button"
          @click="
            automatic = false;
            stopTranslation();
          "
        >
          {{ tr("停止翻譯", "Stop translating") }}
        </button>
        <button
          v-else-if="candidates.length && !confirmed"
          type="button"
          @click="translateDraft"
        >
          {{ tr("AI 翻譯摘要", "Translate draft with AI") }}
        </button>
        <p role="status">
          <template v-if="scheduled">{{
            tr("等待輸入完成…", "Waiting for typing to finish…")
          }}</template>
          <template v-else-if="running"
            >{{ tr("裝置端翻譯中", "Translating on device") }} {{ progress }} /
            {{ total }}</template
          >
          <template v-else-if="failed">{{
            tr(
              "無法載入或執行模型，已保留原文。請確認網路及儲存空間後重試。",
              "Model unavailable. Original text retained. Check connectivity and storage, then retry.",
            )
          }}</template>
          <template v-else-if="total && candidates.length">{{
            tr(
              "部分文字無法可靠翻譯，請核對原文。",
              "Some entries could not be translated reliably. Review the originals.",
            )
          }}</template>
          <template v-else-if="candidates.length">{{
            tr(
              "未翻譯的內容保留原文，可在裝置上翻譯或手動修訂。",
              "Untranslated text is retained. Translate on device or edit manually.",
            )
          }}</template>
        </p>
        <p v-if="aiCount">
          {{ tr("AI 草稿", "AI drafts") }} · {{ aiCount }}
          {{
            tr(
              "項，請對照原文核對品種、主詞、否定詞和數值。",
              "entries. Check breed, subject, negation and numbers against the originals.",
            )
          }}
        </p>
      </div>
      <details v-if="reports.translations.length" class="translations">
        <summary>
          {{ tr("核對英文翻譯", "Review English translations") }} ({{
            reports.translations.length
          }})<span v-if="reports.pending">
            · {{ reports.pending }} {{ tr("項保留原文", "untranslated") }}</span
          >
        </summary>
        <p>
          {{
            tr(
              "「同次用藥」與「藥物名稱」共用相同藥名的譯文，劑量與頻率分開核對。可填官方院名，清空則採用原建議。已記住的譯文可隨時修改或移除。",
              "Matching medicine names share a translation across visits and medication entries. Check doses and frequencies separately. Enter an official clinic name if known. Clear an edit to use the suggestion. Saved translations can be edited or removed.",
            )
          }}
        </p>
        <p v-if="reports.translations.some((f) => medicalField(f.field))">
          {{
            tr(
              "英文摘要也會附上用藥、處方、檢查和筆記原文。請對照原件核對藥名、劑量、數值、單位與參考範圍。",
              "English reports retain original medication, prescription, test and note text. Verify drug names, doses, values, units and reference ranges against the source documents.",
            )
          }}
        </p>
        <label class="check"
          ><input type="checkbox" v-model="reviewOnly" />{{
            tr("只看需核對項目", "Show items to check")
          }}
          · {{ flags.length }}</label
        >
        <div
          v-for="f in reports.translations"
          :key="f.key"
          v-show="!reviewOnly || issue(f) || edits.has(f.key)"
        >
          <strong v-if="issue(f)" class="review-flag">{{ issue(f) }}</strong>
          <label
            >{{
              f.field === "intake" ? tr("吃了什麼", "Food eaten") : t(f.field)
            }}
            · {{ f.source }}
            <small
              v-if="
                !originalOnly.has(f.key) &&
                !remembered.has(f.key) &&
                machine.has(f.key) &&
                !edits.get(f.key)?.trim()
              "
            >
              · {{ tr("AI 草稿", "AI draft") }}</small
            >
            <textarea
              lang="en"
              maxlength="4000"
              :disabled="saving || originalOnly.has(f.key)"
              rows="2"
              :value="
                edits.get(f.key) ??
                (f.suggestion.startsWith('Original (untranslated):')
                  ? ''
                  : f.suggestion)
              "
              :placeholder="
                tr(
                  '可補上英文，留空保留原文',
                  'Enter English or leave the original',
                )
              "
              @input="revise(f.key, $event)"
            />
          </label>
          <button
            type="button"
            class="textlink"
            v-if="remembered.has(f.key)"
            :disabled="s.busy || saving"
            @click="forget(f.key)"
          >
            {{ tr("已記住 · 移除此譯文", "Saved · Forget translation") }}
          </button>
          <label v-if="medicalField(f.field)" class="check"
            ><input
              type="checkbox"
              v-model="originalOnly"
              :value="f.key"
              @change="confirmed = false"
            />{{
              tr("此項只保留原文", "Keep only the original for this entry")
            }}</label
          >
        </div>
      </details>
    </section>
  </div>
  <template v-if="draft && selected.length">
    <div v-if="prepare" class="no-print actions mt-5" id="fast-actions">
      <button type="button" class="outline" @click="expandReport">
        {{
          mode === "quick"
            ? tr("完整摘要", "Detailed report")
            : tr("快速摘要", "Quick report")
        }}
      </button>
      <a class="textlink" href="#report-settings">{{
        tr("調整摘要", "Adjust summary")
      }}</a>
      <button
        type="button"
        class="outline"
        v-if="flags.length"
        @click="openReview"
      >
        {{ tr("核對翻譯", "Check translations") }} · {{ flags.length }}
      </button>
      <NuxtLink
        v-for="e in fastLinks"
        :key="e.id"
        :to="link(e)"
        class="textlink"
        >{{ s.date(e, false) }} · {{ tr("查看原件", "View originals") }} ({{
          s.files(e.id).length
        }})</NuxtLink
      >
    </div>
    <article
      class="panel mt-5"
      ref="paper"
      :lang="primary"
      :class="{ dual: bilingual, canada: prepare && canada }"
    >
      <div class="mast">
        <strong>OMO HEALTH</strong
        ><small v-if="s.pet!.isDemo">DEMO / SYNTHETIC DATA</small>
      </div>
      <h2>
        {{ l("reportTitle")
        }}<span v-if="bilingual" lang="en">{{ en("reportTitle") }}</span>
      </h2>
      <div class="period">
        <span
          >{{ l(mode)
          }}<span v-if="bilingual" lang="en"> · {{ en(mode) }}</span></span
        ><time>{{ period }}</time>
      </div>
      <div class="pair profile">
        <p>{{ reports.main.profile }}</p>
        <p v-if="reports.english" lang="en">{{ reports.english.profile }}</p>
      </div>
      <section v-if="mainCourse.length" class="course">
        <h3>
          {{ primary === "en" ? "Episode updates" : "病程變化"
          }}{{ bilingual ? " / Episode updates" : "" }}
        </h3>
        <div
          class="pair"
          v-for="(line, i) in mainCourse"
          :key="i"
          :class="{ englishFirst: prepare && canada }"
        >
          <p>{{ line }}</p>
          <p v-if="bilingual" lang="en">{{ englishCourse[i] }}</p>
        </div>
      </section>
      <section v-if="prepare" class="quick-facts">
        <div v-for="fact in quickFacts" :key="fact[1]">
          <strong>{{
            bilingual
              ? fact[1] + " / " + fact[2]
              : primary === "en"
                ? fact[2]
                : fact[1]
          }}</strong>
          ·
          {{
            fact[0] ||
            (bilingual
              ? "未記錄 / Not recorded"
              : primary === "en"
                ? "Not recorded"
                : "未記錄")
          }}
        </div>
      </section>
      <section v-if="bilingual && selected.some((e) => handoff(e))">
        <h3>嘔吐就醫卡 / Vomiting handoff</h3>
        <p
          v-for="e in selected.filter((e) => handoff(e))"
          :key="e.id"
          style="
            white-space: pre-line;
            overflow-wrap: anywhere;
            break-inside: avoid;
          "
        >
          {{ handoff(e) }}
        </p>
      </section>
      <section v-if="overview(selected, primary)">
        <h3>
          {{ l("overviewLabel")
          }}<span v-if="bilingual" lang="en">{{ en("overviewLabel") }}</span>
        </h3>
        <div class="pair">
          <p>{{ overview(selected, primary) }}</p>
          <p v-if="bilingual" lang="en">{{ overview(selected, "en") }}</p>
        </div>
      </section>
      <section v-if="reason || ep">
        <h3>
          {{ l("reason")
          }}<span v-if="bilingual" lang="en">{{ en("reason") }}</span>
        </h3>
        <div v-if="reason" :class="{ pair: bilingual }">
          <p>{{ primary === "en" ? reports.custom.reason : reason }}</p>
          <p v-if="bilingual" lang="en">{{ reports.custom.reason }}</p>
        </div>
        <template v-if="ep"
          ><strong
            >{{
              auto?.titleKey
                ? l(auto.titleKey)
                : primary === "en"
                  ? reports.custom.title
                  : ep.title
            }}<span v-if="bilingual" lang="en">{{
              auto?.titleKey ? en(auto.titleKey) : reports.custom.title
            }}</span></strong
          >
          <p>
            {{ l(auto ? "autoGroup" : ep.status) }}
            <span v-if="bilingual" lang="en">{{
              en(auto ? "autoGroup" : ep.status)
            }}</span>
            · {{ ep.startDate }} {{ ep.endDate }}
          </p>
          <template
            v-for="([source, english], index) in [
              [ep.description, reports.custom.description],
              [ep.ownerNotes, reports.custom.owner],
            ]"
            :key="index"
          >
            <div v-if="source" :class="{ pair: bilingual }">
              <p>{{ primary === "en" ? english : source }}</p>
              <p v-if="bilingual" lang="en">{{ english }}</p>
            </div>
          </template></template
        >
      </section>
      <template v-for="block in blocks.slice(0, 3)" :key="block.key"
        ><section v-if="block.rows.length">
          <h3>
            {{ l(block.key)
            }}<span v-if="bilingual" lang="en">{{ en(block.key) }}</span>
          </h3>
          <div v-for="(row, i) in block.rows" :key="i" class="pair record">
            <p>{{ row.text }}</p>
            <p v-if="row.english" lang="en">{{ row.english }}</p>
          </div>
        </section></template
      >
      <section v-if="reports.main.meds.length">
        <h3>
          {{ l("meds")
          }}<span v-if="bilingual" lang="en">{{ en("meds") }}</span>
        </h3>
        <dl v-for="(row, i) in reports.main.meds" :key="i" class="medicine">
          <div v-for="(v, j) in row" :key="j" class="field">
            <dt>
              {{ l(medicineKeys[j]!)
              }}<span v-if="bilingual" lang="en">{{
                en(medicineKeys[j]!)
              }}</span>
            </dt>
            <dd
              :class="{
                pair: reports.english && reports.english.meds[i]?.[j] !== v,
              }"
            >
              <p>{{ v.trimEnd() }}</p>
              <p
                v-if="reports.english && reports.english.meds[i]?.[j] !== v"
                lang="en"
              >
                {{ reports.english.meds[i]?.[j]?.trimEnd() }}
              </p>
            </dd>
          </div>
        </dl>
      </section>
      <template
        v-for="item in [
          {
            key: 'medicalHistory',
            text: past,
            english: reports.custom.medicalHistory,
          },
          {
            key: 'followup',
            text: questions,
            english: reports.custom.followup,
          },
        ]"
        :key="item.key"
        ><section v-if="item.text">
          <h3>
            {{ l(item.key)
            }}<span v-if="bilingual" lang="en">{{ en(item.key) }}</span>
          </h3>
          <div :class="{ pair: bilingual }">
            <p>{{ primary === "en" ? item.english : item.text }}</p>
            <p v-if="bilingual" lang="en">{{ item.english }}</p>
          </div>
        </section></template
      >
      <section v-if="reports.main.docs.length">
        <h3>
          {{ l("docs")
          }}<span v-if="bilingual" lang="en">{{ en("docs") }}</span>
        </h3>
        <div v-for="(doc, i) in reports.main.docs" :key="i" class="pair record">
          <p>{{ doc }}</p>
          <p v-if="reports.english" lang="en">{{ reports.english.docs[i] }}</p>
        </div>
      </section>
      <p v-if="aiCount" lang="en">
        Includes AI-assisted translation. Refer to the original records for
        exact wording.
      </p>
      <div class="pair disclaimer">
        <p>{{ l("source") }} {{ l("review") }}</p>
        <p v-if="bilingual" lang="en">{{ en("source") }} {{ en("review") }}</p>
      </div>
    </article>
    <div class="no-print">
      <label v-if="changes.length" class="check mt-5"
        ><input type="checkbox" v-model="remember" :disabled="saving" />{{
          tr(
            "核對後為這隻貓記住手動修改的譯文",
            "Remember my edits for this cat after review",
          )
        }}
        ({{ changes.length }})</label
      >
      <label class="check mt-5"
        ><input
          type="checkbox"
          :checked="confirmed || saving"
          @change="approve"
          :disabled="reviewing || scheduled || running || saving || s.busy"
        />{{
          tr("已核對摘要與原文", "I reviewed the summary and source text")
        }}</label
      >
      <div class="actions">
        <button :disabled="!confirmed" class="outline" @click="copy">
          {{ tr("複製文字", "Copy") }}</button><button
          :disabled="!confirmed"
          class="primary"
          @click="print"
        >
          {{ tr("列印 / 儲存 PDF", "Print / Save PDF") }}
        </button>
      </div>
      <FileItem v-for="f in files" :key="f.id" :file="f" /><button
        class="textlink back"
        @click="goBack"
      >
        ← {{ returnLabel }}
      </button>
    </div></template
  >
</template>

<style scoped>
.course,
.quick-facts {
  overflow-wrap: anywhere;
  padding: 12px 0;
}
.review-flag {
  color: var(--forest);
}
@media screen {
  #fast-actions {
    scroll-margin-top: 100px;
  }
  article.dual.canada .pair {
    display: grid;
  }
  article.dual.canada .pair > p[lang="en"] {
    order: -1;
    border: 0;
    padding: 0;
  }
  @media (max-width: 700px) {
    article.dual.canada .pair {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .englishFirst > p[lang="en"] {
    order: -1;
  }
}

.ai-review {
  margin-block: 1rem;
}
.translations {
  margin-top: 16px;
  overflow-wrap: anywhere;
}
.translations label {
  display: block;
  margin-top: 12px;
}
.back {
  margin: 8px 0 14px;
}
article {
  scroll-margin-top: 90px;
  line-height: 1.65;
}
.mast,
.period {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 6px 16px;
  color: var(--forest);
}
.mast {
  letter-spacing: 0.09em;
  font-size: 0.86rem;
  border-bottom: 2px solid var(--forest);
  padding-bottom: 10px;
}
h2 {
  margin: 18px 0 8px;
}
.period {
  font-size: 0.93em;
  margin-bottom: 16px;
}
h2 span,
h3 span,
dt span {
  display: inline-block;
  margin-left: 12px;
  font-family: Inter, sans-serif;
  font-size: 0.8em;
  font-weight: 500;
  color: var(--muted);
}
article h3 {
  color: var(--forest);
  margin: 26px 0 8px;
}
article p {
  margin: 0;
  color: var(--ink);
  line-height: 1.65;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.dual .pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 24px;
}
.dual .pair p[lang="en"] {
  border-left: 1px solid var(--line);
  padding-left: 18px;
}
.profile {
  padding: 14px;
  background: var(--ivory);
  border-radius: 10px;
}
.profile p::first-line {
  font-weight: 650;
}
.record {
  padding: 10px 0;
}
.record + .record,
.medicine + .medicine {
  border-top: 1px solid var(--line);
}
.medicine {
  padding: 8px 0;
}
.field {
  display: grid;
  grid-template-columns: minmax(96px, 22%) minmax(0, 1fr);
  gap: 12px;
  padding: 4px 0;
}
dt {
  color: var(--forest);
  font-weight: 600;
}
dt span {
  display: block;
  margin: 0;
}
.field:first-child dd {
  font-weight: 650;
}
.disclaimer {
  margin-top: 20px;
  border-top: 2px solid var(--forest);
  padding-top: 12px;
  font-size: 0.87em;
}
.disclaimer p {
  color: var(--muted);
}
@media screen and (max-width: 700px) {
  .dual .pair {
    display: block;
  }
  .dual .pair p[lang="en"] {
    border: 0;
    padding: 0;
    margin-top: 5px;
    color: var(--muted);
  }
  h2 span,
  h3 span {
    display: block;
    margin: 4px 0 0;
  }
  .dual .field {
    display: block;
    padding: 8px 0;
  }
  dt span {
    display: inline;
    margin-left: 8px;
  }
}
@media print {
  article {
    font-size: 10.5pt;
  }
  article h3 {
    margin-top: 12pt;
  }
  article p {
    line-height: 1.45;
  }
  .record {
    padding: 4pt 0;
  }
  .pair,
  .field,
  .medicine,
  .disclaimer {
    break-inside: avoid;
  }
  .profile {
    padding: 6pt 0;
  }
  .dual .pair {
    column-gap: 10pt;
  }
  .dual .pair p[lang="en"] {
    padding-left: 10pt;
  }
}
</style>
