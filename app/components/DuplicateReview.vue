<script setup lang="ts">
import { useHealth } from "../store";
import { wall, type EventRow } from "../../domain/model";
const s = useHealth(),
  { tr } = s;
const review = s.review!;
const dialog = ref<HTMLDialogElement>();
const route = useRoute();
const stamp = (e: EventRow) => wall(e.occurredAt, e.timezone).replace("T", " ");
onMounted(() => dialog.value!.showModal());
watch(
  () => route.fullPath,
  () => review.resolve("cancel"),
);
onBeforeUnmount(() => review.resolve("cancel"));
</script>
<template>
  <dialog
    ref="dialog"
    aria-labelledby="duplicate-heading"
    @cancel.prevent="review.resolve('cancel')"
  >
    <h2 id="duplicate-heading">
      {{ tr("這筆可能記過了", "Possible duplicate") }}
    </h2>
    <p>
      {{ s.pet?.name }} ·
      {{
        tr(
          "尚未儲存，請核對同一天的紀錄。",
          "Nothing saved yet. Check the entries for this day.",
        )
      }}
    </p>
    <ul>
      <li v-for="hit in review.hits" :key="hit.index">
        <strong
          >{{ review.count > 1 ? "#" + (hit.index + 1) + " · " : ""
          }}{{ s.title(hit.row) }}</strong
        >
        <p>{{ stamp(hit.row) }}</p>
        <p>
          {{
            hit.prior === undefined
              ? tr("日誌已有", "In journal")
              : tr(
                  "同批第 " + (hit.prior + 1) + " 筆",
                  "In draft #" + (hit.prior + 1),
                )
          }}
          · {{ stamp(hit.match) }}
        </p>
        <small>{{
          hit.weightMatch
            ? tr(
                "同日已有相同體重，請確認是否為同一次量測。",
                "Same weight on this date. Was it the same measurement?",
              )
            : hit.exact
              ? tr("填寫內容與附件相同", "Matching details and attachments")
              : tr(
                  "主要內容相同，時間或關聯紀錄不同",
                  "Same main details, different time or links",
                )
        }}</small>
      </li>
    </ul>
    <template v-if="review.canReuse">
      <p>
        {{
          tr(
            "沿用會保留原本的時間、備註和附件，並連到這次就醫。",
            "Reuse keeps the original time, notes and files and links the measurement to this visit.",
          )
        }}
      </p>
      <button class="primary" @click="review.resolve('reuse')">
        {{ tr("沿用已有體重並儲存就醫", "Reuse weight and save visit") }}
      </button>
    </template>
    <button
      v-if="review.canSkip"
      class="primary"
      @click="review.resolve('new')"
    >
      {{ tr("只儲存新紀錄", "Save new entries only") }} ({{
        review.count - review.hits.length
      }})
    </button>
    <button
      :class="review.canSkip || review.canReuse ? 'outline' : 'primary'"
      @click="review.resolve('cancel')"
    >
      {{ tr("返回修改", "Back to draft") }}
    </button>
    <button class="textlink" @click="review.resolve('all')">
      {{
        review.editing
          ? tr("確認是不同紀錄，儲存修改", "Separate event, save changes")
          : review.count > 1
            ? tr("確認都是不同紀錄，全部儲存", "Separate events, save all")
            : tr("確認是另一次，仍要儲存", "Separate event, save anyway")
      }}
    </button>
  </dialog>
</template>
<style scoped>
dialog {
  margin: auto;
  width: min(420px, 92vw);
  max-height: 88dvh;
  overflow: auto;
  padding: 22px;
  border-radius: var(--radius);
  color: var(--ink);
  background: white;
}
dialog::backdrop {
  background: #192f2970;
}
ul {
  margin: 16px 0;
}
li {
  background: var(--pale);
  padding: 12px 16px;
  border-radius: 12px;
  margin-top: 8px;
}
small {
  color: var(--forest);
  font-size: 14px;
}
button {
  width: 100%;
  margin-top: 8px;
}
</style>
