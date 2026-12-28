import { it, expect } from "vitest";
import { careInfo, purpose, episodeName } from "../../domain/care";
import type { EventRow } from "../../domain/model";
it("recognizes reasons without inferring medication or future care", () => {
  expect(careInfo("初診，醫師開了藥")).toMatchObject({
    type: "firstVisit",
    medication: "",
    prescription: "醫師開了藥",
  });
  expect(careInfo("回診，餵藥一次")).toMatchObject({
    type: "follow",
    medication: "餵藥一次",
    onlyMedication: false,
  });
  expect(careInfo("餵藥前沒有吃飯").medication).toBe("");
  expect(careInfo("回診，餵藥一次，餵藥一次").medication).toBe("");
  expect(careInfo("回診，用藥：請依說明").medication).toBe("");
  expect(careInfo("回診，餵藥兩次").medication).toBe("");
  expect(careInfo("回診，餵藥每日一次").medication).toBe("");
  expect(careInfo("餵藥一次").onlyMedication).toBe(true);
  expect(purpose("沒有打疫苗")).toBeUndefined();
  expect(purpose("明天預約接種疫苗")).toBeUndefined();
  expect(purpose("First visit")).toBe("firstVisit");
  expect(purpose("Annual checkup")).toBe("checkup");
});
it("names older linked events without a generic symptom label", () => {
  const v = {
    category: "medical_visit",
    details: { reason: "其他" },
    notes: "",
  } as EventRow;
  const s = {
    category: "symptom",
    details: { symptomType: "other", customSymptom: "抓耳" },
  } as EventRow;
  expect(episodeName([v, s], "visitGroup")).toEqual({ text: "抓耳" });
  expect(episodeName([{ ...v, notes: "施打疫苗" }, s], "visitGroup")).toEqual({
    key: "vaccineVisit",
  });
});
