<script setup lang="ts">
import { ChevronRight, Search, Paperclip } from "@lucide/vue";
import { useHealth } from "../store";
import { sourceDay, wall, cats, type EventRow } from "../../domain/model";
import { describe } from "../../domain/clinical";
import type { Card } from "../../infrastructure/vault";
import FileItem from "./FileItem.vue";
const props = defineProps<{
  kind: "entries" | "episodes" | "published";
  cards: Card[];
  multi: boolean;
}>();
defineEmits<{
  choose: [id: string];
  remove: [id: string];
  removeGroup: [id: string];
}>();
const checked = defineModel<string[]>({ required: true });
const s = useHealth(),
  { tr } = s;
const query = ref(""),
  state = ref(""),
  since = ref(""),
  until = ref(""),
  category = ref(""),
  page = ref(0);
const size = 6;
const normalize = (v: string) => v.normalize("NFKC").toLowerCase();
type Item = {
  id: string;
  title: string;
  days: string[];
  search: string;
  types: string[];
  count: number;
  shown: number;
  files: number;
  publicRows: Card[];
};
const items = computed<Item[]>(() => {
  if (props.kind === "published") {
    const groups = new Map<string, Card[]>();
    for (const c of props.cards) {
      const id = c.bundle ?? c.id;
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id)!.push(c);
    }
    return [...groups]
      .map(([id, rows]) => {
        const first = rows[0]!;
        return {
          id,
          title:
            first.pet +
            " · " +
            (first.text.split("\n")[0]?.slice(0, 65) || s.t(first.category)),
          days: rows
            .map((c) => wall(c.time, c.zone).slice(0, 10))
            .sort()
            .reverse(),
          search: normalize(
            rows
              .map((c) =>
                [
                  c.pet,
                  c.text,
                  s.t(c.category),
                  ...c.files.map((f) => f.filename),
                ].join(" "),
              )
              .join(" "),
          ),
          types: rows.map((c) => c.category),
          count: rows.length,
          shown: rows.length,
          files: rows.reduce((n, c) => n + c.files.length, 0),
          publicRows: rows,
        };
      })
      .sort((a, b) => b.days[0]!.localeCompare(a.days[0]!));
  }
  const shared = new Set(props.cards.map((c) => c.id));
  const map = new Map(s.rows.map((e) => [e.id, e]));
  function make(
    id: string,
    title: string,
    rows: EventRow[],
    day: string,
    extra = "",
  ): Item {
    const files = rows.flatMap((e) => s.files(e.id));
    return {
      id,
      title,
      days: [day, ...rows.map(sourceDay)],
      search: normalize(
        [
          title,
          extra,
          ...rows.map((e) => describe(e, s.lang)),
          ...files.map((f) => f.filename),
        ].join(" "),
      ),
      types: rows.map((e) => e.category),
      count: rows.length,
      shown: rows.filter((e) => shared.has(e.id)).length,
      files: files.length,
      publicRows: [],
    };
  }
  return props.kind === "entries"
    ? s.rows.map((e) => make(e.id, s.title(e), [e], sourceDay(e)))
    : s.episodes.map((ep) =>
        make(
          ep.id,
          ep.title,
          ep.relatedEventIds.flatMap((id) => map.get(id) ?? []),
          ep.startDate,
          ep.description + " " + ep.ownerNotes,
        ),
      );
});
const filtered = computed(() => {
  const terms = normalize(query.value).trim().split(/\s+/);
  return items.value.filter(
    (r) =>
      (!state.value ||
        (state.value === "all"
          ? r.shown > 0 && r.shown === r.count
          : state.value === "none"
            ? !r.shown
            : r.shown > 0 && r.shown < r.count)) &&
      (!category.value || r.types.includes(category.value)) &&
      r.days.some(
        (d) =>
          (!since.value || d >= since.value) &&
          (!until.value || d <= until.value),
      ) &&
      terms.every(
        (t) => r.search.includes(t) || r.days.some((d) => d.includes(t)),
      ),
  );
});
const pages = computed(() =>
  Math.max(1, Math.ceil(filtered.value.length / size)),
);
const visible = computed(() =>
  filtered.value.slice(page.value * size, (page.value + 1) * size),
);
watch([query, state, since, until, category], () => (page.value = 0));
watch(pages, (n) => (page.value = Math.min(n - 1, page.value)));
const pageIds = computed(() =>
  visible.value.filter((r) => r.count).map((r) => r.id),
);
const all = computed(
  () =>
    pageIds.value.length > 0 &&
    pageIds.value.every((id) => checked.value.includes(id)),
);
function togglePage() {
  const ids = new Set(pageIds.value);
  checked.value = all.value
    ? checked.value.filter((id) => !ids.has(id))
    : [...new Set([...checked.value, ...ids])];
}
function reset() {
  query.value = state.value = since.value = until.value = category.value = "";
}
</script>
<template>
  <section class="show-list">
    <div class="filters-grid">
      <label class="search"
        ><Search :size="18" /><input
          v-model="query"
          type="search"
          :aria-label="tr('搜尋展示資料', 'Search showcase')"
          :placeholder="
            tr(
              '搜尋名稱、院所、症狀或檔名',
              'Search name, clinic, symptom or file',
            )
          "
      /></label>
      <select
        v-if="kind !== 'published'"
        v-model="state"
        :aria-label="tr('公開狀態', 'Sharing status')"
      >
        <option value="">{{ tr("全部狀態", "Any status") }}</option>
        <option value="none">{{ tr("未公開", "Not shared") }}</option>
        <option value="all">{{ tr("已公開", "Published") }}</option>
        <option v-if="kind === 'episodes'" value="some">
          {{ tr("部分公開", "Partially shared") }}
        </option>
      </select>
      <select
        v-model="category"
        :aria-label="tr('展示類別', 'Showcase category')"
      >
        <option value="">{{ tr("全部類別", "All types") }}</option>
        <option v-for="k in cats" :key="k" :value="k">{{ s.t(k) }}</option>
      </select>
    </div>
    <details class="dates">
      <summary>
        {{ tr("日期範圍", "Date range") }} {{ since }} {{ until }}
      </summary>
      <div class="range">
        <label
          >{{ tr("從", "From") }}<input type="date" v-model="since" /></label
        ><label
          >{{ tr("到", "To") }}<input v-model="until" type="date"
        /></label>
      </div>
    </details>
    <div class="between">
      <small role="status"
        >{{ filtered.length }} / {{ items.length }}
        {{
          kind === "entries" ? tr("筆紀錄", "entries") : tr("組", "groups")
        }}</small
      >
      <button
        class="textlink"
        v-if="query || since || until || category || state"
        @click="reset"
      >
        {{ tr("清除篩選", "Clear filters") }}
      </button>
    </div>
    <p v-if="kind === 'published'" class="muted">
      {{
        tr(
          "列出所有貓咪的公開副本。展開可查看原件或撤下，篩選不影響公開內容。",
          "Shared copies for all cats. Expand to review or unshare. Filters do not change visibility.",
        )
      }}
    </p>
    <p v-if="!visible.length">
      {{ tr("沒有符合的資料", "No matching results") }}
    </p>
    <button class="textlink" v-if="multi && pageIds.length" @click="togglePage">
      {{
        all
          ? tr("取消本頁全選", "Deselect page")
          : tr("全選本頁", "Select page")
      }}
    </button>
    <template v-for="r in visible" :key="r.id">
      <label v-if="multi" class="pick checkrow">
        <input
          type="checkbox"
          v-model="checked"
          :value="r.id"
          :disabled="!r.count"
        />
        <span
          ><strong>{{ r.title }}</strong
          ><small
            >{{ r.days[0] }} · {{ r.count }} {{ tr("筆", "entries") }} ·
            {{ tr("附件", "Files") }} {{ r.files }}</small
          ></span
        >
        <small class="badge-status" :class="{ shared: r.shown }">{{
          !r.shown
            ? tr("未公開", "Private")
            : r.shown === r.count
              ? tr("已公開", "Shared")
              : tr("部分公開", "Partial")
        }}</small>
      </label>
      <details v-else-if="kind === 'published'" class="group-row">
        <summary>
          {{ r.days[0] }} · {{ r.title }} <small>({{ r.count }})</small>
        </summary>
        <button
          v-if="r.publicRows[0]?.bundle"
          class="danger"
          @click="$emit('removeGroup', r.id)"
        >
          {{ tr("撤下整個事件", "Unshare episode") }} ({{ r.count }})
        </button>
        <article v-for="c in r.publicRows" :key="c.id">
          <b
            >{{ c.pet }} · {{ wall(c.time, c.zone).replace("T", " ") }} ·
            {{ s.t(c.category) }}</b
          >
          <p>{{ c.text }}</p>
          <FileItem v-for="file in c.files" :key="file.id" :file="file" />
          <button class="danger" @click="$emit('remove', c.id)">
            {{ tr("撤下展示", "Unshare") }}
          </button>
        </article>
      </details>
      <button
        v-else
        class="pick"
        :disabled="!r.count"
        @click="$emit('choose', r.id)"
      >
        <span
          ><strong>{{ r.title }}</strong
          ><small
            >{{ r.days[0] }} · {{ r.count }} {{ tr("筆", "entries") }}
            <template v-if="r.files">
              · <Paperclip :size="14" class="inline" /> {{ r.files }}</template
            ></small
          ></span
        >
        <small class="badge-status" :class="{ shared: r.shown }">{{
          !r.shown
            ? tr("未公開", "Private")
            : r.shown === r.count
              ? tr("已公開", "Shared")
              : tr("部分公開", "Partial")
        }}</small><ChevronRight :size="18" />
      </button>
    </template>
    <div class="between mt-3" v-if="pages > 1">
      <button class="outline" :disabled="!page" @click="page--">
        {{ tr("上一頁", "Previous") }}</button>{{ page + 1 }} / {{ pages
      }}<button class="outline" :disabled="page + 1 >= pages" @click="page++">
        {{ tr("下一頁", "Next") }}
      </button>
    </div>
  </section>
</template>
<style scoped>
.show-list {
  margin-top: 14px;
}
.filters-grid,
.range {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 145px), 1fr));
}
.search {
  position: relative;
  grid-column: 1/-1;
}
.search svg {
  position: absolute;
  left: 12px;
  top: calc(50% - 9px);
  color: var(--forest);
}
.search input {
  padding-left: 38px;
}
input,
select,
label {
  min-width: 0;
  width: 100%;
}
summary {
  cursor: pointer;
  padding: 12px 0;
  color: var(--forest);
  font-weight: 600;
  min-height: 44px;
}
.group-row,
.pick,
article {
  border-bottom: 1px solid var(--line);
  padding: 12px 0;
}
.pick {
  width: 100%;
  border-radius: 0;
  text-align: left;
  gap: 8px;
}
.pick span {
  flex: 1;
  min-width: 0;
}
.pick strong,
.pick span small {
  display: block;
}
.pick strong {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.checkrow {
  display: flex;
  align-items: center;
  cursor: pointer;
}
.checkrow input {
  width: 21px;
  height: 21px;
  min-height: 21px;
  flex: none;
}
.checkrow:has(:checked) {
  background: var(--pale);
}
.pick:hover {
  background: var(--ivory);
}
.badge-status {
  background: var(--ivory);
  padding: 4px 8px;
  border-radius: 10px;
}
.shared {
  background: var(--pale);
  color: var(--forest);
}
p {
  white-space: pre-wrap;
  margin: 8px 0;
}
@media (min-width: 850px) {
  .filters-grid {
    grid-template-columns: minmax(250px, 1fr) auto auto;
  }
  .search {
    grid-column: auto;
  }
}
</style>
