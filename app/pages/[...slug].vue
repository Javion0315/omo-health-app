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
import { deviceJournal } from "../../infrastructure/cloud";
import type { Component } from "vue";
import PanelWait from "../components/PanelWait.vue";
import NoteReview from "../components/NoteReview.vue";
import DuplicateReview from "../components/DuplicateReview.vue";
import { useHealth, repo } from "../store";
definePageMeta({ key: "health-shell" });
// The health shell stays mounted across routes. Track the actual panel import
// rather than finishing the indicator when the router only changes the URL.
function panel<T extends Component>(loader: () => Promise<{ default: T }>) {
  return defineAsyncComponent({
    loader,
    suspensible: false,
    delay: 120,
    loadingComponent: PanelWait,
    errorComponent: PanelWait,
  });
}
const JournalPanel = panel(() => import("../components/JournalPanel.vue"));
const EventEditor = panel(() => import("../components/EventEditor.vue"));
const SummaryPanel = panel(() => import("../components/SummaryPanel.vue"));
const ProfilePanel = panel(() => import("../components/ProfilePanel.vue"));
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
const initializing = ref(true);
const english = computed(
  () => s.lang === "en" || (!s.ready && route.query.lang === "en"),
);
onMounted(async () => {
  window.addEventListener("online", net);
  window.addEventListener("offline", net);
  try {
    if (repo.trial && !s.ready) await s.openTrial();
    else await s.run(async () => {});
  } finally {
    initializing.value = false;
  }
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
const previewTab =
  repo.trial && new URLSearchParams(location.search).get("preview") === "1";
const closeHint = ref(false);
function finishPreview() {
  window.close();
  closeHint.value = true;
}
function signIn() {
  location.assign(english.value ? "/?login=1&lang=en" : "/?login=1");
}
function retryOpen() {
  location.reload();
}
function resetTrial() {
  if (
    !s.ready ||
    confirm(
      tr(
        "重新載入最新公開紀錄？本次新增的內容與修改都會清除。",
        "Reload the latest shared records? All changes made during this demo will be discarded.",
      ),
    )
  ) {
    location.replace(
      "/?demo=1" +
        (previewTab ? "&preview=1" : "") +
        (s.lang === "en" ? "&lang=en" : ""),
    );
  }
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
  <StartupScreen
    v-if="!s.ready && !s.error && (initializing || s.busy)"
    :english="english"
    :message="
      repo.trial
        ? english
          ? 'Opening shared records…'
          : '正在整理公開紀錄…'
        : english
          ? 'Opening your journal…'
          : '正在開啟健康日誌…'
    "
  >
    <button
      v-if="repo.trial && !previewTab"
      type="button"
      class="primary"
      @click="signIn"
    >
      {{ english ? "Sign in" : "會員登入" }}
    </button>
    <button
      v-if="previewTab"
      type="button"
      class="primary"
      @click="finishPreview"
    >
      {{ english ? "Close preview" : "關閉預覽" }}
    </button>
    <small v-if="closeHint">{{
      english ? "Close this tab to return." : "請關閉此分頁返回管理畫面。"
    }}</small>
  </StartupScreen>
  <div v-else :class="{ shell: s.pet && !s.creating }">
    <div
      v-if="s.ready"
      :key="route.fullPath"
      class="route-line"
      aria-hidden="true"
    ></div>
    <header :inert="!!s.operation">
      <NuxtLink to="/" class="brand"
        ><img src="/icons/180.png" alt="" />OMO HEALTH</NuxtLink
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
        <button :disabled="s.busy" @click="toggle">
          <Languages />{{ tr("English", "繁體中文") }}
        </button>
        <button
          v-if="!repo.trial && !repo.member && !$pwa?.isPWAInstalled"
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
    <NoteReview v-if="s.noteReview" />
    <DuplicateReview v-if="s.review" />
    <main tabindex="-1">
      <aside v-if="repo.trial" class="trial-bar">
        <div>
          <strong>{{
            tr("互動體驗 · 公開紀錄副本", "Demo · Copies of shared records")
          }}</strong>
          <small>{{
            tr(
              "修改只留在此分頁，重新整理即還原。請勿輸入真實病歷。",
              "Changes last until reload. Use fictional records only.",
            )
          }}</small>
        </div>
        <button v-if="!previewTab" class="primary" @click="signIn">
          {{ tr("會員登入", "Sign in") }}
        </button>
        <button :disabled="s.busy" @click="resetTrial">
          {{ tr("還原公開紀錄", "Reset demo") }}
        </button>
        <button v-if="previewTab" class="primary" @click="finishPreview">
          {{ tr("關閉預覽", "Close preview") }}
        </button>
        <small v-if="closeHint">{{
          tr(
            "請關閉此分頁，回到原本的管理畫面。",
            "Close this tab to return to management.",
          )
        }}</small>
      </aside>
      <aside v-if="deviceJournal" class="trial-bar">
        <div>
          <strong>{{ tr("舊版本機日誌", "Previous local journal") }}</strong>
          <small>{{
            tr(
              "僅存於此瀏覽器。可從設定匯出完整備份。",
              "Stored only in this browser. Export a full backup in Settings.",
            )
          }}</small>
        </div>
        <button class="primary" @click="signIn">
          {{ tr("會員登入", "Sign in") }}
        </button>
      </aside>
      <LazyMemberTools v-if="repo.member" />
      <div v-if="offline && !repo.member" class="banner">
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
      <div v-if="s.error" role="alert" class="alert">
        {{
          repo.trial && !s.ready
            ? tr(
                "展示載入失敗，請檢查連線並按「還原公開紀錄」重試。",
                "Unable to load the demo. Check the connection and reset to retry.",
              )
            : t(s.error)
        }}
        <button
          class="dismiss-error"
          :aria-label="tr('關閉提示', 'Dismiss message')"
          @click="s.error = ''"
        >
          ×
        </button>
      </div>
      <div
        v-if="s.operation && !s.error"
        class="toast saving-progress"
        role="status"
      >
        <span class="save-spinner" aria-hidden="true"></span
        >{{ t(s.operation) }}
      </div>
      <div v-else-if="s.notice && !s.error" class="toast" role="status">
        <Check />{{ t(s.notice) }}
      </div>
      <div v-if="!s.ready" class="p-8">
        <button
          class="outline"
          @click="repo.trial ? resetTrial() : retryOpen()"
        >
          {{ tr("重新載入", "Reload") }}
        </button>
      </div>
      <p v-else-if="repo.trial && !s.pet" role="status">
        {{
          tr(
            "目前沒有公開紀錄可供體驗。",
            "No shared records are available for the demo.",
          )
        }}
      </p>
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
              <button
                v-if="!repo.member"
                class="primary"
                :disabled="s.busy"
                @click="s.start()"
              >
                {{ tr("體驗展示模式", "Try the demo") }}<ArrowRight /></button
              ><button
                class="outline"
                :disabled="s.busy"
                @click="s.creating = true"
              >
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
          <small v-if="s.pet.isDemo && !repo.trial" class="badge"
            >DEMO / SYNTHETIC DATA</small
          >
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
        <div>
          <template v-if="!repo.trial">{{ t("privacy") }}<br /></template
          >{{ t("safety") }}
        </div>
      </footer>
    </main>
  </div>
</template>

<style scoped>
.trial-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  align-items: center;
  background: #e5efe6;
  color: #244e41;
  border-radius: 16px;
  padding: 12px 16px;
  margin-bottom: 16px;
}
.trial-bar div {
  flex: 1 1 240px;
}
.trial-bar small {
  display: block;
  font-size: 0.88rem;
}
.trial-bar button,
.trial-bar a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-size: 0.92rem;
  font-weight: 600;
}
.trial-bar button:not(.primary) {
  background: white;
}
.trial-bar a {
  text-decoration: underline;
  text-underline-offset: 4px;
}
@media (max-width: 600px) {
  .trial-bar > div {
    flex-basis: 100%;
  }
  .trial-bar button {
    flex: 1 1 auto;
    justify-content: center;
  }
}
@media print {
  .trial-bar {
    display: none;
  }
}
</style>
