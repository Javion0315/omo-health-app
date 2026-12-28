import { it, expect } from "vitest";
import { translateMedical } from "../../domain/medicalTranslation";
import {
  checkedDraft,
  eligible,
  displayTranslation,
} from "../../domain/translation";
import { reportEnglish } from "../../domain/reportEnglish";
it("uses breed names instead of literal translations", () => {
  expect(reportEnglish("breed", "布偶貓")).toBe("Ragdoll");
  expect(reportEnglish("breed", "米克斯")).toBe("Mixed breed");
  expect(reportEnglish("breed", "美短（銀虎斑）")).toBe(
    "American Shorthair, Silver tabby",
  );
  expect(reportEnglish("breed", "未知品種")).toContain("Original");
  expect(eligible("breed")).toBe(true);
  expect(eligible("prescriptions")).toBe(true);
});
it("rejects changes in numerical or negative statements", () => {
  expect(checkedDraft("吃了飯", "I ate dinner")).toBe("");
  expect(checkedDraft("重量 4kg", "Weight 4lb")).toBe("");
  expect(checkedDraft("沒有咳嗽", "Cough")).toBe("");
  expect(checkedDraft("沒有咳嗽", "No cough")).toBe("No cough");
  expect(checkedDraft("疑似腹瀉", "Diarrhea")).toBe("");
  expect(checkedDraft("重量 4 kg", "Weight 3 kg")).toBe("");
  expect(checkedDraft("重量 4 kg", "Weight 4 g")).toBe("");
});

it("keeps source text and literal ranges with a reviewable clinical translation", async () => {
  for (const k of [
    "drug",
    "prescriptions",
    "laboratoryResults",
    "imagingResults",
  ])
    expect(eligible(k)).toBe(true);
  const lab = "肌酸酐 <0.8 mg/dL (參考範圍 0.9–1.9)";
  const en = await translateMedical("laboratoryResults", lab, async () => {
    throw Error();
  });
  expect(en).toBe("Creatinine <0.8 mg/dL (Reference range 0.9–1.9)");
  expect(checkedDraft(lab, en)).toBe(en);
  expect(checkedDraft(lab, en.replace("<", ">"))).toBe("");
  expect(
    displayTranslation("laboratoryResults", lab, en, false, true),
  ).toContain("Original — " + lab);
  expect(displayTranslation("laboratoryResults", lab, en, true, true)).toBe(
    "AI draft — " + en,
  );
  expect(
    await translateMedical("prescriptions", "口服 2 mg", async () => ""),
  ).toBe("Oral 2 mg");
  expect(
    await translateMedical(
      "imagingResults",
      "未見異常",
      async () => "Abnormal",
    ),
  ).toBe("");
  expect(reportEnglish("treatments", "改用處方飼料,觀察ㄧ至二個月")).toContain(
    "1–2 months",
  );
  expect(reportEnglish("treatments", "改用處方糧觀察一至兩個月")).toContain(
    "1–2 months",
  );
});

it("resolves breed aliases without guessing breed from coat", () => {
  for (const name of [
    "美短銀虎斑",
    "銀虎斑美短",
    "美國短毛貓（銀色虎斑）",
    "美国短毛猫-银虎斑",
  ])
    expect(reportEnglish("breed", name)).toBe(
      "American Shorthair, Silver tabby",
    );
  expect(reportEnglish("breed", "銀虎斑")).toBe("Silver tabby");
  expect(reportEnglish("breed", "布偶")).toBe("Ragdoll");
  expect(reportEnglish("breed", "曼赤肯")).toBe("Munchkin");
  expect(reportEnglish("breed", "英國短毛貓（英短）")).toBe(
    "British Shorthair",
  );
  expect(reportEnglish("breed", "英短藍白")).toBe(
    "British Shorthair, Blue and white",
  );
});
