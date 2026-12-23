import { test, expect } from "vitest";
import { pixelsForClip, matchAppearance } from "../../domain/vision";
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
