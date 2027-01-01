// Use established English names instead of literal machine translations.
const breeds = new Map(
  Object.entries({
    米克斯: "Mixed breed",
    混種: "Mixed breed",
    混種貓: "Mixed-breed cat",
    米克斯貓: "Mixed-breed cat",
    英國短毛貓: "British Shorthair",
    英短: "British Shorthair",
    英國短毛: "British Shorthair",
    美國短毛貓: "American Shorthair",
    美短: "American Shorthair",
    美國短毛: "American Shorthair",
    蘇格蘭摺耳貓: "Scottish Fold",
    蘇格蘭折耳貓: "Scottish Fold",
    蘇格蘭立耳貓: "Scottish Straight",
    布偶貓: "Ragdoll",
    緬因貓: "Maine Coon",
    波斯貓: "Persian",
    暹羅貓: "Siamese",
    孟加拉貓: "Bengal",
    俄羅斯藍貓: "Russian Blue",
    挪威森林貓: "Norwegian Forest Cat",
    異國短毛貓: "Exotic Shorthair",
    短毛家貓: "Domestic Shorthair",
    長毛家貓: "Domestic Longhair",
    英國長毛貓: "British Longhair",
    英長: "British Longhair",
    美國捲耳貓: "American Curl",
    美國卷耳貓: "American Curl",
    美國短尾貓: "American Bobtail",
    美國硬毛貓: "American Wirehair",
    蘇格蘭長毛摺耳貓: "Scottish Fold Longhair",
    蘇格蘭長毛立耳貓: "Scottish Straight Longhair",
    阿比西尼亞貓: "Abyssinian",
    阿比西尼安貓: "Abyssinian",
    緬甸貓: "Burmese",
    伯曼貓: "Birman",
    喜馬拉雅貓: "Himalayan",
    西伯利亞貓: "Siberian",
    西伯利亞森林貓: "Siberian",
    索馬利貓: "Somali",
    德文捲毛貓: "Devon Rex",
    德文卷毛貓: "Devon Rex",
    柯尼斯捲毛貓: "Cornish Rex",
    曼赤肯貓: "Munchkin",
    曼基康貓: "Munchkin",
    曼奇肯貓: "Munchkin",
    米努特貓: "Minuet",
    拿破崙貓: "Minuet",
    斯芬克斯貓: "Sphynx",
    加拿大無毛貓: "Sphynx",
    東方短毛貓: "Oriental Shorthair",
    東方長毛貓: "Oriental Longhair",
    新加坡貓: "Singapura",
    日本短尾貓: "Japanese Bobtail",
    土耳其安哥拉貓: "Turkish Angora",
    土耳其梵貓: "Turkish Van",
    埃及貓: "Egyptian Mau",
    孟加拉豹貓: "Bengal",
    加菲貓: "Exotic Shorthair",
    虎斑: "Tabby",
    銀虎斑: "Silver tabby",
    虎斑貓: "Tabby cat",
    銀白虎斑: "Silver tabby",
    銀虎斑貓: "Silver tabby cat",
    橘貓: "Orange cat",
    賓士貓: "Tuxedo cat",
    三花貓: "Calico cat",
    玳瑁貓: "Tortoiseshell cat",
  }),
);
// TICA breed names and common Traditional Chinese aliases. Coat alone never identifies a breed.
const coats = new Map(
  Object.entries({
    虎斑: "Tabby",
    銀虎斑: "Silver tabby",
    銀色虎斑: "Silver tabby",
    銀白虎斑: "Silver tabby",
    銀灰虎斑: "Silver tabby",
    銀虎斑加白: "Silver tabby and white",
    虎斑加白: "Tabby and white",
    棕虎斑: "Brown tabby",
    橘虎斑: "Orange tabby",
    銀漸層: "Silver shaded",
    金漸層: "Golden shaded",
    藍白: "Blue and white",
    藍色: "Blue",
    藍貓: "Blue",
    白色: "White",
    黑色: "Black",
    黑白: "Black and white",
    三花: "Calico",
    玳瑁: "Tortoiseshell",
    賓士: "Tuxedo",
    重點色: "Colorpoint",
  }),
);
const aliases = new Map<string, string>();
for (const [name, english] of breeds) {
  aliases.set(name, english);
  if (
    name.endsWith("貓") &&
    name.length >= 3 &&
    !coats.has(name.slice(0, -1)) &&
    !breeds.has(name.slice(0, -1))
  )
    aliases.set(name.slice(0, -1), english);
}
export function breedName(source: string) {
  const text = source
    .normalize("NFKC")
    .replaceAll("猫", "貓")
    .replaceAll("国", "國")
    .replaceAll("银", "銀")
    .replaceAll("斑紋", "斑")
    .replace(/[\s()、/,·:－\-【】]+/g, "");
  if (!text) return;
  if (aliases.has(text)) return aliases.get(text);
  if (coats.has(text)) return coats.get(text);
  for (const [name, english] of aliases) {
    if (!text.startsWith(name) && !text.endsWith(name)) continue;
    const rest = text.startsWith(name)
      ? text.slice(name.length)
      : text.slice(0, -name.length);
    if (aliases.get(rest) === english) return english;
    const coat = coats.get(rest) ?? coats.get(rest.replace(/貓$/, ""));
    if (coat) return english + ", " + coat;
  }
  return;
}
export function eligible(field: string) {
  return !["clinicName", "veterinarianName"].includes(field);
}
export function medicalField(field: string) {
  return [
    "drug",
    "prescriptions",
    "laboratoryResults",
    "imagingResults",
    "treatments",
    "examinations",
    "veterinaryAssessment",
    "course",
    "frequency",
    "period",
    "medicationStatus",
    "careInstructions",
    "notes",
    "allergies",
  ].includes(field);
}
export function displayTranslation(
  field: string,
  source: string,
  english: string,
  dual: boolean,
  ai: boolean,
) {
  if (english.startsWith("Original (untranslated):"))
    return dual ? "Untranslated (see original)" : english;
  if (!medicalField(field)) return english;
  return (
    (ai ? "AI draft — " : "") + english + (dual ? "" : "\nOriginal — " + source)
  );
}
// Reject a vague draft instead of guessing a replacement in a longer sentence.
const observationDetails: [RegExp, RegExp][] = [
  [
    /舔毛/,
    /\blick(?:s|ed|ing)?\b.*\b(?:fur|coat|hair)\b|\b(?:fur|coat|hair)[ -]licking\b/i,
  ],
  [/抓癢/, /\bscratch(?:es|ed|ing)?\b/i],
  [/掉毛/, /\bshed(?:s|ding)?\b|\b(?:fur|hair) loss\b/i],
  [/乾嘔/, /\b(?:retch(?:es|ing|ed)?|dry[ -]heav(?:e[sd]?|ing))\b/i],
  [/打噴嚏/, /\bsneez(?:e[sd]?|ing)\b/i],
  [/軟便/, /\b(?:soft|loose) (?:stools?|feces|faeces)\b/i],
];

export function checkedDraft(source: string, value: string) {
  // A model may drop the day while retaining the time of day.
  if (
    /今天(?:早上|早晨|上午|中午|下午|傍晚|晚上)/.test(source) &&
    !/\b(today|tonight|this (?:early )?(?:morning|afternoon|evening))\b/i.test(
      value,
    )
  )
    return "";
  if (
    /^(早晨|早上|上午|下午|傍晚|晚上)/.test(source) &&
    !/今天|昨天|前天|今晚|昨晚|今早|昨早/.test(source) &&
    /\b(today|yesterday|last night|this (?:early )?(?:morning|afternoon|evening))\b/i.test(
      value,
    )
  )
    return "";
  if (
    /吃完(?:乾糧|罐頭|東西|飯)?就(?:吐|嘔吐)/.test(source) &&
    !/\b(?:immediately|right|straight) after\b|\bas soon as\b/i.test(value)
  )
    return "";
  if (
    /喝水|飲水量/.test(source) &&
    /\b(?:available|availability|supply)\b/i.test(value) &&
    !/供應|提供/.test(source)
  )
    return "";
  if (observationDetails.some(([zh, en]) => zh.test(source) && !en.test(value)))
    return "";
  if (!/[你您妳]/.test(source) && /\b(you|your|yours)\b/i.test(value))
    return "";
  if (
    /不太想吃|不想吃|食慾不振|食欲不振/.test(source) &&
    /\b(?:not much|nothing|little|no food) to eat\b/i.test(value)
  )
    return "";
  if (!source.includes("我") && /\b(i|my|me|we|our|us)\b/i.test(value))
    return "";
  const numbers = (s: string) => s.match(/\d+(?:\.\d+)?/g)?.join("|") ?? "";
  const units = (s: string) =>
    s
      .toLowerCase()
      .replaceAll("毫克", "mg")
      .replaceAll("毫升", "ml")
      .match(/(?<![a-z])(?:kg|mg|ml|g|lb|mcg)\b|°c|°f/g)
      ?.join("|") ?? "";
  if (
    !/[a-z]/i.test(value) ||
    /[\p{Script=Han}]/u.test(value) ||
    (source.match(/[<>≤≥±%]/g) ?? []).join("") !==
      (value.match(/[<>≤≥±%]/g) ?? []).join("") ||
    numbers(source) !== numbers(value) ||
    units(source) !== units(value)
  )
    return "";
  const reducedInterest =
    /^(?:這幾天|今天|最近|昨天)?不太想吃(?:東西|飯)?[。.]?$/.test(source) &&
    /\b(?:decreased|reduced|little) interest in eating\b/i.test(value);
  if (
    !reducedInterest &&
    /(?:沒有|未|不|無|沒|否認)/.test(source) !==
      /\b(no|not|never|without|none|denies|denied)\b|n['’]t\b/i.test(value)
  )
    return "";
  if (
    /可能|疑似|懷疑|似乎|好像/.test(source) &&
    !/\b(may|might|possible|possibly|seems?|seeming|suspect(?:ed)?|appears?)\b/i.test(
      value,
    )
  )
    return "";
  if (/(?:\b\w+\b[ ,]*)\b(\w+)\b(?:[ ,]+\1\b){3}/i.test(value)) return "";
  return value;
}
