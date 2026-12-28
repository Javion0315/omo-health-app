import { it, expect } from "vitest";
import {
  duplicateGroups,
  mergeDuplicates,
  mergeProblem,
  findDuplicates,
} from "../../domain/duplicates";
import { blankPet, uid, type EventRow, type FileRow } from "../../domain/model";
import { homeDrafts, homeEntries } from "../../domain/homeEntry";
const pet = { ...blankPet(), name: "Cedar" };
function rows(text = "2025/6/3 咳嗽兩次") {
  return homeEntries(
    homeDrafts(text, "2026-02-03T13:00", "zh-TW")[0]!,
    pet,
    "Asia/Taipei",
  );
}
const make = () => rows()[0]!;
it("compares the same pet and day, excluding self and different details", async () => {
  const row = make();
  const matches = (stored: EventRow) =>
    findDuplicates([[row]], [stored], [], []);
  expect(await matches(row)).toHaveLength(0);
  expect(
    await matches({ ...make(), notes: " " + row.notes + " " }),
  ).toMatchObject([{ exact: true }]);
  expect(await matches({ ...make(), petId: uid() })).toHaveLength(0);
  expect(await matches({ ...make(), occurredAt: "2025-06-04" })).toHaveLength(
    0,
  );
  expect(await matches({ ...make(), notes: "other" })).toHaveLength(0);
  expect(
    await matches({ ...make(), occurredAt: "2025-06-02T20:00:00.000Z" }),
  ).toMatchObject([{ exact: false }]);
  const changed = make();
  if (changed.category === "symptom") changed.details.count = 3;
  expect(await matches(changed)).toHaveLength(0);
  expect(await findDuplicates([[row], [make()]], [], [], [])).toMatchObject([
    { index: 1, prior: 0, exact: true },
  ]);
});
it("does not skip changed companions when visit IDs are regenerated", async () => {
  const v = () => rows("2025/6/3 到松林動物醫院初診，體重 4.2 kg，餵藥一次");
  const saved = v(),
    group = v();
  expect(group).toHaveLength(3);
  expect(await findDuplicates([group], saved, [], [])).toMatchObject([
    { exact: true },
  ]);
  const w = group[1]!;
  if (w.category === "weight") w.details.weightValue = 4.3;
  expect(await findDuplicates([group], saved, [], [])).toMatchObject([
    { exact: false },
  ]);
});
it("checks file bytes and document type without relying on filenames", async () => {
  const a = make(),
    b = make();
  function file(row: EventRow, text: string): FileRow {
    const blob = new Blob([text]);
    return {
      eventId: row.id,
      blob,
      filename: uid() + ".pdf",
      size: blob.size,
      mimeType: "application/pdf",
      documentType: "blood",
      id: uid(),
      isDemo: false,
      createdAt: row.createdAt,
    };
  }
  const matches = (f: FileRow) =>
    findDuplicates([[a]], [b], [file(b, "abc")], [f]);
  expect(await matches(file(a, "abc"))).toHaveLength(1);
  expect(
    await findDuplicates(
      [[a]],
      [a, b],
      [file(a, "old"), file(b, "abc")],
      [file(a, "abc")],
    ),
  ).toHaveLength(1);
  expect(await matches(file(a, "abd"))).toHaveLength(0);
  expect(
    await matches({ ...file(a, "abc"), documentType: "other" }),
  ).toHaveLength(0);
});

it("rewires existing episodes, exclusions, visits and attachments to the selected survivor", () => {
  const [v, w, m] = rows("2025/6/3 到松林動物醫院初診，體重 4.2 kg，餵藥一次");
  const keep = { ...v!, id: uid(), occurredAt: "2025-06-02T20:00:00.000Z" };
  const group = [keep, v!];
  const files = group.map((e) => ({ eventId: e.id, id: uid() }) as FileRow);
  const episodes = [
    {
      relatedEventIds: group.map((e) => e.id),
    } as import("../../domain/model").Episode,
  ];
  const d = {
    files,
    events: [...group, w!, m!],
    episodes,
    settings: { preferences: { separateEventIds: [v!.id] } },
  };
  expect(duplicateGroups(d.events)).toHaveLength(1);
  mergeDuplicates(d, pet.id, [keep.id, v!.id]);
  expect(d.events).toHaveLength(3);
  expect(d.events[0]?.occurredAt).toBe(keep.occurredAt);
  for (const row of [w, m])
    expect(row?.details).toMatchObject({ relatedEventIds: [keep.id] });
  expect(d.files.map((f) => f.eventId)).toEqual([keep.id, keep.id]);
  expect(d.episodes[0]?.relatedEventIds).toEqual([keep.id]);
  expect(d.settings.preferences.separateEventIds).toEqual([keep.id]);
});
it("refuses mismatched pets, changed fields, excessive files and conflicting weight links", () => {
  const a = make(),
    b = make();
  const d = {
    events: [a, b],
    episodes: [],
    files: [] as FileRow[],
    settings: { preferences: { separateEventIds: [] } },
  };
  const act = () => mergeDuplicates(d, pet.id, [a.id, b.id]);
  b.petId = uid();
  expect(act).toThrow();
  b.petId = a.petId;
  b.notes = "changed";
  expect(act).toThrow();
  b.notes = a.notes;
  d.files = Array.from({ length: 11 }, () => ({ eventId: a.id }) as FileRow);
  expect(act).toThrow();
  expect(d.events).toHaveLength(2);
  const w = () => rows("2025/6/3 到松林動物醫院初診，體重 4.2 kg")[1]!;
  expect(mergeProblem([w(), w()], 0)).toBe("links");
});

it("reviews a visit companion against standalone weight while preserving time, files and notes", async () => {
  const group = rows("2025/6/3 耳朵破皮 3.65kg (松林動物醫院)");
  const w = group[1]!;
  const old = {
    ...w,
    id: uid(),
    occurredAt: "2025-06-02T22:15:00.000Z",
    notes: "晨間測量",
    details: { ...w.details, relatedEventIds: [] },
  } as EventRow;
  const check = (saved: EventRow[]) => findDuplicates([group], saved, [], []);
  expect(await check([old])).toMatchObject([
    { weightMatch: true, reusable: true, exact: false },
  ]);
  expect(await check([old, { ...old, id: uid() }])).toMatchObject([
    { reusable: false },
  ]);
  expect(await check([{ ...old, petId: uid() }])).toHaveLength(0);
  expect(
    await check([
      {
        ...w,
        id: uid(),
        details: { ...w.details, relatedEventIds: [uid()] },
      } as EventRow,
    ]),
  ).toMatchObject([{ reusable: false }]);
  const d = {
    events: [old, ...group],
    episodes: [],
    files: [{ eventId: old.id } as FileRow],
    settings: { preferences: { separateEventIds: [] } },
  };
  expect(duplicateGroups(d.events)).toHaveLength(1);
  expect(mergeProblem([old, { ...w, notes: "其他備註" }], 0)).toBe("notes");
  mergeDuplicates(d, pet.id, [old.id, w.id]);
  expect(d.events).toHaveLength(2);
  expect(d.files[0]?.eventId).toBe(old.id);
  expect(old).toMatchObject({
    occurredAt: "2025-06-02T22:15:00.000Z",
    notes: "晨間測量",
    details: { relatedEventIds: [group[0]!.id] },
  });
});
