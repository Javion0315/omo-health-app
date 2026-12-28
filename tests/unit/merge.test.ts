import { test, expect } from "vitest";
import { mergePrivate } from "../../domain/merge";
import { legacyJournal } from "../../domain/legacy";
import { initial, validate } from "../../infrastructure/repo";
import { blankPet } from "../../domain/model";
test("legacy visits retain local time, uncertainty and counts; merge cannot duplicate IDs", () => {
  const before = initial();
  before.pets = [{ ...blankPet(), name: "Kit" }];
  const imported = {
    ...initial(),
    ...legacyJournal([
      {
        id: 1,
        pet: "Kit",
        when: "2025-01-17T02:00",
        zone: "America/Toronto",
        kind: "visit",
        first: 1,
        last: 2,
        detail: "example",
        food: "",
        shared: true,
      },
    ]),
  };
  const row = validate(imported).events[0]!;
  expect(row.occurredAt).toBe("2025-01-17T07:00:00.000Z");
  expect(row.notes).toContain("Episodes · 3");
  expect(row.notes).toContain("Unknown");
  const pairs = new Map([[imported.pets[0]!.id, before.pets[0]!.id]]);
  const after = validate(mergePrivate(before, imported, pairs));
  expect(after.events[0]!.id).toBe(row.id);
  expect(after.events[0]!.petId).toBe(before.pets[0]!.id);
  expect(before.events).toHaveLength(0);
  expect(() => validate(mergePrivate(after, imported, pairs))).toThrow();
  expect(validate(mergePrivate(before, imported, new Map())).pets).toHaveLength(
    2,
  );
});
