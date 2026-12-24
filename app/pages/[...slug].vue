<script setup lang="ts">
import {
  House,
  BookOpen,
  History,
  FileText,
  Settings,
  Plus,
  Languages,
  ArrowRight,
  Download,
  ShieldCheck,
  WifiOff,
  Stethoscope,
  Check,
  Cat,
} from "@lucide/vue";
import { useHealth, repo } from "../store";
definePageMeta({ key: "health-shell" });
const s = useHealth(),
  { tr, t } = s,
  route = useRoute(),
  { locale } = useI18n();
const { $pwa } = useNuxtApp();
const path = computed(() => route.path.replace(/\/$/, "") || "/");
const nav = [
  ["/", "home", House],
  ["/records", "records", BookOpen],
  ["/medical", "medical", Stethoscope],
  ["/timeline", "timeline", History],
  ["/vet-visit", "vet", FileText],
  ["/settings", "settings", Settings],
] as const;
const part = computed(() => path.value.split("/")[1] || "");
const id = computed(() => path.value.split("/")[2]);
const offline = ref(!navigator.onLine),
  installInfo = ref(false);
function net() {
  offline.value = !navigator.onLine;
}
onMounted(() => {
  window.addEventListener("online", net);
  window.addEventListener("offline", net);
  s.run(async () => {});
});
onUnmounted(() => {
  window.removeEventListener("online", net);
  window.removeEventListener("offline", net);
});
watch(
  () => s.lang,
  (l) => {
    locale.value = l;
    document.documentElement.lang = l;
  },
  { immediate: true },
);
watch(path, (_, previous) => {
  s.error = "";
  nextTick(() => {
    if (!/^\/(records|medical)\/[a-f0-9-]{36}$/i.test(previous))
      window.scrollTo(0, 0);
    document.querySelector<HTMLElement>("main")?.focus({ preventScroll: true });
  });
});
function toggle() {
  s.run(() =>
    repo.change((d) => {
      d.settings.locale = s.lang === "en" ? "zh-TW" : "en";
    }),
  );
}
function update() {
  if (
    confirm(
      tr(
        "重新載入會捨棄未儲存的內容，確定更新？",
        "Discard unsaved edits and reload?",
      ),
    )
  )
    $pwa?.updateServiceWorker(true);
}
</script>
<template>
  <div :class="{ shell: s.pet && !s.creating }">
    <header>
      <NuxtLink to="/" class="brand"
        ><img src="/icons/512.png" alt="" />OMO HEALTH</NuxtLink
      >
      <nav v-if="s.pet && !s.creating">
        <NuxtLink
          v-for="[url, k, icon] in nav"
          :key="k"
          :to="url"
          :class="[
            k,
            {
              active:
                (path === url || path.startsWith(url + '/')) &&
                path !== '/records/new',
            },
          ]"
          ><component :is="icon" />{{ t(k) }}</NuxtLink
        >
        <NuxtLink
          :class="{ active: path === '/records/new' }"
          class="primary new"
          to="/records/new"
          :aria-label="t('add')"
          ><Plus /><span>{{ t("add") }}</span></NuxtLink
        >
      </nav>
      <div class="tools">
        <button @click="toggle">
          <Languages />{{ tr("English", "繁體中文") }}
        </button>
        <button
          v-if="!$pwa?.isPWAInstalled"
          :aria-label="tr('安裝應用程式', 'Install app')"
          class="install"
          @click="
            $pwa?.showInstallPrompt
              ? $pwa.install()
              : (installInfo = !installInfo)
          "
        >
          <Download />{{ tr("安裝應用程式", "Install app") }}
        </button>
        <NuxtLink
          v-if="s.pet"
          class="gear"
          to="/settings"
          :aria-label="t('settings')"
          ><Settings
        /></NuxtLink>
      </div>
    </header>
    <main tabindex="-1">
      <div v-if="offline" class="banner">
        <WifiOff />{{
          tr(
            "目前處於離線模式，仍可查看與新增本機紀錄。",
            "Offline. You can still view and add local records.",
          )
        }}
      </div>
      <button v-if="$pwa?.needRefresh" class="banner" @click="update">
        {{ tr("新版本可用，點此更新", "Update available · Reload") }}
      </button>
      <button v-if="installInfo" class="banner" @click="installInfo = false">
        {{
          tr(
            "Safari 請選「分享 → 加入主畫面」。其他瀏覽器請從選單選擇安裝（若支援）。點此關閉。",
            "In Safari choose Share → Add to Home Screen. Otherwise use Install in your browser menu if available. Tap to close.",
          )
        }}
      </button>
      <div v-if="s.error" role="alert" class="alert" @click="s.error = ''">
        {{ t(s.error) }} ×
      </div>
      <div v-if="s.notice" class="toast" role="status">
        <Check />{{ t(s.notice) }}
      </div>
      <div v-if="!s.ready" class="p-8">
        {{ s.error ? "OMO HEALTH" : t("loading") }}
      </div>
      <ProfilePanel v-else-if="s.creating" key="new-profile" fresh />
      <template v-else-if="!s.pet">
        <section class="intro">
          <div>
            <div class="eyebrow">PERSONAL FELINE HEALTH RECORD</div>
            <h1>
              {{ tr("陪牠記下，", "One Pet.") }}<br />{{
                tr("每一天的模樣。", "One Health Journey.")
              }}
            </h1>
            <p>
              {{
                tr(
                  "從日常觀察到每一次就醫，把貓咪的健康歷程整理在一起，隨時帶在身邊。",
                  "Keep everyday observations, vet records and a bilingual visit summary together, wherever you go.",
                )
              }}
            </p>
            <div class="actions">
              <button class="primary" :disabled="s.busy" @click="s.start()">
                {{ tr("體驗展示模式", "Try the demo") }}<ArrowRight /></button
              ><button class="outline" @click="s.creating = true">
                <Cat />{{ tr("建立貓咪檔案", "Create cat profile") }}
              </button>
            </div>
          </div>
          <figure>
            <img src="/omo.webp" alt="Omo" />
            <figcaption>Every observation matters.</figcaption>
          </figure>
        </section>
      </template>
      <template v-else>
        <div class="flex items-center justify-between gap-2 mb-5">
          <div class="eyebrow flex items-center gap-2">
            <img
              v-if="s.pet.avatar !== 'tabby'"
              :src="s.pet.avatar"
              width="36"
              height="36"
              class="rounded-full shrink-0"
              alt=""
            />
            {{ s.pet.name }}　/　{{ tr("健康手帳", "Health journal") }}
          </div>
          <small v-if="s.pet.isDemo" class="badge">DEMO / SYNTHETIC DATA</small>
        </div>

        <ProfilePanel v-if="part === 'settings'" /><template v-else>
          <EventEditor
            v-if="id && ['medical', 'records'].includes(part)"
            :key="route.fullPath"
            :id="id"
            :medical="part === 'medical'" />
          <KeepAlive :key="s.pet.id" :max="1"
            ><HomePanel v-if="path === '/'" /><SummaryPanel
              v-else-if="part === 'vet-visit'"
              :key="route.fullPath" /><JournalPanel
              v-else-if="!id"
              :key="route.fullPath"
              :part="part" /></KeepAlive
        ></template>
      </template>
      <footer>
        <ShieldCheck />
        <div>{{ t("privacy") }}<br />{{ t("safety") }}</div>
      </footer>
    </main>
  </div>
</template>
