import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
const revision = "2c4055b12046f11709e9df2c122e59ffbdc2f900";
const files = [
  [
    "onnx/model_quantized.onnx",
    "66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc",
  ],
  [
    "tokenizer.json",
    "b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441",
  ],
  [
    "tokenizer_config.json",
    "3f5961b9ac86288cccdb97f32fb848d6187c78e1603958c53f3ea1f296b7d8a2",
  ],
];
const out = "public/semantic/v1";
await mkdir(out, { recursive: true });
for (const [file, expected] of files) {
  const path = ".local-model/" + file.split("/").pop();
  let data = await readFile(path).catch(() => null);
  if (!data) {
    const response = await fetch(
      "https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/" +
        revision +
        "/" +
        file,
      { signal: AbortSignal.timeout(120000) },
    );
    if (!response.ok) throw Error(file + " HTTP " + response.status);
    data = Buffer.from(await response.arrayBuffer());
  }
  if (createHash("sha256").update(data).digest("hex") !== expected)
    throw Error("Invalid model file " + file);
  await mkdir(".local-model", { recursive: true });
  await writeFile(path, data);
  if (file.startsWith("onnx/")) {
    await writeFile(out + "/part0.bin", data.subarray(0, 60000000));
    await writeFile(out + "/part1.bin", data.subarray(60000000));
  } else await writeFile(out + "/" + file, data);
  console.log("Verified", file, data.length);
}
import { encoder } from "./infrastructure/encoder.ts";
import references from "./domain/references.json" with { type: "json" };
const wasm = await readFile(
  "node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm",
);
await writeFile(out + "/runtime.bin", wasm);
const encode = await encoder(
  await readFile(".local-model/model_quantized.onnx"),
  Uint8Array.from(wasm).buffer,
  JSON.parse(await readFile(out + "/tokenizer.json", "utf8")),
  JSON.parse(await readFile(out + "/tokenizer_config.json", "utf8")),
);
const vectors = [];
for (const [intent, sentences] of Object.entries(references)) {
  for (const sentence of sentences)
    vectors.push({
      intent,
      vector: (await encode(sentence)).map((n) => Number(n.toFixed(6))),
    });
}
await writeFile(out + "/vectors.json", JSON.stringify(vectors));
console.log("Prepared", vectors.length, "synthetic reference vectors");
