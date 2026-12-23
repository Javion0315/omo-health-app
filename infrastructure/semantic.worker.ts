import { encoder } from "./encoder";
import { nearest } from "../domain/semantic";
import { modelCache, assets } from "./modelAssets";

async function load() {
  const cache = await caches.open(modelCache);
  async function loadFile(file: string) {
    const hit = await cache.match(file);
    if (hit) return hit;
    const response = await fetch(file, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
    });
    if (!response.ok) throw Error();
    await cache.put(file, response.clone());
    return response;
  }
  const [first, second, wasm, tokenizer, config, refs] = await Promise.all(
    assets.map(loadFile),
  );
  const model = await new Blob([
    await first!.blob(),
    await second!.blob(),
  ]).arrayBuffer();
  async function verify(data: ArrayBuffer, expected: string) {
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
    if (
      Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("") !==
      expected
    )
      throw Error();
  }
  const runtime = await wasm!.arrayBuffer();
  await verify(
    model,
    "66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc",
  );
  await verify(
    runtime,
    "4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d",
  );
  const embed = await encoder(
    new Uint8Array(model),
    runtime,
    await tokenizer!.json(),
    await config!.json(),
  );
  const references = await refs!.json();
  return async (text: string) => nearest(await embed(text), references);
}
const ready = load();
ready
  .then(() => self.postMessage({ ready: true }))
  .catch(() => self.postMessage({ error: true }));
self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ id: data.id, intent: await (await ready)(data.text) });
  } catch {
    self.postMessage({ error: true });
  }
};
