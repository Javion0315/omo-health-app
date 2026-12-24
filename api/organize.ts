import cues from "../domain/cues.json" with { type: "json" };
import demo from "../domain/demo.json" with { type: "json" };
import { z } from "zod";
const input = z
  .array(
    z
      .array(
        z
          .number()
          .int()
          .min(0)
          .max(cues.length - 1),
      )
      .min(1)
      .max(24),
  )
  .min(1)
  .max(10);
const labels = [...demo.intents, "appetiteLoss"];
const pause = new Map<string, number>();
let minute = 0,
  requests = 0;
export default {
  async fetch(req: Request) {
    const reply = (status: number, data: object = {}) =>
      Response.json(data, {
        status,
        headers: { "Cache-Control": "private, no-store" },
      });
    if (req.method !== "POST") return reply(405);
    if (
      new URL(req.url).search ||
      req.headers.get("x-omo-consent") !== "once" ||
      req.headers.get("content-type") !== "application/json" ||
      (req.headers.has("sec-fetch-site") &&
        req.headers.get("sec-fetch-site") !== "same-origin")
    )
      return reply(400);
    const size = Number(req.headers.get("content-length"));
    if (!size || size > 2048) return reply(413);
    const raw = await req.text();
    if (raw.length > 2048) return reply(413);
    const parsed = input.safeParse(
      (() => {
        try {
          return JSON.parse(raw);
        } catch {
          return null;
        }
      })(),
    );
    if (!parsed.success) return reply(400);
    const key = process.env.GEMINI_API_KEY;
    if (!key || process.env.GEMINI_FREE_TIER_CONFIRMED !== "true")
      return reply(503);
    const current = Math.floor(Date.now() / 60000);
    if (minute !== current) {
      minute = current;
      requests = 0;
    }
    if (++requests > 12) return reply(429);
    const groups = parsed.data.map((ids) => ids.map((i) => cues[i]));
    for (const model of demo.models) {
      if ((pause.get(model) || 0) > Date.now()) continue;
      try {
        const res = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/" +
            model +
            ":generateContent",
          {
            method: "POST",
            redirect: "error",
            cache: "no-store",
            signal: AbortSignal.timeout(8000),
            headers: {
              "content-type": "application/json",
              "x-goog-api-key": key,
            },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text:
                        "Categorize each cat journal keyword group in order. Return one label per group. Use unknown for negation, multiple or unclear actions. No advice. " +
                        JSON.stringify(groups),
                    },
                  ],
                },
              ],
              generationConfig: {
                responseMimeType: "application/json",
                responseSchema: {
                  type: "ARRAY",
                  items: { type: "STRING", enum: labels },
                },
              },
            }),
          },
        );
        if (!res.ok) {
          if (![404, 408, 429, 500, 502, 503, 504].includes(res.status))
            return reply(503);
          pause.set(model, Date.now() + (res.status === 429 ? 60000 : 15000));
          continue;
        }
        const candidate = (await res.json()).candidates?.[0];
        if (candidate?.finishReason !== "STOP") return reply(503);
        const result = z
          .array(z.enum(labels))
          .length(groups.length)
          .safeParse(JSON.parse(candidate.content.parts.at(-1).text));
        if (result.success) return reply(200, { model, intents: result.data });
        return reply(503);
      } catch {
        pause.set(model, Date.now() + 15000);
      }
    }
    return reply(503);
  },
};
