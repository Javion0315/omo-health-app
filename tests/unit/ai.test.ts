import { afterEach, expect, test, vi } from "vitest";
import demo from "../../domain/demo.json";
import { nearest } from "../../domain/semantic";
import { suggest } from "../../domain/suggest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.resetModules();
});
function request(index = 0, body?: string) {
  return new Request("https://example.org/api/demo?sample=" + index, {
    method: "POST",
    headers: { "x-omo-demo": "1" },
    body,
  });
}
function ok(intent: string) {
  return Response.json({
    candidates: [
      {
        finishReason: "STOP",
        content: { parts: [{ text: JSON.stringify(intent) }] },
      },
    ],
  });
}
function enable() {
  vi.stubEnv("GEMINI_API_KEY", "fake");
  vi.stubEnv("GEMINI_FREE_TIER_CONFIRMED", "true");
}
test("only fixed sample IDs can use the server, never free text", async () => {
  const { default: api } = await import("../../api/demo");
  const remote = vi.fn();
  vi.stubGlobal("fetch", remote);
  vi.stubEnv("GEMINI_FREE_TIER_CONFIRMED", "false");
  expect((await api.fetch(request())).status).toBe(503);
  enable();
  for (const bad of [
    request(0, "arbitrary note"),
    request(100),
    new Request("https://example.org/api/demo?sample=0&note=other", {
      method: "POST",
      headers: { "x-omo-demo": "1" },
    }),
  ])
    expect((await api.fetch(bad)).status).toBe(400);
  expect(remote).not.toHaveBeenCalled();
});
test("free model failover, cooldown, coalescing and recovery", async () => {
  enable();
  vi.useFakeTimers();
  const { default: api } = await import("../../api/demo");
  const remote = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(null, { status: 429, headers: { "retry-after": "120" } }),
    )
    .mockImplementation(async () => ok("vomit"));
  vi.stubGlobal("fetch", remote);
  const [result] = await Promise.all([
    api.fetch(request()),
    api.fetch(request()),
  ]);
  expect(await result.json()).toEqual({
    intent: "vomit",
    model: demo.models[1],
  });
  expect(result.headers.get("cache-control")).toContain("no-store");
  expect(remote).toHaveBeenCalledTimes(2);
  expect(remote.mock.calls[0]![1].body).toContain(demo.samples[0]);
  vi.advanceTimersByTime(70000);
  await api.fetch(request(1));
  expect(remote.mock.calls[2]![0]).toContain(demo.models[1]);
  vi.advanceTimersByTime(60000);
  await api.fetch(request(2));
  expect(remote.mock.calls[3]![0]).toContain(demo.models[0]);
});
test("rejects unsupported labels and exhausted models", async () => {
  enable();
  const { default: api } = await import("../../api/demo");
  const remote = vi
    .fn()
    .mockResolvedValueOnce(ok("not a category"))
    .mockImplementation(async () => new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", remote);
  expect((await api.fetch(request())).status).toBe(503);
  expect((await api.fetch(request(1))).status).toBe(503);
  expect(remote).toHaveBeenCalledTimes(3);
});
test("near ties and out of scope sentences have no semantic suggestion", () => {
  expect(
    nearest(
      [1, 0],
      [
        { intent: "vomit", vector: [1, 0] },
        { intent: "feeding", vector: [0.95, 0.31] },
      ],
    ),
  ).toBeUndefined();
  expect(
    nearest([1, 0], [{ intent: "unknown", vector: [1, 0] }]),
  ).toBeUndefined();
});
test.each([
  "Omo 今天吐了兩次",
  "今天早上把早餐全部吐出來了",
  "吃完飼料沒多久就全部吐回來",
  "早上吃的東西都被牠嘔出來了",
])("recognizes %s without downloading a model", (text) =>
  expect(suggest(text)?.intent).toBe("vomit"),
);
test("uncertain, contradictory and multi-event semantic matches stay manual", () => {
  expect(suggest("今天", "stool")).toBeUndefined();
  expect(suggest("今天既咳嗽又嘔吐", "cough")).toBeUndefined();
  expect(suggest("她今天便便水水的", "hydration")).toBeUndefined();
  expect(suggest("牠一下就把晚餐掃光了")).toBeUndefined();
  expect(suggest("牠一下就把晚餐掃光了", "feeding")?.intent).toBe("feeding");
});
