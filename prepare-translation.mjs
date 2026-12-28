import { translationAssets } from "./infrastructure/translationAssets.ts";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const revision = "39d480d52a9ea3065a1f117adfe4dbc55de10e6f";
const root = "public/semantic/translation/";
await mkdir(root, { recursive: true });
for (const [file, hash] of Object.entries(translationAssets)) {
  const remote =
    file === "encoder.bin"
      ? "onnx/encoder_model_quantized.onnx"
      : file === "decoder.bin"
        ? "onnx/decoder_model_merged_quantized.onnx"
        : file;
  let data = await readFile(root + file).catch(() => null);
  if (!data) {
    const response = await fetch(
      "https://huggingface.co/Xenova/opus-mt-zh-en/resolve/" +
        revision +
        "/" +
        remote,
      { signal: AbortSignal.timeout(180000) },
    );
    if (!response.ok) throw Error("Translation model download failed " + file);
    data = Buffer.from(await response.arrayBuffer());
  }
  if (createHash("sha256").update(data).digest("hex") !== hash)
    throw Error("Invalid translation asset " + file);
  if (!(await import("node:fs")).existsSync(root + file))
    await writeFile(root + file, data);
}
