import {
  blankPet,
  eventSchema,
  now,
  uid,
  type Cat,
  type FileRow,
} from "../domain/model";
import type { Data } from "./repo";
const seed = (i: number) =>
  "00000000-0000-4000-8000-" + String(i).padStart(12, "0");
export async function demo(d: Data, reset = false) {
  d.settings.demoMode = true;
  let p = d.pets.find((x) => x.isDemo);
  if (p && !reset) return;
  if (!p) {
    p = {
      ...blankPet(),
      isDemo: true,
      name: "Omo",
      breed: "美國短毛貓",
      sex: "female",
      birthDate: "2022-04-17",
      neuteredStatus: "yes",
    };
    d.pets.push(p);
  }
  const events: [number, Cat, object, string?][] = [
    [480, "weight", { weightValue: 4.12, unit: "kg" }],
    [300, "weight", { weightValue: 4.18, unit: "kg" }],
    [152, "weight", { weightValue: 4.09, unit: "kg" }],
    [
      128,
      "feeding",
      { foodName: "雞肉主食罐", amount: 60, foodUnit: "g", foodType: "wet" },
    ],
    [
      126,
      "symptom",
      {
        symptomType: "vomit",
        count: 1,
        meal: "after",
        appearance: "少量未消化食物",
      },
    ],
    [121, "symptom", { symptomType: "appetiteLoss" }, "晚餐只吃了一半"],
    [
      113,
      "symptom",
      { symptomType: "vomit", count: 1, appearance: "透明液體" },
    ],
    [
      111,
      "medical_visit",
      {
        clinicName: "森丘動物醫院",
        visitType: "routine",
        reason: "反覆嘔吐",
        examinations: "血液檢查",
        cost: 140,
        currency: "CAD",
        relatedEventIds: [seed(4), seed(6)],
      },
    ],
    [
      108,
      "medication",
      {
        drug: "示範藥物 A",
        route: "oral",
        observed: "服用後在休息",
        relatedEventIds: [seed(7)],
      },
    ],
    [102, "elimination", { kind: "urine", count: 1 }],
    [
      84,
      "medication",
      {
        drug: "示範藥物 A",
        observed: "願意主動吃飯",
        relatedEventIds: [seed(7)],
      },
    ],
    [76, "feeding", { foodName: "雞肉主食罐", amount: 45, foodUnit: "g" }],
    [
      60,
      "medication",
      {
        drug: "示範藥物 A",
        observed: "未觀察到嘔吐",
        relatedEventIds: [seed(7)],
      },
    ],
    [
      48,
      "medical_visit",
      {
        clinicName: "森丘動物醫院",
        visitType: "follow",
        reason: "追蹤食慾與進食情形",
      },
    ],
    [26, "elimination", { kind: "stool", count: 1, appearance: "成形" }],
    [4, "weight", { weightValue: 4.15, unit: "kg" }],
  ];
  const ids = events.map((_, i) => seed(i));
  d.events = d.events.filter((e) => !e.isDemo || !ids.includes(e.id));
  d.files = d.files.filter((f) => !f.isDemo || !ids.includes(f.eventId));
  events.forEach(([h, category, details, notes], i) =>
    d.events.push(
      eventSchema.parse({
        id: seed(i),
        petId: p!.id,
        category,
        details,
        notes: notes || "",
        occurredAt: new Date(Date.now() - h * 3600000).toISOString(),
        timezone: "Asia/Taipei",
        createdAt: now(),
        updatedAt: now(),
        isDemo: true,
      }),
    ),
  );
  const samples: [number, string, FileRow["documentType"]][] = [
    [4, "photo.jpg", "other"],
    [5, "clip.mp4", "other"],
    [7, "blood.pdf", "blood"],
    [7, "receipt.pdf", "receipt"],
    [13, "clinical.pdf", "clinical"],
  ];
  for (const [i, filename, documentType] of samples) {
    const blob = await (await fetch("/demo/" + filename)).blob();
    d.files.push({
      eventId: seed(i),
      filename,
      blob,
      mimeType: blob.type,
      size: blob.size,
      isDemo: true,
      id: uid(),
      createdAt: now(),
      documentType,
    });
  }
}
