import {
  sourceDay,
  orderTime,
  wall,
  utc,
  uid,
  now,
  type Episode,
  type EventRow,
} from "./model";
import { topic } from "./episodes";
import type { HomeDraft } from "./homeEntry";

export const symptoms = [
  "vomit",
  "diarrhea",
  "cough",
  "sneeze",
  "appetiteLoss",
] as const;
type Symptom = (typeof symptoms)[number];
export const symptomOf = (e: EventRow) => symptoms.find((x) => x === topic(e));
export function recent(
  rows: EventRow[],
  instant: number,
  zone: string,
  hours = 72,
) {
  const day = (n: number) => wall(new Date(n).toISOString(), zone).slice(0, 10);
  return rows.filter((e) =>
    e.occurredAt.length === 10
      ? sourceDay(e) >= day(instant - hours * 3600000) &&
        sourceDay(e) <= day(instant)
      : orderTime(e) <= instant && orderTime(e) >= instant - hours * 3600000,
  );
}
export function activeCases(
  rows: EventRow[],
  episodes: Episode[],
  separate: string[],
  at: number,
  zone: string,
) {
  const byId = new Map<string, Episode>();
  const excluded = new Set(separate);
  for (const ep of episodes)
    for (const id of ep.relatedEventIds) {
      if (ep.status === "closed" || byId.has(id)) excluded.add(id);
      byId.set(id, ep);
    }
  const seen = new Set<string>();
  return recent(rows, at, zone).flatMap((row) => {
    if (excluded.has(row.id)) return [];
    const kind = symptomOf(row);
    if (!kind) return [];
    const ep = byId.get(row.id);
    const key = (ep?.id ?? row.id) + kind;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ row, kind, ep }];
  });
}
export type ActiveCase = ReturnType<typeof activeCases>[number];
const named: Record<Symptom, RegExp> = {
  vomit: /嘔吐|吐|vomit|threw up/i,
  diarrhea: /拉肚子|腹瀉|diarrh/i,
  cough: /咳|cough/i,
  sneeze: /噴嚏|sneez/i,
  appetiteLoss: /食慾|胃口|appetite/i,
};
export function followPhrase(input: string) {
  const text = input
    .trim()
    .replace(/[。.!！]$/, "")
    .replace(
      /^(?:(?:今天|剛剛|剛才|早上|中午|下午|晚上|早晨|上午|牠|貓咪)|(?:this morning|this afternoon|tonight|just now)\s+)+/i,
      "",
    );
  const kind = symptoms.find((k) => named[k].test(text));
  const stopped =
    /^(?:已經)?(?:沒有|沒|未|不)再(?:發生|出現|嘔吐|吐|咳嗽?|拉肚子|腹瀉|打噴嚏)?了?$|^(?:no (?:more|further) (?:episodes?|vomiting|diarrhea|coughing|sneezing)|hasn['’]t happened again)$/i.test(
      text,
    );
  const again = text.match(
    /^又(?:嘔吐|吐|咳嗽?|拉肚子|腹瀉|打噴嚏|發生)?了?([一二兩三四五六七八九十]|[1-9]\d?)次(?:了)?$/,
  );
  const n = again?.[1];
  const count = n
    ? Number(n) || "〇一二三四五六七八九十".indexOf(n.replace("兩", "二"))
    : /^(?:once more|one more time|again|once again)$/i.test(text)
      ? 1
      : undefined;
  return { kind, stopped, count };
}
export function propose(
  items: HomeDraft[],
  cases: ActiveCase[],
  zone: string,
  anchor: string,
) {
  const d = items[0];
  if (
    !d?.when ||
    d.multiple ||
    !d.notes ||
    d.kind === "medical_visit" ||
    d.kind === "medication"
  )
    return;
  const f = followPhrase(d.notes);
  const kind = f.kind ?? symptoms.find((k) => k === d.kind);
  if (
    !kind &&
    !f.stopped &&
    !f.count &&
    (!anchor || (d.kind !== "other" && d.kind !== "unknown"))
  )
    return;
  if (d.kind !== "unknown" && d.kind !== "other" && d.kind !== kind) return;

  const options = cases.filter((c) => {
    if ((anchor && c.row.id !== anchor) || (kind && kind !== c.kind))
      return false;
    try {
      const when = utc(d.when, zone);
      if (when.length === 10 || c.row.occurredAt.length === 10)
        return sourceDay(c.row) <= d.when.slice(0, 10);
      return orderTime(c.row) <= Date.parse(when);
    } catch {
      return false;
    }
  });
  if (options.length !== 1) return;
  const target = options[0]!;
  if (!kind && target.kind === "appetiteLoss" && f.count) return;
  if (d.notes.length > 3000 || (f.stopped && d.kind !== "other")) return;
  return { target, ...f };
}
export function assignContinuation(d: HomeDraft, kind: Symptom) {
  const f = followPhrase(d.notes);
  if (f.stopped) {
    d.kind = "other";
    d.count = "";
    d.phases = [];
  } else if (!f.count && d.kind === "unknown") {
    d.kind = "other";
  } else if (f.count) {
    d.kind = kind;
    d.count = String(f.count);
  }
}
export function joinCase(
  episodes: Episode[],
  target: ActiveCase,
  entries: EventRow[],
  label: string,
) {
  const { row, ep } = target;
  if (
    entries.some((e) => e.petId !== row.petId) ||
    ep?.status === "closed" ||
    (ep && (ep.petId !== row.petId || !ep.relatedEventIds.includes(row.id)))
  )
    throw Error("invalid");
  const existing = episodes.find((e) => e.id === ep?.id);
  const ids = new Set(ep?.relatedEventIds ?? [row.id]);
  for (const e of entries) ids.add(e.id);
  const time = now();
  const next: Episode = {
    ...(ep ?? {
      title: label,
      petId: row.petId,
      createdAt: time,
      status: "ongoing",
      description: "",
      endDate: "",
      ownerNotes: "",
    }),
    id: existing?.id ?? uid(),
    startDate: [
      ep?.startDate ?? sourceDay(row),
      ...entries.map(sourceDay),
    ].sort()[0]!,
    updatedAt: time,
    relatedEventIds: [...ids],
  };
  if (existing) episodes.splice(episodes.indexOf(existing), 1, next);
  else episodes.push(next);
}
export function courseLines(
  rows: EventRow[],
  episodes: Episode[],
  label: (key: string) => string,
  en: boolean,
) {
  const groups: EventRow[][] = [];
  const included = new Set<string>();
  const index = new Map(rows.map((r) => [r.id, r]));
  for (const ep of episodes) {
    const group = ep.relatedEventIds.flatMap((id) =>
      included.has(id) ? [] : (index.get(id) ?? []),
    );
    if (group.length) groups.push(group);
    group.forEach((r) => included.add(r.id));
  }
  for (const r of rows) if (!included.has(r.id)) groups.push([r]);
  return groups.flatMap((group) => {
    const kinds = new Set(group.map(symptomOf).filter(Boolean));
    return symptoms.flatMap((k) => {
      const events = group.filter(
        (e) => e.category === "symptom" && e.details.symptomType === k,
      );
      const updates = group.filter(
        (e) => e.category === "other" && followPhrase(e.notes).stopped,
      );
      if (!events.length) return [];
      let total = 0,
        unknown = false;
      for (const e of events) {
        if (e.category !== "symptom") continue;
        if (!e.details.count) unknown = true;
        else total += e.details.count;
      }
      const days = events.map(sourceDay).sort();
      const lines = [
        [...new Set([days[0], days.at(-1)])].join(" – ") +
          " · " +
          label(k) +
          " · " +
          (total
            ? en
              ? total +
                (total === 1 ? " occurrence reported" : " occurrences reported")
              : "共計 " + total + " 次"
            : "") +
          (unknown ? (en ? " (incomplete count)" : "（次數未完整記錄）") : ""),
      ];
      for (const r of [...events, ...updates].sort(
        (a, b) =>
          orderTime(a) - orderTime(b) || a.createdAt.localeCompare(b.createdAt),
      )) {
        const f = followPhrase(r.notes);
        if (!f.stopped && !f.count) continue;
        const period = /^(?:今天)?(早上|上午|下午|中午|晚上|早晨)/.exec(
          r.notes,
        )?.[1];
        const periodEn =
          period === "下午"
            ? "afternoon"
            : period === "晚上"
              ? "evening"
              : period === "中午"
                ? "noon"
                : "morning";
        const stamp =
          r.occurredAt.length === 10
            ? r.occurredAt + (period ? " · " + (en ? periodEn : period) : "")
            : wall(r.occurredAt, r.timezone).replace("T", " ") +
              " " +
              r.timezone;
        if (
          r.category === "symptom" &&
          r.details.count &&
          f.count === r.details.count
        ) {
          lines.push(
            stamp +
              " · " +
              label(k) +
              (en ? " · Additional occurrences: " : " · 再發 ") +
              r.details.count +
              (en ? "" : " 次"),
          );
          continue;
        }
        const u = r;
        if (
          u.category === "other" &&
          f.stopped &&
          (f.kind ? f.kind === k : kinds.size === 1)
        )
          lines.push(
            stamp +
              " · " +
              label(k) +
              (en ? " · No further episodes reported" : " · 飼主回報未再發生"),
          );
      }
      return lines;
    });
  });
}
