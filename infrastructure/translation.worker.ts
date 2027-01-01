import {
  localObservation,
  translateMedical,
} from "../domain/medicalTranslation";
import { medicalField } from "../domain/translation";
import { marian } from "./marian";
import { translationCache, translationAssets } from "./translationAssets";
async function init() {
  const cache = await caches.open(translationCache);
  async function file(path: string, hash: string) {
    const hit = await cache.match(path);
    const response =
      hit ??
      (await fetch(path, {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
      }));
    if (!response.ok) throw Error();
    const data = await response.arrayBuffer();
    const actual = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
      (b) => b.toString(16).padStart(2, "0"),
    ).join("");
    if (actual !== hash) {
      await cache.delete(path);
      throw Error();
    }
    if (!hit) await cache.put(path, new Response(data));
    return data;
  }
  const asset = (name: keyof typeof translationAssets) =>
    file("/semantic/translation/" + name, translationAssets[name]);
  const json = async (name: keyof typeof translationAssets) =>
    JSON.parse(new TextDecoder().decode(await asset(name)));
  // Pipeline small assets while the two model files load.
  const [encoder, decoder, runtime, vocabulary, config] = await Promise.all([
    asset("encoder.bin"),
    asset("decoder.bin"),
    file(
      "/semantic/v1/runtime.bin",
      "4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d",
    ),
    json("tokenizer.json"),
    json("tokenizer_config.json"),
  ]);
  return marian(
    new Uint8Array(encoder),
    new Uint8Array(decoder),
    runtime,
    vocabulary,
    config,
  );
}

// One inference at a time. Edits replace queued work without reloading ONNX.
type Job = { id: number; items: { field: string; source: string }[] };
let latest: Job | undefined;
let active = false;
let model: ReturnType<typeof init> | undefined;
const memo = new Map<string, string>();
async function translate(source: string) {
  const hit = memo.get(source);
  if (hit !== undefined) return hit;
  const value = await (await (model ??= init()))(source);
  if (memo.size >= 128) memo.delete(memo.keys().next().value!);
  memo.set(source, value);
  return value;
}
async function runJobs() {
  if (active) return;
  active = true;
  try {
    while (latest) {
      const job: Job = latest;
      for (const { field, source } of job.items) {
        const value = medicalField(field)
          ? await translateMedical(field, source, translate)
          : await localObservation(source, translate);
        if (job !== latest) break;
        self.postMessage({ id: job.id, value });
      }
      if (latest === job) latest = undefined;
    }
  } catch {
    self.postMessage({ error: true });
  } finally {
    active = false;
  }
}
self.onmessage = ({ data }: MessageEvent<Job>) => {
  latest = data;
  void runJobs();
};
