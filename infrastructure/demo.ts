import {
  sourceDay,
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
  if (p && !reset) {
    seedEpisodes(d);
    return;
  }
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
  const prefs = d.settings.preferences;
  prefs.separateEventIds = prefs.separateEventIds.filter(
    (id) => !ids.includes(id),
  );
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

  seedEpisodes(d, true);
}

export function seedEpisodes(d: Data, reset = false) {
  const pet = d.pets.find((p) => p.isDemo);
  if (!pet || (!reset && d.settings.preferences.demoEpisodesSeeded)) return;
  const english = d.settings.locale === "en";
  const samples = [
    {
      key: 101,
      title: english ? "Vomiting and appetite follow-up" : "嘔吐與食慾變化追蹤",
      description: english
        ? "Meal observations, clinic visits and medication records."
        : "整理餐後觀察、門診、用藥與回診紀錄。",
      status: "improving",
      refs: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    },
    {
      key: 102,
      title: english ? "Weight and feeding journal" : "體重與進食追蹤",
      description: english
        ? "Compare recorded weights and meals over time."
        : "對照不同日期的體重與進食紀錄。",
      status: "ongoing",
      refs: [0, 1, 2, 3, 11, 15],
    },
    {
      key: 103,
      title: english ? "Litter box observations" : "排尿與排便觀察",
      description: english
        ? "Two entries from the caregiver’s journal."
        : "彙整飼主記下的排尿次數與排便外觀。",
      status: "closed",
      refs: [9, 14],
    },
  ] as const;
  const events = new Map(
    d.events
      .filter((e) => e.isDemo && e.petId === pet.id)
      .map((e) => [e.id, e]),
  );
  for (const sample of samples) {
    const id = seed(sample.key);
    const existing = d.episodes.find((a) => a.id === id);
    if (existing && (!reset || existing.petId !== pet.id)) continue;
    const rows = sample.refs.flatMap((i) => events.get(seed(i)) ?? []);
    if (rows.length < 2 || (!existing && d.episodes.length >= 1000)) continue;
    const days = rows.map(sourceDay).sort();
    const stamp = now();
    if (existing) d.episodes = d.episodes.filter((a) => a.id !== id);
    d.episodes.push({
      id,
      petId: pet.id,
      title: sample.title,
      description: sample.description,
      status: sample.status,
      ownerNotes: "",
      startDate: days[0]!,
      endDate: sample.status === "closed" ? days.at(-1)! : "",
      relatedEventIds: rows.map((e) => e.id),
      createdAt: stamp,
      updatedAt: stamp,
    });
  }
  d.settings.preferences.demoEpisodesSeeded = true;
}
