<script setup lang="ts">
import { useHealth } from "../store";
const { t, tr } = useHealth();
const custom = defineModel<string>({ required: true });
defineProps<{ active: boolean; optionsUsed: string[] }>();
</script>
<template>
  <label v-if="active" class="wide"
    >{{ t("customSymptom")
    }}<input
      v-model="custom"
      maxlength="160"
      list="knownSymptoms"
      :placeholder="
        tr('輸入名稱或選擇曾用症狀', 'Type or choose a previous symptom')
      " /><datalist id="knownSymptoms">
      <option v-for="item in optionsUsed" :key="item" :value="item" /></datalist
  ></label>
</template>
