<script setup lang="ts">
import { overview } from "../../domain/diary";
import { parseDate } from "@internationalized/date";
import { today, filterRows, sourceDay } from "../../domain/model";
import { label, type Lang } from "../../domain/words";
import { clinical, type Mode } from "../../domain/clinical";
import { useHealth } from "../store";
const s = useHealth(),
  { tr, t } = s,
  q = useRoute().query;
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
  lang = ref<Lang>(s.lang),
  docs = ref(false),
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
watch([from, to, epId, mode], all);
const selected = computed(() => {
  const ids = new Set(chosen.value);
  return rows.value.filter((e) => ids.has(e.id));
});
const files = computed(() =>
  docs.value ? selected.value.flatMap((e) => s.files(e.id)) : [],
);

const router = useRouter();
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
const reports = computed(() => {
  const date = today();
  const render = (locale: Lang) =>
    clinical(s.pet!, selected.value, files.value, locale, mode.value, date);
  const main = render(primary.value);
  return { main, english: bilingual.value ? render("en") : undefined };
});
const blocks = computed(() => {
  const { main, english } = reports.value;
  return (["history", "daily", "visits", "docs"] as const).map((field, i) => ({
    key: ["recent", "measure", "visits", "docs"][i]!,
    rows: main[field].map((text, j) => ({
      text,
      english: english?.[field][j],
    })),
  }));
});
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
async function generate() {
  draft.value = true;
  await nextTick();
  paper.value?.scrollIntoView();
}
async function copy() {
  try {
    await navigator.clipboard.writeText(paper.value!.innerText);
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
  <div class="no-print narrow">
    <button class="textlink back" @click="goBack">← {{ returnLabel }}</button>
    <h1>{{ t("vet") }}</h1>
    <form class="panel mt-5" @submit.prevent="generate">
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
    </section>
  </div>
  <template v-if="draft && selected.length"
    ><article
      class="panel mt-5"
      ref="paper"
      :lang="primary"
      :class="{ dual: bilingual }"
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
        <p v-if="reason">{{ reason }}</p>
        <template v-if="ep"
          ><strong
            >{{ auto ? l(auto.titleKey) : ep.title
            }}<span v-if="auto && bilingual" lang="en">{{
              en(auto.titleKey)
            }}</span></strong
          >
          <p>
            {{ l(auto ? "autoGroup" : ep.status) }}
            <span v-if="bilingual" lang="en">{{
              en(auto ? "autoGroup" : ep.status)
            }}</span>
            · {{ ep.startDate }} {{ ep.endDate }}
          </p>
          <p v-if="ep.description">{{ ep.description }}</p>
          <p v-if="ep.ownerNotes">{{ ep.ownerNotes }}</p></template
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
          { key: 'medicalHistory', text: past },
          { key: 'followup', text: questions },
        ]"
        :key="item.key"
        ><section v-if="item.text">
          <h3>
            {{ l(item.key)
            }}<span v-if="bilingual" lang="en">{{ en(item.key) }}</span>
          </h3>
          <p>{{ item.text }}</p>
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
      <div class="pair disclaimer">
        <p>{{ l("source") }} {{ l("review") }}</p>
        <p v-if="bilingual" lang="en">{{ en("source") }} {{ en("review") }}</p>
      </div>
    </article>
    <div class="no-print">
      <label class="check mt-5"
        ><input type="checkbox" v-model="confirmed" />{{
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
