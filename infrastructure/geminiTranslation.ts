import { genericPhrase, maxPhrases } from "../domain/geminiText";
import { checkedDraft } from "../domain/translation";

// Only the exact snapshot approved for this request may leave the device.
export async function translateSelection(
  selection: readonly string[],
  signal: AbortSignal,
  progress: (count: number) => void,
) {
  const texts = [...new Set(selection)];
  const result = new Map<string, string>();
  if (!texts.length || !texts.every(genericPhrase))
    return { result, state: "fallback" as const };
  for (let offset = 0; offset < texts.length; offset += maxPhrases) {
    const batch = texts.slice(offset, offset + maxPhrases);
    signal.throwIfAborted();
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(abort, 10000);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        redirect: "error",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "x-omo-translation": "reviewed",
        },
        body: JSON.stringify(batch),
      });
      if (res.status === 429) return { result, state: "quota" as const };
      if (!res.ok) throw Error();
      const { translations } = await res.json();
      signal.throwIfAborted();
      if (!Array.isArray(translations) || translations.length !== batch.length)
        throw Error();
      for (const [i, text] of batch.entries()) {
        const value = translations[i];
        if (
          typeof value === "string" &&
          value.length <= 500 &&
          checkedDraft(text, value)
        )
          result.set(text, value);
      }
      progress(offset + batch.length);
    } catch {
      signal.throwIfAborted();
      return { result, state: "fallback" as const };
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
    }
  }
  return {
    result,
    state:
      result.size === texts.length
        ? ("success" as const)
        : ("fallback" as const),
  };
}
