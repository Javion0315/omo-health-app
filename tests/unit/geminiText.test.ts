import { translateSelection } from "../../infrastructure/geminiTranslation";
import { afterEach, expect, test, vi } from "vitest";
import { genericPhrase, safeBatch } from "../../domain/geminiText";
const text = "之後還要檢查嗎？";
function request(data: unknown, consent = "reviewed") {
  return new Request("https://example.test/api/translate", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-omo-translation": consent,
      origin: "https://example.test",
    },
    body: JSON.stringify(data),
  });
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});
test("only short generic phrases pass both boundaries", () => {
  expect(safeBatch([text, "今天早上沒有嘔吐，但不太想吃東西。"])).toBe(true);
  for (const value of [
    "王小明今天早上嘔吐",
    "小花沒吃飯",
    "松林動物醫院",
    "王醫師",
    "台北市信義路",
    "2026/03/15",
    "0900123456",
    "test@example.com",
    "photo.jpg",
    "抗生素 2 mg",
    "嘔吐\n地址",
    "吃".repeat(101),
  ])
    expect(genericPhrase(value)).toBe(false);
  expect(safeBatch([text, text])).toBe(false);
});
test("requires reviewed selection and free-tier guard, sends no metadata", async () => {
  const api = (await import("../../api/translate")).default;
  const send = vi.fn().mockResolvedValue(
    Response.json({
      candidates: [
        {
          content: {
            parts: [
              { text: JSON.stringify(["Will another check be needed?"]) },
            ],
          },
        },
      ],
    }),
  );
  vi.stubGlobal("fetch", send);
  vi.stubEnv("GEMINI_API_KEY", "synthetic-key");
  vi.stubEnv("GEMINI_FREE_TIER_CONFIRMED", "false");
  expect((await api.fetch(request([text]))).status).toBe(503);
  vi.stubEnv("GEMINI_FREE_TIER_CONFIRMED", "true");
  for (const req of [
    request([text], ""),
    request({ texts: [text], file: "test.jpg" }),
    request([text, "王醫師"]),
    request(["a".repeat(4097)]),
  ])
    expect((await api.fetch(req)).status).toBe(400);
  expect(send).not.toHaveBeenCalled();
  const res = await api.fetch(request([text]));
  expect(await res.json()).toEqual({
    translations: ["Will another check be needed?"],
  });
  expect(res.headers.get("cache-control")).toContain("no-store");
  expect(JSON.parse(send.mock.calls[0]![1].body).contents[0].parts).toEqual([
    { text: JSON.stringify([text]) },
  ]);
});
test("quota pauses calls and never retries another provider", async () => {
  const api = (await import("../../api/translate")).default;
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 429 }));
  vi.stubGlobal("fetch", send);
  vi.stubEnv("GEMINI_API_KEY", "synthetic");
  vi.stubEnv("GEMINI_FREE_TIER_CONFIRMED", "true");
  for (let i = 0; i < 2; i++)
    expect((await api.fetch(request([text]))).status).toBe(429);
  expect(send).toHaveBeenCalledTimes(1);
});

const phrases = ["今天", "昨天", "早上", "晚上", "下午"].flatMap((when) =>
  ["吃飯", "喝水", "玩耍", "睡覺", "走路"].map((action) => when + action),
);
function batchResponse(_url: unknown, init: RequestInit) {
  const data = JSON.parse(String(init.body)) as string[];
  return Promise.resolve(
    Response.json({ translations: data.map(() => "Example") }),
  );
}
test("one approval sends distinct, validated batches in order", async () => {
  const send = vi.fn(batchResponse);
  vi.stubGlobal("fetch", send);
  const progress = vi.fn();
  const result = await translateSelection(
    [...phrases, phrases[0]!],
    new AbortController().signal,
    progress,
  );
  expect(result.state).toBe("success");
  expect([...result.result.keys()]).toEqual(phrases);
  expect(progress.mock.calls).toEqual([[12], [24], [25]]);
  expect(
    send.mock.calls.flatMap(([, init]) => JSON.parse(String(init.body))),
  ).toEqual(phrases);
});
test("quota keeps the completed translations and stops subsequent requests", async () => {
  const send = vi
    .fn(batchResponse)
    .mockImplementationOnce(batchResponse)
    .mockResolvedValueOnce(new Response(null, { status: 429 }));
  vi.stubGlobal("fetch", send);
  const { state, result } = await translateSelection(
    phrases,
    new AbortController().signal,
    vi.fn(),
  );
  expect(state).toBe("quota");
  expect([...result.keys()]).toEqual(phrases.slice(0, 12));
  expect(send).toHaveBeenCalledTimes(2);
});
test("validate the whole snapshot before sending and stop on changed consent", async () => {
  const send = vi.fn(batchResponse);
  vi.stubGlobal("fetch", send);
  const controller = new AbortController();
  await translateSelection([...phrases, "Maple"], controller.signal, vi.fn());
  expect(send).not.toHaveBeenCalled();
  await expect(
    translateSelection(phrases, controller.signal, () => controller.abort()),
  ).rejects.toThrow();
  expect(send).toHaveBeenCalledTimes(1);
});
