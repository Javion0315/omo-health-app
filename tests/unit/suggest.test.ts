import { expect, test } from "vitest";
import { suggest } from "../../domain/suggest";

test.each([
  ["早餐後嘔吐兩次", "vomit"],
  ["Vomited twice after breakfast", "vomit"],
  ["晚上一直咳嗽", "cough"],
  ["Drank water at noon", "hydration"],
  ["早上量體重 4.6 kg", "weight"],
  ["今天尿尿", "urine"],
  ["早上排便一次", "stool"],
  ["剛才打噴嚏", "sneeze"],
  ["今天拉肚子", "diarrhea"],
  ["剛吃了罐頭", "feeding"],
  ["整天躲起來", "behavior"],
])("suggests a category for %s", (input, intent) => {
  expect(suggest(input)?.intent).toBe(intent);
});
test.each([
  "",
  "今天",
  "兩次",
  "kg",
  "嘔吐和咳嗽",
  "沒有嘔吐",
  "didn't vomit",
  "no coughing",
  "喝水量和活動量",
  "12345",
])("abstains for %s", (input) => {
  expect(suggest(input)).toBeUndefined();
});
test("only suggests the type, even when the note contains numbers", () => {
  expect(suggest("嘔吐兩次")?.details).toEqual({ symptomType: "vomit" });
  expect(suggest("體重 5 kg")?.details).toEqual({});
});

import { clauses, drafts, measurements } from "../../domain/diary";
test("explicit cough and sneeze cues override conflicting neighbours", () => {
  expect(suggest("小貓剛哈啾兩聲", "diarrhea")?.intent).toBe("sneeze");
  expect(suggest("My cat coughed twice", "vomit")?.intent).toBe("cough");
  expect(suggest("咳個不停", "vomit")?.intent).toBe("cough");
  expect(suggest("沒有一直咳", "vomit")).toBeUndefined();
  expect(suggest("He had loose stools", "stool")?.intent).toBe("diarrhea");
  expect(suggest("有喝水也打了噴嚏")).toBeUndefined();
});
test("carries only compatible quantities and units", () => {
  expect(measurements("體重４．１５公斤", "weight")).toMatchObject({
    amount: "4.15",
    unit: "kg",
  });
  expect(measurements("Water intake 0.2 L", "hydration")).toMatchObject({
    amount: "0.2",
    unit: "L",
  });
  expect(measurements("ate 1.5 cans", "feeding")).toMatchObject({
    amount: "1.5",
    unit: "can",
  });
  expect(measurements("coughed twice", "cough").count).toBe("2");
  expect(measurements("打了三次噴嚏", "sneeze").count).toBe("3");
  for (const phrase of [
    "瘦了200克",
    "體重 3 到 4 kg",
    "weight .5 kg",
    "大概4公斤",
    "4公斤或5公斤",
    "up 2 lb",
    "體重 320 ml",
    "4,100 g",
    "比昨天少 500g",
    "體重 4.5",
  ]) {
    expect(measurements(phrase, "weight").amount, phrase).toBe("");
  }
  expect(measurements("咳了兩三次", "cough").count).toBe("");
  expect(suggest("吐了2到3次")).toBeUndefined();
});
test("keeps order and individual quantities across connected observations", () => {
  const parts = drafts(
    clauses("吃了25克也喝了35毫升，咳嗽之後吐了一次"),
    "2026-01-01T10:00",
  );
  expect(parts.map((x) => [x.kind, x.amount, x.count])).toEqual([
    ["feeding", "25", ""],
    ["hydration", "35", ""],
    ["cough", "", ""],
    ["vomit", "", "1"],
  ]);
});

test("a meal-time prefix is context while a reported meal is its own event", () => {
  const phrase = "吃完不久，剛剛就吐了";
  expect(clauses(phrase)).toEqual([phrase]);
  expect(suggest(phrase)?.intent).toBe("vomit");
  expect(clauses("吃完25克，吐了兩次")).toHaveLength(2);
});
