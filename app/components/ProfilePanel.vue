<script setup lang="ts">
import { deviceZone, placeLabel } from "../../domain/places";
import { residenceSchema } from "../../domain/model";
import { breedName } from "../../domain/translation";
import { cloud } from "../../infrastructure/cloud";
import { makeAvatar } from "../../infrastructure/avatar";
import { Camera } from "@lucide/vue";
import { useHealth, repo } from "../store";
import { blankPet, options, now, MB } from "../../domain/model";
import { initial, backup, restore } from "../../infrastructure/repo";
const props = defineProps<{ fresh?: boolean }>();
const s = useHealth(),
  { tr, t } = s;
const p = ref(props.fresh ? blankPet() : structuredClone(s.pet!));
const englishBreed = computed(() => breedName(p.value.breed ?? ""));
const choosing = ref(false),
  photoError = ref(""),
  picker = ref<HTMLInputElement>();
function switchCat(id: string) {
  if (
    !choosing.value &&
    (JSON.stringify(p.value) === JSON.stringify(s.pet) || confirm(t("discard")))
  )
    s.switchPet(id);
}
async function pickPhoto() {
  const input = picker.value;
  const file = input?.files?.[0];
  if (!input || !file || choosing.value) return;
  input.value = "";
  photoError.value = "";
  choosing.value = true;
  try {
    p.value.avatar = await makeAvatar(file);
  } catch {
    photoError.value = tr(
      "無法讀取照片。請選擇 10 MB 以內的 JPEG、PNG 或 WebP 圖片。",
      "Cannot read photo. Choose a JPEG, PNG or WebP up to 10 MB.",
    );
  } finally {
    choosing.value = false;
  }
}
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
const invalidPlaces = computed(
  () => !residenceSchema.safeParse(p.value.residences ?? []).success,
);
function addResidence() {
  const list = (p.value.residences ??= []);
  list.push({ country: "", city: "", timezone: deviceZone(), from: "" });
}
function save() {
  if (invalidPlaces.value) return;
  if (choosing.value) return;
  s.run(() => repo.profile({ ...p.value, updatedAt: now() }), "/", "saved");
}
function personal() {
  const real = s.personalPet;
  if (real) s.switchPet(real.id);
  else s.creating = true;
}
function download() {
  s.run(
    async () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await backup(s.data));
      a.download = "omo-health.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      // Read-only export needs no journal reload or cloud sync.
      return false;
    },
    undefined,
    "",
    "exportingBackup",
  );
}
function upload(e: Event) {
  const el = e.target as HTMLInputElement,
    file = el.files?.[0];
  el.value = "";
  if (
    file &&
    confirm(
      tr(
        "以備份取代此空間所有資料及附件？若想保留現有會員紀錄，請取消並改用上方合併功能。",
        "Replace all records and files here? To keep existing member records, cancel and merge instead.",
      ),
    )
  )
    s.run(
      async () => {
        await repo.replace(await restore(file));
      },
      "/",
      "saved",
      "restoringBackup",
    );
}
function clearAll() {
  if (
    confirm(
      cloud
        ? tr(
            "刪除此帳號的雲端日誌和所有原件？",
            "Delete this account’s cloud journal and all files?",
          )
        : tr("清除全部本機資料？", "Erase all local records?"),
    ) &&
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
    <section v-if="!fresh" class="panel mb-5">
      <div class="between">
        <h2>{{ tr("貓咪管理", "Cat profiles") }}</h2>
        <button
          type="button"
          class="primary"
          :disabled="s.busy || s.personalPets.length >= 20"
          @click="s.creating = true"
        >
          {{ tr("新增貓咪檔案", "Add cat profile") }}
        </button>
      </div>
      <p v-if="s.personalPets.length >= 20" class="mt-3">
        {{
          tr(
            "個人空間已達 20 隻貓咪上限。",
            "You've reached the limit of 20 personal cat profiles.",
          )
        }}
      </p>
      <p v-else-if="repo.trial" class="mt-3">
        {{
          tr(
            "可新增範例貓咪，還原後會一起清除。",
            "You can add sample cats. Reset removes them too.",
          )
        }}
      </p>
      <p v-else-if="s.pet?.isDemo" class="mt-3">
        {{
          tr(
            "目前為展示模式。新增後會切換到個人空間，展示資料會保留。",
            "You're in demo mode. Saving a new cat opens your personal space and keeps the demo data.",
          )
        }}
      </p>
      <p v-else class="mt-3">
        {{ tr("個人檔案", "Personal profiles") }} ·
        {{ s.personalPets.length }} / 20
      </p>
      <PetSwitcher @choose="switchCat" />
    </section>
    <h2 v-else-if="s.pet" class="mb-3">
      {{ tr("新增貓咪檔案", "Add cat profile") }}
    </h2>
    <form class="panel" :inert="!!s.operation" @submit.prevent="save">
      <div class="photo-editor">
        <button
          type="button"
          class="portrait"
          :aria-label="tr('選擇貓咪照片', 'Choose cat photo')"
          :disabled="choosing || s.busy"
          @click="picker?.click()"
        >
          <img v-if="p.avatar !== 'tabby'" :src="p.avatar" alt="" />
          <img v-else-if="p.isDemo" src="/omo.webp" alt="" />
          <span v-else aria-hidden="true">{{
            Array.from(p.name.trim())[0] || "＋"
          }}</span>
          <Camera :size="30" aria-hidden="true" />
        </button>
        <div>
          <input
            ref="picker"
            hidden
            type="file"
            accept="image/jpeg,image/png,image/webp"
            @change="pickPhoto"
          />
          <button
            type="button"
            class="outline"
            :disabled="choosing || s.busy"
            @click="picker?.click()"
          >
            {{
              choosing
                ? tr("處理中…", "Processing…")
                : p.avatar === "tabby"
                  ? tr("新增照片", "Add photo")
                  : tr("更換照片", "Change photo")
            }}
          </button>
          <button
            v-if="p.avatar !== 'tabby'"
            type="button"
            class="textlink"
            :disabled="choosing || s.busy"
            @click="
              p.avatar = 'tabby';
              photoError = '';
            "
          >
            {{ tr("移除照片", "Remove photo") }}
          </button>
          <p>
            <small>{{
              tr(
                "JPEG、PNG、WebP，最多 10 MB。儲存後只保留置中裁切的頭像。",
                "JPEG, PNG or WebP up to 10 MB. Only the centered thumbnail is saved.",
              )
            }}</small>
          </p>
          <p v-if="photoError" role="alert" class="alert">{{ photoError }}</p>
        </div>
      </div>
      <div class="gridform">
        <label
          >{{ t("name") }} *<input v-model="p.name" required maxlength="160"
        /></label>
        <label
          >{{ t("breed") }}<input v-model="p.breed" maxlength="160" /><small
            v-if="englishBreed"
            aria-live="polite"
            >{{ tr("英文摘要", "English summary") }} ·
            <span lang="en">{{ englishBreed }}</span></small
          ></label
        >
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
      <details
        class="history"
        id="residences"
        :open="$route.query.residences === '1'"
      >
        <summary>
          {{ tr("居住歷程", "Residence history") }} ·
          {{ p.residences?.length || 0 }}
        </summary>
        <p>
          {{
            tr(
              "每次搬家新增一筆。起始日留空代表最早的住所，下一次搬家當天開始使用新地點。既有紀錄不會變動。",
              "Add a row per move. Leave one start date blank for the earliest home. Each move takes effect on its start date. Existing records stay unchanged.",
            )
          }}
        </p>
        <section v-for="(r, i) in p.residences" :key="i" class="home-period">
          <div class="between">
            <strong>{{
              r.city ? placeLabel(r) : tr("新地點", "New place")
            }}</strong>
            <button
              type="button"
              class="textlink"
              @click="p.residences?.splice(i, 1)"
            >
              {{ tr("移除地點", "Remove place") }}
            </button>
          </div>
          <label
            >{{ tr("開始居住日期", "Move-in date")
            }}<input type="date" v-model="r.from"
          /></label>
          <PlaceFields :place="r" @change-place="Object.assign(r, $event)" />
        </section>
        <button
          type="button"
          class="outline mt-3"
          :disabled="(p.residences?.length ?? 0) >= 100"
          @click="addResidence"
        >
          {{ tr("＋ 新增居住地", "＋ Add residence") }}
        </button>
      </details>
      <p v-if="invalidPlaces" role="alert">
        {{
          tr(
            "請填寫國家、城市和時區。起始日期不可重複，僅一筆可留空。",
            "Complete each place and use distinct start dates. Only one may be blank.",
          )
        }}
      </p>
      <div class="actions">
        <button class="primary" :disabled="s.busy || choosing || invalidPlaces">
          {{ t(s.saving ? "saving" : "save") }}</button><button
          v-if="fresh"
          type="button"
          @click="s.creating = false"
        >
          {{ t("cancel") }}</button
        ><NuxtLink v-else to="/">{{ t("cancel") }}</NuxtLink>
      </div>
    </form>
    <section v-if="!fresh && !repo.trial" class="panel mt-5">
      <h2>
        {{
          cloud
            ? tr("同步與備份", "Sync and backup")
            : tr("本機資料", "Local storage")
        }}
      </h2>
      <p class="my-3">
        {{ tr("附件", "Attachments") }}
        {{ (s.data.files.reduce((n, f) => n + f.size, 0) / MB).toFixed(2) }} /
        100 MB · {{ tr("瀏覽器估計剩餘", "Estimated free") }}
        {{ storage || "—" }}
      </p>
      <p>
        {{
          cloud
            ? tr(
                "私人日誌和原件加密後同步至 Supabase。等待同步的修改只存在此裝置。請妥善保存解鎖碼。匯出的 JSON 未加密，內含全部原件。",
                "Private records and files sync encrypted to Supabase. Pending changes are device-only. Keep your key safe. JSON backups include all files without encryption.",
              )
            : tr(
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
        <button class="outline" :disabled="s.busy" @click="download">
          {{
            tr("完整備份（JSON 含附件）", "Full JSON backup with files")
          }}</button><label class="outline"
          >{{ tr("還原備份", "Restore backup")
          }}<input
            type="file"
            accept=".json"
            :disabled="s.busy"
            class="sr-only"
            @change="upload"
        /></label>
      </div>
      <div class="actions">
        <button
          v-if="!repo.member"
          class="primary"
          :disabled="s.busy"
          @click="s.pet?.isDemo ? personal() : s.start()"
        >
          {{
            s.pet?.isDemo
              ? tr("使用個人檔案", "Personal profile")
              : tr("展示模式", "Try demo")
          }}</button><button
          v-if="!repo.member"
          :disabled="s.busy"
          @click="reset"
        >
          {{ tr("重設展示資料", "Reset demo") }}</button
        ><button class="danger" :disabled="s.busy" @click="clearAll">
          {{ tr("清除所有資料", "Erase all data") }}
        </button>
      </div>
    </section>
  </section>
</template>
<style scoped>
.photo-editor {
  display: flex;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
  margin-bottom: 22px;
}
.photo-editor > div {
  flex: 1 1 148px;
}
.portrait {
  position: relative;
  width: 96px;
  height: 96px;
  border-radius: 50%;
  padding: 0;
  background: var(--pale);
  color: var(--forest);
  font: 600 34px var(--serif);
}
.portrait img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 50%;
}
.portrait svg {
  position: absolute;
  bottom: 0;
  right: 0;
  padding: 6px;
  border-radius: 50%;
  background: var(--forest);
  color: white;
}
</style>

<style scoped>
.history {
  margin: 16px 0;
  border-block: 1px solid var(--line);
  padding: 14px 0;
}
.history summary {
  cursor: pointer;
  font-weight: 700;
  color: var(--forest);
}
.history p {
  margin: 10px 0;
  color: var(--muted);
}
.home-period {
  background: var(--pale);
  border-radius: 14px;
  padding: 14px;
  margin: 12px 0;
  display: grid;
  gap: 10px;
  overflow-wrap: anywhere;
}
</style>
