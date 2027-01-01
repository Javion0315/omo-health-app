import { it, expect } from "vitest";
import {
  localObservation,
  translateMedical,
} from "../../domain/medicalTranslation";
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

it("preserves subjectless questions and appetite without inventing a human subject or food shortage", async () => {
  const translate = async (text: string) =>
    text === "沒有腹瀉" ? "No diarrhea." : "";
  expect(await localObservation("需要回診嗎？", translate)).toBe(
    "Is a return visit needed?",
  );
  expect(await localObservation("沒有腹瀉，但是不想吃罐頭。", translate)).toBe(
    "No diarrhea, but not interested in eating canned food.",
  );
  expect(await localObservation("可能不想吃", translate)).toBe("");
  expect(checkedDraft("還要追蹤嗎？", "Do you need follow-up?")).toBe("");
  expect(checkedDraft("不想吃飯", "Not much to eat.")).toBe("");
});

it.each([
  [
    "飯後開始舔毛",
    "Started licking the fur after eating.",
    "Started grooming after eating.",
  ],
  ["最近常常抓癢", "Frequent scratching recently.", "Itchy recently."],
  ["最近掉毛增加", "Increased shedding recently.", "Coat changes."],
  ["早上乾嘔", "Retching in the morning.", "Vomiting in the morning."],
  ["偶爾打噴嚏", "Occasional sneezing.", "Respiratory symptoms."],
  ["今天軟便", "Soft stools today.", "Diarrhea today."],
  [
    "沒有抓癢但一直舔毛",
    "No scratching but keeps licking the fur.",
    "No scratching but constant grooming.",
  ],
])("keeps specific observations in %s", (source, specific, vague) => {
  expect(checkedDraft(source, specific)).toBe(specific);
  expect(checkedDraft(source, vague)).toBe("");
});

it.each([
  ["飯後開始舔毛", "Onset of fur licking after eating."],
  ["最近常常舔毛", "Frequent fur licking recently."],
  ["今天沒有舔毛", "No fur licking today."],
  ["昨天晚上一直抓癢", "Constant scratching last night."],
  ["早上偶爾打噴嚏", "Occasional sneezing in the morning."],
  ["最近掉毛增加", "Increased shedding recently."],
  ["早上乾嘔", "Retching in the morning."],
  ["今天軟便", "Soft stools today."],
  ["飯前喝水", "Water intake before eating."],
  ["之後還要檢查嗎？", "Is an examination still needed later?"],
  [
    "今天早上沒有嘔吐，但不太想吃東西。",
    "No vomiting this morning, but not very interested in eating.",
  ],
  ["下午吃乾糧", "Dry food intake in the afternoon."],
  ["沒有抓癢但一直舔毛", "No scratching, but constant fur licking."],
  ["餐後偶爾舔毛", "Occasional fur licking after eating."],

  [
    "昨天早上沒有打噴嚏，但偶爾咳嗽。",
    "No sneezing yesterday morning, but occasional coughing.",
  ],
  ["餐前喝水減少", "Decreased water intake before eating."],
])("preserves local observation details for %s", async (source, expected) => {
  const unavailable = async () => "";
  const draft = await localObservation(source, unavailable);
  expect(checkedDraft(source, draft)).toBe(expected);
  expect(await translateMedical("notes", source, unavailable)).toBe(expected);
});

it("does not silently omit qualifiers or body sites", async () => {
  for (const source of [
    "今天沒有舔毛嗎？",
    "飯後舔毛兩次",
    "昨天晚上一直抓癢但今天可能沒事",
    "早上舔毛，右前腳紅腫",
  ]) {
    expect(await localObservation(source, async (text) => text)).toBe(source);
  }
});

it.each([
  ["傍晚吃完就吐了", "Vomiting immediately after eating in the early evening."],
  ["傍晚飯後嘔吐", "Vomiting after eating in the early evening."],
  [
    "今天吃完罐頭就吐了",
    "Vomiting immediately after eating canned food today.",
  ],
  ["這幾天胃口變差", "Worsening appetite over the past few days."],
  ["這幾天食慾下降", "Decreased appetite over the past few days."],
  ["昨天晚上沒有吐但有拉肚子", "No vomiting last night, but diarrhea."],
  [
    "早上沒吐但是晚上吐了",
    "No vomiting in the morning, but vomiting in the evening.",
  ],
  ["昨天晚上咳嗽、打噴嚏、乾嘔", "Coughing last night, sneezing, retching."],
  [
    "這幾天好像有咳嗽，偶爾打噴嚏",
    "Possible coughing over the past few days, and occasional sneezing.",
  ],
  ["餐後沒有拉肚子也沒有軟便", "No diarrhea after eating, and no soft stools."],
  [
    "今天喝水變多但吃飯變少",
    "Increased water intake today, but decreased food intake.",
  ],
  ["昨天有咳嗽但今天沒咳嗽", "Coughing yesterday, but no coughing today."],
])(
  "keeps time and polarity per observation for %s",
  async (source, expected) => {
    const draft = await localObservation(source, async () => "");
    expect(checkedDraft(source, draft)).toBe(expected);
  },
);
it("preserves ambiguity and guards against loss of immediacy and misread intake", async () => {
  for (const source of [
    "沒有吐、拉肚子",
    "下午吐了，後來不確定",
    "昨天吐了但今天有血絲",
  ]) {
    expect(await localObservation(source, async (text) => text)).toBe(source);
  }
  expect(checkedDraft("吃完就吐了", "Vomited after eating.")).toBe("");
  expect(checkedDraft("喝水變少", "Less water available.")).toBe("");
  expect(
    checkedDraft("最近不太想吃飯", "Decreased interest in eating recently."),
  ).not.toBe("");
  expect(
    checkedDraft("沒吐但不太想吃飯", "Decreased interest in eating."),
  ).toBe("");
});

it("keeps undated times distinct from relative days", async () => {
  expect(
    checkedDraft(
      "今天早上有軟便但沒拉肚子",
      "Soft stools in the morning but no diarrhea",
    ),
  ).toBe("");
  expect(
    checkedDraft(
      "今天早上有軟便但沒拉肚子",
      "Soft stools this morning but no diarrhea",
    ),
  ).toBeTruthy();
  const source = "早晨沒抓癢也沒舔毛";
  expect(
    checkedDraft(source, "No scratching and no licking the fur this morning"),
  ).toBe("");
  expect(await localObservation(source, async () => "")).toBe(
    "No scratching in the morning, and no fur licking.",
  );
  expect(
    await localObservation("昨天傍晚吐了，今天早上打噴嚏", async () => ""),
  ).toBe("Vomiting yesterday early evening, and sneezing this morning.");
  expect(await localObservation("今天下午沒吐", async () => "")).toBe(
    "No vomiting this afternoon.",
  );
});
