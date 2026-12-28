<script setup lang="ts">
import { CopyCheck } from "@lucide/vue";
import { useHealth, repo } from "../store";
import { duplicateGroups, mergeProblem } from "../../domain/duplicates";
import { wall, related, sourceDay, type EventRow } from "../../domain/model";
import { describe } from "../../domain/clinical";
import FileItem from "./FileItem.vue";
const s = useHealth(),
  { tr } = s;
const review = useRoute().query.review;
const open = ref(typeof review === "string");
const groups = computed(() => duplicateGroups(s.rows));
const index = ref(
  Math.max(
    0,
    groups.value.findIndex((g) =>
      g.some((e) => e.category === "weight" && review === e.id),
    ),
  ),
);
const group = computed(() => groups.value[index.value] ?? []);
const primary = ref("");
const others = ref<string[]>([]);
const undo = shallowRef<() => Promise<boolean>>();
const message = ref("");
const kept = computed(() => group.value.find((e) => e.id === primary.value));
const selected = computed(() =>
  group.value.filter(
    (e) => e.id === primary.value || others.value.includes(e.id),
  ),
);
const count = computed(() =>
  selected.value.reduce((n, e) => n + s.files(e.id).length, 0),
);
const problem = computed(() => mergeProblem(selected.value, count.value));
function stamp(e: EventRow) {
  return (
    wall(e.occurredAt, e.timezone).replace("T", " ") +
    (e.occurredAt.length === 10
      ? tr("（時間未記錄）", " (no time recorded)")
      : "")
  );
}
function linked(e: EventRow) {
  return s.rows
    .filter((x) => related(e).includes(x.id) || related(x).includes(e.id))
    .map((x) => s.title(x) + " · " + stamp(x));
}
watch(
  group,
  (rows) => {
    primary.value =
      (rows.find((e) => e.occurredAt.length > 10) ?? rows[0])?.id ?? "";
    others.value = [];
  },
  { immediate: true },
);
watch(
  () => s.data,
  () => {
    undo.value = undefined;
    message.value = "";
  },
  { flush: "sync" },
);
function choose(id: string) {
  if (others.value.includes(id))
    others.value = others.value.map((k) => (k === id ? primary.value : k));
  primary.value = id;
}
async function merge() {
  if (!kept.value || problem.value || s.busy) return;
  const n = selected.value.length;
  if (
    !confirm(
      tr(
        "確認將 " +
          n +
          " 筆合併為 1 筆？保留 " +
          stamp(kept.value) +
          " 與全部 " +
          count.value +
          " 份附件。",
        "Merge " +
          n +
          " entries into one? Keep " +
          stamp(kept.value) +
          " and all " +
          count.value +
          " attachments.",
      ),
    )
  )
    return;
  const restore = await s.mergeHistory(
    [primary.value, ...others.value],
    s.pet!.id,
  );
  if (!restore) return;
  undo.value = restore;
  message.value = tr(
    "已合併。離開日誌或再次儲存前可復原。",
    "Merged. Undo before leaving the journal or saving again.",
  );
  index.value = 0;
}
async function revert() {
  if (await undo.value?.()) {
    undo.value = undefined;
    message.value = tr(
      "已還原合併前的紀錄與附件。",
      "Original entries and attachments restored.",
    );
  }
}
</script>
<template>
  <section class="review">
    <button class="textlink" :aria-expanded="open" @click="open = !open">
      <CopyCheck :size="18" />{{ tr("檢查重複紀錄", "Check duplicates")
      }}<span v-if="groups.length">{{
        tr(groups.length + " 組待核對", groups.length + " to review")
      }}</span>
    </button>
    <div v-if="open" class="panel">
      <div v-if="message" class="actions" role="status">
        {{ message
        }}<button
          v-if="undo"
          class="outline"
          :disabled="s.busy"
          @click="revert"
        >
          {{ tr("復原合併", "Undo merge") }}
        </button>
      </div>
      <p v-if="!groups.length" role="status">
        {{ s.pet?.name }} ·
        {{
          tr(
            "已檢查所有日期，沒有找到重複紀錄。",
            "All dates checked. No duplicates found.",
          )
        }}
      </p>
      <template v-else-if="kept">
        <div class="between flex-wrap">
          <h2>{{ s.pet?.name }} · {{ s.title(kept) }}</h2>
          <label v-if="groups.length > 1"
            >{{ tr("切換組別", "Choose group")
            }}<select v-model="index" :disabled="s.busy">
              <option v-for="(g, i) in groups" :key="g[0]!.id" :value="i">
                {{ i + 1 }} · {{ sourceDay(g[0]!) }} · {{ s.title(g[0]!) }}
              </option>
            </select></label
          >
        </div>
        <p v-if="kept.category === 'weight'">
          {{
            tr(
              "同日體重相同。若是同一次量測，請保留有時間的那筆，勾選要併入的紀錄。",
              "Same weight on the same day. For one measurement, keep the timed entry and select duplicates.",
            )
          }}
        </p>
        <p v-else>
          {{
            tr(
              "同日填寫內容相同。請選一筆保留，再勾選要併入的紀錄。若是不同次發作，請分開保留。",
              "Same day and details. Choose one entry to keep and tick the duplicates. Keep separate occurrences apart.",
            )
          }}
        </p>
        <p class="detail">{{ describe(kept, s.lang) }}</p>
        <div class="compare">
          <article v-for="(e, i) in group" :key="e.id">
            <label
              ><input
                type="radio"
                name="survivor"
                :checked="primary === e.id"
                :disabled="s.busy"
                @change="choose(e.id)"
              />{{ tr("保留第 " + (i + 1) + " 筆", "Keep #" + (i + 1)) }}</label
            >
            <strong>{{ stamp(e) }} · {{ e.timezone }}</strong>
            <p v-if="e.category === 'weight' && e.notes">{{ e.notes }}</p>
            <small
              >{{ tr("建立於 ", "Added ")
              }}{{ new Date(e.createdAt).toLocaleString(s.lang) }}</small
            >
            <p v-for="(text, j) in linked(e)" :key="j">
              {{ tr("關聯", "Linked") }} · {{ text }}
            </p>
            <FileItem
              v-for="file in s.files(e.id)"
              :key="file.id"
              :file="file"
            />
            <label v-if="e.id !== primary"
              ><input
                v-model="others"
                type="checkbox"
                :value="e.id"
                :disabled="s.busy"
              />{{
                tr("併入第 " + (i + 1) + " 筆", "Include #" + (i + 1))
              }}</label
            >
          </article>
        </div>
        <p v-if="problem === 'files'" role="alert">
          {{
            tr(
              "合併後超過 10 份附件，請減少勾選筆數。原件均未變動。",
              "More than 10 attachments. Select fewer entries. Originals are unchanged.",
            )
          }}
        </p>
        <p v-else-if="problem === 'links'" role="alert">
          {{
            tr(
              "關聯超過上限，請先核對就醫連結。",
              "Too many links. Review linked visits first.",
            )
          }}
        </p>
        <p v-else-if="problem === 'notes'" role="alert">
          {{
            tr(
              "體重備註不同，請先核對並整理備註。",
              "Weight notes differ. Reconcile them before merging.",
            )
          }}
        </p>
        <p v-else-if="!problem">
          {{
            tr(
              "保留 " +
                stamp(kept) +
                " 與全部 " +
                count +
                " 份附件。相關紀錄會改連至保留的這筆，次數不累加。",
              "Keep " +
                stamp(kept) +
                " and all " +
                count +
                " attachments. Links will follow this entry. Counts are not added.",
            )
          }}
        </p>
        <small v-if="repo.member">{{
          tr(
            "異動的公開紀錄會撤下，需重新選擇展示。復原不會自動公開。",
            "Changed public entries will be withdrawn. Undo does not republish them.",
          )
        }}</small>
        <div class="actions mt-3">
          <button
            class="primary"
            :disabled="!!problem || s.busy"
            @click="merge"
          >
            {{ tr("確認合併", "Confirm merge") }}
          </button>
          <button
            class="outline"
            :disabled="s.busy"
            @click="
              others = [];
              open = false;
            "
          >
            {{ tr("保持分開", "Keep separate") }}
          </button>
        </div>
      </template>
    </div>
  </section>
</template>
<style scoped>
.review {
  margin: 8px 0 14px;
}
.textlink span {
  background: var(--pale);
  border-radius: 18px;
  padding: 2px 10px;
  font-size: 14px;
}
.compare {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr));
  gap: 12px;
  margin: 14px 0;
}
article {
  display: grid;
  align-content: start;
  gap: 6px;
  min-width: 0;
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 14px;
}
article:has(input:checked) {
  background: var(--pale);
}
article label {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  cursor: pointer;
}
.detail {
  margin-top: 10px;
  white-space: pre-wrap;
}
label,
select,
.file {
  min-width: 0;
  max-width: 100%;
}
</style>
