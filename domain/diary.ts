import cues from "./cues.json";
import { abstain, suggest } from "./suggest";
import {
  wall,
  utc,
  eventSchema,
  uid,
  now,
  type Pet,
  type EventRow,
} from "./model";
import { label, type Lang } from "./words";
import { parseDateTime } from "@internationalized/date";

export const kinds = [
  "unknown",
  "feeding",
  "hydration",
  "weight",
  "vomit",
  "diarrhea",
  "cough",
  "sneeze",
  "appetiteLoss",
  "urine",
  "stool",
  "behavior",
] as const;
export type Kind = (typeof kinds)[number];
const tokens = new RegExp(
  cues
    .slice()
    .sort((a, b) => b.length - a.length)
    .map((x) => (/^[a-z]/.test(x) ? "\\b" + x + "\\b" : x))
    .join("|"),
  "gi",
);
export function clauses(note: string) {
  return note
    .split(
      /(?:[，,。；;！!\n]+|\.\s+|然後|接著|並且|同時|\s+(?:and then|then|and)\s+)/i,
    )
    .map((t) => t.trim())
    .filter(Boolean);
}
export function keywords(note: string) {
  return (note.toLowerCase().match(tokens) || [])
    .map((x) => cues.indexOf(x))
    .filter((i) => i >= 0);
}
function numberText(t: string) {
  return t.replace(
    /[零一二兩三四五六七八九十]+(?=次|點|時|分|克|罐|毫升|小時)/g,
    (v) => {
      const n = (c: string) =>
        c === "兩" ? 2 : "零一二三四五六七八九".indexOf(c);
      const at = v.indexOf("十");
      if (at >= 0 && at <= 1 && v.length - at <= 2)
        return String(
          (at ? n(v[0]!) : 1) * 10 + (v[at + 1] ? n(v[at + 1]!) : 0),
        );
      return v.length === 1 ? String(n(v)) : v;
    },
  );
}
function classify(text: string): Kind {
  if (
    /食[慾欲](?:不振|下降|不好)|不太想吃|吃不下|poor appetite|refused food/i.test(
      text,
    ) &&
    !/沒有|並非|not /i.test(text)
  )
    return "appetiteLoss";
  if (abstain(text)) return "unknown";
  const matches = (
    [
      ["vomit", /吐|乾嘔|vomit|threw up|puked/i],
      ["diarrhea", /腹瀉|拉稀|拉肚子|水便|diarrhea/i],
      ["cough", /咳|cough/i],
      ["sneeze", /噴嚏|sneez/i],
      ["weight", /體重|weigh/i],
      ["hydration", /喝水|喝了|飲水|drank/i],
      ["feeding", /吃了|吃完|吃掉|進食|\bate\b/i],
      ["urine", /排尿|尿尿|小便|peed|urinated/i],
      ["stool", /排便|大便|pooped/i],
    ] as const
  ).filter(([, re]) => re.test(text));
  if (matches.length > 1) return "unknown";
  return matches[0]?.[0] ?? suggest(text)?.intent ?? "unknown";
}
export function drafts(parts: string[], base: string, cloud: string[] = []) {
  let day = parseDateTime(base),
    last = "";
  return parts.map((notes, i) => {
    const t = numberText(notes.normalize("NFKC"));
    const local = classify(t);
    const ai = kinds.find((k) => k === cloud[i]);
    const kind =
      ai && ai !== "unknown" && local === "unknown" && !abstain(t) ? ai : local;
    const dayOffset = /昨天|昨日|yesterday/i.test(t)
      ? 1
      : /前天/.test(t)
        ? 2
        : /今天|today/i.test(t)
          ? 0
          : null;
    if (dayOffset !== null) {
      day = parseDateTime(base).subtract({ days: dayOffset });
      last = "";
    }
    const clock = t.match(
      /(凌晨|早上|上午|下午|中午|晚上)?\s*(\d{1,2})(?:[:點時])(\d{1,2}|半)?\s*(am|pm)?/i,
    );
    const delta = t.match(
      /(\d+|半)\s*(分鐘|小時|minutes?|hours?)\s*(前|後|ago|later)?/i,
    );
    let when = "";
    if (clock && !delta) {
      const h = Number(clock[2]),
        m = clock[3] === "半" ? 30 : Number(clock[3] || 0);
      const hour =
        /下午|中午|晚上|pm/i.test(clock[0]) && h < 12
          ? h + 12
          : /凌晨|am/i.test(clock[0]) && h === 12
            ? 0
            : h;
      if (hour < 24 && m < 60)
        when = day.set({ hour, minute: m }).toString().slice(0, 16);
    } else if (delta && (delta[3] || /過了/.test(t))) {
      const before = /前|ago/i.test(delta[3] || "");
      const minutes =
        (delta[1] === "半" ? 0.5 : Number(delta[1])) *
        (/小時|hour/i.test(delta[2]!) ? 60 : 1);
      if (minutes <= 10080 && (before || last))
        when = parseDateTime(before ? base : last)
          .add({ minutes: before ? -minutes : minutes })
          .toString()
          .slice(0, 16);
    } else if (
      dayOffset === null &&
      !/早上|下午|晚上|中午|早晨|昨晚|morning|night|yesterday/i.test(t) &&
      day.toString().slice(0, 10) === base.slice(0, 10)
    )
      when = base;
    if (/(?:昨天|前天|yesterday|昨晚)/i.test(t) && !clock && !delta) when = "";
    last = when;
    const count =
      t.match(/(\d+)\s*(?:次|times?)/i)?.[1] ??
      (/\btwice\b/i.test(t) ? "2" : "");
    const measure = t.match(
      /(\d+(?:\.\d+)?)\s*(公斤|公克|克|毫升|罐|kg|g|lb|ml|oz|can|L\b)/i,
    );
    const raw = measure?.[2]?.toLowerCase() || "";
    const unit =
      (
        {
          公斤: "kg",
          公克: "g",
          克: "g",
          毫升: "ml",
          罐: "can",
          l: "L",
        } as Record<string, string>
      )[raw] ?? raw;
    return { notes, kind, when, count, amount: measure?.[1] || "", unit };
  });
}
export type Draft = ReturnType<typeof drafts>[number];
export function entry(d: Draft, p: Pet, tz: string) {
  const { kind: k, count, unit, amount } = d;
  if (k === "unknown" || !d.notes.trim()) throw Error("invalid");
  const tally = count !== "" ? { count: Number(count) } : {};
  const quantity = amount !== "" ? { amount: Number(amount) } : {};
  const value =
    k === "feeding"
      ? {
          category: k,
          details: { ...quantity, foodUnit: amount !== "" ? unit : undefined },
        }
      : k === "hydration"
        ? {
            category: k,
            details: {
              ...quantity,
              waterUnit: amount !== "" ? unit : undefined,
            },
          }
        : k === "weight"
          ? { category: k, details: { weightValue: Number(amount), unit } }
          : k === "behavior"
            ? { category: k, details: {} }
            : k === "urine" || k === "stool"
              ? { category: "elimination", details: { kind: k, ...tally } }
              : { category: "symptom", details: { symptomType: k, ...tally } };
  return eventSchema.parse({
    ...value,
    id: uid(),
    petId: p.id,
    isDemo: p.isDemo,
    timezone: tz,
    occurredAt: utc(d.when, tz),
    notes: d.notes,
    createdAt: now(),
    updatedAt: now(),
  });
}
export function recentSymptoms(
  rows: EventRow[],
  local: string,
  timezone: string,
) {
  try {
    const end = Date.parse(utc(local, timezone));
    return rows
      .filter(
        (e) =>
          e.category === "symptom" &&
          Date.parse(e.occurredAt) <= end &&
          Date.parse(e.occurredAt) >= end - 72 * 3600000,
      )
      .slice(0, 20);
  } catch {
    return [];
  }
}
export function overview(rows: EventRow[], lang: Lang) {
  const en = lang === "en",
    symptoms = new Map<string, number>();
  let visits = 0;
  for (const e of rows) {
    if (e.category === "symptom")
      symptoms.set(
        e.details.symptomType,
        (symptoms.get(e.details.symptomType) || 0) + 1,
      );
    if (e.category === "medical_visit") visits++;
  }
  const result = Array.from(
    symptoms,
    ([k, n]) => label(k, lang) + (en ? " entries: " : "紀錄 ") + n,
  );
  if (visits) result.push((en ? "Visit entries: " : "就醫紀錄 ") + visits);
  if (!result.length) return "";
  const relevant = rows
    .filter((e) => e.category === "symptom" || e.category === "medical_visit")
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  const dates = [relevant[0]!, relevant.at(-1)!].map(
    (e) => wall(e.occurredAt, e.timezone).replace("T", " ") + " " + e.timezone,
  );
  const latest = relevant.at(-1)!;
  if (latest.category === "medical_visit" && latest.details.followUpAt)
    result.push(
      (en ? "Recorded follow-up " : "已記錄回診 ") + latest.details.followUpAt,
    );
  if (latest.category === "symptom" && relevant.length > 1)
    result.push(
      (en ? "Latest observation: " : "最後一筆觀察為 ") +
        label(latest.details.symptomType, lang),
    );
  return (
    dates[0] +
    (dates[0] === dates.at(-1) ? "" : " – " + dates.at(-1)) +
    " · " +
    result.join(" · ")
  );
}
