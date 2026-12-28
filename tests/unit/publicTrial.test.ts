import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { publicTrial } from "../../infrastructure/publicTrial";
import { Local } from "../../infrastructure/repo";
import { uid } from "../../domain/model";
import type { Card } from "../../infrastructure/vault";
function item(text: string, category: Card["category"], bundle?: string): Card {
  return {
    id: uid(),
    pet: "Fern",
    time: "2025-04-08T06:30:00.000Z",
    zone: "Asia/Taipei",
    category,
    bundle,
    text,
    files: [],
  };
}
it("uses approved fields only, preserving bundles and isolating edits", async () => {
  const group = uid();
  const cards = [
    item("Case\n2025-04-08 · 已結束\n體重 — 4300\n單位 — g", "weight", group),
    item(
      "Case\nClinic — Pine\nReason — Follow up\nTemperature (°C) — 38.4",
      "medical_visit",
      group,
    ),
  ];
  const { data } = publicTrial(cards);
  expect(data.episodes[0]).toMatchObject({ title: "Case", status: "closed" });
  expect(data.episodes[0]!.relatedEventIds).toHaveLength(2);
  expect(data.events[0]!.details).toEqual({ weightValue: 4300, unit: "g" });
  expect(data.events[1]!.details).toMatchObject({
    clinicName: "Pine",
    reason: "Follow up",
    temperatureC: 38.4,
  });
  expect(data.events[0]!.id).not.toBe(cards[0]!.id);
  const a = new Local(true),
    b = new Local(true);
  await a.replace(data);
  await b.replace(data);
  await a.delete(data.events[0]!.id);
  expect((await a.read()).events).toHaveLength(1);
  expect((await b.read()).events).toHaveLength(2);
  await a.replace(publicTrial(cards).data);
  expect((await a.read()).events).toHaveLength(2);
  await expect(a.display(() => [])).rejects.toThrow("invalid");
});
it("never restores private fields, invented measurements or built-in cases", () => {
  expect(publicTrial([]).data.pets).toEqual([]);
  const card = item("Details withheld", "weight");
  const { data, originals } = publicTrial([
    card,
    item("Only an approved note", "medical_visit"),
  ]);
  expect(data.events[0]!.category).toBe("other");
  expect(originals.get(data.events[0]!.id)).toBe(card.text);
  expect(data.events[1]!.details).toMatchObject({
    clinicName: "未公開 / Not shared",
  });
  expect(data.pets[0]!.birthDate).toBe("");
});

it("handles shared standalone titles and keeps redacted episode status unknown", () => {
  const { data, missingStatus } = publicTrial([
    item("體重 · 4.25 kg", "weight"),
    item("Visit\nClinic — Pine", "medical_visit", uid()),
  ]);
  expect(data.events[0]!.details).toEqual({ weightValue: 4.25, unit: "kg" });
  expect(missingStatus.has(data.episodes[0]!.id)).toBe(true);
});

it("merges only approved profile fields and supports a profile without events", () => {
  const p = {
    name: "Fern",
    breed: "Synthetic",
    sex: "female" as const,
    allergies: "never show",
    medicalHistory: "never show",
  };
  const only = publicTrial([], [p]).data;
  expect(only.pets).toHaveLength(1);
  expect(only.pets[0]).toMatchObject({
    name: "Fern",
    breed: "Synthetic",
    sex: "female",
    birthDate: "",
    allergies: "",
    medicalHistory: "",
    avatar: "tabby",
  });
  const both = publicTrial([item("Sample", "other")], [p]).data;
  expect(both.pets).toHaveLength(1);
  expect(both.pets[0]!.id).toEqual(both.events[0]!.petId);
  expect(publicTrial([item("Sample", "other")]).data.pets[0]!.breed).toBe("");
});

it("projects date-only public cards without inventing a clock", () => {
  const bundle = uid();
  const cards = [
    item("Case\nClinic — Pine\nReason — Follow up", "medical_visit", bundle),
    item("Case\n體重 — 4300\n單位 — g", "weight", bundle),
  ].map((c) => ({ ...c, time: "2025-04-08" }));
  const { data } = publicTrial(cards);
  expect(data.events.map((e) => e.occurredAt)).toEqual([
    "2025-04-08",
    "2025-04-08",
  ]);
  expect(data.episodes[0]?.startDate).toBe("2025-04-08");
});
