<script setup lang="ts">
import ShowcaseList from "./ShowcaseList.vue";
import { describe } from "../../domain/clinical";
import { uid } from "../../domain/model";
import { handoff } from "../../domain/handoff";
import {
  cloud,
  status,
  account,
  syncCloud,
  discardPending,
  readShowcase,
  type PublicProfile,
} from "../../infrastructure/cloud";
const stateText = computed(
  () =>
    ({
      ready: tr("已同步", "Synced"),
      refreshing: tr(
        "先顯示本機紀錄，正在檢查雲端更新",
        "Showing local records · Checking for cloud updates",
      ),
      pending: tr("已在裝置加密，等待同步", "Encrypted on device · Pending"),
      saving: tr(
        "背景同步中，可繼續新增紀錄",
        "Syncing in background · You can keep recording",
      ),
      failed: tr(
        "同步失敗，請重試。展示撤下須待同步完成。",
        "Sync failed. Retry to apply removals.",
      ),
      new: tr(
        "雲端有新版，請先保留草稿再重新載入。",
        "Cloud update available. Keep a copy of your draft before reloading.",
      ),
      conflict: tr(
        "裝置與雲端都有更新。請先匯出本機備份，避免遺失修改。",
        "Both versions changed. Export a local backup first.",
      ),
    })[status.value],
);
function reloadLatest() {
  if (
    confirm(
      tr(
        "重新登入以載入雲端資料？未儲存的表單會捨棄。",
        "Sign in again to refresh? Unsaved forms will be lost.",
      ),
    )
  )
    location.reload();
}
function dropConflict() {
  if (
    confirm(
      tr(
        "確定已備份？將捨棄這台裝置尚未同步的修改，重新登入讀取雲端。",
        "Backup saved? Discard unsynced edits and reload from cloud?",
      ),
    )
  )
    void discardPending();
}
import { repo, useMembers, useHealth, link } from "../store";
import { makeCard, visible, type Card } from "../../infrastructure/vault";
import { wall, type EventRow } from "../../domain/model";
import { mergePrivate } from "../../domain/merge";
import { restore } from "../../infrastructure/repo";
const s = useHealth(),
  db = useMembers(),
  { tr } = s;
const mode = ref(""),
  old = ref(""),
  pw = ref(""),
  again = ref(""),
  note = ref(""),
  wait = ref(false);
const cards = shallowRef<Card[]>([]),
  selected = ref(""),
  text = ref(""),
  ids = ref<string[]>([]);
const profiles = shallowRef<PublicProfile[]>([]);
const profileKeys = [
  "avatar",
  "breed",
  "birthDate",
  "sex",
  "neuteredStatus",
] as const;
type SharedKey = (typeof profileKeys)[number];
const fieldsToShow = ref<SharedKey[]>([]);
const profilePreview = computed<PublicProfile | undefined>(() => {
  const pet = s.pet;
  if (!pet || pet.isDemo) return;
  const result: PublicProfile = { name: pet.name };
  for (const k of fieldsToShow.value)
    if (pet[k] && (k !== "avatar" || pet[k] !== "tabby"))
      Object.assign(result, { [k]: pet[k] });
  return result;
});
function caption(k: SharedKey) {
  return k === "avatar" ? tr("頭像", "Photo") : s.t(k);
}
function fieldText(k: SharedKey, v: string) {
  return k === "sex" || k === "neuteredStatus" ? s.t(v) : v;
}
async function reloadShared() {
  if (!cloud) {
    cards.value = await visible(db.digest);
    return;
  }
  const snapshot = await readShowcase(db.digest);
  cards.value = snapshot.cards;
  profiles.value = snapshot.profiles;
}
async function shareProfile(name: string, profile?: PublicProfile) {
  if (
    wait.value ||
    !db.admin ||
    !cloud ||
    !name ||
    (profile && Object.keys(profile).length < 2)
  )
    return;
  if (
    !confirm(
      profile
        ? tr(
            "公開預覽中的貓咪名字與已選資料，取代同名的舊公開檔案？訪客可保存副本。",
            "Share this name and the selected fields, replacing any profile with this name? Visitors can save copies.",
          )
        : tr(
            "撤下這份公開檔案？已分享的事件和其中的名字會保留。",
            "Remove this shared profile? Shared events and the name in them will remain.",
          ),
    )
  )
    return;
  wait.value = true;
  note.value = "";
  try {
    await repo.shareProfile(db.digest, name, profile);
    await db.send("view");
    await reloadShared();
    fieldsToShow.value = [];
    note.value = tr("公開檔案已更新", "Shared profile updated");
  } catch {
    note.value = problem();
  } finally {
    wait.value = false;
  }
}
const chosen = computed(() => s.rows.find((e) => e.id === selected.value));
const preview = computed(() =>
  chosen.value && s.pet
    ? makeCard(
        chosen.value,
        s.pet.name,
        text.value,
        s.files(chosen.value.id).filter((f) => ids.value.includes(f.id)),
      )
    : null,
);
const problem = () =>
  tr(
    "無法完成操作，請確認密碼、登入狀態或重新載入。",
    "Check your password or session, or reload.",
  );
type Section = "episodes" | "entries" | "published" | "profile";
const section = ref<Section>("episodes");
const sections = computed(
  () =>
    [
      {
        id: "episodes",
        label: tr("健康事件", "Episodes"),
        count: s.episodes.length,
      },
      { id: "entries", label: tr("單筆紀錄", "Entries"), count: s.rows.length },
      {
        id: "published",
        label: tr("已公開", "Published"),
        count: cards.value.length,
      },
      ...(cloud
        ? [
            {
              id: "profile",
              label: tr("貓咪檔案", "Profiles"),
              count: profiles.value.length,
            },
          ]
        : []),
    ] as const,
);
function switchSection(next: Section) {
  if (section.value === next || wait.value || batch.value) return;
  if (
    multi.value &&
    (next === "profile" ||
      section.value === "published" ||
      next === "published")
  ) {
    if (
      total.value &&
      !confirm(
        tr(
          "切換後會清除目前勾選，繼續嗎？",
          "Switch and clear this selection?",
        ),
      )
    )
      return;
    resetMulti();
  }
  if (!multi.value && (episodeId.value || selected.value)) {
    if (
      !confirm(
        tr(
          "切換分頁會放棄這次預覽，繼續嗎？",
          "Switch tabs and discard the current preview?",
        ),
      )
    )
      return;
    clearGroup();
    selected.value = "";
  }
  section.value = next;
  note.value = "";
}
function pickEntry(id: string) {
  const row = s.rows.find((e) => e.id === id);
  if (row) edit(row);
}
const episodeId = ref("");
const shareRows = shallowRef<Card[]>([]);
const shareText = ref<string[]>([]);
const includeFiles = ref<string[]>([]);
const previewEpisode = computed(() =>
  shareRows.value.map((c, i) => ({
    ...c,
    text: shareText.value[i] ?? "",
    files: c.files.filter((f) => includeFiles.value.includes(f.id)),
  })),
);
function clearGroup() {
  episodeId.value = "";
  shareRows.value = [];
  shareText.value = [];
  includeFiles.value = [];
}
function groupParts(id: string) {
  const ep = s.episodes.find((v) => v.id === id && v.petId === s.pet?.id);
  if (!ep || !s.pet || s.pet.isDemo || !db.admin) return;
  const keys = new Set(ep.relatedEventIds);
  const events = s.rows
    .filter((e) => keys.has(e.id) && e.petId === ep.petId && !e.isDemo)
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  if (!events.length || events.length !== keys.size) {
    note.value = problem();
    return;
  }
  const bundle = uid();
  const parts = events.map((e) => ({
    ...makeCard(e, s.pet!.name, "", s.files(e.id)),
    bundle,
  }));
  const texts = events.map((e, i) =>
    [
      ep.title,
      i === 0
        ? [
            ep.startDate,
            ep.endDate,
            s.t(ep.status),
            ep.description,
            ep.ownerNotes,
          ]
            .filter(Boolean)
            .join(" · ")
        : "",
      describe(e, s.lang, [], "\n"),
    ]
      .filter(Boolean)
      .join("\n"),
  );
  return { texts, parts };
}
function chooseGroup(id: string) {
  clearGroup();
  selected.value = "";
  note.value = "";
  const group = groupParts(id);
  if (!group) return;
  const { texts, parts } = group;
  shareText.value = texts;
  shareRows.value = parts;
  includeFiles.value = parts.flatMap((c) => c.files.map((f) => f.id));
  episodeId.value = id;
}
async function publishGroup(remove?: string) {
  if (wait.value || !db.admin || (cloud && status.value === "saving")) {
    note.value = problem();
    return;
  }
  const add = remove ? [] : previewEpisode.value;
  if (
    !remove &&
    (!add.length ||
      add.some(
        (c) => c.text.length > 5000 || (!c.text.trim() && !c.files.length),
      ))
  )
    return;
  if (
    !confirm(
      remove
        ? tr("撤下這整組展示？", "Unshare this whole group?")
        : tr(
            "確認取代相同紀錄的舊展示，公開以上全部預覽文字及勾選的原件？可能包含個資、院所、費用、定位資訊。訪客可下載。",
            "Replace matching entries and publish every preview and selected original? Downloads may reveal names, clinics, costs or location.",
          ),
    )
  )
    return;
  wait.value = true;
  try {
    const replace = new Set(add.map((c) => c.id));
    await repo.display((existing) => [
      ...add,
      ...existing.filter((c) =>
        remove ? c.bundle !== remove : !replace.has(c.id),
      ),
    ]);
    await db.send("view");
    await reloadShared();
    clearGroup();
    if (!remove) section.value = "published";
    note.value = tr("展示內容已更新", "Showcase updated");
  } catch {
    note.value = problem();
  } finally {
    wait.value = false;
  }
}
const multi = ref(false),
  episodePicks = ref<string[]>([]),
  entryPicks = ref<string[]>([]),
  publicPicks = ref<string[]>([]);
const total = computed(
  () =>
    episodePicks.value.length +
    entryPicks.value.length +
    publicPicks.value.length,
);
const batch = ref<"publish" | "remove" | null>(null);
const reviewedVersion = ref("");
const draftEdits = new Map<string, { text: string; files: Set<string> }>();
function backToSelection() {
  if (batch.value === "publish") {
    for (const c of previewEpisode.value)
      draftEdits.set(c.id, {
        text: c.text,
        files: new Set(c.files.map((f) => f.id)),
      });
  }
  batch.value = null;
  clearGroup();
}
function resetMulti() {
  draftEdits.clear();
  multi.value = false;
  batch.value = null;
  episodePicks.value = [];
  entryPicks.value = [];
  publicPicks.value = [];
  clearGroup();
  selected.value = "";
}
function beginMulti() {
  resetMulti();
  multi.value = true;
  note.value = "";
}
function prepareBatch(remove: boolean) {
  if (!total.value || wait.value || !db.admin) return;
  note.value = "";
  const drafts = new Map<string, { card: Card; body: string }>();
  const prior = new Map(cards.value.map((c) => [c.id, c]));
  const affected = new Set<string>();
  for (const id of episodePicks.value) {
    const group = groupParts(id);
    if (!group) return;
    for (const [i, c] of group.parts.entries()) {
      if (drafts.has(c.id) && !remove) {
        note.value = tr(
          "選到的事件包含同一筆紀錄，請分次處理重疊的事件。",
          "Overlapping episodes share a record. Publish those episodes separately.",
        );
        return;
      }
      affected.add(c.id);
      drafts.set(c.id, {
        card: c,
        body: prior.get(c.id)?.text ?? group.texts[i]!,
      });
    }
  }
  for (const id of entryPicks.value) {
    const e = s.rows.find((row) => row.id === id);
    if (!e || !s.pet || s.pet.isDemo || e.petId !== s.pet.id) {
      note.value = problem();
      return;
    }
    if (drafts.has(id)) continue;
    affected.add(id);
    const existing = prior.get(id);
    drafts.set(id, {
      card: {
        ...makeCard(e, s.pet.name, "", s.files(id)),
        bundle: existing?.bundle,
      },
      body:
        existing?.text ??
        (handoff(e) ||
          e.notes ||
          (e.category === "medical_visit" ? e.details.reason : s.title(e))),
    });
  }
  if (remove) {
    const picks = new Set(publicPicks.value);
    const matches = cards.value.filter(
      (c) => picks.has(c.bundle ?? c.id) || affected.has(c.id),
    );
    if (!matches.length) {
      note.value = tr(
        "勾選的資料都尚未公開。",
        "None of the selected entries is public.",
      );
      return;
    }
    shareRows.value = matches;
  } else {
    if (!drafts.size) return;
    const list = [...drafts.values()];
    shareRows.value = list.map((d) => d.card);
    shareText.value = list.map(
      (d) => draftEdits.get(d.card.id)?.text ?? d.body,
    );
    includeFiles.value = list.flatMap((d) =>
      d.card.files
        .filter(
          (f) =>
            draftEdits.get(d.card.id)?.files.has(f.id) ??
            prior.get(d.card.id)?.files.some((old) => old.id === f.id),
        )
        .map((f) => f.id),
    );
  }
  reviewedVersion.value = db.digest;
  batch.value = remove ? "remove" : "publish";
}
const invalidBatch = computed(() =>
  previewEpisode.value.some(
    (c) => c.text.length > 5000 || (!c.text.trim() && !c.files.length),
  ),
);
async function applyBatch() {
  if (!batch.value || !db.admin || wait.value || !shareRows.value.length)
    return;
  const remove = batch.value === "remove";
  if (!remove && invalidBatch.value) return;
  const n = shareRows.value.length;
  if (
    !confirm(
      remove
        ? tr(
            "確定撤下這 " + n + " 筆公開副本？私人紀錄會保留。",
            "Unshare " + n + " entries? Private originals will remain.",
          )
        : tr(
            "確認公開這 " +
              n +
              " 筆預覽及 " +
              includeFiles.value.length +
              " 份原件？會取代相同紀錄的舊展示，訪客可下載。",
            "Publish " +
              n +
              " previews and " +
              includeFiles.value.length +
              " downloadable files, replacing matching public copies?",
          ),
    )
  )
    return;
  const replace = new Set(shareRows.value.map((c) => c.id));
  const add = remove ? [] : previewEpisode.value;
  wait.value = true;
  let committed = false;
  try {
    await repo.display(
      (existing) => [...add, ...existing.filter((c) => !replace.has(c.id))],
      reviewedVersion.value,
    );
    committed = true;
    resetMulti();
    await db.send("view");
    await reloadShared();
    section.value = "published";
    note.value = remove
      ? tr("已撤下 " + n + " 筆展示。", "Unshared " + n + " entries.")
      : tr("已公開 " + n + " 筆紀錄。", "Published " + n + " entries.");
  } catch (err) {
    if (committed) {
      close();
      note.value = tr(
        "已更新，請重新開啟管理展示載入清單。",
        "Saved. Reopen showcase management to refresh.",
      );
    } else
      note.value =
        err instanceof Error && err.message === "stale"
          ? tr(
              "展示或日誌版本已變更，請同步後重新開啟管理展示。",
              "Data changed. Sync and reopen showcase management.",
            )
          : problem();
  } finally {
    wait.value = false;
  }
}
function edit(e: EventRow) {
  clearGroup();
  selected.value = e.id;
  ids.value = [];
  text.value =
    handoff(e) ||
    e.notes ||
    (e.category === "medical_visit" ? e.details.reason : s.title(e));
}
function close() {
  resetMulti();
  mode.value = "";
  selected.value = "";
  text.value = "";
  ids.value = [];
  old.value = pw.value = again.value = note.value = "";
  cards.value = [];
  profiles.value = [];
  fieldsToShow.value = [];
}
watch(() => s.data, close);
async function toggle(next: string) {
  if (wait.value) return;
  const same = mode.value === next;
  close();
  if (same) return;
  if (next === "share") {
    try {
      await db.send("view");
      await reloadShared();
      section.value = s.episodes.length
        ? "episodes"
        : s.rows.length
          ? "entries"
          : "published";
    } catch {
      note.value = problem();
      return;
    }
  }
  mode.value = next;
}
async function change(action: string) {
  if (wait.value) return;
  if (
    action === "password" &&
    (pw.value !== again.value || old.value === pw.value)
  ) {
    note.value = tr(
      "兩次新密碼必須一致，且與舊密碼不同。",
      "New passwords must match and differ from the current password.",
    );
    return;
  }
  wait.value = true;
  try {
    if (cloud && status.value === "saving") {
      note.value = tr(
        "同步中，請稍後再試。",
        "Sync in progress. Try again shortly.",
      );
      return;
    }
    await db.send(
      action,
      action === "password"
        ? { user: db.user, current: old.value, password: pw.value }
        : undefined,
    );
    close();
    location.replace("/");
  } catch {
    note.value = problem();
  } finally {
    wait.value = false;
  }
}
async function publish(id: string, c?: Card) {
  if (
    wait.value ||
    !db.admin ||
    !confirm(
      c
        ? tr(
            "確認公開展示預覽內的文字與所選原件？原件可能含姓名、院所及定位資訊，訪客可下載。",
            "Share the preview and selected originals? Guests can download files that may contain names, clinic and location data.",
          )
        : tr("確定撤下這筆展示？", "Remove this shared record?"),
    )
  )
    return;
  wait.value = true;
  try {
    await repo.display((existing) => [
      ...(c ? [c] : []),
      ...existing.filter((v) => v.id !== id),
    ]);
    await db.send("view");
    await reloadShared();
    selected.value = "";
    if (c) section.value = "published";
    note.value = tr("展示內容已更新", "Showcase updated");
  } catch {
    note.value = problem();
  } finally {
    wait.value = false;
  }
}
async function importData(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  await s.run(
    async () => {
      const incoming = await restore(file);
      const pets = incoming.pets.filter((p) => !p.isDemo);
      const events = incoming.events.filter((e) => !e.isDemo);
      if (!pets.length) throw Error("invalid");
      const pairs = new Map<string, string>();
      for (const pet of pets) {
        const existing = s.personalPets.filter(
          (p) => p.name.toLowerCase() === pet.name.toLowerCase(),
        );
        if (
          existing.length === 1 &&
          existing[0]!.id !== pet.id &&
          confirm(
            tr(
              "將「" +
                pet.name +
                "」的日誌併入目前同名貓咪並保留目前檔案？取消會另建貓咪。",
              "Merge records for " +
                pet.name +
                " into the existing profile? Cancel to create a separate cat.",
            ),
          )
        )
          pairs.set(pet.id, existing[0]!.id);
      }
      if (
        !confirm(
          tr(
            "匯入 " +
              events.length +
              " 筆私人紀錄及其附件？保留現有資料，遇到重複編號會整批取消。",
            "Import " +
              events.length +
              " private entries and attachments? Existing records stay. Duplicate IDs cancel the import.",
          ),
        )
      )
        return;
      await repo.change((d) =>
        Object.assign(d, mergePrivate(d, incoming, pairs)),
      );
      s.flash(cloud ? "savedOnDevice" : "saved");
    },
    undefined,
    "",
    "mergingRecords",
  );
}
</script>
<template>
  <section class="account panel mb-5" :aria-busy="wait" :inert="!!s.operation">
    <div v-if="wait" class="account-progress" role="status">
      <span class="save-spinner" aria-hidden="true"></span>{{ s.t("loading") }}
    </div>
    <div class="bar">
      <strong>{{ cloud ? account : db.user }}</strong>
      <NuxtLink
        v-if="cloud && s.pet && !$route.path.startsWith('/settings')"
        to="/settings"
        >{{ tr("備份與匯入", "Backup & import") }}</NuxtLink
      >
      <template v-if="cloud">
        <span role="status"
          ><span
            v-if="status === 'saving' || status === 'refreshing'"
            class="save-spinner"
            aria-hidden="true"
          ></span
          >{{ stateText }}</span
        ><button v-if="status === 'new'" @click="reloadLatest">
          {{ tr("重新載入", "Reload") }}
        </button>
        <button
          v-if="status === 'failed' || status === 'pending'"
          @click="syncCloud"
        >
          {{ tr("重試", "Retry") }}
        </button>
        <button v-if="status === 'conflict'" @click="dropConflict">
          {{ tr("已備份，改用雲端版本", "Use cloud after backup") }}
        </button>
      </template>
      <NuxtLink
        v-if="s.pet"
        class="outline"
        to="/records/new?cat=other&doc=1"
        >{{ tr("加入照片或報告", "Add photo or report") }}</NuxtLink
      >
      <label v-if="!s.pet || $route.path === '/settings'" class="outline"
        >{{ tr("合併舊日誌備份", "Merge journal backup")
        }}<input
          class="sr-only"
          type="file"
          accept=".json"
          @change="importData"
      /></label>
      <button
        v-if="db.admin"
        class="outline"
        :disabled="wait || s.busy"
        @click="toggle('share')"
      >
        {{ tr("管理展示", "Manage showcase") }}
      </button>
      <button :disabled="wait || s.busy" @click="toggle('password')">
        {{ tr("修改密碼", "Change password") }}
      </button>
      <button :disabled="wait || s.busy" @click="change('logout')">
        {{ tr("登出", "Sign out") }}
      </button>
    </div>
    <p v-if="note" role="status">{{ note }}</p>
    <form
      v-if="mode === 'password'"
      class="grid gap-3 mt-4"
      @submit.prevent="change('password')"
    >
      <label
        >{{ tr("目前密碼", "Current password")
        }}<input
          v-model="old"
          type="password"
          autocomplete="current-password"
          required
      /></label>
      <label
        >{{ tr("新密碼（12 至 128 字元）", "New password (12–128 characters)")
        }}<input
          v-model="pw"
          required
          type="password"
          minlength="12"
          maxlength="128"
          autocomplete="new-password"
      /></label>
      <label
        >{{ tr("再次輸入新密碼", "Repeat new password")
        }}<input
          v-model="again"
          type="password"
          required
          autocomplete="new-password"
          minlength="12"
          maxlength="128"
      /></label>
      <button class="primary" :disabled="wait">
        {{ tr("更新並重新登入", "Update and sign in again") }}
      </button>
    </form>
    <div v-if="mode === 'share'" class="mt-4">
      <div v-if="cloud && db.admin" class="preview-link">
        <a
          class="outline"
          :href="
            s.lang === 'en'
              ? '/?demo=1&preview=1&lang=en'
              : '/?demo=1&preview=1'
          "
          target="_blank"
          rel="noopener noreferrer"
          >{{ tr("預覽展示 ↗", "Preview guest view ↗") }}</a
        >
        <small>{{
          tr(
            "另開分頁查看已公開內容，未送出的修改會留在這裡。",
            "Opens the published view in a new tab. Your draft stays here.",
          )
        }}</small>
      </div>
      <div class="show-tabs">
        <button
          v-for="item in sections"
          :key="item.id"
          :aria-pressed="section === item.id"
          :disabled="wait || !!batch"
          :aria-label="item.label"
          @click="switchSection(item.id as Section)"
        >
          {{ item.label }} <small>{{ item.count }}</small>
        </button>
      </div>
      <template v-if="section !== 'profile'">
        <button
          v-if="!multi && !episodeId && !chosen"
          class="outline mb-3"
          @click="beginMulti"
        >
          {{ tr("多選", "Select multiple") }}
        </button>
        <div v-if="multi && !batch" class="batchbar">
          <strong role="status">{{
            section === "published"
              ? tr("已選 " + total + " 組", "Selected groups: " + total)
              : tr(
                  "已選 " +
                    episodePicks.length +
                    " 個事件、" +
                    entryPicks.length +
                    " 筆紀錄",
                  episodePicks.length +
                    " episodes, " +
                    entryPicks.length +
                    " entries selected",
                )
          }}</strong>
          <button
            v-if="section !== 'published'"
            class="primary"
            :disabled="!total || wait"
            @click="prepareBatch(false)"
          >
            {{ tr("預覽公開", "Preview sharing") }}
          </button>
          <button
            class="outline"
            :disabled="!total || wait"
            @click="prepareBatch(true)"
          >
            {{ tr("預覽撤下", "Preview removal") }}
          </button>
          <button class="textlink" @click="resetMulti">
            {{ tr("取消多選", "Cancel selection") }}
          </button>
        </div>
        <fieldset v-if="batch" class="batch-review" :disabled="wait">
          <h2>
            {{
              batch === "remove"
                ? tr("核對撤下內容", "Review removals")
                : tr("核對公開內容", "Review sharing")
            }}
            · {{ shareRows.length }} {{ tr("筆", "entries") }}
          </h2>
          <p>
            {{
              batch === "remove"
                ? tr(
                    "只撤下以下公開副本，私人紀錄及原件不變。",
                    "Only the listed copies will be removed. Private entries and files stay intact.",
                  )
                : tr(
                    "重複勾選的單筆紀錄只列一次。沿用已公開文字與已選原件。請核對個資與每份附件。",
                    "Each entry appears once. Previously shared text and files are preselected. Review private details and attachments.",
                  )
            }}
          </p>
          <button class="textlink" @click="backToSelection">
            {{ tr("← 返回勾選", "← Back to selection") }}
          </button>
          <article v-for="(c, i) in shareRows" :key="c.id">
            <b
              >{{ i + 1 }} · {{ c.pet }} ·
              {{ wall(c.time, c.zone).replace("T", " ") }} ·
              {{ s.t(c.category) }}</b
            >
            <template v-if="batch === 'remove'"
              ><p>{{ c.text }}</p>
              <FileItem v-for="f in c.files" :key="f.id" :file="f"
            /></template>
            <template v-else>
              <label
                >{{ tr("公開文字", "Public text") }} {{ i + 1
                }}<textarea v-model="shareText[i]" rows="3" />
              </label>
              <p v-if="shareText[i]!.length > 5000" role="alert">
                {{ tr("請縮短至 5000 字內。", "Shorten to 5000 characters.") }}
              </p>
              <p
                v-else-if="
                  !shareText[i]!.trim() && !previewEpisode[i]?.files.length
                "
              >
                {{ tr("請填寫文字或勾選原件。", "Add text or select a file.") }}
              </p>
              <label class="bar" v-for="f in c.files" :key="f.id"
                ><input
                  type="checkbox"
                  v-model="includeFiles"
                  :value="f.id"
                />{{ f.filename }} · {{ s.t(f.documentType) }}</label
              >
              <FileItem
                v-for="f in previewEpisode[i]?.files"
                :key="f.id"
                :file="f"
              />
            </template>
          </article>
          <div class="bar mt-3">
            <button
              :class="batch === 'remove' ? 'danger' : 'primary'"
              :disabled="wait || (batch === 'publish' && invalidBatch)"
              @click="applyBatch"
            >
              {{
                batch === "remove"
                  ? tr("確認批次撤下", "Confirm removal")
                  : tr("確認批次公開", "Confirm sharing")
              }}
            </button>
            <button class="outline" @click="backToSelection">
              {{ tr("返回勾選", "Back to selection") }}
            </button>
          </div>
        </fieldset>
      </template>
      <div v-show="!batch">
        <section
          v-if="cloud && db.admin && section === 'profile'"
          class="profile-share"
        >
          <h2>{{ tr("公開貓咪檔案", "Share cat profile") }}</h2>
          <p>
            {{
              tr(
                "名字會一併顯示。僅公開勾選的內容，病史和過敏資料不會加入。修改私人檔案後，需重新發布才會更新。",
                "The name is included. Only checked fields are shared. History and allergies are excluded. Publish again to update the public copy.",
              )
            }}
          </p>
          <template v-if="s.pet && profilePreview">
            <h3>{{ s.pet.name }}</h3>
            <div class="choices-private">
              <label v-for="k in profileKeys" :key="k">
                <input
                  type="checkbox"
                  v-model="fieldsToShow"
                  :value="k"
                  :disabled="
                    wait ||
                    !s.pet[k] ||
                    (k === 'avatar' && s.pet.avatar === 'tabby')
                  "
                />
                {{ caption(k) }}
                <small
                  v-if="
                    !s.pet[k] || (k === 'avatar' && s.pet.avatar === 'tabby')
                  "
                  >{{ tr("未設定", "Not set") }}</small
                >
                <small v-else-if="k !== 'avatar'">{{
                  fieldText(k, s.pet[k])
                }}</small>
              </label>
            </div>
            <div v-if="fieldsToShow.length" class="preview-profile">
              <strong
                >{{ tr("公開預覽", "Preview") }} ·
                {{ profilePreview.name }}</strong
              >
              <img
                v-if="profilePreview.avatar"
                :src="profilePreview.avatar"
                :alt="profilePreview.name"
              />
              <template v-for="k in profileKeys" :key="k"
                ><p v-if="k !== 'avatar' && profilePreview[k]">
                  {{ caption(k) }} · {{ fieldText(k, profilePreview[k]!) }}
                </p></template
              >
              <button
                class="primary"
                :disabled="wait"
                @click="shareProfile(profilePreview.name, profilePreview)"
              >
                {{ tr("確認公開檔案", "Publish profile") }}
              </button>
            </div>
          </template>
          <div
            v-for="profile in profiles"
            :key="profile.name"
            class="current-profile"
          >
            <strong
              >{{ tr("目前公開", "Currently shared") }} ·
              {{ profile.name }}</strong
            >
            <img
              v-if="profile.avatar"
              :src="profile.avatar"
              :alt="profile.name"
            />
            <template v-for="k in profileKeys" :key="k"
              ><p v-if="k !== 'avatar' && profile[k]">
                {{ caption(k) }} · {{ fieldText(k, profile[k]!) }}
              </p></template
            >
            <button
              class="danger"
              :disabled="wait"
              @click="shareProfile(profile.name)"
            >
              {{ tr("撤下公開檔案", "Unshare profile") }} · {{ profile.name }}
            </button>
          </div>
        </section>
        <template
          v-if="section === 'episodes' && db.admin && s.pet && !s.pet.isDemo"
        >
          <h2>
            {{ tr("以健康事件展示", "Share a health episode") }} ·
            {{ s.pet.name }}
          </h2>
          <ShowcaseList
            v-show="!episodeId"
            kind="episodes"
            :multi="multi"
            v-model="episodePicks"
            :cards="cards"
            @choose="chooseGroup"
          />
          <button v-if="episodeId" class="textlink" @click="clearGroup">
            {{ tr("← 返回事件清單", "← Back to episodes") }}
          </button>
          <template v-if="episodeId">
            <p>
              {{
                tr(
                  "整個事件預覽，預設包含所有原件。請先刪去個資或取消勾選。只公開這次確認的副本。",
                  "Preview includes all originals by default. Redact or uncheck before publishing this snapshot.",
                )
              }}
            </p>
            <article v-for="(c, i) in previewEpisode" :key="c.id">
              <b
                >{{ c.pet }} · {{ wall(c.time, c.zone).replace("T", " ") }} ·
                {{ c.zone }} · {{ s.t(c.category) }}</b
              >
              <label
                >{{ tr("公開文字", "Public text") }} {{ i + 1
                }}<textarea rows="5" v-model="shareText[i]" />
              </label>
              <p v-if="c.text.length > 5000" role="alert">
                {{ tr("請縮短至 5000 字內。", "Shorten to 5000 characters.") }}
              </p>
              <label class="bar" v-for="f in shareRows[i]?.files" :key="f.id"
                ><input
                  v-model="includeFiles"
                  type="checkbox"
                  :value="f.id"
                />{{ f.filename }} · {{ s.t(f.documentType) }}</label
              >
              <FileItem v-for="f in c.files" :key="f.id" :file="f" />
            </article>
            <div class="bar episode-footer">
              <p>
                {{ previewEpisode.length }} {{ tr("筆紀錄", "entries") }} ·
                {{ includeFiles.length }} {{ tr("份原件", "originals") }}
              </p>
              <div class="episode-actions">
                <button class="outline" @click="clearGroup">
                  {{ tr("取消", "Cancel") }}
                </button>
                <button
                  class="primary"
                  :disabled="
                    wait ||
                    previewEpisode.some(
                      (c) =>
                        c.text.length > 5000 ||
                        (!c.text.trim() && !c.files.length),
                    )
                  "
                  @click="publishGroup()"
                >
                  {{ tr("確認展示整個事件", "Publish episode") }}
                </button>
              </div>
            </div>
          </template></template
        >
        <template v-if="section === 'published'">
          <ShowcaseList
            kind="published"
            :multi="multi"
            v-model="publicPicks"
            :cards="cards"
            @remove="publish($event)"
            @remove-group="publishGroup($event)"
          />
        </template>
        <template v-if="section === 'entries' && s.pet && !s.pet.isDemo">
          <h2 class="mt-5">
            {{ s.pet?.name }} ·
            {{ tr("選擇日誌紀錄", "Choose a journal entry") }}
          </h2>
          <ShowcaseList
            v-show="!chosen"
            kind="entries"
            :multi="multi"
            v-model="entryPicks"
            :cards="cards"
            @choose="pickEntry"
          />
          <button v-if="chosen" class="textlink" @click="selected = ''">
            {{ tr("← 返回紀錄清單", "← Back to entries") }}
          </button>
          <template v-if="chosen && preview">
            <NuxtLink :to="link(chosen)">{{
              tr("查看原紀錄", "Open original")
            }}</NuxtLink>
            <label class="block mt-3"
              >{{
                tr(
                  "展示文字（可刪去私人資訊，不會修改原紀錄）",
                  "Public text (redact private details without editing your journal)",
                )
              }}<textarea v-model="text" rows="4" maxlength="5000" />
            </label>
            <label v-for="f in s.files(chosen.id)" :key="f.id" class="bar"
              ><input v-model="ids" type="checkbox" :value="f.id" />{{
                f.filename
              }}
              · {{ s.t(f.documentType) }}</label
            >
            <article>
              <small>{{ tr("展示預覽", "Preview") }}</small>
              <h3>
                {{ preview.pet }} · {{ s.t(preview.category) }} ·
                {{ s.date(chosen) }} · {{ preview.zone }}
              </h3>
              <p>{{ preview.text }}</p>
              <FileItem
                v-for="file in preview.files"
                :key="file.id"
                :file="file"
              />
              <button
                class="primary"
                :disabled="wait || (!text.trim() && !ids.length)"
                @click="publish(chosen.id, preview)"
              >
                {{ tr("確認展示", "Share preview") }}
              </button>
            </article></template
          >
        </template>
      </div>
    </div>
  </section>
</template>
<style scoped>
.batchbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  background: var(--pale);
  border-radius: 14px;
  padding: 12px;
  margin-bottom: 14px;
}
.batchbar strong {
  flex: 1 0 100%;
}
.batchbar button {
  padding: 8px 12px;
}
.batch-review {
  min-width: 0;
}

.preview-link {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 14px;
  margin: 16px 0;
}
.show-tabs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 130px), 1fr));
  gap: 4px;
  padding: 5px;
  background: var(--ivory);
  border-radius: 16px;
  margin: 16px 0;
}
.show-tabs button {
  padding: 8px;
  gap: 6px;
}
.show-tabs button[aria-pressed="true"] {
  background: var(--forest);
  color: white;
}
.show-tabs small {
  color: inherit;
  font-variant-numeric: tabular-nums;
}

.account {
  padding: 14px 18px;
  overflow-wrap: anywhere;
}
.bar {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  align-items: center;
}
.episode-footer {
  justify-content: space-between;
  padding-top: 16px;
}
.episode-footer p {
  margin: 0;
}
.episode-actions {
  display: flex;
  align-items: stretch;
  gap: 12px;
  margin-left: auto;
}
@media (max-width: 600px) {
  .episode-actions {
    width: 100%;
  }
  .episode-actions button {
    padding-inline: 10px;
  }
  .episode-actions .primary {
    flex: 1;
  }
}
.bar strong {
  margin-right: auto;
  color: var(--forest);
}
.bar input {
  width: 20px;
  height: 20px;
}
article {
  padding: 16px 0;
  border-bottom: 1px solid #abc2b6;
}
p {
  white-space: pre-wrap;
  margin: 8px 0;
}
button {
  min-height: 44px;
}
@media print {
  .account {
    display: none;
  }
}
.profile-share {
  border-bottom: 1px solid #adc4b9;
  padding-bottom: 1rem;
  margin-bottom: 1.5rem;
}
.choices-private {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 12px 0;
}
.choices-private label {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 8px 12px;
  background: white;
  border: 1px solid #adc4b9;
  border-radius: 12px;
}
.choices-private input {
  width: 20px;
  min-height: 20px;
  height: 20px;
}
.preview-profile,
.current-profile {
  background: #f4f7f0;
  border-radius: 14px;
  padding: 16px;
  margin: 12px 0;
}
.profile-share img {
  display: block;
  width: 84px;
  height: 84px;
  border-radius: 50%;
  margin: 8px 0;
}
</style>
