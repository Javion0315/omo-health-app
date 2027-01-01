<script setup lang="ts">
import { label } from "../../domain/words";
import { Download, Trash2, FileText } from "@lucide/vue";
import { options, type FileRow } from "../../domain/model";
import { useHealth } from "../store";
const props = defineProps<{
  file: FileRow;
  displayLang?: "zh-TW" | "en";
  editable?: boolean;
  compact?: boolean;
  vomit?: boolean;
  appearance?: string;
}>();
defineEmits<{
  record: [text: string];
  food: [];
  remove: [];
  classify: [value: string];
}>();
const changing = ref(false);
const media = ref<HTMLImageElement | HTMLVideoElement>();
const s = useHealth(),
  url = URL.createObjectURL(props.file.blob),
  failed = ref(false);
onUnmounted(() => URL.revokeObjectURL(url));
</script>
<template>
  <div class="file">
    <img
      v-if="file.mimeType.startsWith('image')"
      ref="media"
      :src="url"
      :alt="file.filename"
      @error="failed = true"
    />
    <video
      v-else-if="file.mimeType.startsWith('video')"
      ref="media"
      :src="url"
      controls
      playsinline
      :preload="vomit ? 'auto' : 'metadata'"
      @error="failed = true"
    />
    <FileText v-else />
    <div class="grow min-w-0">
      <a :href="url" :download="file.filename"
        ><Download />{{ file.filename }}</a
      >
      <small v-if="failed">{{
        displayLang === "en"
          ? "Preview unavailable. Download to open."
          : displayLang === "zh-TW"
            ? "無法預覽，請下載開啟。"
            : s.tr(
                "無法預覽，請下載開啟。",
                "Preview unavailable. Download to open.",
              )
      }}</small>
      <button
        v-if="compact && editable"
        type="button"
        class="textlink"
        :aria-expanded="changing"
        @click="changing = !changing"
      >
        {{
          file.documentType === "other"
            ? file.mimeType.startsWith("video")
              ? s.tr("影片", "Video")
              : file.mimeType.startsWith("image")
                ? s.tr("照片", "Photo")
                : "PDF"
            : s.t(file.documentType)
        }}
        · {{ changing ? s.tr("收合", "Close") : s.tr("改分類", "Change type") }}
      </button>
      <select
        v-show="!compact || changing"
        v-if="editable"
        :aria-label="s.t('documentType')"
        :value="file.documentType"
        @change="$emit('classify', ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="k in options.documentType" :key="k" :value="k">
          {{ s.t(k) }}
        </option></select
      ><small v-else>{{
        displayLang
          ? label(file.documentType, displayLang)
          : s.t(file.documentType)
      }}</small>
    </div>
    <button
      v-if="editable"
      type="button"
      class="danger"
      :aria-label="s.t('delete') + ' ' + file.filename"
      @click="$emit('remove')"
    >
      <Trash2 />
    </button>
    <VomitVisual
      v-if="vomit && media && !failed"
      :media="media"
      :appearance="appearance || ''"
      @record="$emit('record', $event)"
      @food="$emit('food')"
    />
  </div>
</template>
