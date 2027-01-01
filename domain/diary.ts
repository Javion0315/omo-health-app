import { z } from "zod";
import { emesis, observation } from "./observationText";

import { abstain, suggest } from "./suggest";
import {
  wall,
  orderTime,
  sourceDay,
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
// Use only a single, affirmative symptom for automatic entry.
export function symptomDraft(text: string) {
  const hit = suggest(text);
  if (hit?.category !== "symptom") return;
  const kind = hit.details.symptomType;
  if (kind === "vomit") {
    const v = observation(text);
    if (v.ambiguous) return;
    return { kind, count: v.total, phases: v.phases };
  }
  const count = measurements(text, kind).count;
  return { kind, count: count ? Number(count) : undefined, phases: [] };
}
export function clauses(note: string) {
  if (emesis.test(note) && observation(note).phases.length >= 2) return [note];
  // A meal-time preface alone is not a second feeding record.
  if (
    /^(?:剛)?吃完(?:沒多久|不久|之後|後)[，,]\s*[^，,。；;！!\n]*(?:吐|嘔)[^，,。；;！!\n]*[。！!]?$/u.test(
      note.trim(),
    )
  )
    return [note];
  return note
    .split(
      /(?:[，。；;！!\n]+|(?<!\d),|,(?!\d)|\.\s+|(?:(?<!沒|未|不|沒有)再|也|之後|後去|後)(?=小便|大便|喝水|喝了|排尿|排便|打了?噴嚏|咳嗽|吐了|嘔吐|吃了)|然後|接著|並且|同時|\s+(?:and then|then|and)\s+)/i,
    )
    .map((t) => t.trim())
    .filter(Boolean);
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
  if (/(?:loose|watery) stools?\b/i.test(text)) return "diarrhea";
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
// A change, range or serving size is not a measured total.
export function measurements(input: string, kind: Kind) {
  const blank = { count: "", amount: "", unit: "" };
  if (/[一二兩三四五六七八九][一二兩三四五六七八九]次/.test(input))
    return blank;
  const t = numberText(input.normalize("NFKC"));
  if (
    kind === "unknown" ||
    abstain(t) ||
    /約|左右|差不多|大約|至少|超過|不到|快要|幾次|\b(?:about|around|roughly|at least|almost|approximately|over|under)\b/i.test(
      t,
    )
  )
    return blank;
  if (
    /[\d一二兩三四五六七八九十]\s*(?:到|至|或|[-–~～/、]|to|or)\s*[\d一二兩三四五六七八九十]|[+-]\s*\d|\d,\d|(?:^|[^\d])\.\d|[<>=≤≥]|(?:\d|一|二|兩|三)個?半|(?:兩三|三四|四五)\d*/i.test(
      t,
    )
  )
    return blank;
  if (kind === "vomit") {
    const v = observation(t);
    return { ...blank, count: v.ambiguous ? "" : String(v.total ?? "") };
  }
  if (
    ["sneeze", "cough", "urine", "stool", "diarrhea", "appetiteLoss"].includes(
      kind,
    )
  ) {
    const counts = [
      ...t.matchAll(/(\d+)\s*(?:次|回|times?\b)|\b(once|twice)\b/gi),
    ];
    if (counts.length !== 1 || /\d\.\d|第\d/.test(t)) return blank;
    const m = counts[0]!;
    const n = Number(m[1] ?? (m[2]?.toLowerCase() === "once" ? 1 : 2));
    return { ...blank, count: n > 0 && n <= 9999 ? String(n) : "" };
  }
  if (!["hydration", "feeding", "weight"].includes(kind)) return blank;
  if (
    /瘦|胖|增|減|輕了|重了|下降|上升|變重|少了|多了|比昨|剩|每|一半|半罐|\b(?:lost|gained|up|down|less|more|per|left|half|each|from)\b/i.test(
      t,
    )
  )
    return blank;
  const candidates = [
    ...t.matchAll(
      /(\d+(?:\.\d+)?)\s*(公斤|公克|克|毫升|公升|罐(?!頭)|(?:kg|g|lb|ml|oz|cans?|L)\b)/gi,
    ),
  ];
  if (candidates.length !== 1) return blank;
  const [, amount, raw] = candidates[0]!;
  const unit =
    (
      {
        公斤: "kg",
        公克: "g",
        克: "g",
        毫升: "ml",
        公升: "L",
        罐: "can",
        cans: "can",
        l: "L",
      } as Record<string, string>
    )[raw!.toLowerCase()] ?? raw!.toLowerCase();
  const allowed =
    kind === "weight"
      ? ["kg", "lb", "g"]
      : kind === "feeding"
        ? ["g", "oz", "can"]
        : ["ml", "L"];
  if (
    !allowed.includes(unit) ||
    !amount ||
    Number(amount) > 1e7 ||
    (kind === "weight" &&
      (!Number(amount) ||
        Number(amount) *
          ({ kg: 1, lb: 0.45359237, g: 0.001 } as Record<string, number>)[
            unit
          ]! >
          50))
  )
    return blank;
  return { ...blank, amount, unit };
}
export const datePattern =
  /(?<!\d)(\d{4})[年./-](\d{1,2})[月./-](\d{1,2})日?(?!\d)/g;
export function noteDay(date: RegExpMatchArray) {
  const iso = [
    date[1],
    date[2]!.padStart(2, "0"),
    date[3]!.padStart(2, "0"),
  ].join("-");
  if (z.iso.date().safeParse(iso).success) return iso;
}
export function drafts(parts: string[], base: string) {
  let day = parseDateTime(base),
    last = "";
  return parts.map((notes) => {
    const t = numberText(notes.normalize("NFKC"));
    const kind = classify(t);
    const dates = [...notes.normalize("NFKC").matchAll(datePattern)];
    const explicit = dates.length === 1 ? noteDay(dates[0]!) : undefined;
    const dayOffset = /昨天|昨日|昨晚|yesterday|last night/i.test(t)
      ? 1
      : /前天/.test(t)
        ? 2
        : /今天|today/i.test(t)
          ? 0
          : null;
    if (explicit) {
      day = parseDateTime(explicit + "T00:00");
      last = "";
    } else if (dayOffset !== null) {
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
      !explicit &&
      dayOffset === null &&
      !/早上|下午|晚上|中午|早晨|昨晚|morning|night|yesterday/i.test(t) &&
      day.toString().slice(0, 10) === base.slice(0, 10)
    )
      when = base;
    if (!when && !clock && !delta) when = day.toString().slice(0, 10);
    if (dates.length && !explicit) when = "";
    last = when.length > 10 ? when : "";
    return { notes, kind, when, ...measurements(notes, kind) };
  });
}
export type Draft = ReturnType<typeof drafts>[number];
export function entry(d: Draft, p: Pet, tz: string, hasFile = false) {
  const { kind: k, count, unit, amount } = d;
  if (k === "unknown" || (!hasFile && !d.notes.trim())) throw Error("invalid");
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
    if (local.length === 10) return [];
    const end = Date.parse(utc(local, timezone));
    return rows
      .filter(
        (e) =>
          e.category === "symptom" &&
          e.occurredAt.length > 10 &&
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
    .sort((a, b) => orderTime(a) - orderTime(b));
  const dates = [relevant[0]!, relevant.at(-1)!].map(
    (e) => wall(e.occurredAt, e.timezone).replace("T", " ") + " " + e.timezone,
  );
  const latest = relevant.at(-1)!;
  if (latest.category === "medical_visit" && latest.details.followUpAt)
    result.push(
      (en ? "Recorded follow-up " : "已記錄回診 ") + latest.details.followUpAt,
    );
  const uncertain = relevant.some(
    (e) => sourceDay(e) === sourceDay(latest) && e.occurredAt.length === 10,
  );
  if (!uncertain && latest.category === "symptom" && relevant.length > 1)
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
