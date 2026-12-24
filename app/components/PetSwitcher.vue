<script setup lang="ts">
import { Check } from "@lucide/vue";
import { useHealth } from "../store";
const s = useHealth(),
  { tr } = s;
defineEmits<{ choose: [id: string] }>();
</script>
<template>
  <div
    v-if="!s.pet?.isDemo && s.personalPets.length > 1"
    class="cat-picker"
    role="group"
    :aria-label="tr('切換貓咪', 'Switch cat')"
  >
    <button
      v-for="(cat, i) in s.personalPets"
      :key="cat.id"
      type="button"
      :disabled="s.busy"
      :aria-pressed="s.pet?.id === cat.id"
      :aria-label="i + 1 + ' · ' + cat.name + ' ' + cat.birthDate"
      @click="s.pet?.id !== cat.id && $emit('choose', cat.id)"
    >
      <img v-if="cat.avatar !== 'tabby'" :src="cat.avatar" alt="" />
      <span v-else class="letter" aria-hidden="true">{{
        Array.from(cat.name)[0]
      }}</span>
      <span class="identity"
        ><strong>{{ cat.name }}</strong
        ><small>{{
          s.pet?.id === cat.id
            ? tr("使用中", "Selected")
            : cat.birthDate || tr("切換", "Switch")
        }}</small></span
      >
      <Check v-if="s.pet?.id === cat.id" :size="16" aria-hidden="true" />
    </button>
  </div>
</template>
<style scoped>
.cat-picker {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(146px, 100%), 1fr));
  gap: 10px;
  margin: 14px 0;
  max-height: 18rem;
  overflow: auto;
  padding: 4px;
}
.cat-picker button {
  display: flex;
  justify-content: flex-start;
  align-items: center;
  gap: 8px;
  padding: 9px;
  min-width: 0;
  border: 1px solid var(--line);
  background: white;
  color: var(--forest);
}
.cat-picker button:hover {
  border-color: var(--sage);
}
.cat-picker button[aria-pressed="true"] {
  background: var(--pale);
  border-color: var(--forest);
  box-shadow: inset 0 0 0 1px var(--forest);
}
img,
.letter {
  width: 52px;
  height: 52px;
  flex: none;
  border-radius: 50%;
  object-fit: cover;
}
.letter {
  display: grid;
  place-items: center;
  background: var(--sand);
  font: 600 22px var(--serif);
}
.identity {
  text-align: left;
  min-width: 0;
  flex: 1;
}
strong,
small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
small {
  font-size: 12px;
  color: var(--muted);
}
</style>
