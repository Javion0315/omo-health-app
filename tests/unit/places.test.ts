import { expect, it } from "vitest";
import { blankPet, wall } from "../../domain/model";
import { presets, residence, suggestPlace } from "../../domain/places";
import { homeDrafts, homeEntries } from "../../domain/homeEntry";
it("uses the local move date, not the device timezone, and flags clinic conflicts", () => {
  const pet = {
    ...blankPet(),
    residences: [
      { ...presets[1]!, from: "2025-04-02" },
      { ...presets[0]!, from: "" },
    ],
  };
  expect(residence(pet, "2025-04-01T23:59")).toEqual(presets[0]);
  expect(residence(pet, "2025-04-02")?.city).toBe("多倫多");
  const draft = homeDrafts(
    "到松林動物醫院打疫苗",
    "2025-04-01T20:30",
    "zh-TW",
  )[0]!;
  const row = homeEntries(draft, pet, "Asia/Taipei")[0]!;
  const event = { ...row, location: { country: "台灣", city: "台北" } };
  expect(
    suggestPlace(pet, [event], "2025-06-01", "松林動物醫院", "").conflict,
  ).toBe(true);
  expect(suggestPlace(pet, [event], "2025-06-01", "", "").selected?.city).toBe(
    "多倫多",
  );
  expect(suggestPlace(pet, [event], "2025-06-01", "", "在台北").conflict).toBe(
    true,
  );
  expect(wall(row.occurredAt, row.timezone)).toBe(draft.when);
  expect(residence(blankPet(), "2025-04-02")).toBeUndefined();
});

import { fileDayHint, type HomeFile } from "../../domain/homeFiles";
it("suggests only unambiguous, valid file dates", () => {
  const files = (...names: string[]) =>
    names.map((filename) => ({ file: { filename } }) as HomeFile);
  expect(fileDayHint(files("IMG_20240501.jpg", "2024-05-01_notes.pdf"))).toBe(
    "2024-05-01",
  );
  expect(fileDayHint(files("IMG_20240230.jpg"))).toBeUndefined();
  expect(fileDayHint(files("20240102.jpg", "20240103.jpg"))).toBeUndefined();
});
