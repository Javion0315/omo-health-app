import demo from "../domain/demo.json" with { type: "json" };

type Result = { model: string; intent: string };
const pause = new Map<string, number>();
const pending = new Map<number, Promise<Result | null>>();
const recent = new Map<number, { until: number; result: Result | null }>();

async function classify(index: number, key: string): Promise<Result | null> {
  for (const model of demo.models) {
    if ((pause.get(model) ?? 0) > Date.now()) continue;
    try {
      const response = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/" +
          model +
          ":generateContent",
        {
          method: "POST",
          redirect: "error",
          cache: "no-store",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key,
          },
          signal: AbortSignal.timeout(8000),
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text:
                      "Classify this synthetic cat diary sentence into one label. Use unknown for ambiguous, negated or multiple events. No medical interpretation. Sentence: " +
                      demo.samples[index],
                  },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: "application/json",
              responseSchema: { type: "STRING", enum: demo.intents },
            },
          }),
        },
      );
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) return null;
        if (![404, 408, 429, 500, 502, 503, 504].includes(response.status))
          return null;
        const retry = response.headers.get("retry-after");
        const delay =
          retry && /^\d+$/.test(retry)
            ? Number(retry) * 1000
            : Date.parse(retry ?? "") - Date.now();
        pause.set(
          model,
          Date.now() +
            Math.max(response.status === 429 ? 60000 : 15000, delay || 0),
        );
        continue;
      }
      const candidate = (await response.json()).candidates?.[0];
      if (candidate?.finishReason !== "STOP") return null;
      const intent: unknown = JSON.parse(candidate.content.parts.at(-1).text);
      if (typeof intent === "string" && demo.intents.includes(intent))
        return { model, intent };
      return null;
    } catch {
      pause.set(model, Date.now() + 15000);
    }
  }
  return null;
}
function lookup(index: number, key: string) {
  const saved = recent.get(index);
  if (saved && saved.until > Date.now()) return saved.result;
  const current = pending.get(index);
  if (current) return current;
  const request = classify(index, key)
    .then((result) => {
      recent.set(index, {
        result,
        until: Date.now() + (result ? 60000 : 10000),
      });
      return result;
    })
    .finally(() => pending.delete(index));
  pending.set(index, request);
  return request;
}
export default {
  async fetch(req: Request) {
    const reply = (status: number, data: object = {}) =>
      Response.json(data, {
        status,
        headers: { "Cache-Control": "private, no-store" },
      });
    if (req.method !== "POST") return reply(405);
    const url = new URL(req.url);
    const sample = url.searchParams.get("sample");
    if (
      req.headers.get("x-omo-demo") !== "1" ||
      (req.body !== null && !(await req.body.getReader().read()).done) ||
      !sample ||
      url.search !== "?sample=" + sample ||
      !/^\d$/.test(sample) ||
      !demo.samples[Number(sample)]
    )
      return reply(400);
    const key = process.env.GEMINI_API_KEY;
    if (!key || process.env.GEMINI_FREE_TIER_CONFIRMED !== "true")
      return reply(503);
    const result = await lookup(Number(sample), key);
    return result ? reply(200, result) : reply(503);
  },
};
