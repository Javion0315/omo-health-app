<script setup lang="ts">
import { useHealth, repo } from "../store";
import { blankPet, options, now, MB } from "../../domain/model";
import { initial, backup, restore } from "../../infrastructure/repo";
const props = defineProps<{ fresh?: boolean }>();
const s = useHealth(),
  { tr, t } = s;
const p = ref(props.fresh ? blankPet() : structuredClone(s.pet!));
const storage = ref(""),
  persisted = ref(false);
async function estimate() {
  try {
    const est = await navigator.storage?.estimate();
    if (est?.quota)
      storage.value = Math.round((est.quota - (est.usage || 0)) / MB) + " MB";
    persisted.value = !!(await navigator.storage?.persisted?.());
  } catch {
    storage.value = "";
  }
}
onMounted(estimate);
async function persist() {
  try {
    await navigator.storage.persist();
    await estimate();
    if (!persisted.value) s.error = "error";
  } catch {
    s.error = "error";
  }
}
function save() {
  s.run(() => repo.profile({ ...p.value, updatedAt: now() }), "/", "saved");
}
function personal() {
  const real = s.data.pets.find((x) => !x.isDemo);
  if (real) s.run(() => repo.profile(real), "/");
  else s.creating = true;
}
function download() {
  s.run(async () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await backup(s.data));
    a.download = "omo-health.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  });
}
function upload(e: Event) {
  const el = e.target as HTMLInputElement,
    file = el.files?.[0];
  el.value = "";
  if (
    file &&
    confirm(
      tr(
        "以備份取代所有本機資料及展示資料？",
        "Replace all local and demo data with this backup?",
      ),
    )
  )
    s.run(
      async () => {
        await repo.replace(await restore(file));
      },
      "/",
      "saved",
    );
}
function clearAll() {
  if (
    confirm(tr("清除全部本機資料？", "Erase all local records?")) &&
    confirm(
      tr(
        "包含個人檔案和附件，無法復原。確定？",
        "Profiles and attachments will be lost permanently. Confirm?",
      ),
    )
  )
    s.run(() => repo.replace(initial()), "/", "deleted");
}
function reset() {
  if (
    confirm(
      tr(
        "重設範例事件及附件？自行新增的事件會保留。",
        "Restore sample records and attachments? Added records will stay.",
      ),
    )
  )
    s.start(true);
}
</script>
<template>
  <section class="narrow">
    <h1 class="mb-5">{{ t(fresh ? "profile" : "settings") }}</h1>
    <form class="panel" @submit.prevent="save">
      <div class="gridform">
        <label
          >{{ t("name") }} *<input v-model="p.name" required maxlength="160"
        /></label>
        <label
          >{{ t("breed") }}<input v-model="p.breed" maxlength="160"
        /></label>
        <label
          >{{ t("birthDate")
          }}<input v-model="p.birthDate" type="date" :max="now().slice(0, 10)"
        /></label>
        <label v-for="k in ['sex', 'neuteredStatus'] as const" :key="k"
          >{{ t(k)
          }}<select v-model="p[k]">
            <option value="">—</option>
            <option v-for="o in options[k]" :key="o" :value="o">
              {{ t(o) }}
            </option>
          </select></label
        >
        <label
          v-for="k in ['allergies', 'medicalHistory'] as const"
          :key="k"
          class="wide"
          >{{ t(k) }}<textarea v-model="p[k]" maxlength="3000" />
        </label>
      </div>
      <div class="actions">
        <button class="primary" :disabled="s.busy">
          {{ t("save") }}</button><button
          v-if="fresh"
          type="button"
          @click="s.creating = false"
        >
          {{ t("cancel") }}</button
        ><NuxtLink v-else to="/">{{ t("cancel") }}</NuxtLink>
      </div>
    </form>
    <section v-if="!fresh" class="panel mt-5">
      <h2>{{ tr("本機資料", "Local storage") }}</h2>
      <p class="my-3">
        {{ tr("附件", "Attachments") }}
        {{ (s.data.files.reduce((n, f) => n + f.size, 0) / MB).toFixed(2) }} /
        100 MB · {{ tr("瀏覽器估計剩餘", "Estimated free") }}
        {{ storage || "—" }}
      </p>
      <p>
        {{
          tr(
            "裝置遺失或清除網站資料可能導致紀錄遺失。不同瀏覽器與安裝方式可能使用不同儲存空間，資料不會自動同步。請定期備份並妥善保護備份檔，內含所有檔案與未加密的敏感資訊。",
            "Device loss or clearing site data may erase records. Browsers and installations may use separate storage without sync. Back up regularly and protect backups containing all files and unencrypted sensitive data.",
          )
        }}
      </p>
      <div class="actions">
        <button v-if="!persisted" class="outline" @click="persist">
          {{ tr("要求持久儲存", "Request persistence") }}</button><span
          v-else
          >{{ tr("已獲持久儲存權限", "Persistence granted") }}</span
        >
        <button class="outline" @click="download">
          {{
            tr("完整備份（JSON 含附件）", "Full JSON backup with files")
          }}</button><label class="outline"
          >{{ tr("還原備份", "Restore backup")
          }}<input type="file" accept=".json" class="sr-only" @change="upload"
        /></label>
      </div>
      <div class="actions">
        <button class="primary" @click="s.pet?.isDemo ? personal() : s.start()">
          {{
            s.pet?.isDemo
              ? tr("使用個人檔案", "Personal profile")
              : tr("展示模式", "Try demo")
          }}</button><button @click="reset">
          {{ tr("重設展示資料", "Reset demo") }}</button
        ><button class="danger" @click="clearAll">
          {{ tr("清除所有資料", "Erase all data") }}
        </button>
      </div>
    </section>
  </section>
</template>
