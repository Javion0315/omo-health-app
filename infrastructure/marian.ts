import { Tokenizer } from "@huggingface/tokenizers";
import { env, InferenceSession, Tensor } from "onnxruntime-web/wasm";

// Marian OPUS-MT zh-en, quantized merged decoder. Cache attention across tokens.
export async function marian(
  enc: Uint8Array,
  dec: Uint8Array,
  runtime: ArrayBuffer,
  vocabulary: object,
  config: object,
) {
  env.wasm.numThreads = 1;
  env.wasm.wasmBinary = runtime;
  const encoder = await InferenceSession.create(enc);
  const decoder = await InferenceSession.create(dec);
  const tokens = new Tokenizer(vocabulary, config);
  const ids = (values: number[]) =>
    new Tensor("int64", BigInt64Array.from(values, BigInt), [1, values.length]);
  return async (input: string) => {
    if (input.length > 512) return "";
    const source = tokens.encode(input).ids;
    if (source.length > 256 || source.includes(1)) return "";
    const mask = ids(source.map(() => 1));
    const hidden = await encoder.run({
      input_ids: ids(source),
      attention_mask: mask,
    });
    const feed: Record<string, Tensor> = {
      encoder_attention_mask: mask,
      encoder_hidden_states: hidden.last_hidden_state!,
    };
    for (const key of decoder.inputNames)
      if (key.startsWith("past_key_values."))
        feed[key] = new Tensor("float32", new Float32Array(0), [1, 8, 0, 64]);
    const out: number[] = [];
    for (let i = 0; i < Math.min(320, source.length * 3 + 14); i++) {
      feed.input_ids = ids([out.at(-1) ?? 65000]);
      feed.use_cache_branch = new Tensor("bool", Uint8Array.of(i ? 1 : 0), [1]);
      const next = await decoder.run(feed);
      const scores = next.logits!.data as Float32Array;
      let best = 0;
      for (let j = 1; j < 65000; j++) if (scores[j]! > scores[best]!) best = j;
      if (best === 0) return tokens.decode(out).trim();
      if (best === 1) return "";
      out.push(best);
      for (const [name, tensor] of Object.entries(next)) {
        if (name.startsWith("present.") && (!i || name.includes(".decoder.")))
          feed[name.replace("present.", "past_key_values.")] = tensor;
      }
    }
    return "";
  };
}
