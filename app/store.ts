import { noteConflict } from "../domain/noteReview";
import { locationOf, residence } from "../domain/places";
import type { Place } from "../domain/model";
import { translationMemory } from "../domain/medicationMemory";
import {
  mergeDuplicates,
  findDuplicates,
  type Duplicate,
} from "../domain/duplicates";
import { translationKey, now, type TranslationEntry } from "../domain/model";
import type { FileRow } from "../domain/model";
import { publicTrial } from "../infrastructure/publicTrial";
import { parseVisitNote } from "../domain/visitNote";
import {
  trialCards,
  trial,
  cloud,
  cloudAction,
  syncCloud,
} from "../infrastructure/cloud";
import type { HomeFile } from "../domain/homeFiles";
import { homeEntries, type HomeDraft } from "../domain/homeEntry";
import { entry, type Draft } from "../domain/diary";
import demoData from "../domain/demo.json";
import type { Intent } from "../domain/suggest";
import { defineStore } from "pinia";
import { initial, Local } from "../infrastructure/repo";
import { demo } from "../infrastructure/demo";
import { joinCase, type ActiveCase } from "../domain/continuity";
import { groupEpisodes } from "../domain/episodes";
import { uid, filterRows, type Episode, type EventRow } from "../domain/model";
import { label, title } from "../domain/words";
import {
  HeartPulse,
  Utensils,
  GlassWater,
  Leaf,
  Scale,
  Pill,
  Moon,
  Stethoscope,
  NotebookPen,
} from "@lucide/vue";
export const icons = {
  symptom: HeartPulse,
  feeding: Utensils,
  hydration: GlassWater,
  elimination: Leaf,
  weight: Scale,
  medication: Pill,
  behavior: Moon,
  medical_visit: Stethoscope,
  other: NotebookPen,
};
export const repo = new Local(trial);
export const link = (e: EventRow) =>
  (e.category === "medical_visit" ? "/medical/" : "/records/") + e.id;
export const useHealth = defineStore("health", () => {
  const homeDraft = ref(false);
  const data = shallowRef(initial()),
    ready = ref(false),
    busy = ref(false),
    operation = ref(""),
    error = ref(""),
    notice = ref(""),
    creating = ref(false);
  const lang = computed(() => data.value.settings.locale);
  const t = (k: string) => label(k, lang.value);
  const tr = (zh: string, en: string) => (lang.value === "en" ? en : zh);
  const personalPets = computed(() => data.value.pets.filter((p) => !p.isDemo));
  const personalPet = computed(
    () =>
      personalPets.value.find(
        (p) => p.id === data.value.settings.activePetId,
      ) ?? personalPets.value[0],
  );
  const pet = computed(() =>
    data.value.settings.demoMode
      ? data.value.pets.find((p) => p.isDemo)
      : personalPet.value,
  );
  function switchPet(id: string) {
    if (!personalPets.value.some((p) => p.id === id) || busy.value) return;
    return run(
      () =>
        repo.change((d) => {
          d.settings.activePetId = id;
          d.settings.demoMode = false;
        }),
      "/",
      "",
      "switchingPet",
    );
  }
  const rows = computed(() =>
    filterRows(data.value.events.filter((e) => e.petId === pet.value?.id)),
  );
  const fileIndex = computed(() => {
    const map = new Map<string, typeof data.value.files>();
    for (const f of data.value.files) {
      if (!map.has(f.eventId)) map.set(f.eventId, []);
      map.get(f.eventId)!.push(f);
    }
    return map;
  });
  const files = (id: string) => fileIndex.value.get(id) || [];
  const date = (e: EventRow, time = true) =>
    e.occurredAt.length === 10
      ? e.occurredAt
      : new Intl.DateTimeFormat(lang.value, {
          timeZone: e.timezone,
          month: "short",
          day: "numeric",
          year: "numeric",
          ...(time
            ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }
            : {}),
        }).format(new Date(e.occurredAt));
  let timer: ReturnType<typeof setTimeout>;
  function flash(k: string) {
    notice.value = k;
    clearTimeout(timer);
    timer = setTimeout(() => (notice.value = ""), 2400);
  }
  async function run(
    fn: () => Promise<unknown>,
    path?: string,
    msg = "",
    activity = msg === "saved"
      ? "saving"
      : msg === "deleted"
        ? "deleting"
        : "loading",
  ) {
    if (busy.value) return;
    busy.value = true;
    operation.value = activity;
    notice.value = "";
    error.value = "";
    try {
      if ((await fn()) === false) return;
      data.value = await repo.read();
      if (cloud) void syncCloud();
      ready.value = true;
      if (path) {
        creating.value = false;
        await navigateTo(path);
      }
      if (msg) flash(cloud && msg === "saved" ? "savedOnDevice" : msg);
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      error.value =
        e instanceof Error && e.name === "QuotaExceededError"
          ? "limit"
          : ["limit", "format", "stale", "invalid"].includes(m)
            ? m
            : e instanceof Error && ["ZodError", "SyntaxError"].includes(e.name)
              ? "invalid"
              : "error";
    } finally {
      operation.value = "";
      busy.value = false;
    }
  }
  const missingStatus = ref(new Set<string>());
  const originals = shallowRef(new Map<string, string>());
  const openTrial = () =>
    run(async () => {
      if (!repo.trial) throw Error("invalid");
      const snapshot = await trialCards();
      const current = publicTrial(snapshot.cards, snapshot.profiles);
      originals.value = current.originals;
      missingStatus.value = current.missingStatus;
      const d = current.data;
      if (new URLSearchParams(location.search).get("lang") === "en")
        d.settings.locale = "en";
      await repo.replace(d);
    }, "/");
  const start = (reset = false) =>
    run(async () => {
      const d = structuredClone(data.value);
      await demo(d, reset);
      await repo.replace(d);
    }, "/");
  const manual = computed(() =>
    data.value.episodes.filter((e) => e.petId === pet.value?.id),
  );
  const separate = computed(() => {
    const ids = new Set(data.value.settings.preferences.separateEventIds);
    return rows.value.filter((e) => ids.has(e.id)).map((e) => e.id);
  });
  const automatic = computed(() =>
    groupEpisodes(rows.value, manual.value, separate.value, t, true),
  );
  const episodes = computed(() => {
    const dates = new Map(rows.value.map((e) => [e.id, e.occurredAt]));
    const latest = (a: Episode) =>
      a.relatedEventIds.reduce((date, id) => {
        const when = dates.get(id);
        return when && when > date ? when : date;
      }, a.startDate);
    return [
      ...manual.value,
      ...Array.from(automatic.value.values(), (g) => g.episode),
    ]
      .map((a) => ({ a, date: latest(a) }))
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((x) => x.a);
  });
  function updateTranslations(
    petId: string,
    entries: TranslationEntry[],
    forget?: string,
  ) {
    if (
      trial ||
      !pet.value ||
      pet.value.isDemo ||
      pet.value.id !== petId ||
      busy.value
    )
      return;
    return run(
      () =>
        repo.change((d) => {
          const target = d.pets.find((p) => p.id === petId && !p.isDemo);
          if (!target || d.settings.demoMode) throw Error("stale");
          const map = translationMemory(
            target.translations ?? [],
            d.events.filter((e) => e.petId === petId),
          );
          if (forget) map.delete(forget);
          for (const item of entries) map.set(translationKey(item), item);
          const next = [...map.values()];
          if (next.length > 500 || JSON.stringify(next).length > 250000)
            throw Error("limit");
          if (next.length) target.translations = next;
          else delete target.translations;
          target.updatedAt = now();
        }),
      undefined,
      "saved",
    );
  }
  function resetGrouping() {
    const ids = new Set(separate.value);
    return run(
      () =>
        repo.change((d) => {
          const prefs = d.settings.preferences;
          prefs.separateEventIds = prefs.separateEventIds.filter(
            (id) => !ids.has(id),
          );
        }),
      undefined,
      "saved",
    );
  }
  type Choice = "reuse" | "cancel" | "new" | "all";
  const review = shallowRef<{
    hits: Duplicate[];
    count: number;
    canSkip: boolean;
    canReuse: boolean;
    editing: boolean;
    resolve: (c: Choice) => void;
  }>();
  const noteReview = shallowRef<{
    row: EventRow;
    resolve: (text: string | null) => void;
  }>();
  async function checkEntries(
    groups: EventRow[][],
    attached: FileRow[],
    editing = false,
  ) {
    for (const row of groups.flat()) {
      const prior = data.value.events.find((e) => e.id === row.id);
      if (
        prior &&
        !row.originalNote &&
        (noteConflict(prior) || noteConflict(row, prior.notes)) &&
        prior.notes !== row.notes
      )
        row.originalNote = prior.notes;
      if (!noteConflict(row)) continue;
      const reviewed = await new Promise<string | null>((resolve) => {
        noteReview.value = { row, resolve };
      });
      noteReview.value = undefined;
      if (reviewed === null) return { groups: [] };
      if (noteConflict(row, reviewed) || reviewed.length > 3000)
        throw Error("invalid");
      row.originalNote ??= prior?.notes.trim() ? prior.notes : row.notes;
      row.notes = reviewed;
      await nextTick();
    }
    const hits = await findDuplicates(
      groups,
      data.value.events,
      data.value.files,
      attached,
    );
    if (!hits.length) return { groups };
    const canReuse = groups.length === 1 && hits[0]?.reusable === true;
    const canSkip = hits.length < groups.length && hits.every((h) => h.exact);
    const choice = await new Promise<Choice>((resolve) => {
      review.value = {
        hits,
        count: groups.length,
        canSkip,
        canReuse,
        editing,
        resolve,
      };
    });
    review.value = undefined;
    if (choice === "reuse" && canReuse) {
      const hit = hits[0]!;
      return { groups, reuse: [hit.match.id, hit.row.id] };
    }
    if (choice === "all") return { groups };
    if (choice === "new" && canSkip)
      return {
        groups: groups.filter((_, i) => !hits.some((h) => h.index === i)),
      };
    return { groups: [] };
  }
  async function saveRecord(
    row: EventRow,
    attached: FileRow[],
    episode: string | undefined,
    companions: EventRow[],
    done: () => void,
    path?: string,
  ) {
    let saved = false;
    await run(
      async () => {
        const selected = await checkEntries(
          [[row, ...companions]],
          attached,
          data.value.events.some((e) => e.id === row.id),
        );
        if (!selected.groups.length) return false;
        await repo.save(row, attached, episode, companions, selected.reuse);
        done();
        saved = true;
      },
      path,
      "saved",
    );
    return saved && !error.value;
  }
  async function mergeHistory(ids: string[], petId: string) {
    const before = data.value;
    if (busy.value || pet.value?.id !== petId) return;
    await run(
      () => repo.change((d) => mergeDuplicates(d, petId, ids)),
      undefined,
      "",
      "mergingRecords",
    );
    if (error.value || before === data.value) return;
    const after = data.value;
    return async () => {
      if (busy.value || after !== data.value || pet.value?.id !== petId) {
        error.value = "stale";
        return false;
      }
      await run(() =>
        repo.change((d) => {
          d.events = before.events;
          d.files = before.files;
          d.episodes = before.episodes;
          d.settings.preferences.separateEventIds =
            before.settings.preferences.separateEventIds;
        }),
      );
      return !error.value;
    };
  }
  function saveHome(
    items: HomeDraft[],
    files: HomeFile[],
    tz: string,
    locations: (Place | undefined)[],
    petId: string,
    done: () => void,
    continuity?: ActiveCase | "separate",
  ) {
    return run(
      async () => {
        const p = pet.value;
        if (!p || p.id !== petId || !items.length || items.length > 10)
          throw Error("invalid");
        if (files.length > 10) throw Error("limit");
        const groups = items.map((item, i) =>
          homeEntries(
            item,
            p,
            locations[i]?.timezone ?? tz,
            files.some((a) => a.target === i),
          ).map((e) =>
            locations[i] ? { ...e, location: locationOf(locations[i]!) } : e,
          ),
        );
        const attached = files.map(({ target, file }) => {
          const row = groups[target]?.[0];
          if (!row || file.isDemo !== p.isDemo) throw Error("invalid");
          return { ...file, eventId: row.id };
        });
        const checked = await checkEntries(groups, attached);
        const selected = checked.groups.flat();
        if (!selected.length) return false;
        await repo.change((d) => {
          const first = groups[0]?.[0];
          if (continuity && first && selected.some((e) => e.id === first.id)) {
            if (continuity === "separate") {
              d.settings.preferences.separateEventIds.push(first.id);
            } else {
              const previous = d.events.find(
                (e) => e.petId === p.id && e.id === continuity.row.id,
              );
              if (
                !previous ||
                previous.updatedAt !== continuity.row.updatedAt ||
                (continuity.ep &&
                  !automatic.value.has(continuity.ep.id) &&
                  !d.episodes.some(
                    (ep) =>
                      ep.id === continuity.ep?.id &&
                      ep.updatedAt === continuity.ep.updatedAt,
                  ))
              )
                throw Error("invalid");
              joinCase(d.episodes, continuity, [first], t(continuity.kind));
            }
          }
          d.events.push(...selected);
          if (checked.reuse) mergeDuplicates(d, p.id, checked.reuse);
          d.files.push(
            ...attached.filter((f) => selected.some((e) => e.id === f.eventId)),
          );
        });
        done();
      },
      undefined,
      "saved",
    );
  }
  function saveBatch(
    items: Draft[],
    tz: string,
    petId: string,
    done: () => void,
  ) {
    return run(
      async () => {
        const p = pet.value;
        if (!p || p.id !== petId || !items.length || items.length > 10)
          throw Error("invalid");
        const additions = (
          await checkEntries(
            items.map((item) => {
              const place = residence(p, item.when);
              const e = entry(item, p, place?.timezone ?? tz);
              return [place ? { ...e, location: locationOf(place) } : e];
            }),
            [],
          )
        ).groups.flat();
        if (!additions.length) return false;
        await repo.change((d) => {
          d.events.push(...additions);
        });
        done();
      },
      "/timeline?view=all",
      "saved",
    );
  }
  async function demoIntent(index: number, signal: AbortSignal) {
    if (
      !pet.value?.isDemo ||
      !Number.isInteger(index) ||
      !demoData.samples[index] ||
      !navigator.onLine
    )
      return;
    const response = await fetch("/api/demo?sample=" + index, {
      method: "POST",
      headers: { "x-omo-demo": "1" },
      redirect: "error",
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.any([signal, AbortSignal.timeout(18000)]),
    });
    if (!response.ok) return;
    const { model, intent } = await response.json();
    if (!demoData.models.includes(model) || !demoData.intents.includes(intent))
      return;
    return { model: String(model), intent: intent as Intent | "unknown" };
  }
  function saveEpisode(ep: Episode, erase = false) {
    if (ep.petId !== pet.value?.id) return;
    const previous = episodes.value.find((a) => a.id === ep.id);
    const auto = automatic.value.has(ep.id);
    const saved = auto ? { ...ep, id: uid() } : ep;
    const kept = new Set(erase ? [] : ep.relatedEventIds);
    return run(
      () =>
        repo.change((d) => {
          d.episodes = d.episodes.filter((a) => a.id !== ep.id);
          if (!erase) d.episodes.unshift(saved);
          const separate = new Set(d.settings.preferences.separateEventIds);
          for (const id of previous?.relatedEventIds || [])
            if (!kept.has(id)) separate.add(id);
          for (const id of kept) separate.delete(id);
          d.settings.preferences.separateEventIds = [...separate];
        }),
      auto && !erase ? "/timeline?ep=" + saved.id : undefined,
      erase ? "groupRemoved" : "saved",
      erase ? "ungrouping" : "saving",
    );
  }
  return {
    homeDraft,
    personalPets,
    personalPet,
    switchPet,
    episodes,
    automatic,
    separate,
    resetGrouping,
    updateTranslations,
    missingStatus,
    originals,
    openTrial,
    parseVisitNote,
    review,
    noteReview,
    saveRecord,
    mergeHistory,
    saveHome,
    saveBatch,

    demoIntent,
    saveEpisode,
    data,
    ready,
    busy,
    saving: computed(
      () => operation.value === "saving" && !review.value && !noteReview.value,
    ),
    operation: computed(() =>
      ready.value && !review.value && !noteReview.value ? operation.value : "",
    ),
    error,
    notice,
    creating,
    lang,
    t,
    tr,
    pet,
    rows,
    files,
    date,
    run,
    start,
    flash,
    title: (e: EventRow) => title(e, lang.value),
  };
});
import type { MemberView } from "../domain/member";
export const useMembers = defineStore("members", {
  state: (): MemberView => ({
    user: "",
    admin: false,
    digest: "",
    items: [],
    samples: [],
  }),
  actions: {
    async send(action: string, payload?: unknown) {
      if (cloud) {
        this.$patch(await cloudAction(action, payload));
        return;
      }
      const response = await fetch("/member", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, payload }),
      });
      if (!response.ok) {
        if (response.status === 401) this.$reset();
        throw new Error(String(response.status));
      }
      const view: MemberView = await response.json();
      this.$patch(view);
    },
  },
});
