<script setup lang="ts">
import { useHealth } from "../store";
import { noteConflict } from "../../domain/noteReview";
import { lines } from "../../domain/handoff";
const s = useHealth(),
  { tr } = s;
const { row, resolve } = s.noteReview!;
const dialog = ref<HTMLDialogElement>();
const text = ref(row.notes);
const invalid = computed(
  () => !text.value.trim() || noteConflict(row, text.value),
);
const route = useRoute();
onMounted(() => dialog.value!.showModal());
watch(
  () => route.fullPath,
  () => resolve(null),
);
onBeforeUnmount(() => resolve(null));
</script>
<template>
  <dialog
    ref="dialog"
    aria-labelledby="review-note"
    @cancel.prevent="resolve(null)"
    data-testid="note-review"
  >
    <h2 id="review-note">
      {{ tr("原文和核對結果不同", "Note and reviewed fields differ") }}
    </h2>
    <p v-if="row.category === 'symptom'" class="counts">
      {{
        lines(row.details.count, row.details.phases)
          .split("\n")
          .slice(0, 1 + (row.details.phases?.length ?? 0))
          .join("\n")
      }}
    </p>
    <p>
      {{
        tr(
          "請修訂交接文字，保留其他觀察。修正前原文另存於日誌。",
          "Edit the handoff note and keep other observations. The original stays in the journal.",
        )
      }}
    </p>
    <label
      >{{ tr("交接用補充觀察", "Handoff note")
      }}<textarea
        maxlength="3000"
        v-model="text"
        rows="2"
        :aria-invalid="invalid"
        aria-describedby="review-status"
      />
    </label>
    <small id="review-status" role="status">{{
      invalid
        ? tr(
            "請核對文字中的次數、順序與內容物。",
            "Check the counts, order and contents.",
          )
        : tr(
            "請確認文字與上方欄位一致。",
            "Confirm the note matches the fields above.",
          )
    }}</small>
    <button class="primary" :disabled="invalid" @click="resolve(text)">
      {{ tr("確認修訂並繼續", "Confirm revision and continue") }}
    </button>
    <button class="outline" @click="resolve('')">
      {{
        tr(
          "只用欄位，摘要不列此段文字",
          "Use fields only and omit this note from the summary",
        )
      }}
    </button>
    <button class="textlink" @click="resolve(null)">
      {{ tr("返回修改", "Back to edit") }}
    </button>
  </dialog>
</template>
<style scoped>
dialog {
  margin: auto;
  width: min(540px, 94vw);
  max-height: 90dvh;
  overflow: auto;
  padding: 22px;
  border-radius: var(--radius);
  background: white;
  color: var(--ink);
}
dialog::backdrop {
  background: #192f2970;
}
.counts {
  white-space: pre-line;
  background: var(--pale);
  border-radius: 12px;
  padding: 14px;
  color: var(--forest);
}
p,
label,
button {
  display: block;
  margin-top: 10px;
}
button,
textarea {
  width: 100%;
}
small {
  display: block;
  color: var(--forest);
}
</style>
