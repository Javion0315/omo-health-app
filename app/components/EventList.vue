<script setup lang="ts">
import { Paperclip, ChevronRight } from "@lucide/vue";
import { icons, useHealth, link } from "../store";
import type { EventRow } from "../../domain/model";
defineProps<{ rows: EventRow[]; select?: boolean }>();
const checked = defineModel<string[]>({ default: () => [] });
const s = useHealth();
</script>
<template>
  <div class="list">
    <div v-for="e in rows" :key="e.id" class="row">
      <input
        v-if="select"
        v-model="checked"
        type="checkbox"
        :aria-label="s.title(e)"
        :value="e.id"
      />
      <NuxtLink :to="link(e)" class="flex items-center gap-3 grow min-w-0"
        ><i :class="e.category"><component :is="icons[e.category]" /></i>
        <div class="grow min-w-0">
          <strong class="block truncate">{{ s.title(e) }}</strong><small
            >{{ s.date(e) }} · {{ s.t(e.category)
            }}<span v-if="e.location">
              · {{ e.location.country }} · {{ e.location.city }}</span
            ></small
          ><span v-if="e.notes" class="block truncate muted">{{
            e.notes
          }}</span>
        </div>
        <small v-if="s.files(e.id).length" class="flex items-center gap-1"
          ><Paperclip />{{ s.files(e.id).length }}</small
        ><ChevronRight
      /></NuxtLink>
    </div>
    <p v-if="!rows.length" class="py-8 text-center">{{ s.t("empty") }}</p>
  </div>
</template>
