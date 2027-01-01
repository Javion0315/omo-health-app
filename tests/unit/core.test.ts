import { seedEpisodes } from "../../infrastructure/demo";
import "fake-indexeddb/auto";
import Dexie from "dexie";
import { it, expect } from "vitest";
import {
  blankPet,
  uid,
  now,
  checkFile,
  eventSchema,
  filterRows,
  utc,
  wall,
  type FileRow,
} from "../../domain/model";
import { clinical } from "../../domain/clinical";
import { groupEpisodes } from "../../domain/episodes";
import {
  Local,
  validate,
  initial,
  restore,
  backup,
  remove,
} from "../../infrastructure/repo";
const p = { ...blankPet(), name: "Test" };
const e = eventSchema.parse({
  id: uid(),
  petId: p.id,
  category: "symptom",
  details: { symptomType: "vomit", count: 1 },
  notes: "原文",
  timezone: "America/Toronto",
  occurredAt: "2026-10-20T03:10:00.000Z",
  createdAt: now(),
  updatedAt: now(),
  isDemo: false,
});
const visit = eventSchema.parse({
  ...e,
  id: uid(),
  category: "medical_visit",
  details: { clinicName: "A", reason: "B", relatedEventIds: [e.id] },
});
const blob = new Blob(["%PDF-1.7"], { type: "application/pdf" });
const f: FileRow = {
  id: uid(),
  eventId: e.id,
  filename: "a.pdf",
  mimeType: blob.type,
  size: blob.size,
  blob,
  documentType: "blood",
  createdAt: now(),
  isDemo: false,
};
const data = { ...initial(), pets: [p], events: [e, visit], files: [f] };
it("guards visit fields, counts and units", () => {
  expect(
    eventSchema.safeParse({ ...visit, details: { reason: "a" } }).success,
  ).toBe(false);
  expect(
    eventSchema.safeParse({
      ...e,
      details: { symptomType: "vomit", count: -1 },
    }).success,
  ).toBe(false);
  expect(
    eventSchema.safeParse({
      ...e,
      category: "weight",
      details: { weightValue: 55, unit: "kg" },
    }).success,
  ).toBe(false);
});
it("keeps local dates across regions and rejects DST gaps", () => {
  expect(wall(e.occurredAt, e.timezone)).toBe("2026-10-19T23:10");
  expect(utc("2026-10-19T23:10", e.timezone)).toBe(e.occurredAt);
  expect(() => utc("2026-03-08T02:30", e.timezone)).toThrow();
});
it("filters by original day and clinic", () => {
  expect(
    filterRows(data.events, "2026-10-19", "2026-10-19", "medical_visit", "A"),
  ).toEqual([visit]);
  expect(filterRows(data.events, "2026-10-20")).toEqual([]);
});
it("limits report to selected events and their evidence", () => {
  const r = JSON.stringify(
    clinical(p, [e], [f], "both", "quick", "2026-10-20"),
  );
  expect(r).toContain("Vomiting");
  expect(r).toContain("原文");
  expect(r).not.toContain(e.id);
  expect(r).not.toContain(visit.id);
  expect(
    JSON.stringify(clinical(p, [visit], [f], "en", "quick", "2026-10-20")),
  ).not.toContain("a.pdf");
});
it("validates extension, content and MIME", async () => {
  await checkFile(f);
  for (const bad of [
    { filename: "a.html" },
    { mimeType: "text/html" },
    { blob: new Blob(["12345678"], { type: blob.type }) },
  ])
    await expect(checkFile({ ...f, ...bad })).rejects.toThrow();
});
it("rejects cross-space references and duplicates", () => {
  expect(() =>
    validate({ ...data, events: [e, { ...visit, isDemo: true }] }),
  ).toThrow();
  expect(() => validate({ ...data, files: [f, f] })).toThrow();
});
it("rejects unknown version and malformed imports", async () => {
  await expect(
    restore(
      new Blob([
        JSON.stringify({
          ...initial(),
          settings: { ...initial().settings, schemaVersion: 99 },
        }),
      ]),
    ),
  ).rejects.toThrow();
  await expect(restore(new Blob(["{}"]))).rejects.toThrow();
});
it("atomic CRUD, stale tab protection, attachment cleanup", async () => {
  const a = new Local(),
    b = new Local();
  await a.replace(data);
  await b.read();
  await a.save({ ...e, notes: "updated" }, [f]);
  await expect(b.delete(e.id)).rejects.toThrow("stale");
  await expect(
    a.replace({ ...data, files: [{ ...f, filename: "bad.svg" }] }),
  ).rejects.toThrow();
  expect((await a.read()).events.find((x) => x.id === e.id)?.notes).toBe(
    "updated",
  );
  await a.delete(e.id);
  const state = await a.read();
  expect(state.files).toHaveLength(0);
  expect(state.events[0]?.details).toMatchObject({ relatedEventIds: [] });
});

it("converts v1 backup twice without changing evidence or source times", async () => {
  const legacy: Record<string, unknown> = {
    ...data,
    settings: { ...data.settings, preferences: {}, schemaVersion: 1 },
    files: [{ ...f, blob: btoa("%PDF-1.7") }],
  };
  delete legacy.episodes;
  const a = await restore(new Blob([JSON.stringify(legacy)]));
  expect(a.events).toEqual(data.events);
  expect(a.pets).toEqual(data.pets);
  expect(a.files[0]?.eventId).toBe(e.id);
  expect(await a.files[0]?.blob.text()).toBe("%PDF-1.7");
  const b = await restore(
    new Blob([JSON.stringify({ ...a, files: legacy.files })]),
  );
  expect(b.events).toEqual(a.events);
  expect(b.episodes).toEqual([]);
});

it("labels reports and keeps courses, units, missing doses and lab text distinct", () => {
  const med = (dose?: number, course = "A") =>
    eventSchema.parse({
      ...e,
      id: uid(),
      category: "medication",
      details: { drug: "Demo", course, dose, doseUnit: "mg", route: "oral" },
    });
  const a = med(1);
  const lab = eventSchema.parse({
    ...visit,
    details: { ...visit.details, laboratoryResults: "13 g/dL" },
  });
  const r = clinical(
    p,
    [a, a, med(1), med(2), med(1, "B"), med(), lab],
    [],
    "en",
    "quick",
    "2026-10-21",
  );
  expect(r.meds).toHaveLength(4);
  expect(
    r.meds
      .find((row) => row[1] === "1 mg" && row[3] === "A")?.[4]
      ?.match(/Toronto/g),
  ).toHaveLength(2);
  expect(r.meds.map((row) => row[1]).sort()).toEqual([
    "1 mg",
    "1 mg",
    "2 mg",
    "Not recorded",
  ]);
  expect(r.visits[0]).toContain("13 g/dL");
  expect(r.visits[0]).not.toContain(e.id);
  expect(r.profile).toContain("Age");
});
it("rejects orphan and duplicate episode references", () => {
  const ep = {
    id: uid(),
    petId: p.id,
    title: "Test",
    startDate: "2026-10-19",
    endDate: "",
    status: "ongoing" as const,
    ownerNotes: "",
    description: "",
    createdAt: now(),
    updatedAt: now(),
    relatedEventIds: [e.id],
  };
  expect(validate({ ...data, episodes: [ep] }).episodes).toEqual([ep]);
  for (const relatedEventIds of [[uid()], [e.id, e.id]])
    expect(() =>
      validate({ ...data, episodes: [{ ...ep, relatedEventIds }] }),
    ).toThrow();
});

it("summarizes 1000 distinct events without losing repeated source dates", () => {
  const rows = Array.from({ length: 1000 }, () => ({ ...e, id: uid() }));
  const r = clinical(p, rows, [], "both", "comprehensive", "2026-10-21");
  expect(r.history).toHaveLength(1);
  expect(r.history[0]?.match(/Toronto/g)).toHaveLength(1000);
});

it("opens a v1 IndexedDB snapshot repeatedly and upgrades on next write", async () => {
  const db = new Dexie("omo-health");
  db.version(1).stores({ state: "key" });
  const legacy: Record<string, unknown> = {
    ...data,
    settings: { ...data.settings, preferences: {}, schemaVersion: 1 },
  };
  delete legacy.episodes;
  try {
    await db.table("state").put({ key: "local", rev: uid(), data: legacy });
    const repo = new Local();
    for (let i = 0; i < 2; i++) {
      const current = await repo.read();
      expect(current.events).toEqual(data.events);
      expect(current.pets).toEqual(data.pets);
      expect(current.episodes).toEqual([]);
      expect(current.files[0]?.eventId).toBe(e.id);
      expect(await current.files[0]?.blob.text()).toBe("%PDF-1.7");
    }
    await repo.profile(p);
    const stored = await db.table("state").get("local");
    expect(stored.data.settings.schemaVersion).toBe(11);
    expect((await repo.read()).events).toEqual(data.events);
  } finally {
    db.close();
  }
});

it("backfills only existing synthetic records once and respects deletion", () => {
  const demoPet = { ...p, id: uid(), isDemo: true };
  const d = {
    ...initial(),
    pets: [p, demoPet],
    events: [
      e,
      ...[0, 1, 2, 9, 14].map((i) => ({
        ...e,
        petId: demoPet.id,
        isDemo: true,
        id: "00000000-0000-4000-8000-" + String(i).padStart(12, "0"),
      })),
    ],
  };
  seedEpisodes(d);
  expect(validate(d).episodes).toHaveLength(2);
  expect(
    d.episodes.every(
      (a) => a.petId === demoPet.id && !a.relatedEventIds.includes(e.id),
    ),
  ).toBe(true);
  d.episodes.pop();
  seedEpisodes(d);
  expect(d.episodes).toHaveLength(1);
  seedEpisodes(d, true);
  expect(d.episodes).toHaveLength(2);
});

const after = (h: number) =>
  new Date(Date.parse(e.occurredAt) + 3600000 * h).toISOString();
const consult = (reason: string, h = 1) =>
  eventSchema.parse({
    ...visit,
    occurredAt: after(h),
    details: { clinicName: "A", reason },
  });
const group = (events: typeof data.events) =>
  groupEpisodes(events, [], [], (k) => k);
it("groups observations with matching visits by occurrence time and limits chaining", () => {
  for (const reason of ["嘔吐", "餐後嘔吐", "threw up", "vomiting"]) {
    const v = consult(reason, 72);
    const later = { ...e, id: uid(), occurredAt: after(73) };
    const g = group([later, v, e]);
    expect(g.size, reason).toBe(1);
    expect([...g.values()][0]?.episode.relatedEventIds).toEqual([e.id, v.id]);
  }
  expect(group([e, consult("嘔吐", 73)]).size).toBe(0);
});
it("keeps unrelated, uncertain, negated, separate and other pet records apart", () => {
  for (const reason of [
    "腹瀉",
    "嘔吐和腹瀉",
    "沒有嘔吐",
    "no vomiting",
    "健康檢查",
  ])
    expect(group([e, consult(reason)]).size, reason).toBe(0);
  expect(group([e, { ...visit, petId: uid() }]).size).toBe(0);
  expect(groupEpisodes(data.events, [], [e.id], (k) => k).size).toBe(0);
  const linked = group([e, { ...visit, occurredAt: after(150) }]);
  expect([...linked.values()][0]?.reason).toBe("linkedGroup");
  expect(
    groupEpisodes(
      data.events,
      Array.from(linked.values(), (g) => g.episode),
      [],
      (k) => k,
    ).size,
  ).toBe(0);
});
it("groups repeated observations independently of input order and language", () => {
  const again = { ...e, id: uid(), occurredAt: after(3) };
  const other = consult("咳嗽");
  const en = group([again, other, e]);
  const zh = groupEpisodes([e, again, other], [], [], () => "嘔吐");
  expect([...en.keys()]).toEqual([...zh.keys()]);
  expect([...zh.values()][0]?.episode.relatedEventIds).toEqual([
    e.id,
    again.id,
  ]);
  expect([...zh.values()][0]?.episode.startDate).toBe("2026-10-19");
});
it("upgrades v2 backups and preserves separation across backup, restore and removal", async () => {
  const old = {
    ...data,
    files: [],
    settings: {
      ...data.settings,
      schemaVersion: 2,
      preferences: { demoEpisodesSeeded: true },
    },
  };
  const d = await restore(new Blob([JSON.stringify(old)]));
  expect(d.settings.preferences).toEqual({
    demoEpisodesSeeded: true,
    separateEventIds: [],
  });
  d.settings.preferences.separateEventIds = [e.id];
  expect(await restore(await backup(d))).toEqual(d);
  for (const ids of [[uid()], [e.id, e.id]]) {
    const invalid = structuredClone(d);
    invalid.settings.preferences.separateEventIds = ids;
    await expect(restore(await backup(invalid))).rejects.toThrow();
  }
  remove(d, e.id);
  expect(validate(d).settings.preferences.separateEventIds).toEqual([]);
});

it("upgrades v8 without dropping preferences and round trips private translations per pet", async () => {
  const original = {
    ...data,
    files: [],
    settings: {
      ...data.settings,
      schemaVersion: 8,
      preferences: { separateEventIds: [e.id] },
    },
  };
  const journal = await restore(new Blob([JSON.stringify(original)]));
  expect(journal.settings.schemaVersion).toBe(11);
  expect(journal.settings.preferences).toEqual(original.settings.preferences);
  const item = { field: "drug", source: "測試藥品", english: "Sample product" };
  journal.pets[0]!.translations = [item];
  journal.settings.activePetId = p.id;
  journal.pets.push({ ...blankPet(), name: "Other" });
  const copy = await restore(await backup(journal));
  expect(copy.pets[0]!.translations).toEqual([item]);
  expect(copy.pets[1]!.translations).toBeUndefined();
  expect(copy.events).toEqual(journal.events);
  copy.pets[0]!.translations!.push(item);
  await expect(restore(await backup(copy))).rejects.toThrow();
});

it("migrates v9 without guessing a place and round trips per-pet history and fixed event locations", async () => {
  const d = await restore(
    new Blob([
      JSON.stringify({
        ...data,
        files: [],
        settings: { ...data.settings, schemaVersion: 9 },
      }),
    ]),
  );
  expect(d.settings.schemaVersion).toBe(11);
  expect(d.events[0]!.location).toBeUndefined();
  expect(d.pets[0]!.residences).toBeUndefined();
  const home = {
    country: "Canada",
    city: "Toronto",
    timezone: "America/Toronto",
    from: "2024-09-01",
  };
  d.pets[0]!.residences = [home];
  d.events[0]!.location = { country: "Taiwan", city: "Taipei" };
  const result = await restore(await backup(d));
  expect(result).toEqual(d);
  d.pets[0]!.residences.push({ ...home, city: "Ottawa" });
  await expect(restore(await backup(d))).rejects.toThrow();
});

it("migrates v10 without rewriting raw notes and keeps corrections out of shared originals", async () => {
  const raw = "吐了五次，前兩次是未消化食物，後兩次是液體";
  const corrected = raw.replace("後兩次", "後三次");
  const symptom = eventSchema.parse({
    ...e,
    notes: raw,
    details: {
      symptomType: "vomit",
      count: 5,
      phases: [
        { count: 2, content: "undigested" },
        { count: 3, content: "liquid" },
      ],
    },
  });
  const journal = await restore(
    new Blob([
      JSON.stringify({
        ...data,
        files: [],
        events: [symptom],
        settings: { ...data.settings, schemaVersion: 10 },
      }),
    ]),
  );
  expect(journal.settings.schemaVersion).toBe(11);
  expect(journal.events[0]).toEqual(symptom);
  for (const lang of ["zh-TW", "en"] as const) {
    const result = JSON.stringify(
      clinical(p, journal.events, [], lang, "quick", "2026-10-21"),
    );
    expect(result).not.toContain(raw);
    expect(result).toContain(
      lang === "en" ? "Conflicting note" : "請回日誌核對原文",
    );
  }
  journal.events[0] = eventSchema.parse({
    ...symptom,
    originalNote: raw,
    notes: corrected,
  });
  const copy = await restore(await backup(journal));
  expect(copy.events).toEqual(journal.events);
  expect(
    JSON.stringify(
      clinical(p, copy.events, [], "zh-TW", "quick", "2026-10-21"),
    ),
  ).toContain(corrected);
  expect(
    JSON.stringify(
      clinical(p, copy.events, [], "zh-TW", "quick", "2026-10-21"),
    ),
  ).not.toContain(raw);
});
