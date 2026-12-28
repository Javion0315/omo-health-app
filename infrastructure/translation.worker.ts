import { translateMedical } from "../domain/medicalTranslation";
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
  return marian(
    new Uint8Array(await asset("encoder.bin")),
    new Uint8Array(await asset("decoder.bin")),
    await file(
      "/semantic/v1/runtime.bin",
      "4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d",
    ),
    await json("tokenizer.json"),
    await json("tokenizer_config.json"),
  );
}
self.onmessage = async ({
  data,
}: {
  data: { field: string; source: string }[];
}) => {
  try {
    const translate = await init();
    for (const { field, source } of data)
      self.postMessage({
        value: medicalField(field)
          ? await translateMedical(field, source, translate)
          : await translate(source),
      });
  } catch {
    self.postMessage({ error: true });
  }
};
