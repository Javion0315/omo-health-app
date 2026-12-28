import { negative, uncertain, emesis } from "./observationText";
// One-nearest-neighbour text classifier over synthetic examples only.
const examples = {
  vomit: [
    "嘔吐",
    "吐了",
    "吐出",
    "吐回",
    "嘔出",
    "吐光",
    "吐掉",
    "吐完",
    "吐得",
    "反胃吐",
    "吐白沫",
    "brought up breakfast",
    "puked",
    "regurgitated",
    "乾嘔",
    "vomited",
    "vomit",
    "threw up",
    "vomiting",
  ],
  diarrhea: [
    "拉肚子",
    "腹瀉",
    "拉稀便",
    "稀便",
    "水便",
    "不成形",
    "runny stool",
    "diarrhea",
    "loose stools",
  ],
  cough: ["咳嗽", "咳了", "coughing", "cough"],
  sneeze: ["打噴嚏", "噴嚏", "sneezed", "sneezing"],
  feeding: [
    "吃了罐頭",
    "剩下半碗",
    "吃光",
    "只吃",
    "剩飯",
    "吃完乾糧",
    "餵食飼料",
    "ate wet food",
    "finished kibble",
    "dry food",
  ],
  hydration: [
    "喝了水",
    "喝水量",
    "飲水量",
    "drank water",
    "water intake",
    "drinking water",
  ],
  weight: ["量體重", "體重", "秤重", "weighed", "weight", "body weight"],
  urine: ["尿尿", "排尿", "小便", "peed", "urinated", "urine"],
  stool: ["大便", "排便", "便便", "stool", "pooped", "bowel movement"],
  behavior: ["睡覺", "精神", "活動量", "躲起來", "slept", "hiding", "playful"],
};
export type Intent = keyof typeof examples;
function features(input: string) {
  const terms = new Set<string>();
  for (const word of input
    .normalize("NFKC")
    .toLowerCase()
    .match(/[a-z]+|[\p{Script=Han}]+/gu) || []) {
    if (/^[a-z]/.test(word)) terms.add(word);
    else
      for (let i = 1; i < word.length; i++) terms.add(word.slice(i - 1, i + 1));
  }
  for (const term of [
    "了水",
    "了罐",
    "完乾",
    "食飼",
    "起來",
    "水量",
    "吃完",
    "喝了",
    "dry",
    "wet",
    "up",
    "finished",
    "body",
    "movement",
    "intake",
  ])
    terms.delete(term);
  return terms;
}
const training = (Object.keys(examples) as Intent[]).flatMap((intent) =>
  examples[intent].map((text) => ({ intent, terms: features(text) })),
);
const frequency = new Map<string, number>();
for (const row of training)
  for (const word of row.terms)
    frequency.set(word, (frequency.get(word) || 0) + 1);
function weight(term: string) {
  return (
    (1 + Math.log((training.length + 1) / ((frequency.get(term) || 0) + 1))) **
    2
  );
}
const norm = (terms: Set<string>) =>
  Math.sqrt([...terms].reduce((sum, x) => sum + weight(x), 0));

export function abstain(input: string) {
  return negative(input) || uncertain(input);
}
function lexical(input: string) {
  if (abstain(input)) return;
  // Out-of-vocabulary context should not drown out a known phrase.
  // Treat the preceding meal as context for regurgitation.
  const text = input.replace(/吃完(?:飼料|乾糧|罐頭)(?=.{0,12}(?:吐|嘔))/g, "");
  const tokens = new Set(
    [...features(text)].filter((term) => frequency.has(term)),
  );
  const length = norm(tokens);
  if (!length) return;
  const best = new Map<
    Intent,
    { intent: Intent; score: number; matches: string[] }
  >();
  for (const { intent, terms } of training) {
    const matches = [...terms].filter((x) => tokens.has(x));
    const score =
      matches.reduce((sum, x) => sum + weight(x), 0) / (length * norm(terms));
    if (score > (best.get(intent)?.score || 0))
      best.set(intent, { intent, score, matches });
  }
  const [first, next] = [...best.values()].sort((a, b) => b.score - a.score);
  if (!first || first.score < 0.28) return;
  if (next && (next.score >= 0.28 || first.score - next.score < 0.14))
    return "ambiguous";
  return suggestion(first.intent, first.matches);
}
// Prefer explicit observations over a conflicting nearest neighbour.
// Only match the action, not the presence of an object such as a bowl.
const actions: [Intent, RegExp][] = [
  ["vomit", emesis],
  ["cough", /咳嗽|咳了|咳個不停|一直咳|\bcough(?:ed|s|ing)?\b/i],
  ["sneeze", /噴嚏|哈[啾秋]|\b(?:achoo+s?|sneez(?:e[ds]?|ing))\b/i],
  [
    "urine",
    /尿塊|尿團|尿了|尿尿|小便|排尿|\b(?:peed|peeing|urinated|urinating|urine clumps?)\b/i,
  ],
  ["stool", /便便|排便|大便|\b(?:poop(?:ed|ing)?|stools?|bowel movement)\b/i],
  [
    "diarrhea",
    /拉肚子|腹瀉|稀便|水便|(?:poop|stool).{0,15}water|便便.{0,8}稀|\b(?:diarrh(?:ea|oea)|(?:loose|watery) stools?)\b/i,
  ],
  [
    "hydration",
    /喝水|喝了|飲水量|喝完水|\b(?:drank|drinking water|sipp(?:ed|ing).{0,25}(?:water|fountain)|drained.{0,15}water (?:bowl|dish))\b/i,
  ],
  [
    "feeding",
    /吃光|吃了|吃掉|吃完|餵食|\b(?:ate|devoured|polished off|finished (?:the |her |his )?(?:food|kibble|dinner))\b/i,
  ],
  [
    "weight",
    /體重|秤重|上秤|\b(?:weigh(?:ed|s|ing|t)|(?:grams?|kg|pounds?) on (?:the )?scale)\b/i,
  ],
  [
    "behavior",
    /躲起來|追玩具|跑來跑去|活動量|\b(?:hiding|chased (?:his |her )?toys?|hid under)\b/i,
  ],
];
export function suggest(input: string, semantic?: Intent) {
  if (abstain(input)) return;
  const normalized = input.normalize("NFKC");
  const signals = new Map<Intent, string>();
  for (const [intent, re] of actions) {
    const match = normalized.match(re);
    if (match) signals.set(intent, match[0]);
  }
  if (signals.has("stool") && /便便.{0,6}水水/.test(normalized)) return;
  if (signals.has("diarrhea")) signals.delete("stool");
  if (
    signals.has("vomit") &&
    /吃完.{0,24}(?:吐|嘔)|吃了.{0,10}就吐/.test(normalized)
  )
    signals.delete("feeding");
  if (signals.size > 1) return;
  for (const [intent, word] of signals) return suggestion(intent, [word]);
  const match = lexical(input);
  if (match === "ambiguous") return;
  if (!semantic || input.trim().length < 4) return match;
  if (match && match.intent !== semantic) return;
  return suggestion(semantic);
}
export function suggestion(intent: Intent, matches: string[] = []) {
  switch (intent) {
    case "vomit":
    case "diarrhea":
    case "cough":
    case "sneeze":
      return {
        intent,
        matches,
        category: "symptom" as const,
        details: { symptomType: intent },
      };
    case "stool":
    case "urine":
      return {
        intent,
        matches,
        category: "elimination" as const,
        details: { kind: intent },
      };
    default:
      return { intent, matches, category: intent, details: {} };
  }
}
