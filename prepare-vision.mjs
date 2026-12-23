import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { Tokenizer } from "@huggingface/tokenizers";
import { env, InferenceSession, Tensor } from "onnxruntime-web/wasm";
import labels from "./domain/vision-labels.json" with { type: "json" };

const root = "public/semantic/clip-v1";
await mkdir(root, { recursive: true });
async function asset(file, sha) {
  const target = ".local-model/clip-" + file.split("/").pop();
  let data = await readFile(target).catch(() => null);
  if (!data) {
    const url =
      "https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/6b7c523703ae26e39be4b03774966f8571c7f523/" +
      file;
    const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
    if (!res.ok) throw Error(file + " HTTP " + res.status);
    data = Buffer.from(await res.arrayBuffer());
  }
  if (createHash("sha256").update(data).digest("hex") !== sha)
    throw Error("CLIP checksum " + file);
  await writeFile(target, data);
  return data;
}
const tokenizer = new Tokenizer(
  JSON.parse(
    (
      await asset(
        "tokenizer.json",
        "f7f3b7af117d467b58374797691a6438d3e6b9e9cef800dfd5dced7f697a90cd",
      )
    ).toString(),
  ),
  JSON.parse(
    (
      await asset(
        "tokenizer_config.json",
        "60ba2912bc6344c94bc16bbdec27fa1209409167b6f2fdf3cfe9e65462ea3967",
      )
    ).toString(),
  ),
);
await writeFile(
  root + "/vision.bin",
  await asset(
    "onnx/vision_model_quantized.onnx",
    "583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299",
  ),
);
env.wasm.numThreads = 1;
env.wasm.wasmBinary = Uint8Array.from(
  await readFile("public/semantic/v1/runtime.bin"),
).buffer;
const session = await InferenceSession.create(
  await asset(
    "onnx/text_model_quantized.onnx",
    "73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a",
  ),
  { executionProviders: ["wasm"] },
);
const vectors = [];
for (const [label, descriptions] of Object.entries(labels)) {
  for (const description of descriptions) {
    const { ids } = tokenizer.encode(description);
    const feeds = {};
    for (const name of session.inputNames)
      feeds[name] = new Tensor(
        "int64",
        BigInt64Array.from(ids, (x) => BigInt(name === "input_ids" ? x : 1)),
        [1, ids.length],
      );
    const output = await session.run(feeds);
    const values = Array.from(output.text_embeds.data);
    const norm = Math.hypot(...values);
    if (!norm || values.length !== 512) throw Error("Invalid CLIP reference");
    vectors.push({
      label,
      values: values.map((n) => Number((n / norm).toFixed(7))),
    });
  }
}
await writeFile(root + "/vectors.json", JSON.stringify(vectors));
console.log("CLIP reference vectors", vectors.length);
