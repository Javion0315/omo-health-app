import { safeBatch } from "../domain/geminiText.ts";
import { checkedDraft } from "../domain/translation.ts";

let pauseUntil = 0;
let windowStart = 0;
let count = 0;
function reply(status: number, translations?: string[]) {
  return Response.json(translations ? { translations } : {}, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
async function parse(req: Request) {
  const stream = req.body?.getReader();
  if (!stream) return;
  const bytes = new Uint8Array(4096);
  let length = 0;
  while (true) {
    const { value, done } = await stream.read();
    if (done) break;
    if (value.length + length > bytes.length) {
      await stream.cancel();
      return;
    }
    bytes.set(value, length);
    length += value.length;
  }
  return JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, length)),
  );
}
export default {
  async fetch(req: Request) {
    const url = new URL(req.url);
    if (req.method !== "POST") return reply(405);
    if (
      url.search ||
      req.headers.get("origin") !== url.origin ||
      req.headers.get("x-omo-translation") !== "reviewed" ||
      req.headers.get("content-type") !== "application/json" ||
      Number(req.headers.get("content-length")) > 4096
    )
      return reply(400);
    const texts: unknown = await parse(req).catch(() => null);
    if (!safeBatch(texts)) return reply(400);
    const key = process.env.GEMINI_API_KEY;
    if (!key || process.env.GEMINI_FREE_TIER_CONFIRMED !== "true")
      return reply(503);
    const now = Date.now();
    if (now - windowStart >= 60000) {
      windowStart = now;
      count = 0;
    }
    if (now < pauseUntil || ++count > 10) return reply(429);
    try {
      const res = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent",
        {
          method: "POST",
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(8000),
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [
                {
                  text: [
                    "Translate each Chinese caregiver observation independently into plain English for a veterinarian. Return one translation per item in order. Do not summarize or transfer details between items.",
                    "Name the observable action and its object, not a broader category or inferred cause. 舔毛 = licking the fur (not grooming), 抓癢 = scratching (not itching), 掉毛 = shedding, 乾嘔 = retching (not vomiting), 打噴嚏 = sneezing, 軟便 = soft stools (not diarrhea). Keep each action in combined observations.",
                    "Translate 吐 as vomiting in this context and 拉肚子 as diarrhea. Keep 傍晚 as early evening and 吃完…就 as immediately after eating, distinct from simply after eating. Preserve the food named. Repeat the symptom when it changes between times. Keep negative and positive clauses separate.",
                    "Use possible or seems for 好像. Use not very interested in eating for 不太想吃. Changes in drinking and eating describe intake, not availability.",
                    "Retain stated body sites, food type, appearance, frequency, onset, duration, changes and sequence including before vs after meals. Do not invent missing details. Preserve questions, uncertainty and which action each negation applies to. Distinguish appetite from food availability.",
                    "Use natural English such as 'licking the fur' or 'fur licking'. Keep a past observation within its stated time window. 一直 within a past interval means throughout that interval, not since then. Do not imply ongoing symptoms or habitual repetition unless explicitly stated.",
                    "Do not infer a calendar day. For a time of day alone use 'in the morning' or 'in the evening', never 'this morning' or 'last night' unless the corresponding day is explicit.",
                    "Use neutral phrasing when the subject is omitted. Never insert I, we, you or an implied human observer. No advice, diagnoses or explanations.",
                  ].join(" "),
                },
              ],
            },
            contents: [
              { role: "user", parts: [{ text: JSON.stringify(texts) }] },
            ],
            generationConfig: {
              responseMimeType: "application/json",
              responseSchema: { type: "ARRAY", items: { type: "STRING" } },
              maxOutputTokens: 2048,
            },
          }),
        },
      );
      if (res.status === 429) {
        pauseUntil =
          Date.now() +
          Math.max(
            60000,
            Math.min(
              3600000,
              (Number(res.headers.get("retry-after")) || 0) * 1000,
            ),
          );
        return reply(429);
      }
      if (!res.ok) return reply(503);
      const result = await res.json();
      const values: unknown = JSON.parse(
        result.candidates[0].content.parts.at(-1).text,
      );
      if (!Array.isArray(values) || values.length !== texts.length)
        return reply(502);
      return reply(
        200,
        values.map((v, i) =>
          typeof v === "string" && v.length <= 500
            ? checkedDraft(texts[i]!, v.trim())
            : "",
        ),
      );
    } catch {
      return reply(503);
    }
  },
};
