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
