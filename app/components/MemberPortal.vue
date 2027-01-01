<script setup lang="ts">
import {
  cloud,
  cloudView,
  rememberJournal,
  resumedCode,
  account,
  firstUse,
  needsKey,
  unlock,
  syncCloud,
  status,
} from "../../infrastructure/cloud";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Languages,
} from "@lucide/vue";
const signup = ref(false),
  reveal = ref(false);
function switchMode() {
  if (busy.value) return;
  signup.value = !signup.value;
  reveal.value = false;
  pw.value = "";
  msg.value = "";
}
import { newRecovery } from "../../infrastructure/sealed";
const remember = ref(false);
const code = ref(""),
  entered = ref(""),
  saved = ref(false);
async function openCloud() {
  if (
    busy.value ||
    (firstUse.value && (!saved.value || entered.value.trim() !== code.value))
  )
    return;
  busy.value = true;
  try {
    await unlock(entered.value, prepareRefresh);
    await repo.open(db);
    if (firstUse.value) {
      const initialData = await repo.read();
      await repo.replace(initialData);
    }
    if (remember.value) {
      try {
        await rememberJournal(entered.value);
      } catch {
        msg.value = t(
          "此瀏覽器無法保留解鎖狀態，重新整理時請再次解鎖。",
          "Your browser cannot keep the journal unlocked. Enter the key again after reloading.",
        );
        window.alert(msg.value);
      }
    }
    code.value = entered.value = "";
    ready.value = true;
    if (status.value === "pending") void syncCloud();
  } catch {
    needsKey.value = true;
    msg.value = t(
      "解鎖失敗。請確認解鎖碼與連線，保留原本的資料。",
      "Check the key and connection. Keep your existing data.",
    );
  } finally {
    busy.value = false;
  }
}
import { useMembers, useHealth, repo } from "../store";
import {
  visible,
  makeCard,
  request,
  type Card,
} from "../../infrastructure/vault";
import { legacyEvent } from "../../domain/legacy";
import { label } from "../../domain/words";
import { uid } from "../../domain/model";
import type { MemberView } from "../../domain/member";
const db = useMembers();
const health = useHealth();
const route = useRoute();
async function prepareRefresh(blob: Blob, rev: string) {
  const apply = await repo.prepareRefresh(blob, rev);
  return () => {
    if (
      !health.ready ||
      health.busy ||
      health.creating ||
      health.homeDraft ||
      route.path !== "/" ||
      health.review ||
      health.noteReview
    )
      return false;
    health.data = apply();
    return true;
  };
}
const en = ref(new URLSearchParams(location.search).get("lang") === "en"),
  t = (a: string, b: string) => (en.value ? b : a);
const checking = ref(true);
const auth = ref(cloud),
  name = ref(""),
  pw = ref(""),
  q = ref(""),
  msg = ref(""),
  busy = ref(false),
  ready = ref(false),
  found = ref<string | null>(null);
const rows = shallowRef<Card[]>([]);
function search() {
  const term = q.value.trim().toLowerCase();
  found.value = null;
  msg.value = "";
  if (!term) return;
  const pet = rows.value
    .map((r) => r.pet.toLowerCase())
    .sort((a, b) => b.length - a.length)
    .find((n) => term.includes(n));
  if (!pet && new Set(rows.value.map((r) => r.pet)).size > 1) {
    msg.value = t("請加上寵物名字", "Include the pet name");
    return;
  }
  const match = rows.value.find(
    (r) =>
      (!pet || r.pet.toLowerCase() === pet) &&
      (/吐|vomit|throw up|threw up/.test(term)
        ? /吐|vomit/i.test(r.text)
        : /檢查|test|lab/.test(term)
          ? r.files.length || /檢查|test|lab/i.test(r.text)
          : [r.pet, r.text, label(r.category, en.value ? "en" : "zh-TW")]
              .join(" ")
              .toLowerCase()
              .includes(term)),
  );
  found.value = match?.id ?? null;
  msg.value = match
    ? t("已找到最近一筆", "Latest match")
    : t("沒有符合的紀錄，以下為全部資料", "No match. Showing all records.");
}
async function refresh() {
  rows.value = [];
  const cards = db.digest
    ? await visible(db.digest)
    : db.samples.map((r) => {
        const event = legacyEvent(r, uid());
        return makeCard(event, r.pet, event.notes, []);
      });
  rows.value = cards.sort((a, b) => b.time.localeCompare(a.time));
  found.value = null;
}
async function send(action: string, payload?: unknown) {
  if (busy.value) return;
  busy.value = true;
  msg.value = "";
  try {
    await db.send(action, payload);
    pw.value = "";
    reveal.value = false;
    stop();
    if (action === "logout") {
      location.replace("/");
      return;
    }
    if (cloud && db.user && needsKey.value) {
      code.value = firstUse.value ? newRecovery() : "";
      auth.value = false;
      if (action === "view" && !firstUse.value) {
        const restored = await resumedCode();
        if (restored) {
          entered.value = restored;
          busy.value = false;
          await openCloud();
          entered.value = "";
        }
      }
      return;
    }
    if (db.user) {
      await repo.open(db);
      ready.value = true;
    } else if (!cloud) await refresh();
  } catch (err) {
    if (String(err).includes("confirm")) {
      signup.value = false;
      reveal.value = false;
      pw.value = "";
    }
    msg.value = String(err).includes("confirm")
      ? t(
          "請到信箱驗證，完成後回到此頁登入。",
          "Verify your email, then sign in here.",
        )
      : String(err).includes("429")
        ? t("請一分鐘後再試", "Retry in a minute")
        : db.user
          ? t(
              "無法開啟本機日誌，請保留資料並重新登入。",
              "Could not open journal. Keep your local data and sign in again.",
            )
          : action === "view"
            ? t(
                "無法讀取展示，請確認連線與儲存空間。",
                "Check your connection and storage.",
              )
            : t(
                "請檢查帳號、密碼和連線。",
                "Check your credentials and connection.",
              );
  } finally {
    busy.value = false;
  }
}
import { useDictation } from "../dictation";
const { voice, stop } = useDictation(en, t, msg, (v) => {
  q.value = v;
  search();
});
let timer: number;
function resumeSync() {
  if (cloud && !document.hidden && ready.value) void verify();
}
async function verify() {
  if (busy.value) return;
  if (cloud && db.user) {
    if (ready.value && status.value !== "conflict") await syncCloud();
    return;
  }
  try {
    const next = cloud ? await cloudView() : await request<MemberView>("view");
    if (db.user !== next.user) {
      location.replace("/");
      return;
    }
    if (!cloud && !db.user && next.digest !== db.digest) {
      db.$patch(next);
      await refresh();
    }
  } catch {
    if (db.user) location.replace("/");
  }
}
onMounted(() => {
  if (
    cloud &&
    (/access_token=|error_description=/.test(location.hash) ||
      new URLSearchParams(location.search).has("code"))
  )
    history.replaceState(null, "", location.pathname);
  void send("view").finally(() => {
    checking.value = false;
  });
  timer = window.setInterval(verify, 15000);
  window.addEventListener("focus", verify);
  window.addEventListener("online", verify);
  document.addEventListener("visibilitychange", resumeSync);
  window.addEventListener("pageshow", resumeSync);
});
onUnmounted(() => {
  stop();
  clearInterval(timer);
  window.removeEventListener("focus", verify);
  window.removeEventListener("online", verify);
  document.removeEventListener("visibilitychange", resumeSync);
  window.removeEventListener("pageshow", resumeSync);
});
</script>
<template>
  <StartupScreen
    v-if="checking || (busy && needsKey)"
    :english="en"
    :message="
      needsKey
        ? t('正在開啟私人日誌…', 'Opening your private journal…')
        : t('正在確認登入狀態…', 'Checking your session…')
    "
  />
  <NuxtPage v-else-if="ready && db.user" />
  <main
    v-else
    class="members"
    :class="{ portal: cloud }"
    :lang="en ? 'en' : 'zh-TW'"
  >
    <header>
      <a class="identity" href="/" aria-label="OmoHealth"
        ><img src="/icons/180.png" width="58" height="58" alt="" />OmoHealth</a
      ><button
        @click="
          stop();
          en = !en;
        "
      >
        <Languages v-if="cloud" :size="17" aria-hidden="true" />{{
          en ? "中文" : "EN"
        }}</button
      ><a v-if="cloud && !db.user" class="return" href="/?demo=1"
        ><ArrowLeft :size="16" aria-hidden="true" />{{
          t("返回展示", "Back to demo")
        }}</a
      ><button v-else-if="!db.user" @click="auth = !auth">
        {{ t("會員登入", "Sign in") }}</button
      ><button v-else @click="send('logout')">
        <template v-if="!cloud">{{ db.user }} · </template
        >{{ t("登出", "Sign out") }}
      </button>
    </header>
    <div :class="{ sheet: cloud }">
      <section v-if="cloud" class="welcome">
        <div>
          <span>OMO HEALTH</span>
          <h2>{{ t("陪牠過好每一天", "Every day together") }}</h2>
          <p>
            {{
              t(
                "從日常小事到每次就醫，替牠留下一本健康日誌。",
                "Keep daily observations and vet visits together in one journal.",
              )
            }}
          </p>
        </div>
        <img alt="" src="/omo.webp" />
      </section>
      <div :class="{ entry: cloud }">
        <form
          v-if="auth && !needsKey"
          @submit.prevent="
            send(cloud && signup ? 'register' : 'login', {
              user: name,
              password: pw,
            })
          "
        >
          <template v-if="cloud">
            <h1>
              {{
                signup
                  ? t("建立帳號", "Create account")
                  : t("會員登入", "Sign in")
              }}
            </h1>
            <p class="lead">
              {{
                signup
                  ? t(
                      "註冊後，請到信箱完成驗證。",
                      "Check your inbox after signing up.",
                    )
                  : t(
                      "登入後即可開啟你的私人健康日誌。",
                      "Sign in to open your private health journal.",
                    )
              }}
            </p>
          </template>
          <label
            >{{
              cloud
                ? t("電子郵件", "Email")
                : t(
                    "帳號 · 3–32 個英數字、底線或連字號",
                    "Username · 3–32 letters, digits, _ or -",
                  )
            }}<span class="control"
              ><Mail v-if="cloud" :size="19" aria-hidden="true" /><input
                v-model="name"
                autocapitalize="none"
                spellcheck="false"
                :placeholder="cloud ? 'name@example.com' : ''"
                required
                autocomplete="username"
                :type="cloud ? 'email' : 'text'"
                :pattern="cloud ? undefined : '[a-zA-Z0-9_\\-]{3,32}'" /></span
          ></label>
          <div class="pass">
            <label for="member-password">{{
              cloud
                ? t("密碼", "Password")
                : t("密碼 · 至少 12 字元", "Password · 12+ characters")
            }}</label>
            <span class="control"
              ><LockKeyhole v-if="cloud" :size="19" aria-hidden="true" /><input
                id="member-password"
                v-model="pw"
                :type="reveal ? 'text' : 'password'"
                :placeholder="
                  cloud ? t('至少 12 個字元', '12+ characters') : ''
                "
                minlength="12"
                maxlength="128"
                required
                :autocomplete="
                  signup ? 'new-password' : 'current-password'
                " /><button
                v-if="cloud"
                class="peek"
                type="button"
                :aria-label="
                  reveal
                    ? t('隱藏密碼', 'Hide password')
                    : t('顯示密碼', 'Show password')
                "
                @click="reveal = !reveal"
              >
                <EyeOff v-if="reveal" :size="19" /><Eye
                  v-else
                  :size="19"
                /></button
            ></span>
          </div>
          <button class="primary" :disabled="busy">
            {{ signup ? t("建立帳號", "Create account") : t("登入", "Sign in")
            }}<ArrowRight v-if="cloud" :size="18" aria-hidden="true" />
          </button>
          <div v-if="cloud" class="switch">
            {{
              signup
                ? t("已有帳號？", "Already a member?")
                : t("還沒有帳號？", "New to OmoHealth?")
            }}<button type="button" :disabled="busy" @click="switchMode">
              {{ signup ? t("返回登入", "Sign in") : t("註冊帳號", "Sign up") }}
            </button>
          </div>
          <a
            v-if="cloud && !signup"
            class="local-journal"
            href="/settings?local=1"
          >
            {{ t("開啟舊版本機日誌", "Open previous local journal") }}
          </a>
          <button
            v-if="!cloud"
            type="button"
            @click="send('register', { user: name, password: pw })"
          >
            {{
              cloud
                ? t("註冊帳號", "Create account")
                : t("註冊一般會員", "Create member account")
            }}
          </button>
        </form>

        <form
          v-if="cloud && needsKey"
          @submit.prevent="openCloud"
          class="keybox"
        >
          <h2>
            {{
              firstUse
                ? t("建立私人日誌", "Create a private journal")
                : t("解鎖日誌", "Unlock journal")
            }}
          </h2>
          <p>{{ account }}</p>
          <template v-if="firstUse">
            <p>
              {{
                t(
                  "將下方解鎖碼存入密碼管理器，再貼到確認欄。每台裝置都需要同一組碼。遺失後，重設登入密碼也無法解密。",
                  "Save this key in your password manager and paste it below. All devices need it. Resetting your login cannot recover a lost key.",
                )
              }}
            </p>
            <code style="user-select: all; overflow-wrap: anywhere">{{
              code
            }}</code>
            <label
              ><input
                v-model="saved"
                style="display: inline; width: auto; vertical-align: middle"
                type="checkbox"
                required
              />
              {{ t("已另存解鎖碼", "I saved my key") }}</label
            >
          </template>
          <label
            >{{ t("私人解鎖碼", "Private key")
            }}<input
              v-model="entered"
              type="password"
              autocomplete="off"
              required
          /></label>
          <label class="remember"
            ><input type="checkbox" v-model="remember" />{{
              t(
                "私人裝置限定，30 分鐘內重新整理此分頁時自動解鎖",
                "Private device only. Unlock automatically on reload in this tab for 30 minutes.",
              )
            }}</label
          >
          <button
            class="primary"
            :disabled="
              busy || (firstUse && (!saved || entered.trim() !== code))
            "
          >
            {{ t("解鎖", "Unlock") }}
          </button>
        </form>
        <p v-if="cloud && msg" role="status" class="feedback">{{ msg }}</p>
      </div>
    </div>
    <template v-if="!cloud">
      <small>{{
        cloud
          ? t("唯讀展示　/　雲端會員版", "Read-only showcase / Cloud")
          : t("唯讀展示　/　本機會員版", "Read-only showcase / Local edition")
      }}</small>
      <h1>{{ t("飼主公開日誌", "Shared journal") }}</h1>
      <p v-if="cloud && !needsKey" class="mb-3">
        {{
          t(
            "登入後開啟私人健康日誌。未登入只顯示飼主選擇公開的內容。",
            "Sign in to unlock your journal. Only shared entries are visible here.",
          )
        }}
      </p>
      <form class="find" @submit.prevent="search">
        <button type="button" class="primary" @click="voice">
          <svg
            width="20"
            height="22"
            viewBox="0 0 24 24"
            stroke="currentColor"
            stroke-width="2"
            fill="none"
          >
            <rect x="9" y="2" width="6" height="13" rx="3" />
            <path d="M5 10a7 7 0 0 0 14 0M12 17v5" /></svg
          >{{ t("語音", "Speak") }}</button
        ><input
          v-model="q"
          :aria-label="t('搜尋', 'Search')"
          :placeholder="
            t('找最近的嘔吐或檢查紀錄', 'Latest vomiting visit or test')
          "
          @input="
            found = null;
            msg = '';
          "
        /><button>{{ t("搜尋", "Find") }}</button>
      </form>
      <p role="status">{{ msg }}</p>
      <SharedJournal
        v-if="rows.length"
        :rows="rows"
        :en="en"
        :found="found"
        @reset="
          found = null;
          q = '';
          msg = '';
        "
      />
      <p v-if="!busy && !rows.length && !msg">
        {{ t("尚無展示紀錄", "No shared records yet") }}
      </p>
    </template>
  </main>
</template>
<style scoped>
.members {
  max-width: 680px;
  margin: auto;
  padding: 24px 18px calc(45px + env(safe-area-inset-bottom));
  color: #254c40;
  font:
    16px/1.45 system-ui,
    sans-serif;
  overflow-wrap: anywhere;
}
header,
nav,
.find {
  display: flex;
  align-items: center;
  gap: 6px;
}
header {
  padding: 0;
  flex-wrap: wrap;
  margin-bottom: 18px;
}
strong,
h2 {
  font: 32px Georgia;
}
.identity {
  display: inline-flex;
  align-items: center;
  gap: 11px;
  margin-right: auto;
  font: 600 25px var(--serif);
  letter-spacing: -0.045em;
  color: #244e41;
}
.identity img {
  width: 58px;
  height: 58px;
}
small {
  color: #49695c;
  font-size: 14px;
}
h1 {
  font-size: 30px;
  font-weight: bold;
  margin: 4px 0 16px;
}
h2 {
  margin-top: 8px;
}
button,
input,
select,
textarea {
  border: 1px solid #adc4b9;
  border-radius: 12px;
  padding: 9px;
  min-height: 44px;
  background: white;
  color: inherit;
  min-width: 0;
}
button {
  cursor: pointer;
  white-space: nowrap;
}
svg {
  display: inline;
  vertical-align: middle;
}
input,
textarea,
select {
  display: block;
  width: 100%;
}
label {
  display: block;
  margin: 12px 0;
}
.primary {
  background: #244e41;
  color: white;
}
form,
nav {
  margin-bottom: 16px;
}
.find button {
  flex-shrink: 0;
  gap: 5px;
}
.find {
  border-top: 1px solid #dde7e1;
  padding: 11px 0;
  justify-content: space-between;
}
button:focus-visible,
input:focus-visible {
  outline: 3px solid #568474;
}
.try {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  align-items: center;
  justify-content: space-between;
  background: #e5efe6;
  border-radius: 20px;
  padding: 20px;
  margin: 0 0 24px;
}
.try div {
  flex: 1 1 230px;
}
.try h2 {
  font: 600 1.3rem/1.4 system-ui;
  margin: 0 0 6px;
}
.try a {
  display: inline-flex;
  align-items: center;
  padding: 12px 16px;
  background: #244e41;
  color: white;
  border-radius: 12px;
  font-weight: 600;
}
.members.portal {
  max-width: 1160px;
  min-height: 100svh;
  padding: clamp(18px, 3.5vh, 42px) 5% calc(48px + env(safe-area-inset-bottom));
  font: inherit;
  display: flex;
  flex-direction: column;
}
.portal header {
  gap: 22px;
  margin: 0 0 28px;
}
.portal header button,
.return {
  font-size: 0.94rem;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
}
.portal header button {
  padding: 8px 13px;
  background: transparent;
  border-color: #c9d6cc;
}
.return {
  font-weight: 600;
}
.return:hover,
.switch button:hover {
  text-decoration: underline;
}
.sheet {
  margin: auto 0;
  display: grid;
  grid-template-columns: 46fr 54fr;
  min-height: 534px;
  border-radius: 30px;
  overflow: hidden;
  border: 1px solid #dbe3da;
  background: white;
  box-shadow: 0 20px 56px #2246330c;
}
.welcome {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 34px;
  background: linear-gradient(150deg, #deebe1, #f4f5eb);
  padding: clamp(32px, 4.5vw, 60px) 0 24px;
}
.welcome div {
  padding: 0 10%;
}
.welcome span {
  display: flex;
  align-items: center;
  gap: 12px;
  letter-spacing: 0.22em;
  font-size: 0.74rem;
  color: #416854;
  font-weight: 600;
}
.welcome span:before {
  content: "";
  width: 30px;
  height: 1px;
  background: #749987;
}
.welcome h2,
.portal .entry h1,
.keybox h2 {
  font: 600 clamp(26px, 2.5vw, 34px)/1.4 var(--serif);
  letter-spacing: 0.01em;
  color: #204438;
  margin: 14px 0 10px;
}
.welcome p,
.entry .lead,
.keybox p {
  color: #52695e;
  line-height: 1.75;
}
.welcome img {
  width: 100%;
  mix-blend-mode: multiply;
}
.entry {
  width: 100%;
  max-width: 510px;
  min-width: 0;
  align-self: center;
  justify-self: center;
  padding: 44px clamp(34px, 4.5vw, 62px);
}
.entry form,
.portal .entry h1,
.keybox h2 {
  margin: 0;
}
.entry .lead {
  margin: 8px 0 26px;
}
.entry label {
  display: block;
  margin: 0 0 18px;
  font-size: 0.96rem;
  font-weight: 600;
}
.pass label {
  margin-bottom: 0;
}
.control {
  position: relative;
  display: block;
}
.control > svg {
  position: absolute;
  left: 16px;
  top: 50%;
  transform: translateY(-50%);
  color: #668071;
  pointer-events: none;
}
.entry .control input,
.keybox input:not([type="checkbox"]) {
  margin-top: 7px;
  padding: 12px 14px 12px 46px;
  min-height: 52px;
  font-size: 16px;
  font-weight: 400;
  border: 1px solid #c7d5cc;
  border-radius: 12px;
  color: #1e3b31;
  line-height: 1.4;
}
.entry .pass input {
  padding-right: 48px;
}
.entry input:focus {
  outline: 3px solid #d8e8dc;
  border-color: #48745f;
}
.entry input::placeholder {
  color: #6c7d74;
}
.entry .peek {
  position: absolute;
  right: 4px;
  top: 50%;
  transform: translateY(-50%);
  border: 0;
  width: 44px;
  min-height: 44px;
  color: #4a6958;
  background: transparent;
}
.entry .primary {
  width: 100%;
  min-height: 52px;
  margin-top: 26px;
  font-size: 1.06rem;
  border: 0;
}
.entry .primary:hover {
  background: #193b31;
}
.local-journal {
  align-self: center;
  text-align: center;
  padding: 10px;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.switch {
  margin-top: 20px;
  text-align: center;
  color: #556b60;
}
.switch button {
  display: inline-flex;
  padding: 5px 6px;
  border: 0;
  color: #234f3e;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.keybox p {
  margin: 10px 0;
}
.keybox code,
.feedback {
  display: block;
  background: #eef4ef;
  color: #234837;
  border-radius: 12px;
  padding: 14px;
  margin: 16px 0;
}
.keybox label {
  margin: 14px 0 0;
}
.keybox input:not([type="checkbox"]) {
  padding-left: 14px;
}
.keybox input[type="checkbox"] {
  min-height: 20px;
  width: 20px !important;
}
@media (max-width: 780px) {
  .members.portal {
    max-width: 548px;
    padding: calc(16px + env(safe-area-inset-top)) 16px 36px;
  }
  .portal header {
    gap: 12px;
    margin-bottom: 24px;
  }
  .identity {
    font-size: 21px;
    gap: 7px;
  }
  .identity img {
    width: 46px;
    height: 46px;
  }
  .sheet {
    display: block;
    min-height: 0;
    border-radius: 22px;
    margin: 0;
  }
  .welcome {
    padding: 0;
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: 0;
    overflow: hidden;
  }
  .welcome div {
    padding: 16px 0 16px 6%;
    flex: 1;
  }
  .welcome span,
  .welcome p {
    display: none;
  }
  .welcome h2 {
    font-size: clamp(17px, 4.6vw, 22px);
    margin: 0;
  }
  .welcome img {
    width: 40%;
    margin: 6px 2% 0 0;
  }
  .entry {
    padding: 28px 7% 22px;
  }
  .entry .lead {
    margin-bottom: 20px;
  }
  .portal header button {
    padding: 6px 9px;
  }
  .portal header button svg,
  .return svg {
    display: none;
  }
  .portal .return,
  .portal header button {
    font-size: 0.9rem;
  }
}
@media (max-width: 360px) {
  .portal header {
    gap: 7px;
  }
  .identity {
    font-size: 18px;
  }
  .identity img {
    width: 31px;
    height: 31px;
  }
}
</style>

<style scoped>
.keybox .remember {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  font-size: 14px;
}
.keybox .remember input {
  width: 20px;
  min-height: 20px;
  height: 20px;
  flex: none;
}
</style>
