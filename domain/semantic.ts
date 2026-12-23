import type { Intent } from "./suggest";
type Reference = { intent: Intent | "unknown"; vector: number[] };
export function nearest(query: number[], refs: Reference[]) {
  if (!query.length) return;
  const scores = new Map<Reference["intent"], number>();
  for (const { intent, vector } of refs) {
    if (vector.length !== query.length) continue;
    const score = vector.reduce((sum, n, i) => sum + n * query[i]!, 0);
    if (score > (scores.get(intent) ?? 0)) scores.set(intent, score);
  }
  const [best, next] = [...scores].sort((a, b) => b[1] - a[1]);
  if (
    !best ||
    best[0] === "unknown" ||
    best[1] < 0.55 ||
    (next && best[1] - next[1] < 0.08)
  )
    return;
  return best[0];
}
