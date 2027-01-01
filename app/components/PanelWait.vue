<script setup lang="ts">
import { useHealth } from "../store";
defineOptions({ inheritAttrs: false });
defineProps<{ error?: Error }>();
const { tr } = useHealth();
function reload() {
  location.reload();
}
</script>
<template>
  <section class="panel panel-wait">
    <template v-if="error">
      <p role="alert">
        {{
          tr(
            "頁面載入失敗，請確認網路後再試。",
            "Page could not load. Check your connection and try again.",
          )
        }}
      </p>
      <button class="outline" @click="reload">
        {{ tr("重新載入", "Reload") }}
      </button>
    </template>
    <template v-else>
      <span role="status">{{ tr("正在載入頁面…", "Loading page…") }}</span>
      <div aria-hidden="true" class="omo-trail">
        <i></i><i></i><i></i><i></i>
      </div>
    </template>
  </section>
</template>
<style scoped>
.panel-wait {
  display: grid;
  min-height: clamp(160px, 34vh, 340px);
  place-content: center;
  justify-items: center;
  gap: 6px;
  color: var(--forest);
  background: linear-gradient(135deg, #fff, var(--ivory));
}
</style>
