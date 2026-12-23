import { test, expect } from "vitest";
import { inspectPatch } from "../../domain/visual";

function pixels(a: number[], b = a) {
  return Uint8ClampedArray.from(
    Array.from({ length: 100 }, (_, i) => (i % 2 ? a : b)).flat(),
  );
}
test("color statistics describe pixels only", () => {
  expect(inspectPatch(pixels([166, 28, 29, 255]), 10)).toEqual({
    tone: "red",
    red: true,
    textured: false,
  });
  expect(inspectPatch(pixels([147, 97, 50, 255]), 10)?.tone).toBe("brown");
  expect(inspectPatch(pixels([235, 196, 61, 255]), 10)?.tone).toBe("yellow");
  expect(inspectPatch(pixels([20, 18, 25, 255]), 10)?.tone).toBe("dark");
  expect(
    inspectPatch(pixels([1, 1, 1, 255], [240, 240, 240, 255]), 10)?.textured,
  ).toBe(true);
});
test("transparent and partial samples are not observations", () => {
  expect(inspectPatch(pixels([161, 23, 21, 0]), 10)).toBeUndefined();
  expect(inspectPatch(new Uint8ClampedArray(3), 10)).toBeUndefined();
});
test("a minority of red pixels can be flagged separately", () => {
  const data = pixels([238, 238, 238, 255]);
  data.set([200, 21, 30, 255, 200, 21, 30, 255]);
  expect(inspectPatch(data, 10)).toMatchObject({ tone: "light", red: true });
});
