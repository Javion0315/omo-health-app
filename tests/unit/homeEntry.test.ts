import { it, expect } from "vitest";
import { homeDrafts, homeEntries, countMismatch } from "../../domain/homeEntry";
import { blankPet } from "../../domain/model";
const pet = { ...blankPet(), name: "Birch" };
const parse = (text: string) => homeDrafts(text, "2026-01-01T11:00", "zh-TW");
const save = (text: string) =>
  parse(text).flatMap((d) => homeEntries(d, pet, "UTC"));
it("keeps order, counts and linked records from the single input", () => {
  const [e] = save("吐了兩次，第一次是食物，第二次是水");
  expect(e?.details).toMatchObject({
    count: 2,
    phases: [
      { count: 1, content: "food" },
      { count: 1, content: "liquid" },
    ],
  });
  const [v, w, m] = save("到松林動物醫院初診，體重 4.2 kg，餵藥一次");
  expect(v?.details).toMatchObject({
    reason: "初診",
    clinicName: "松林動物醫院",
  });
  expect(w?.details).toMatchObject({
    weightValue: 4.2,
    relatedEventIds: [v?.id],
  });
  expect(m?.details).toMatchObject({ relatedEventIds: [v?.id] });
  expect(save("餵藥一次")[0]?.category).toBe("medication");
  expect(save("喝水三十毫升，咳嗽兩次").map((r) => r.details)).toMatchObject([
    { amount: 30, waterUnit: "ml" },
    { count: 2 },
  ]);
  expect(save("今天量體重 4.2 kg")[0]?.category).toBe("weight");
});
it("requires review for ambiguous or inconsistent statements", () => {
  for (const text of [
    "今天沒有嘔吐",
    "好像咳嗽兩次",
    "2026/01/01 初診",
    "吐了三次，第一次是食物，第二次是水",
  ])
    expect(() => save(text), text).toThrow();
  expect(countMismatch(parse("吐了三次，第一次是食物，第二次是水")[0]!)).toBe(
    true,
  );
  expect(parse(Array(11).fill("咳嗽一次").join("，"))).toHaveLength(0);
});

it("reads compact vaccine shorthand, labelled temperature and trailing clinic", () => {
  const [v] = parse("2025/6/3 第三劑四合一 體溫 38.6 松林動物醫院");
  expect(v).toMatchObject({
    kind: "medical_visit",
    date: "2025-06-03",
    when: "2025-06-03",
    clinic: "松林動物醫院",
    temperature: "38.6",
    reason: "第三劑四合一",
  });
  expect(parse("2025/6/3 初診 體溫 38–39 松林動物醫院")[0]?.temperature).toBe(
    "",
  );
  expect(parse("2025/6/3 初診 體溫 101°F 松林動物醫院")[0]?.temperature).toBe(
    "",
  );
});

it("keeps one date without a clock on a linked visit and weight", () => {
  const rows = save("2025/6/3 到松林動物醫院初診，體重 4.2 kg");
  expect(rows.map((r) => r.occurredAt)).toEqual(["2025-06-03", "2025-06-03"]);
  expect(rows[1]?.details).toMatchObject({ relatedEventIds: [rows[0]!.id] });
  expect(parse("昨晚咳嗽")[0]?.when).toBe("2025-12-31");
  expect(parse("2025/6/3 咳嗽，喝水 30 ml").map((d) => d.when)).toEqual([
    "2025-06-03",
    "2025-06-03",
  ]);
});

it("uses an unlisted topic and links a bare measurement to a clinic visit", () => {
  for (const line of [
    "耳朵破皮 3.65kg (松林動物醫院)",
    "耳朵破皮 ３.６５ 公斤（松林動物醫院）",
    "3.65 kg 耳朵破皮 松林動物醫院",
  ]) {
    const text = "2025/6/9 " + line;
    expect(parse(text)[0]).toMatchObject({
      kind: "medical_visit",
      when: "2025-06-09",
      clinic: "松林動物醫院",
      reason: "耳朵破皮",
      weight: "3.65",
      weightUnit: "kg",
      temperature: "",
    });
    const [visit, weight] = save(text);
    expect(visit?.notes).toBe(text);
    expect(weight?.details).toMatchObject({
      weightValue: 3.65,
      relatedEventIds: [visit?.id],
    });
  }
  for (const line of [
    "減少 1kg",
    "吃了 1kg",
    "耳朵破皮 3kg 4kg",
    "耳朵破皮 約 3kg",
    "餵了 50g",
  ]) {
    expect(parse(line + " (松林動物醫院)")[0]?.weight, line).toBe("");
  }
  expect(parse("耳朵破皮（松林動物醫院）")[0]?.reason).toBe("耳朵破皮");
});
