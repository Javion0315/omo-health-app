<script setup lang="ts">
import { translateSelection } from "../../infrastructure/geminiTranslation";
import { useHealth } from "../store";
const { tr } = useHealth();
const props = defineProps<{ phrases: string[] }>();
const emit = defineEmits<{
  finish: [
    result: Map<string, string>,
    state: "quota" | "fallback" | "success" | "local",
  ];
}>();
const excluded = ref(new Set<string>());
const selected = computed(() =>
  props.phrases.filter((text) => !excluded.value.has(text)),
);
const sending = ref(false);
const completed = ref(0);
let pending: AbortController | undefined;
function cancel() {
  pending?.abort();
  pending = undefined;
  sending.value = false;
  completed.value = 0;
}
watch(() => props.phrases, cancel, { flush: "sync" });
onBeforeUnmount(cancel);
function local() {
  cancel();
  emit("finish", new Map(), "local");
}
async function send() {
  if (sending.value || !selected.value.length) return;
  const controller = new AbortController();
  pending = controller;
  sending.value = true;
  try {
    const { result, state } = await translateSelection(
      selected.value,
      controller.signal,
      (n) => {
        completed.value = n;
      },
    );
    if (pending === controller) emit("finish", result, state);
  } catch {
    if (pending === controller) emit("finish", new Map(), "fallback");
  } finally {
    if (pending === controller) cancel();
  }
}
</script>
<template>
  <section class="gemini-review" aria-labelledby="gemini-preview">
    <h3 id="gemini-preview">
      {{ tr("Gemini 翻譯預覽", "Gemini translation preview") }} ·
      {{ tr("已選 " + selected.length + " 項", selected.length + " selected") }}
    </h3>
    <p>
      {{
        tr(
          "已篩選一般照護用語並移除重複內容。請排除個資、敏感資訊及不想送出的文字。",
          "General care phrases are selected without duplicates. Exclude personal, sensitive or unwanted text.",
        )
      }}
    </p>
    <ul>
      <li
        v-for="phrase in phrases"
        :key="phrase"
        :class="{ excluded: excluded.has(phrase) }"
      >
        <span>{{ phrase }}</span>
        <button
          type="button"
          class="outline"
          :disabled="sending"
          :aria-label="
            (excluded.has(phrase)
              ? tr('加回', 'Include')
              : tr('排除', 'Exclude')) +
            ' ' +
            phrase
          "
          @click="
            excluded.has(phrase)
              ? excluded.delete(phrase)
              : excluded.add(phrase)
          "
        >
          {{
            excluded.has(phrase) ? tr("加回", "Include") : tr("排除", "Exclude")
          }}
        </button>
      </li>
    </ul>
    <p>
      {{
        tr(
          "本站只轉送本次確認的文字，不傳附件。Google 免費服務可能用於改善產品或由人工審閱，送出後無法收回。其他內容或額度不足時由本機翻譯。",
          "Only confirmed text is forwarded, without files. Google may use free-tier content to improve products or for human review. Sent text cannot be recalled. Other text and quota overflow are handled on device.",
        )
      }}
    </p>
    <div class="actions">
      <button
        class="primary"
        type="button"
        :disabled="!selected.length || sending"
        @click="send"
      >
        <span v-if="sending" class="save-spinner" aria-hidden="true"></span>
        {{
          sending
            ? tr("翻譯中", "Translating") +
              " " +
              completed +
              " / " +
              selected.length
            : tr(
                "同意並翻譯 " + selected.length + " 項",
                "Agree and translate (" + selected.length + ")",
              )
        }}
      </button>
      <button type="button" @click="local">
        {{
          sending
            ? tr("停止並改用本機", "Stop and use this device")
            : tr("只用本機翻譯", "Use on-device translation only")
        }}
      </button>
    </div>
  </section>
</template>
<style scoped>
.gemini-review {
  background: var(--pale);
  padding: 16px;
  border-radius: 14px;
  display: grid;
  gap: 12px;
  margin-block: 16px;
}
ul {
  background: white;
  border-radius: 12px;
  padding-inline: 12px;
}
li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-block: 8px;
}
li + li {
  border-top: 1px solid var(--line);
}
li button {
  flex: none;
  min-height: 44px;
  padding: 6px 12px;
}
.excluded span {
  color: var(--muted);
  text-decoration: line-through;
}
.actions {
  margin: 0;
  flex-wrap: wrap;
}
@media (max-width: 540px) {
  .actions button {
    width: 100%;
    justify-content: center;
  }
}
</style>
