import { expect, it } from "vitest";
import { parseVisitNote, symptomSuggestion } from "../../domain/visitNote";
it("reads a notebook entry and keeps explicit units and visit reason", () => {
  expect(
    parseVisitNote(
      "2025年4月8日 下午2點半\n醫院：松林動物醫院\n就醫原因：回診\n症狀：咳嗽兩次\n處理方式：抽血\n體重：４２００ｇ 體溫：38.4℃",
    ).fields,
  ).toEqual({
    date: "2025-04-08",
    time: "14:30",
    clinicName: "松林動物醫院",
    reason: "回診",
    observedSymptoms: "咳嗽兩次",
    treatments: "抽血",
    weight: { value: 4200, unit: "g" },
    temperatureC: 38.4,
  });
  expect(symptomSuggestion("咳嗽兩次")).toBe("cough");
});
it("recognizes simple prose and English", () => {
  expect(
    parseVisitNote(
      "2025/04/08 14:30 去松林動物醫院，咳嗽兩次，做了抽血，體重 4.2 kg，體溫 38.3°C",
    ).fields,
  ).toMatchObject({
    clinicName: "松林動物醫院",
    reason: "咳嗽兩次",
    treatments: "做了抽血",
    weight: { value: 4.2, unit: "kg" },
    temperatureC: 38.3,
  });
  expect(
    parseVisitNote(
      "2025-04-08 3:20 pm\nClinic: Pine Vet\nSymptoms: coughing\nWeight: 9lbs\nTreatment: Test",
    ).fields,
  ).toMatchObject({
    time: "15:20",
    clinicName: "Pine Vet",
    weight: { value: 9, unit: "lb" },
    treatments: "Test",
  });
});
it("keeps unclear observations but avoids inferring facts", () => {
  expect(
    parseVisitNote(
      "2025/02/29\n症狀：早上8點沒有嘔吐\n吃了30g飼料\n體重：約4.2kg\n體溫：38–39°C",
    ).fields,
  ).toEqual({ observedSymptoms: "早上8點沒有嘔吐", reason: "早上8點沒有嘔吐" });
  expect(symptomSuggestion("沒有嘔吐", "vomit")).toBeUndefined();
  expect(symptomSuggestion("咳嗽\n打噴嚏", "cough")).toBeUndefined();
  expect(
    parseVisitNote("醫院：甲\n院所：乙\n體重：4.2\n體溫：101°F").fields,
  ).toEqual({});
  expect(
    parseVisitNote("體重：4kg\n體重：4.5kg\n體溫：38°C\n體溫：39°C").fields,
  ).toEqual({});
});
it("rejects mixed dates, oversized text and ambiguous clocks", () => {
  expect(parseVisitNote("2025-04-01 咳嗽\n2025-04-02 體重4kg")).toMatchObject({
    multiple: true,
    fields: {},
  });
  expect(parseVisitNote("症狀：" + "咳".repeat(3000)).fields).toEqual({});
  expect(
    parseVisitNote("2025/04/08 08:00 咳嗽，10:30 看診").fields.time,
  ).toBeUndefined();
});
