import { env, InferenceSession, Tensor } from "onnxruntime-web/wasm";
import {
  matchAppearance,
  pixelsForClip,
  type Reference,
} from "../domain/vision";

async function modelFile(name: string, hash?: string) {
  const url = "/semantic/" + name;
  const cache = await caches.open("omo-vision-v1").catch(() => undefined);
  const hit = await cache?.match(url);
  const response =
    hit ??
    (await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
    }));
  if (!response.ok) throw Error();
  const data = await response.arrayBuffer();
  if (hash) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
    if (
      Array.from(digest, (x) => x.toString(16).padStart(2, "0")).join("") !==
      hash
    ) {
      await cache?.delete(url);
      throw Error();
    }
  }
  if (!hit) await cache?.put(url, new Response(data)).catch(() => undefined);
  return data;
}
async function load() {
  const [model, runtime, refs] = await Promise.all([
    modelFile(
      "clip-v1/vision.bin",
      "583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299",
    ),
    modelFile(
      "v1/runtime.bin",
      "4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d",
    ),
    modelFile("clip-v1/vectors.json"),
  ]);
  const vectors: Reference[] = JSON.parse(new TextDecoder().decode(refs));
  env.wasm.numThreads = 1;
  env.wasm.wasmBinary = runtime;
  const session = await InferenceSession.create(new Uint8Array(model), {
    executionProviders: ["wasm"],
  });
  return async (rgba: Uint8ClampedArray) => {
    const tensor = new Tensor("float32", pixelsForClip(rgba), [1, 3, 224, 224]);
    const output = await session.run({ pixel_values: tensor });
    return matchAppearance(output.image_embeds!.data as Float32Array, vectors);
  };
}
let ready: ReturnType<typeof load> | undefined;
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try {
      ready ??= load();
      const look = await (await ready)(data.rgba);
      self.postMessage({ id: data.id, look });
    } catch {
      ready = undefined;
      self.postMessage({ id: data.id, error: true });
    }
  });
};
