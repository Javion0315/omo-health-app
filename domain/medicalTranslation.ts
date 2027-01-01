import { reportEnglish } from "./reportEnglish";
import { checkedDraft } from "./translation";

const times = new Map(
  Object.entries({
    這幾天: "over the past few days",
    前天: "the day before yesterday",
    早晨: "in the morning",
    上午: "in the morning",
    中午: "at noon",
    傍晚: "in the early evening",
    今天: "today",
    昨天: "yesterday",
    最近: "recently",
    早上: "in the morning",
    下午: "in the afternoon",
    晚上: "in the evening",
    飯前: "before eating",
    餐前: "before eating",
    飯後: "after eating",
    餐後: "after eating",
  }),
);
const modifiers = new Map(
  Object.entries({
    沒有: "no",
    沒: "no",
    偶爾: "occasional",
    常常: "frequent",
    持續: "continuous",
    一直: "constant",
    開始: "onset of",
  }),
);
const actions = new Map(
  Object.entries({
    舔毛: "fur licking",
    抓癢: "scratching",
    打噴嚏: "sneezing",
    掉毛: "shedding",
    乾嘔: "retching",
    軟便: "soft stools",
    喝水: "water intake",
    吃乾糧: "dry food intake",
    吃罐頭: "canned food intake",
    嘔吐: "vomiting",
    吐了: "vomiting",
    吐: "vomiting",
    拉肚子: "diarrhea",
    吃飯: "food intake",
    飲水量: "water intake",
    喝水量: "water intake",
    咳嗽: "coughing",
    腹瀉: "diarrhea",
  }),
);

// Consume entire clauses only. Never drop an unknown site, qualifier or unit.
function observationClause(text: string) {
  const take = (terms: Map<string, string>) => {
    for (const [key, term] of terms) {
      if (text.startsWith(key)) {
        text = text.slice(key.length);
        return term;
      }
    }
    return "";
  };
  // Consume the day and the part of day together, without assuming today.
  const dated = text.match(
    /^(今天|昨天|前天)(早上|早晨|上午|中午|下午|傍晚|晚上)/,
  );
  let when: string;
  if (dated) {
    const day = dated[1]!;
    const period = dated[2]!;
    const phrase = times.get(period)!;
    text = text.slice(dated[0].length);
    when =
      day === "昨天" && period === "晚上"
        ? "last night"
        : day === "前天" || period === "中午"
          ? phrase + " " + times.get(day)
          : (day === "今天" ? "this " : "yesterday ") +
            phrase.replace(/^in the /, "");
  } else when = take(times);
  const meal = text.match(/^吃完(乾糧|罐頭|東西|飯)?就(吐了?|嘔吐)$/);
  if (meal) {
    const food =
      meal[1] === "乾糧"
        ? " dry food"
        : meal[1] === "罐頭"
          ? " canned food"
          : "";
    return ("vomiting immediately after eating" + food + " " + when).trim();
  }
  if (/^(胃口|食慾|食欲)(變差|下降|不佳)$/.test(text))
    return [
      (text.endsWith("不佳")
        ? "poor"
        : text.endsWith("變差")
          ? "worsening"
          : "decreased") + " appetite",
      when,
    ]
      .filter(Boolean)
      .join(" ");
  if (/^不太想吃(東西|飯)?$/.test(text))
    return ["not very interested in eating", when].filter(Boolean).join(" ");
  if (
    /^(沒有|沒|未)再(吐|嘔吐|拉肚子|腹瀉|咳嗽|打噴嚏|發生|出現)了?$/.test(text)
  ) {
    const symptom = text.replace(/^(沒有|沒|未)再/, "").replace(/了$/, "");
    return ["no further", actions.get(symptom) ?? "episodes", when]
      .filter(Boolean)
      .join(" ");
  }
  if (/^又(一|1)次$/.test(text))
    return [
      text.includes("1") ? "1 more occurrence" : "one more occurrence",
      when,
    ]
      .filter(Boolean)
      .join(" ");
  const afterMeal = when && /^(飯後|餐後)/.test(text);
  if (afterMeal) text = text.slice(2);
  const uncertain = /^(好像|似乎|可能)/.test(text);
  if (uncertain) text = text.slice(2);
  const modifier = take(modifiers);
  if (!modifier && text.startsWith("有")) text = text.slice(1);
  const action = actions.get(text.replace(/增加$|減少$|變多$|變少$/, ""));
  if (!action) return "";
  const change = /(?:增加|變多)$/.test(text)
    ? "increased"
    : /(?:減少|變少)$/.test(text)
      ? "decreased"
      : "";
  if (modifier && change) return "";
  return [
    uncertain ? "possible" : "",
    modifier || change,
    action,
    afterMeal ? "after eating" : "",
    when,
  ]
    .filter(Boolean)
    .join(" ");
}

function observationText(source: string) {
  const parts = source
    .replace(/[。.]$/, "")
    .split(/([，,]?(?:但是|但|而且|也)|[，,]還|[，,、])/);
  if (parts.length > 11) return "";
  let result = observationClause(parts[0]!);
  if (!result) return "";
  for (let i = 1; i < parts.length; i += 2) {
    const next = observationClause(parts[i + 1]!);
    if (!next) return "";
    const separator = parts[i]!;
    // A bare list after a negation may share its scope. Do not guess.
    if (
      /[沒不]|可能|好像|似乎/.test(parts[i - 1]!) &&
      !/但|而且/.test(separator) &&
      !/[沒不]|可能|好像|似乎|有|偶爾|常常|一直/.test(parts[i + 1]!) &&
      ![...times.keys()].some((time) => parts[i + 1]!.startsWith(time))
    )
      return "";
    result +=
      (separator.includes("但")
        ? ", but "
        : separator === "、"
          ? ", "
          : ", and ") + next;
  }
  return result[0]!.toUpperCase() + result.slice(1) + ".";
}

// Preserve numeric results, ranges, signs, units and Latin names verbatim.
export async function translateMedical(
  field: string,
  source: string,
  translate: (text: string) => Promise<string>,
) {
  if (field === "notes")
    return localObservation(source, (text) =>
      translateParts(field, text, translate),
    );
  return translateParts(field, source, translate);
}
async function translateParts(
  field: string,
  source: string,
  translate: (text: string) => Promise<string>,
) {
  const chunks = source.split(/(\p{Script=Han}+)/u);
  if (chunks.length > 161) return "";
  const output: string[] = [];
  for (const [index, part] of chunks.entries()) {
    if (!part) continue;
    if (index % 2 === 0) {
      output.push(part);
      continue;
    }
    const local = reportEnglish(field, part);
    let english = local;
    if (local.startsWith("Original (untranslated):")) {
      english = checkedDraft(part, await translate(part)).replace(/\.$/, "");
      if (!english) return "";
    }
    if (/[\da-z]$/i.test(chunks[index - 1] ?? "")) output.push(" ");
    output.push(english);
    if (/^[\da-z]/i.test(chunks[index + 1] ?? "")) output.push(" ");
  }
  return output.join("");
}

// Subjectless care questions and appetite clauses are easily mistranslated
// as instructions to the reader or a shortage of food. Keep qualifiers intact.
export async function localObservation(
  source: string,
  translate: (text: string) => Promise<string>,
) {
  const question = source.match(
    /^(之後|接下來|之後還|還)?(?:需要|要)(再|再次)?(回診|檢查|追蹤|觀察)嗎[？?]?$/,
  );
  if (question) {
    const action = (
      {
        回診: "a return visit",
        檢查: "an examination",
        追蹤: "follow-up",
        觀察: "observation",
      } as Record<string, string>
    )[question[3]!]!;
    const later = question[1]?.startsWith("之後")
      ? " later"
      : question[1] === "接下來"
        ? " next"
        : "";
    const still = question[1]?.endsWith("還") ? " still" : "";
    return (
      "Is " +
      action +
      still +
      " needed" +
      (question[2] ? " again" : "") +
      later +
      "?"
    );
  }
  const appetite = source.match(
    /^(?:(.+?)[，,](但|但是|而且))?(不太想吃|不想吃)(東西|飯|飼料|罐頭)?([。.]?)$/u,
  );
  if (!appetite) return observationText(source) || translate(source);
  const prefix = appetite[1];
  const lead = prefix
    ? checkedDraft(prefix, observationText(prefix) || (await translate(prefix)))
    : "";
  if (prefix && !lead) return "";
  const food =
    appetite[3] === "不太想吃"
      ? "not very interested in eating"
      : "not interested in eating";
  const object =
    appetite[4] === "飼料"
      ? " pet food"
      : appetite[4] === "罐頭"
        ? " canned food"
        : "";
  return (
    (lead
      ? lead.replace(/\.$/, "") +
        (appetite[2] === "而且" ? ", and " : ", but ") +
        food
      : "N" + food.slice(1)) +
    object +
    (appetite[5] ? "." : "")
  );
}
