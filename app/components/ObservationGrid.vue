<script setup lang="ts">
import {observations} from "../../domain/observations"
import type {EventRow} from "../../domain/model"
import {useHealth,icons,link} from "../store"
const s=useHealth()
defineProps<{rows:EventRow[]}>()
</script>
<template><div class="observations"><NuxtLink v-for="m in observations(rows,s.lang)" :key="m.key" :to="m.last?link(m.last.e):'/records/new?cat='+m.cat+(m.cat==='elimination'?'&kind='+m.key:'')"><i :class="m.cat"><component :is="icons[m.cat]"/></i><span><strong>{{s.t(m.key)}}</strong><span>{{m.last?.value||s.t("unknown")}}</span><small v-if="m.last">{{s.tr("已記錄","Recorded")}} · {{m.last.e.occurredAt.length===10?s.tr("時間未記錄","Time not recorded"):new Date(m.last.e.occurredAt).toLocaleTimeString(s.lang,{timeZone:m.last.e.timezone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'})}} {{m.last.e.timezone}}</small></span></NuxtLink></div></template>