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
import { Local, validate, initial, restore } from "../../infrastructure/repo";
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
    settings: { ...data.settings, schemaVersion: 1 },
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
    settings: { ...data.settings, schemaVersion: 1 },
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
    expect(stored.data.settings.schemaVersion).toBe(2);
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
