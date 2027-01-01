<script setup lang="ts">
defineProps<{ message: string; english: boolean }>();
function reload() {
  location.reload();
}
</script>
<template>
  <div class="omo-start">
    <img src="/icons/180.png" width="158" height="158" alt="" />
    <strong>OmoHealth</strong>
    <span role="status" aria-live="polite">{{ message }}</span>
    <div aria-hidden="true" class="omo-trail"><i></i><i></i><i></i><i></i></div>
    <slot />
    <button type="button" class="textlink omo-retry" @click="reload">
      {{ english ? "Reload" : "重新載入" }}
    </button>
  </div>
</template>
