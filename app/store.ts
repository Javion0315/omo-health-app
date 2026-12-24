import { entry, type Draft } from "../domain/diary";
import demoData from "../domain/demo.json";
import type { Intent } from "../domain/suggest";
import { defineStore } from "pinia";
import { initial, Local } from "../infrastructure/repo";
import { demo } from "../infrastructure/demo";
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
export const repo = new Local();
export const link = (e: EventRow) =>
  (e.category === "medical_visit" ? "/medical/" : "/records/") + e.id;
export const useHealth = defineStore("health", () => {
  const data = shallowRef(initial()),
    ready = ref(false),
    busy = ref(false),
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
    new Intl.DateTimeFormat(lang.value, {
      timeZone: e.timezone,
      month: "short",
      day: "numeric",
      year: "numeric",
      ...(time ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } : {}),
    }).format(new Date(e.occurredAt));
  let timer: ReturnType<typeof setTimeout>;
  function flash(k: string) {
    notice.value = k;
    clearTimeout(timer);
    timer = setTimeout(() => (notice.value = ""), 2400);
  }
  async function run(fn: () => Promise<unknown>, path?: string, msg = "") {
    if (busy.value) return;
    busy.value = true;
    error.value = "";
    try {
      await fn();
      data.value = await repo.read();
      ready.value = true;
      if (path) {
        creating.value = false;
        await navigateTo(path);
      }
      if (msg) flash(msg);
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
      busy.value = false;
    }
  }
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
    groupEpisodes(rows.value, manual.value, separate.value, t),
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
        const additions = items.map((item) => entry(item, p, tz));
        await repo.change((d) => {
          d.events.push(...additions);
        });
        done();
      },
      "/timeline?view=all",
      "saved",
    );
  }
  async function classifyGroups(groups: number[][], signal: AbortSignal) {
    if (pet.value?.isDemo || !navigator.onLine) throw Error();
    const res = await fetch("/api/organize", {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json", "x-omo-consent": "once" },
      body: JSON.stringify(groups),
      signal: AbortSignal.any([signal, AbortSignal.timeout(18000)]),
    });
    if (!res.ok) throw Error();
    const { model, intents } = await res.json();
    if (
      !demoData.models.includes(model) ||
      !Array.isArray(intents) ||
      intents.length !== groups.length
    )
      throw Error();
    return { model: String(model), intents: intents.map(String) };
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
      erase ? "deleted" : "saved",
    );
  }
  return {
    personalPets,
    personalPet,
    switchPet,
    episodes,
    automatic,
    separate,
    resetGrouping,
    saveBatch,
    classifyGroups,
    demoIntent,
    saveEpisode,
    data,
    ready,
    busy,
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
