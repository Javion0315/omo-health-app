import "fake-indexeddb/auto";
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
import { report } from "../../domain/words";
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
  const r = JSON.stringify(report(p, [e], [f], "both"));
  expect(r).toContain("Vomiting");
  expect(r).toContain("原文");
  expect(r).toContain(e.id);
  expect(r).not.toContain(visit.id);
  expect(JSON.stringify(report(p, [visit], [f], "en"))).not.toContain("a.pdf");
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
          settings: { ...initial().settings, schemaVersion: 2 },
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
