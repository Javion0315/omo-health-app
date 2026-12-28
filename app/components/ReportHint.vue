<script setup lang="ts">
import type { HomeFile } from "../../domain/homeFiles";
import { useHealth } from "../store";
const { tr } = useHealth();
defineProps<{ a: HomeFile; canApply: boolean }>();
const emit = defineEmits<{ apply: [] }>();
</script>
<template>
  <small v-if="a.unreadable">{{
    tr(
      "無法讀取 PDF 文字，仍可保存原件。",
      "No readable PDF text. You can still keep the original.",
    )
  }}</small>
  <template v-if="a.report">
    <small>{{
      tr(
        "已在本機讀取 PDF 前 3 頁以內的文字，請核對文件類別。",
        "Read up to three PDF pages locally. Check the file category.",
      )
    }}</small>
    <template
      v-if="
        (a.report.clinicName ||
          a.report.reason ||
          a.report.weight ||
          a.report.temperatureC ||
          a.report.date) &&
        canApply
      "
    >
      <p>
        {{
          [
            a.report.date &&
              [a.report.date, a.report.time].filter(Boolean).join(" "),
            a.report.clinicName,
            a.report.reason,
            a.report.weight
              ? a.report.weight.value + " " + a.report.weight.unit
              : "",
            a.report.temperatureC ? a.report.temperatureC + " °C" : "",
          ]
            .filter(Boolean)
            .join(" · ")
        }}
      </p>
      <button class="textlink" type="button" @click="emit('apply')">
        {{ tr("帶入就醫空白欄位", "Fill missing visit details") }}
      </button>
    </template>
  </template>
</template>
