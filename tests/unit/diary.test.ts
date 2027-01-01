import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import api from "../../api/organize";
import { blankPet, uid, wall, utc } from "../../domain/model";
import {
  symptomDraft,
  drafts,
  clauses,
  entry,
  overview,
  recentSymptoms,
} from "../../domain/diary";
import { backup, restore, initial, validate } from "../../infrastructure/repo";
const cat = { ...blankPet(), name: "Test" };
const at = "2026-12-26T12:30";
const records = () =>
  drafts(
    clauses("早上八點吃了20克罐頭，過了十分鐘吐了兩次，半小時前喝水30ml"),
    at,
  ).map((d) => entry(d, cat, "UTC"));
it("creates separate reviewable observations and keeps reported counts distinct", () => {
  const events = records();
  expect(events.map((e) => e.occurredAt.slice(11, 16))).toEqual([
    "08:00",
    "08:10",
    "12:00",
  ]);
  expect(events.map((e) => e.details)).toEqual([
    { amount: 20, foodUnit: "g" },
    { symptomType: "vomit", count: 2 },
    { amount: 30, waterUnit: "ml" },
  ]);
  expect(recentSymptoms(events, at, "UTC")).toEqual([events[1]]);
  expect(overview(events, "zh-TW")).toContain("嘔吐紀錄 1");
  expect(overview(events, "en")).toContain("Vomiting entries: 1");
  expect(overview(events, "en")).toContain("08:10");
});
it("leaves vague times and negation for review", () => {
  const items = drafts(
    ["昨天咳了兩次", "沒有嘔吐", "中午食慾下降", "yesterday 08:15 drank 10 ml"],
    at,
  );
  expect(items[0]?.when).toBe("2026-12-25");
  expect(items[1]?.kind).toBe("unknown");
  expect(items[2]?.kind).toBe("appetiteLoss");
  expect(items[2]?.when).toBe("2026-12-25");
  expect(items[3]?.when).toBe("2026-12-25T08:15");
  expect(entry(items[0]!, cat, "UTC").occurredAt).toBe("2026-12-25");
});
it("migrates v3 and round trips separate profiles without cross-pet references", async () => {
  const old = initial();
  old.pets.push(cat);
  old.events = records();
  const data = await restore(
    new Blob([
      JSON.stringify({
        ...old,
        settings: { ...old.settings, schemaVersion: 3 },
      }),
    ]),
  );
  expect(data.settings.schemaVersion).toBe(11);
  const second = { ...blankPet(), name: "Two" };
  data.pets.push(second);
  expect(() => validate(data)).toThrow();
  data.settings.activePetId = second.id;
  const restored = await restore(await backup(data));
  expect(restored.pets).toEqual(data.pets);
  expect(restored.settings.activePetId).toBe(second.id);
  expect(restored.events.every((e) => e.petId === cat.id)).toBe(true);
  const visit = {
    ...data.events[0],
    id: uid(),
    category: "medical_visit",
    petId: second.id,
    details: {
      clinicName: "Test",
      reason: "Test",
      relatedEventIds: [data.events[1]!.id],
    },
  };
  expect(() =>
    validate({ ...data, events: [...data.events, visit] }),
  ).toThrow();
});
function post(data: unknown, agree = true) {
  const body = JSON.stringify(data);
  return api.fetch(
    new Request("https://example.test/api/organize", {
      method: "POST",
      body,
      headers: {
        "content-type": "application/json",
        "content-length": String(body.length),
        "x-omo-consent": agree ? "once" : "",
      },
    }),
  );
}
it("retires the derived observation endpoint even with legacy consent", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  try {
    for (const body of [[[1]], ["synthetic"]]) {
      const res = await post(body);
      expect(res.status).toBe(410);
      expect(res.headers.get("cache-control")).toContain("no-store");
    }
    expect(send).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
it("upgrades v4 cat profiles and rejects malformed avatars", async () => {
  const data = initial();
  data.pets.push(cat);
  const legacy = { ...data, settings: { ...data.settings, schemaVersion: 4 } };
  const result = await restore(new Blob([JSON.stringify(legacy)]));
  expect(result.settings.schemaVersion).toBe(11);
  expect(result.pets[0]?.avatar).toBe("tabby");
  for (const avatar of [
    "https://example.test/a.jpg",
    "data:image/svg+xml;base64,AAAA",
    "data:image/jpeg;base64,/9j/AA==",
    "data:image/jpeg;base64,/9j/" + "A".repeat(260000),
  ]) {
    await expect(
      restore(await backup({ ...data, pets: [{ ...cat, avatar }] })),
    ).rejects.toThrow();
  }
});
import { observation } from "../../domain/observationText";
import { suggest } from "../../domain/suggest";
import { handoff } from "../../domain/handoff";
it("retains reviewed phases across backup, upgrades 5 and rejects invalid totals", async () => {
  const data = initial();
  const old = await restore(
    new Blob([
      JSON.stringify({
        ...data,
        settings: { ...data.settings, schemaVersion: 5 },
      }),
    ]),
  );
  expect(old.settings.schemaVersion).toBe(11);
  const sample = "吐了四次，前兩次未消化的食物，後兩次就是汁";
  expect(suggest(sample)?.intent).toBe("vomit");
  const { total, phases } = observation(sample);
  expect(total).toBe(4);
  expect(phases).toEqual([
    { count: 2, content: "undigested" },
    { count: 2, content: "liquid" },
  ]);
  const event = records()[1]!;
  if (event.category !== "symptom") throw Error();
  event.details = { symptomType: "vomit", count: 4, phases };
  const converted = await restore(
    await backup({ ...old, pets: [cat], events: [event] }),
  );
  expect(handoff(converted.events[0]!)).toContain(
    "2 × 未消化食物 / Undigested food",
  );
  expect(handoff(event)).toContain("未記錄 / Not recorded");
  event.details.count = 5;
  expect(() => validate({ ...old, pets: [cat], events: [event] })).toThrow();
});
it("does not assign uncertain vomiting or infer counts from meals", () => {
  expect(suggest("也許吐了三次")).toBeUndefined();
  expect(suggest("She did not vomit")).toBeUndefined();
  expect(
    observation("Vomited twice after eating food, then drank 20 ml").phases,
  ).toEqual([]);
  expect(
    observation("Vomited four times, first two food, last three liquid.")
      .difference,
  ).toBe(-1);
});

import { clinical } from "../../domain/clinical";
import { groupEpisodes } from "../../domain/episodes";
it("uses the pet and local calendar day, respects manual exclusions and ambiguous visits", async () => {
  const e = records()[0]!;
  const weight = {
    ...e,
    category: "weight" as const,
    id: uid(),
    details: { weightValue: 4, unit: "kg" as const },
  };
  const visit = {
    ...e,
    category: "medical_visit" as const,
    id: uid(),
    details: { clinicName: "Test", reason: "Test", temperatureC: 38.1 },
  };
  const other = { ...visit, id: uid() };
  const group = (
    rows: Parameters<typeof groupEpisodes>[0],
    separate: string[] = [],
  ) => groupEpisodes(rows, [], separate, (k) => k);
  expect(group([weight, visit]).size).toBe(1);
  const day = weight.occurredAt.slice(0, 10);
  expect(
    group([
      { ...weight, occurredAt: day },
      { ...visit, occurredAt: day },
    ]).size,
  ).toBe(1);
  const vomit = records()[1]!;
  const dated = { ...vomit, id: uid(), occurredAt: day };
  expect(group([vomit, dated]).size).toBe(0);
  expect(handoff(dated)).toContain(day + " · UTC");
  const report = clinical(cat, [dated], [], "zh-TW", "quick", day);
  expect(report.history.join(" ")).toContain(day + "\n時間未記錄 UTC");
  expect(report.history.join(" ")).not.toContain("00:00");
  expect(group([weight, visit], [weight.id]).size).toBe(0);
  expect(group([weight, visit, other]).size).toBe(0);
  expect(group([weight, { ...visit, petId: uid() }]).size).toBe(0);
  expect(group([weight, { ...visit, timezone: "Pacific/Honolulu" }]).size).toBe(
    0,
  );
  const linked = {
    ...weight,
    details: { ...weight.details, relatedEventIds: [visit.id] },
  };
  expect(group([linked, visit, other]).size).toBe(1);
  const data = initial();
  const six = await restore(
    new Blob([
      JSON.stringify({
        ...data,
        settings: { ...data.settings, schemaVersion: 6 },
      }),
    ]),
  );
  expect(six.settings.schemaVersion).toBe(11);
  const result = await restore(
    await backup({ ...six, pets: [cat], events: [linked, visit] }),
  );
  expect(result.events).toEqual([linked, visit]);
  expect(() => validate({ ...six, pets: [cat], events: [linked] })).toThrow();
});

it("keeps ordinal order without treating the second occurrence as two", () => {
  expect(symptomDraft("吐了兩次，第一次是食物，第二次是水")).toEqual({
    kind: "vomit",
    count: 2,
    phases: [
      { count: 1, content: "food" },
      { count: 1, content: "liquid" },
    ],
  });
  expect(symptomDraft("吐了兩次，第一次是食物，第三次是水")).toBeUndefined();
  expect(symptomDraft("沒有吐，也沒有咳嗽")).toBeUndefined();
  expect(symptomDraft("可能咳嗽兩次")).toBeUndefined();
  expect(symptomDraft("咳嗽兩次又吐一次")).toBeUndefined();
  expect(symptomDraft("Coughed twice")).toMatchObject({
    kind: "cough",
    count: 2,
  });
});

it("preserves precise v7 entries and keeps unknown times absent through backup", async () => {
  const old = initial();
  old.pets.push(cat);
  old.settings.activePetId = cat.id;
  old.events = records();
  old.events[0]!.occurredAt = "2025-04-03T00:00:00.000Z";
  const data = await restore(
    new Blob([
      JSON.stringify({
        ...old,
        settings: { ...old.settings, schemaVersion: 7 },
      }),
    ]),
  );
  expect(data.events).toEqual(old.events);
  const day = "2025-04-03";
  const zone = "America/Toronto";
  const symptom = entry(
    { ...drafts(["咳嗽"], at)[0]!, kind: "cough", when: day },
    cat,
    zone,
  );
  data.events.push(symptom);
  const restored = await restore(await backup(data));
  expect(restored.events.at(-1)?.occurredAt).toBe(day);
  expect(wall(day, zone)).toBe(day);
  expect(utc(day, "Asia/Taipei")).toBe(day);
  expect(() => utc("2025-02-29", zone)).toThrow();
  expect(recentSymptoms([symptom], day + "T12:00", zone)).toEqual([]);
  expect(recentSymptoms(data.events, day, zone)).toEqual([]);
});
