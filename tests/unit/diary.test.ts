import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import api from "../../api/organize";
import { blankPet, uid } from "../../domain/model";
import {
  drafts,
  clauses,
  keywords,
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
    ["cough", "vomit"],
  );
  expect(items[0]?.when).toBe("");
  expect(items[1]?.kind).toBe("unknown");
  expect(items[2]?.kind).toBe("appetiteLoss");
  expect(items[2]?.when).toBe("");
  expect(items[3]?.when).toBe("2026-12-25T08:15");
  expect(() => entry(items[0]!, cat, "UTC")).toThrow();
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
  expect(data.settings.schemaVersion).toBe(5);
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
it("only allows keyword IDs with consent and switches models after quota errors", async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(
      Response.json({
        candidates: [
          { finishReason: "STOP", content: { parts: [{ text: '["vomit"]' }] } },
        ],
      }),
    );
  vi.stubGlobal("fetch", send);
  vi.stubEnv("GEMINI_API_KEY", "test");
  vi.stubEnv("GEMINI_FREE_TIER_CONFIRMED", "true");
  try {
    const ids = keywords("Nova 08:00 吐了2次");
    expect(await post([ids], false)).toHaveProperty("status", 400);
    expect(await post([["Nova"]])).toHaveProperty("status", 400);
    expect(await post([[99999]])).toHaveProperty("status", 400);
    expect(send).not.toHaveBeenCalled();
    const res = await post([ids]);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect((await res.json()).intents).toEqual(["vomit"]);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0]![1].body).not.toMatch(/Nova|08:00/);
    expect(send.mock.calls[0]![0]).not.toEqual(send.mock.calls[1]![0]);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

it("upgrades v4 cat profiles and rejects malformed avatars", async () => {
  const data = initial();
  data.pets.push(cat);
  const legacy = { ...data, settings: { ...data.settings, schemaVersion: 4 } };
  const result = await restore(new Blob([JSON.stringify(legacy)]));
  expect(result.settings.schemaVersion).toBe(5);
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
