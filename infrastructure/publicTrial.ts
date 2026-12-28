import {
  now,
  blankPet,
  fields,
  options,
  uid,
  eventSchema,
  sourceDay,
  episodeSchema,
  type EventRow,
  type Cat,
} from "../domain/model";
import { label } from "../domain/words";
import { contentNames } from "../domain/observationText";
import { initial, validate } from "./repo";
import type { PublicProfile } from "./cloud";
import type { Card } from "./vault";
const matches = (key: string, text: string) =>
  ["zh-TW", "en"].some(
    (lang) => label(key, lang === "en" ? "en" : "zh-TW") === text,
  );
const numeric = new Set([
  "amount",
  "count",
  "durationSeconds",
  "weightValue",
  "temperatureC",
  "dose",
  "cost",
]);
const unknown = "未公開 / Not shared";
// Only hydrate fields explicitly labelled in the approved public text.
function projection(c: Card, petId: string) {
  const stamp = c.time.length === 10 ? now() : c.time;
  const base = {
    id: uid(),
    petId,
    occurredAt: c.time,
    timezone: c.zone,
    createdAt: stamp,
    updatedAt: stamp,
    isDemo: false,
  };
  const details: Record<string, string | number | unknown[]> = {};
  const keys = fields(c.category).filter((k) => k !== "relatedEventIds");
  if (c.category === "symptom")
    keys.push(
      "customSymptom",
      "count",
      "meal",
      "appearance",
      "durationSeconds",
      "bodyPart",
      "response",
    );
  const lines = c.text.split(/\r?\n/);
  const seen = new Set<string>();
  let notes = c.bundle ? "" : c.text;
  if (c.bundle) {
    for (const [i, line] of lines.entries()) {
      const pos = line.indexOf(" — ");
      if (pos < 1) continue;
      const title = line.slice(0, pos),
        value = line.slice(pos + 3);
      if (matches("notes", title)) {
        notes = [value, ...lines.slice(i + 1)].join("\n");
        break;
      }
      if (
        c.category === "symptom" &&
        ["吃了什麼", "Food eaten"].includes(title)
      ) {
        details.intake = value;
        continue;
      }
      if (c.category === "symptom" && ["順序", "Sequence"].includes(title)) {
        const phases = value.split(" → ").map((part) => {
          const [n, name] = part.split(" × ");
          const content = Object.entries(contentNames).find(([, names]) =>
            names.some((v) => v === name),
          )?.[0];
          return { count: Number(n), content };
        });
        if (phases.every((p) => p.content)) details.phases = phases;
        continue;
      }
      const key = keys.find((k) => matches(k, title));
      if (!key || !value) continue;
      if (seen.has(key)) {
        delete details[key];
        continue;
      }
      seen.add(key);
      if (Object.hasOwn(options, key)) {
        const choice = options[key as keyof typeof options].find((v) =>
          matches(v, value),
        );
        if (choice) details[key] = choice;
      } else if (numeric.has(key)) {
        if (/^\d+(?:\.\d+)?$/.test(value)) details[key] = Number(value);
      } else details[key] = value;
    }
  } else if (c.category === "weight") {
    const m = c.text
      .trim()
      .match(/^(?:(?:體重|Weight) · )?(\d+(?:\.\d+)?) (kg|g|lb)$/);
    if (m) {
      details.weightValue = Number(m[1]);
      details.unit = m[2]!;
    }
  } else if (c.category === "symptom") {
    const vomit = lines[1]?.match(
      /^嘔吐 \/ Vomiting · (?:(\d+) 次 \/ \d+ episodes?|未記錄 \/ Not recorded)$/,
    );
    if (vomit) {
      details.symptomType = "vomit";
      if (vomit[1]) details.count = Number(vomit[1]);
    }
  }
  const fallback = (category: Cat) =>
    category === "medical_visit"
      ? { clinicName: unknown, reason: unknown }
      : category === "symptom"
        ? { symptomType: "other", customSymptom: unknown }
        : {};
  if (c.category === "medical_visit") {
    details.clinicName ??= unknown;
    details.reason ??= unknown;
  }
  if (c.category === "symptom" && !details.symptomType) {
    details.symptomType = "other";
    details.customSymptom ??= unknown;
  }
  if (!Object.keys(details).length || Object.values(details).includes(unknown))
    notes = c.text;
  const fit = (v: string) =>
    v.length <= 3000 ? v : "完整內容請展開公開原文 / See the full shared text";
  const event = eventSchema.safeParse({
    ...base,
    category: c.category,
    details,
    notes: fit(notes),
  });
  if (event.success) return event.data;
  const category = c.category === "weight" ? "other" : c.category;
  return eventSchema.parse({
    ...base,
    category,
    details: fallback(category),
    notes: fit(c.text),
  });
}
export function publicTrial(cards: Card[], profiles: PublicProfile[] = []) {
  const d = initial();
  const originals = new Map<string, string>();
  const missingStatus = new Set<string>();
  const groups = new Map<string, { row: EventRow; card: Card }[]>();
  for (const c of [...cards].sort((a, b) => b.time.localeCompare(a.time))) {
    let p = d.pets.find((p) => p.name === c.pet);
    if (!p) {
      p = { ...blankPet(), name: c.pet };
      d.pets.push(p);
    }
    const row = projection(c, p.id);
    d.events.push(row);
    originals.set(row.id, c.text);
    for (const f of c.files) {
      if (f.eventId !== c.id || f.isDemo) throw Error("invalid");
      d.files.push({ ...f, id: uid(), eventId: row.id });
    }
    if (c.bundle) {
      const k = p.id + c.bundle;
      const group = groups.get(k) || [];
      group.push({ row, card: c });
      groups.set(k, group);
    }
  }
  for (const profile of profiles) {
    let pet = d.pets.find((p) => p.name === profile.name);
    if (!pet) {
      pet = { ...blankPet(), name: profile.name };
      d.pets.push(pet);
    }
    for (const k of [
      "avatar",
      "breed",
      "birthDate",
      "sex",
      "neuteredStatus",
    ] as const) {
      if (profile[k]) Object.assign(pet, { [k]: profile[k] });
    }
  }
  d.settings.activePetId = d.pets[0]?.id;
  for (const group of groups.values()) {
    const sorted = group.reverse();
    const first = sorted[0]!;
    const [title, metadata] = first.card.text.split(/\r?\n/);
    const meta = sorted
      .map(({ card }) => card.text.split(/\r?\n/)[1])
      .find((v) => /^\d{4}-\d\d-\d\d · /.test(v || ""));
    const parts = (meta || metadata || "").split(" · ");
    const end = parts[1]?.match(/^\d{4}-\d\d-\d\d$/)?.[0] || "";
    const status = ["closed", "improving", "ongoing"].find((k) =>
      matches(k, parts[end ? 2 : 1] || ""),
    );
    const dates = sorted.map(({ row }) => sourceDay(row)).sort();
    const ep = episodeSchema.safeParse({
      id: uid(),
      petId: first.row.petId,
      title: title?.trim().slice(0, 160) || "公開事件 / Shared episode",
      description: meta
        ? parts
            .slice(end ? 3 : 2)
            .join(" · ")
            .slice(0, 3000)
        : "",
      ownerNotes: "",
      status: status || "ongoing",
      startDate: meta ? parts[0] : dates[0],
      endDate: end,
      relatedEventIds: sorted.map((x) => x.row.id),
      createdAt: first.row.createdAt,
      updatedAt: sorted.at(-1)!.row.updatedAt,
    });
    if (ep.success) {
      d.episodes.push(ep.data);
      if (!status) missingStatus.add(ep.data.id);
    }
  }
  return { data: validate(d), originals, missingStatus };
}
