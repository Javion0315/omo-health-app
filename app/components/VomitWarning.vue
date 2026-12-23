<script setup lang="ts">
import { TriangleAlert } from "@lucide/vue";
import { useHealth } from "../store";
const { tr } = useHealth();
</script>
<template>
  <aside class="warning">
    <strong
      ><TriangleAlert :size="19" aria-hidden="true" />{{
        tr(
          "貓咪嘔吐時，哪些情況不能等？",
          "When does a vomiting cat need emergency care?",
        )
      }}</strong
    >
    <ul>
      <li>
        {{
          tr(
            "疑似有血、像咖啡渣的深色碎屑，或可能吞了線、異物或毒物。",
            "Possible blood or dark coffee-ground material, or suspected ingestion of string, a foreign object or a toxin.",
          )
        }}
      </li>
      <li>
        {{
          tr(
            "幾小時內反覆吐、喝水也吐、明顯虛弱、腹痛、腹脹或呼吸困難。",
            "Repeated vomiting within hours, inability to keep water down, marked weakness, abdominal pain or swelling, or trouble breathing.",
          )
        }}
      </li>
    </ul>
    <b>{{
      tr(
        "有任一警訊請立即聯絡動物急診並前往，不要等拍照或填表。",
        "If any apply, contact an emergency vet and go now. Do not wait to take a photo or finish the form.",
      )
    }}</b>
    <p>
      {{
        tr(
          "即使只看到食物也不能排除急症。若精神或食慾下降、伴隨腹瀉，或不確定，請立即聯絡獸醫。",
          "Visible food does not rule out an emergency. Call a vet immediately for lethargy, reduced appetite, diarrhea or uncertainty.",
        )
      }}
    </p>
  </aside>
</template>
<style scoped>
.warning {
  background: var(--warn);
  border-left: 4px solid var(--error);
  border-radius: 12px;
  padding: 12px 16px;
  margin-bottom: 18px;
  font-size: 0.95rem;
}
strong,
b {
  color: var(--error);
}
strong {
  display: flex;
  align-items: center;
  gap: 8px;
}
ul {
  list-style: disc;
  padding-left: 20px;
  margin: 6px 0;
}
p {
  margin: 5px 0 0;
  color: var(--ink);
}
</style>
