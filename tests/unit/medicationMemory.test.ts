import { expect, it } from "vitest";
import {
  linkedMedication,
  translationMemory,
} from "../../domain/medicationMemory";
import { blankPet, eventSchema, now, uid } from "../../domain/model";
import { clinical } from "../../domain/clinical";

const p = blankPet();
const linked = eventSchema.parse({
  id: uid(),
  petId: p.id,
  isDemo: false,
  category: "medication",
  occurredAt: "2025-04-20",
  timezone: "Asia/Taipei",
  createdAt: now(),
  updatedAt: now(),
  notes: "合成藥甲",
  details: { relatedEventIds: [uid()] },
});
const legacy = {
  field: "notes",
  source: linked.notes!,
  english: "Synthetic A",
};
const explicit = { ...legacy, field: "drug", english: "Updated A" };
it("reuses only unambiguous legacy linked medication translations", () => {
  expect([...translationMemory([legacy], [linked]).values()]).toEqual([
    { ...legacy, field: "drug" },
  ]);
  expect([...translationMemory([legacy, explicit], [linked]).values()]).toEqual(
    [explicit],
  );
  for (const rows of [
    [],
    [linked, { ...linked, details: {} }],
    [{ ...linked, notes: "合成藥甲 5 mg" }],
  ])
    expect([...translationMemory([legacy], rows).values()]).toEqual([legacy]);
});
it("keeps the name independent from doses without modifying the source", () => {
  const row = { ...linked, notes: "合成藥甲 2 mg 每日一次" };
  const report = clinical(
    p,
    [row],
    [],
    "en",
    "quick",
    "2025-04-21",
    (field, value) =>
      field === "drug" && value === explicit.source ? explicit.english : value,
  );
  expect(report.meds[0]![0]).toBe(explicit.english);
  expect(report.meds[0]![4]).toContain("2 mg 每日一次");
  expect(row.notes).toBe("合成藥甲 2 mg 每日一次");
});
it("keeps unrelated, ambiguous or negated notes intact", () => {
  for (const notes of [
    "未服用合成藥甲",
    "合成藥甲、合成藥乙",
    "停藥",
    "合成藥甲和合成藥乙",
    "no medication",
    "合成藥甲2mg",
  ])
    expect(linkedMedication({ ...linked, notes })).toBeUndefined();
  expect(
    linkedMedication({ ...linked, details: { drug: "合成藥乙" } }),
  ).toBeUndefined();
  expect(linkedMedication({ ...linked, details: {} })).toBeUndefined();
});
it("handles quick-entry medication labels and keeps the entire action", () => {
  for (const notes of [
    "餵藥 合成藥甲 2 mg",
    "用藥：合成藥甲",
    "服用了合成藥甲",
  ]) {
    expect(linkedMedication({ ...linked, details: {}, notes })).toEqual({
      name: "合成藥甲",
      rest: notes,
    });
  }
});
