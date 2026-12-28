<script setup lang="ts">
import { cloud, trial } from "../infrastructure/cloud";
const localMembers =
  import.meta.client &&
  location.hostname === "127.0.0.1" &&
  location.port === "4180";
</script>
<template>
  <NuxtPwaManifest />
  <MemberPortal v-if="!trial && (localMembers || cloud)" />
  <NuxtPage v-else />
</template>
