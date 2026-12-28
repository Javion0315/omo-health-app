import { test, expect } from "vitest";
import {
  pixelsForClip,
  matchAppearance,
  rankAppearance,
  reviewAppearance,
  type Appearance,
} from "../../domain/vision";
test("rejects ambiguous and empty embeddings", () => {
  const refs = [
    { label: "food" as const, values: [1, 0] },
    { label: "red" as const, values: [0, 1] },
  ];
  expect(matchAppearance(new Float32Array([1, 1]), refs)).toBe("other");
  expect(matchAppearance(new Float32Array([0, 0]), refs)).toBe("other");
  expect(matchAppearance(new Float32Array([1, 0]), refs)).toBe("food");
  expect(matchAppearance(new Float32Array([0, 1]), refs)).toBe("red");
});
test("normalizes RGB channels in planar order and validates dimensions", () => {
  expect(() => pixelsForClip(new Uint8ClampedArray(12))).toThrow();
  const data = new Uint8ClampedArray(224 * 224 * 4);
  data.set([255, 0, 0, 255]);
  const tensor = pixelsForClip(data);
  expect(tensor[0]).toBeCloseTo((1 - 0.48145466) / 0.26862954);
  expect(tensor[224 * 224]).toBeCloseTo(-0.4578275 / 0.26130258);
});

test("only resolve ambiguous leads with two independently agreeing views", async () => {
  const refs = [
    { label: "foam" as const, values: [1, 0] },
    { label: "other" as const, values: [0, 1] },
  ];
  const initial = rankAppearance(new Float32Array([1.01, 1]), refs);
  expect(initial).toEqual({ look: "other", candidate: "foam" });
  const foam = { look: "foam" as const };
  const run = (...results: Appearance[]) =>
    reviewAppearance(async () => results.shift());
  expect(await run(initial, foam, foam)).toEqual({
    look: "foam",
    zoomed: true,
  });
  expect(await run(initial, foam, { look: "red" })).toEqual(initial);
  expect(await run(initial, foam, initial)).toEqual(initial);
  expect(await run(initial, foam)).toBeUndefined();
  expect(await run({ look: "other" }, foam, foam)).toEqual({ look: "other" });
  expect(await run({ look: "red" }, foam, foam)).toEqual({ look: "red" });
  expect(rankAppearance(new Float32Array([1, 1.01]), refs)).toEqual({
    look: "other",
  });
});
