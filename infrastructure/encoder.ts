import { Tokenizer } from "@huggingface/tokenizers";
import { env, InferenceSession, Tensor } from "onnxruntime-web/wasm";

export async function encoder(
  model: Uint8Array,
  wasm: ArrayBuffer,
  tokenizer: object,
  config: object,
) {
  env.wasm.numThreads = 1;
  env.wasm.wasmBinary = wasm;
  const session = await InferenceSession.create(model, {
    executionProviders: ["wasm"],
  });
  const tokens = new Tokenizer(tokenizer, config);
  return async (sentence: string) => {
    const { ids } = tokens.encode(sentence);
    if (ids.length > 128) return [];
    const feeds: Record<string, Tensor> = {};
    for (const input of session.inputNames) {
      const values =
        input === "input_ids"
          ? ids
          : ids.map(() => (input === "attention_mask" ? 1 : 0));
      feeds[input] = new Tensor("int64", BigInt64Array.from(values, BigInt), [
        1,
        ids.length,
      ]);
    }
    const output = await session.run(feeds);
    const hidden = output.last_hidden_state!;
    const width = hidden.dims[2]!;
    const vector: number[] = Array(width).fill(0);
    const data = hidden.data as Float32Array;
    for (let i = 0; i < data.length; i++)
      vector[i % width] = vector[i % width]! + data[i]!;
    const norm = Math.hypot(...vector);
    return vector.map((v) => v / norm);
  };
}
