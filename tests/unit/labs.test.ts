import { it, expect } from "vitest";
import {
  reconcileLabs,
  parseLabs,
  labText,
  labHistory,
  difference,
  reportDay,
} from "../../domain/labs";
import { blankPet, eventSchema, uid, now } from "../../domain/model";
it("retains measured values, comparator, units, ranges and original rows", () => {
  const rows = parseLabs(
    "肌酸酐 1.40 mg/dL 0.8–2.4\nALT 38 U/L 12 - 89\nGLU <3.2 mmol/L 3.3 - 6.7\nID 123\nALT 20 15 10-100\nWBC 5.6 10^9/L 3-17",
  );
  expect(rows.map((r) => [r.name, r.value, r.unit, r.range])).toEqual([
    ["CREA", "1.40", "mg/dL", "0.8-2.4"],
    ["ALT", "38", "U/L", "12 - 89"],
    ["GLU", "<3.2", "mmol/L", "3.3 - 6.7"],
    ["WBC", "5.6", "10^9/L", "3-17"],
  ]);
  expect(reportDay("2025/1/4")).toBe("2025-01-04");
  expect(reportDay("2025/1/4 2025/1/5")).toBe("");
  expect(reportDay("2025-02-29")).toBe("");
});
it("compares only compatible values and preserves the existing visit field", () => {
  const pet = blankPet();
  const data = {
    sample: "Blood",
    method: "A",
    date: "2026-06-06",
    rows: parseLabs("ALT 40 U/L 10-90"),
  };
  expect(labText({ ...data, method: "a|b" })).toBe("");
  const entry = eventSchema.parse({
    id: uid(),
    category: "medical_visit",
    petId: pet.id,
    isDemo: false,
    createdAt: now(),
    updatedAt: now(),
    occurredAt: "2026-06-07",
    timezone: "UTC",
    notes: "",
    details: {
      clinicName: "Test Clinic",
      reason: "check",
      laboratoryResults: "Previous notes\n" + labText(data),
    },
  });
  const [row] = labHistory([entry]);
  expect(row?.date).toBe("2026-06-06");
  const b = { ...row!, date: "2026-04-01", value: "30" };
  expect(difference(row!, b)).toBe("+10");
  expect(difference({ ...row!, method: "" }, { ...b, method: "" })).toBe("");
  expect(difference(b, row!)).toBe("");
  for (const changed of [
    { method: "B" },
    { sample: "Urine" },
    { range: "" },
    { unit: "IU/L" },
    { value: "<20" },
    { clinic: "Other" },
    { date: row!.date },
  ])
    expect(difference(row!, { ...b, ...changed })).toBe("");
});
it("holds a dropped decimal for transcription and matches reordered tests", () => {
  const rows = reconcileLabs(
    "ALT 28 U/L 10-90\nGLU 855 mg/dL 70-120",
    "GLU 85.5 mg/dL 70-120\nALT 28 U/L 10 - 90",
  );
  expect(rows[0]?.value).toBe("28");
  expect(rows[1]).toMatchObject({ uncertain: true, value: "" });
  expect(
    labText({ date: "2025-01-01", method: "", sample: "Blood", rows }),
  ).toBe("");
});
