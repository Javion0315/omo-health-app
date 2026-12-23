import type labels from "./vision-labels.json";
export type Look = keyof typeof labels;
export type Reference = { label: Look; values: number[] };
export function pixelsForClip(rgba: Uint8ClampedArray) {
  if (rgba.length !== 224 * 224 * 4) throw Error("Invalid image");
  const tensor = new Float32Array(3 * 224 * 224);
  const mean = [0.48145466, 0.4578275, 0.40821073];
  const std = [0.26862954, 0.26130258, 0.27577711];
  for (let i = 0; i < 224 * 224; i++) {
    for (let c = 0; c < 3; c++)
      tensor[c * 224 * 224 + i] = (rgba[i * 4 + c]! / 255 - mean[c]!) / std[c]!;
  }
  return tensor;
}
export function matchAppearance(
  embedding: Float32Array,
  refs: Reference[],
): Look {
  const norm = Math.hypot(...embedding);
  if (!norm) return "other";
  const scores = new Map<Look, number>();
  for (const { label, values } of refs) {
    if (values.length !== embedding.length) continue;
    const score = values.reduce((a, b, i) => a + b * embedding[i]!, 0) / norm;
    if (score > (scores.get(label) ?? -Infinity)) scores.set(label, score);
  }
  const [first, next] = [...scores].sort((a, b) => b[1] - a[1]);
  if (!first || !next || first[1] < 0.2 || first[1] - next[1] < 0.012)
    return "other";
  return first[0];
}
