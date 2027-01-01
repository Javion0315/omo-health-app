import {
  orderTime as time,
  related,
  sourceDay,
  type Episode,
  type EventRow,
} from "./model";
import { suggest, abstain } from "./suggest";

import { episodeName, purpose } from "./care";
const span = 72 * 3600000;

export function topic(e: EventRow) {
  if (e.category === "symptom") {
    const k = e.details.symptomType;
    return k === "other" || k === "movement" ? undefined : k;
  }
  if (e.category !== "medical_visit") return;
  if (purpose(e.details.reason)) return;
  const text = [e.details.reason, e.details.observedSymptoms]
    .filter(Boolean)
    .join(" ");
  if (abstain(text) || /已停止|已改善|已痊癒|resolved|history of/i.test(text))
    return;
  const match = suggest(text);
  if (match?.category === "symptom") return match.intent;
}

// Only explicit links can span the window. A shared document never joins two visits.
export function groupEpisodes(
  rows: EventRow[],
  manual: Episode[],
  separate: string[],
  label: (key: string) => string,
  includeVisits = false,
) {
  const excluded = new Set([
    ...separate,
    ...manual.flatMap((a) => a.relatedEventIds),
  ]);
  const byDay = new Map<string, EventRow[]>();
  const dayKey = (e: EventRow) =>
    JSON.stringify([
      e.petId,
      sourceDay(e),
      e.timezone,
      e.location?.country,
      e.location?.city,
    ]);
  for (const e of rows)
    if (e.category === "medical_visit") {
      const key = dayKey(e);
      byDay.set(key, [...(byDay.get(key) ?? []), e]);
    }
  function autoVisit(e: EventRow) {
    if (e.category !== "weight" || related(e).length) return;
    const visits = byDay.get(dayKey(e));
    if (visits?.length === 1 && !excluded.has(visits[0]!.id)) return visits[0];
  }
  const events = rows
    .filter(
      (e) =>
        !excluded.has(e.id) &&
        (e.category === "symptom" ||
          e.category === "medical_visit" ||
          !!autoVisit(e) ||
          related(e).length === 1),
    )
    .sort((a, b) => time(a) - time(b) || a.id.localeCompare(b.id));
  const byId = new Map(events.map((e) => [e.id, e]));
  const parent = new Map<string, string>();
  function root(id: string) {
    let key = id;
    while (parent.has(key)) key = parent.get(key)!;

    if (id !== key) parent.set(id, key);
    return key;
  }
  for (const e of events) {
    const same = autoVisit(e);
    for (const id of same ? [same.id] : related(e)) {
      if (byId.get(id)?.petId !== e.petId) continue;
      const a = root(e.id),
        b = root(id);
      if (a !== b) parent.set(b, a);
    }
  }
  const parts = new Map<string, EventRow[]>();
  for (const e of events) {
    const key = root(e.id);
    if (!parts.has(key)) parts.set(key, []);
    parts.get(key)!.push(e);
  }
  type Group = { items: EventRow[]; key: string; matched: boolean };
  const groups: Group[] = [],
    recent = new Map<string, Group>();
  for (const items of parts.values()) {
    const first = items[0]!;
    const topics = new Set(
      items
        .filter(
          (e) => e.category === "symptom" || e.category === "medical_visit",
        )
        .map(topic),
    );
    const key =
      topics.size === 1 && items.every((e) => e.occurredAt.length > 10)
        ? [...topics][0]
        : undefined;
    const index = first.petId + ":" + key;
    const prev = key && recent.get(index);
    if (prev && time(items.at(-1)!) - time(prev.items[0]!) <= span) {
      prev.items.push(...items);
      prev.matched = true;
    } else {
      const group = { items, key: key || "visitGroup", matched: false };
      groups.push(group);
      if (key && time(items.at(-1)!) - time(first) <= span)
        recent.set(index, group);
    }
  }
  const result = new Map<
    string,
    { episode: Episode; titleKey: string; reason: string }
  >();
  for (const { items, key, matched } of groups) {
    if (
      items.length < 2 &&
      !(includeVisits && items[0]?.category === "medical_visit")
    )
      continue;
    const name = episodeName(items, key);
    const first = items[0]!,
      id = "auto-" + first.id;
    result.set(id, {
      titleKey: name.text ? "" : name.key || key,
      reason:
        items.length === 1
          ? "singleVisit"
          : items.some(autoVisit)
            ? "sameDayWeight"
            : matched
              ? "matchedGroup"
              : "linkedGroup",
      episode: {
        id,
        petId: first.petId,
        title: name.text || label(name.key || key),
        description: "",
        ownerNotes: "",
        status: "ongoing",
        startDate: sourceDay(first),
        endDate: "",
        relatedEventIds: items.map((e) => e.id),
        createdAt: first.createdAt,
        updatedAt: items.at(-1)!.updatedAt,
      },
    });
  }
  return result;
}
