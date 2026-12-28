export function scoped(s: string) {
  return s
    .normalize("NFKC")
    .replace(
      /(?:尚未|沒有|還沒|沒|未)(?:完全)?消化(?:完)?|沒多久|不久|(?<=咳|噴嚏|哈啾)個?不停|不成形|undigested|not (?:fully )?digested/gi,
      " ",
    );
}
export function uncertain(input: string) {
  return /約莫|大約|約有|至少|左右|好幾次|兩三次|三四次|[0-9一二兩三四五六七八九十]\s*(?:至|到|或|[-–~～]|to|or)\s*[0-9一二兩三四五六七八九十]\s*(?:次|times?)|\b(?:about|around|roughly|approximately|at least)\s+\d|可能|也許|疑似|似乎|好像|大概|不確定|不知道|是不是|好似|應該|好象|[?？]|\b(may|might|maybe|possibly|perhaps|think|probably|unsure|uncertain|apparently|seems?|looks? like|not sure|don't know)\b/i.test(
    scoped(input),
  );
}
export function negative(input: string) {
  return /沒|無|不|未|否認|並非|\b(no|never|not|without|denies|none|absent)\b|n['’]t/i.test(
    scoped(input),
  );
}
export const emesis =
  /嘔吐|吐了|吐出|吐回|吐[一二兩三四五六七八九十\d食水汁]|吐的|吐光|嘔出|\b(vomit(?:ed|ing|s)?|came (?:right )?back up|threw up|puked|regurgitated)\b/i;
export const contentNames = {
  undigested: ["未消化食物", "Undigested food"],
  food: ["食物", "Food"],
  liquid: ["液體", "Liquid"],
  foam: ["泡沫", "Foam"],
  hair: ["毛球", "Hairball"],
  unknown: ["未確認", "Unconfirmed"],
} as const;
export type Content = keyof typeof contentNames;
export type Phase = { count: number; content: Content };
const words = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];
function normalize(input: string) {
  return input
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\b(once|twice)\b/g, (s) => (s === "once" ? "1 time" : "2 times"))
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/g, (s) =>
      String(words.indexOf(s)),
    )
    .replace(/[零一二兩三四五六七八九十]+(?=次|回)/g, (s) => {
      const digit = (x: string) =>
        x === "兩" ? 2 : "零一二三四五六七八九".indexOf(x);
      if (s.length === 1 && s !== "十") return String(digit(s));
      const m = s.match(/^([一二兩三四五六七八九]?)十([一二三四五六七八九]?)$/);
      return m
        ? String((m[1] ? digit(m[1]) : 1) * 10 + (m[2] ? digit(m[2]) : 0))
        : s;
    });
}
export function contents(s: string): Content {
  const food = /食物|飼料|乾糧|罐頭|食糜|food|kibble/i.test(s);
  const liquid = /液體|水|汁|liquid|fluid|water/i.test(s);
  const foam = /泡沫|白沫|foam/i.test(s),
    hair = /毛球|hairball/i.test(s);
  if ([food, liquid, foam, hair].filter(Boolean).length > 1) return "unknown";
  if (food && /未消化|沒(?:有)?消化|undigested|not digested/i.test(s))
    return "undigested";
  return food
    ? "food"
    : liquid
      ? "liquid"
      : foam
        ? "foam"
        : hair
          ? "hair"
          : "unknown";
}
const edge =
  /(?=前面?\s*\d+\s*次|頭\d+次|第\d+次|先(?:吐|是|\d)|後面?\s*\d+\s*次|後來|之後|最後|剩下|再吐|再\d|接著|接下來|總共|一共|\b(?:first|then|remaining|last|final|followed by)\b)/i;
export function observation(raw: string) {
  const text = normalize(raw);
  const phases: Phase[] = [];
  let total: number | undefined;
  let ambiguous = false,
    ordered = false;
  for (const chunk of text
    .split(/[,。.;!\n]/)
    .flatMap((v) => v.split(edge))
    .map((v) => v.trim())
    .filter(Boolean)) {
    const marker =
      /^(?:前|頭|第\d+次|先|後|之後|最後|剩下|再|接|first|then|remaining|last|final|followed by)/i.test(
        chunk,
      );
    ordered ||= marker;
    const n =
      chunk.match(
        /(\d+)\s*(?:次|回|times?\b|vomits?\b|vomiting episodes?\b|episodes?\b)/,
      )?.[1] ??
      (marker
        ? chunk.match(
            /^(?:first|last|then|remaining|final|followed by)\s+(\d+)(?!\d|\s*(?:ml|g|am|pm|:))/i,
          )?.[1]
        : undefined);
    const ordinal = chunk.match(/^第(\d+)次/)?.[1];
    if (
      ordinal &&
      (Number(ordinal) !== phases.reduce((sum, p) => sum + p.count, 0) + 1 ||
        !emesis.test(text))
    ) {
      ambiguous = true;
      continue;
    }
    const qty = ordinal
      ? 1
      : n
        ? Number(n)
        : /^first\b/i.test(chunk)
          ? 1
          : undefined;
    if (uncertain(chunk) || negative(chunk)) {
      if (marker || emesis.test(chunk)) ambiguous = true;
      continue;
    }
    if (!qty || qty > 9999) continue;
    if (marker && phases.length === 10) {
      ambiguous = true;
      continue;
    }
    if (marker && phases.length < 10)
      phases.push({ count: qty, content: contents(chunk) });
    else if (emesis.test(chunk) || /總共|一共|in total/.test(chunk)) {
      if (total !== undefined && total !== qty) ambiguous = true;
      total = qty;
    }
  }
  const sum = phases.reduce((a, v) => a + v.count, 0);
  if (ordered && phases.length >= 2 && !total && !ambiguous && sum <= 9999)
    total = sum;
  if (
    !ordered &&
    total &&
    contents(text) !== "unknown" &&
    !ambiguous &&
    emesis.test(text) &&
    !negative(text) &&
    !uncertain(text) &&
    !/吃了|吃完|ate |喝了|drank /.test(text)
  )
    phases.push({ count: total, content: contents(text) });
  const difference = total && sum ? total - sum : 0;
  return { total, phases, ambiguous, difference };
}
