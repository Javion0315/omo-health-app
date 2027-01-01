import {
  now,
  type Episode,
  related,
  sourceDay,
  type EventRow,
  type FileRow,
} from "./model";

export type Duplicate = {
  index: number;
  row: EventRow;
  match: EventRow;
  prior?: number;
  exact: boolean;
  weightMatch?: boolean;
  reusable?: boolean;
};

// Compare user-entered fields, not database IDs, creation times or object key order.
function fields(row: EventRow) {
  return JSON.stringify(
    [row.category, row.notes, row.details, row.originalNote],
    (key, value: unknown) => {
      if (key === "relatedEventIds") return undefined;
      if (typeof value === "string")
        return value.trim().replace(/\r\n?/g, "\n");
      if (value && typeof value === "object" && !Array.isArray(value))
        return Object.fromEntries(
          Object.entries(value).sort(([a], [b]) => a.localeCompare(b)),
        );
      return value;
    },
  );
}

async function sameFiles(a: FileRow[], b: FileRow[]) {
  if (a.length !== b.length) return false;
  const left = [...b];
  for (const file of a) {
    let found = false;
    for (const [i, other] of left.entries()) {
      if (
        file.size !== other.size ||
        file.mimeType !== other.mimeType ||
        file.documentType !== other.documentType
      )
        continue;
      let equal = true;
      for (let start = 0; start < file.size; start += 1048576) {
        const [x, y] = await Promise.all(
          [file, other].map((f) =>
            f.blob.slice(start, start + 1048576).arrayBuffer(),
          ),
        );
        const bytes = new Uint8Array(y!);
        if (new Uint8Array(x!).some((v, j) => v !== bytes[j])) {
          equal = false;
          break;
        }
      }
      if (equal) {
        left.splice(i, 1);
        found = true;
        break;
      }
    }
    if (!found) return false;
  }
  return true;
}

// Keep a visit, its measurements and medication together. A partial match is
// reviewable but never eligible for skipping the entire group.
export async function findDuplicates(
  groups: EventRow[][],
  stored: EventRow[],
  attachments: FileRow[],
  incoming: FileRow[],
) {
  const byDay = new Map<string, EventRow[]>();
  const key = (e: EventRow) =>
    JSON.stringify([
      e.petId,
      e.isDemo,
      e.category,
      e.timezone,
      e.location?.country,
      e.location?.city,
      sourceDay(e),
    ]);
  function indexRow(e: EventRow) {
    const k = key(e);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k)!.push(e);
  }
  const rows = groups.flat();
  const pending = new Set(rows.map((e) => e.id));
  const categories = new Set(rows.map((e) => e.category));
  const pets = new Set(rows.map((e) => e.petId));
  for (const e of stored)
    if (pets.has(e.petId) && categories.has(e.category) && !pending.has(e.id))
      indexRow(e);
  const prior = new Map<string, number>();
  const hits: Duplicate[] = [];
  const files = new Map<string, FileRow[]>();
  for (const f of [
    ...attachments.filter((a) => !pending.has(a.eventId)),
    ...incoming,
  ]) {
    if (!files.has(f.eventId)) files.set(f.eventId, []);
    files.get(f.eventId)!.push(f);
  }
  const same = async (a: EventRow, b: EventRow) =>
    a.id !== b.id &&
    fields(a) === fields(b) &&
    (await sameFiles(files.get(a.id) ?? [], files.get(b.id) ?? []));
  for (const [index, group] of groups.entries()) {
    const row = group.find((e) => e.category === "medical_visit") ?? group[0]!;
    let hit: Duplicate | undefined;
    for (const match of byDay.get(key(row)) ?? []) {
      if (!(await same(row, match))) continue;
      const ids = new Map([[row.id, match.id]]);
      const peers = [match];
      for (const extra of group) {
        if (extra === row) continue;
        for (const other of byDay.get(key(extra)) ?? []) {
          if (peers.includes(other) || other.occurredAt !== extra.occurredAt)
            continue;
          if (!(
            related(match).includes(other.id) ||
            related(other).includes(match.id)
          ))
            continue;
          if (await same(extra, other)) {
            ids.set(extra.id, other.id);
            peers.push(other);
            break;
          }
        }
      }
      const exact =
        row.occurredAt === match.occurredAt &&
        ids.size === group.length &&
        group.every((e) => {
          const peer = peers.find((p) => p.id === ids.get(e.id))!;
          const refs = related(peer);
          return (
            refs.length === related(e).length &&
            related(e).every((id) => refs.includes(ids.get(id) ?? id))
          );
        });
      hit = { index, row, match, prior: prior.get(match.id), exact };
      if (exact) break;
    }
    // A new visit may include a measurement already recorded on its own.
    if (!hit && row.category === "medical_visit") {
      const weight = group.find((e) => e.category === "weight");
      if (
        weight &&
        weight !== group[0] &&
        !weight.notes.trim() &&
        !files.has(weight.id)
      ) {
        const candidates = (byDay.get(key(weight)) ?? []).filter(
          (other) => historyKey(other) === historyKey(weight),
        );
        const match = candidates[0];
        if (match) {
          const reusable =
            candidates.length === 1 &&
            !prior.has(match.id) &&
            related(match).every((id) => id === row.id) &&
            (weight.occurredAt.length === 10 ||
              weight.occurredAt === match.occurredAt);
          hit = {
            index,
            row: weight,
            match,
            prior: prior.get(match.id),
            exact: false,
            weightMatch: true,
            reusable,
          };
        }
      }
    }
    if (hit) hits.push(hit);
    if (!hit?.exact)
      for (const e of group) {
        indexRow(e);
        prior.set(e.id, index);
      }
  }
  return hits;
}

// Historical review deliberately ignores attachments and clock precision.
// Only the caregiver can decide whether the observations are the same event.
function historyKey(e: EventRow) {
  return JSON.stringify([
    e.petId,
    e.isDemo,
    e.timezone,
    e.location?.country,
    e.location?.city,
    sourceDay(e),
    e.category === "weight"
      ? [e.details.weightValue, e.details.unit]
      : fields(e),
  ]);
}
export function duplicateGroups(rows: EventRow[]) {
  const map = new Map<string, EventRow[]>();
  for (const e of rows) {
    const k = historyKey(e);
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(e);
  }
  return [...map.values()].filter((group) => group.length > 1);
}
type Journal = {
  events: EventRow[];
  files: FileRow[];
  episodes: Episode[];
  settings: { preferences: { separateEventIds: string[] } };
};

export function mergeProblem(rows: EventRow[], fileCount: number) {
  if (fileCount > 10) return "files";
  if (rows.length < 2) return "selection";
  if (new Set(rows.map((e) => e.originalNote)).size > 1) return "notes";
  if (
    rows[0]?.category === "weight" &&
    new Set(rows.map((e) => e.notes).filter((s) => s.trim())).size > 1
  )
    return "notes";
  const n = new Set(rows.flatMap(related)).size;
  if (n > (rows[0]!.category === "weight" ? 1 : 500)) return "links";
  return "";
}

// Mutate only the repository's isolated working copy. The first ID is the survivor.
export function mergeDuplicates(d: Journal, petId: string, ids: string[]) {
  const selected = new Set(ids);
  const keep = d.events.find((e) => e.id === ids[0]);
  const rows = d.events.filter((e) => selected.has(e.id));
  const files = d.files.filter((f) => selected.has(f.eventId));
  if (
    !keep ||
    keep.petId !== petId ||
    ids.length !== selected.size ||
    rows.length !== ids.length ||
    rows.some((e) => historyKey(e) !== historyKey(keep)) ||
    mergeProblem(rows, files.length)
  )
    throw Error("invalid");
  if (keep.category === "weight" && !keep.notes.trim())
    keep.notes = rows.find((e) => e.notes.trim())?.notes ?? keep.notes;
  const stamp = now();
  const remap = (refs: string[]) => [
    ...new Set(refs.map((id) => (selected.has(id) ? keep.id : id))),
  ];
  const links = [...new Set(rows.flatMap(related))];
  if (links.length) Object.assign(keep.details, { relatedEventIds: links });
  keep.updatedAt = stamp;
  for (const file of files) file.eventId = keep.id;
  d.events = d.events.filter((e) => !selected.has(e.id) || e.id === keep.id);
  const changed = (refs: string[]) =>
    refs.some((id) => id !== keep.id && selected.has(id));
  for (const e of d.events) {
    if (!changed(related(e))) continue;
    Object.assign(e.details, { relatedEventIds: remap(related(e)) });
    e.updatedAt = stamp;
  }
  for (const ep of d.episodes) {
    if (!changed(ep.relatedEventIds)) continue;
    ep.relatedEventIds = remap(ep.relatedEventIds);
    ep.updatedAt = stamp;
  }
  const prefs = d.settings.preferences;
  prefs.separateEventIds = remap(prefs.separateEventIds);
}
