import { cloud, cloudPublish, type PublicProfile } from "./cloud";
import { mergeDuplicates } from "../domain/duplicates";
import { legacyJournal } from "../domain/legacy";
import type { MemberView } from "../domain/member";
import {
  readJournal,
  writeJournal,
  updateDisplay,
  makeCard,
  type Card,
} from "./vault";
import { verifyAvatar } from "./avatar";
import { seedEpisodes } from "./demo";
import Dexie from "dexie";
import { z } from "zod";
import {
  episodeSchema,
  petSchema,
  eventSchema,
  attachment,
  settings,
  related,
  checkFile,
  MB,
  uid,
  type EventRow,
  type FileRow,
  type Pet,
} from "../domain/model";
export const schema = z.strictObject({
  settings,
  episodes: z.array(episodeSchema).max(1000),
  pets: z.array(petSchema).max(21),
  events: z.array(eventSchema).max(10000),
  files: z.array(attachment).max(1000),
});
export type Data = z.infer<typeof schema>;
export const initial = (): Data => ({
  episodes: [],
  pets: [],
  events: [],
  files: [],
  settings: {
    locale: "zh-TW",
    displayTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    demoMode: false,
    schemaVersion: 11,
    preferences: { separateEventIds: [] },
  },
});
export function migrate(raw: unknown) {
  // Preserve previous translations and source dates. Missing places stay unknown.
  if (
    raw &&
    typeof raw === "object" &&
    "settings" in raw &&
    raw.settings &&
    typeof raw.settings === "object" &&
    "schemaVersion" in raw.settings &&
    (raw.settings.schemaVersion === 10 ||
      raw.settings.schemaVersion === 8 ||
      raw.settings.schemaVersion === 9)
  ) {
    return { ...raw, settings: { ...raw.settings, schemaVersion: 11 } };
  }
  if (
    raw &&
    typeof raw === "object" &&
    "settings" in raw &&
    raw.settings &&
    typeof raw.settings === "object" &&
    "schemaVersion" in raw.settings &&
    ((raw.settings.schemaVersion === 1 && !("episodes" in raw)) ||
      raw.settings.schemaVersion === 2 ||
      raw.settings.schemaVersion === 3 ||
      raw.settings.schemaVersion === 4 ||
      raw.settings.schemaVersion === 5 ||
      raw.settings.schemaVersion === 6 ||
      raw.settings.schemaVersion === 7)
  )
    return {
      ...raw,
      settings: {
        ...raw.settings,
        schemaVersion: 11,
        preferences:
          (raw.settings.schemaVersion === 3 ||
            raw.settings.schemaVersion === 4 ||
            raw.settings.schemaVersion === 5 ||
            raw.settings.schemaVersion === 6 ||
            raw.settings.schemaVersion === 7) &&
          "preferences" in raw.settings
            ? raw.settings.preferences
            : {
                ...z
                  .strictObject({
                    demoEpisodesSeeded: z.boolean().optional(),
                    separateEventIds: z.array(z.never()).max(0).optional(),
                  })
                  .parse(
                    "preferences" in raw.settings
                      ? raw.settings.preferences
                      : undefined,
                  ),
                separateEventIds: [],
              },
      },
      ...(raw.settings.schemaVersion === 1 ? { episodes: [] } : {}),
    };
  return raw;
}
export function validate(data: unknown) {
  const d = schema.parse(data);
  const ids = [...d.episodes, ...d.pets, ...d.events, ...d.files].map(
    (v) => v.id,
  );
  if (
    new Set(ids).size !== ids.length ||
    d.pets.filter((p) => p.isDemo).length > 1 ||
    d.pets.filter((p) => !p.isDemo).length > 20 ||
    ((d.settings.activePetId !== undefined ||
      d.pets.filter((p) => !p.isDemo).length > 1) &&
      !d.pets.some((p) => !p.isDemo && p.id === d.settings.activePetId))
  )
    throw Error("invalid");
  const map = new Map(d.events.map((e) => [e.id, e]));
  const separate = d.settings.preferences.separateEventIds;
  if (
    new Set(separate).size !== separate.length ||
    separate.some((id) => !map.has(id))
  )
    throw Error("invalid");
  for (const ep of d.episodes) {
    const refs = ep.relatedEventIds;
    if (
      !d.pets.some((p) => p.id === ep.petId) ||
      new Set(refs).size !== refs.length ||
      refs.some((id) => map.get(id)?.petId !== ep.petId)
    )
      throw Error("invalid");
  }
  for (const e of d.events) {
    if (!d.pets.some((p) => e.petId === p.id && e.isDemo === p.isDemo))
      throw Error("invalid");
    for (const k of related(e)) {
      const target = map.get(k);
      if (
        !target ||
        target.petId !== e.petId ||
        target.category !==
          (e.category !== "medical_visit" ? "medical_visit" : "symptom")
      )
        throw Error("invalid");
    }
  }
  const counts = new Map<string, number>();
  let bytes = 0;
  for (const f of d.files) {
    const n = (counts.get(f.eventId) || 0) + 1;
    counts.set(f.eventId, n);
    bytes += f.size;
    if (n > 10 || bytes > 100 * MB) throw Error("limit");
    if (map.get(f.eventId)?.isDemo !== f.isDemo) throw Error("invalid");
  }
  return d;
}
export function remove(d: Data, id: string) {
  const prefs = d.settings.preferences;
  prefs.separateEventIds = prefs.separateEventIds.filter((k) => k !== id);
  for (const ep of d.episodes)
    ep.relatedEventIds = ep.relatedEventIds.filter((k) => k !== id);
  d.events = d.events.filter((e) => e.id !== id);
  d.files = d.files.filter((f) => f.eventId !== id);
  for (const e of d.events)
    if ("relatedEventIds" in e.details)
      e.details.relatedEventIds = related(e).filter((v) => v !== id);
}
export interface Repository {
  read(): Promise<Data>;
  save(
    e: EventRow,
    files: FileRow[],
    episode?: string,
    companions?: EventRow[],
    reuse?: string[],
  ): Promise<void>;
  profile(p: Pet): Promise<void>;
  delete(id: string): Promise<void>;
  replace(d: Data): Promise<void>;
}
const db = new Dexie("omo-health");
db.version(1).stores({ state: "key" });
const table = db.table<{ key: string; rev: string; data: Data }, string>(
  "state",
);
function loadSnapshot(raw: unknown) {
  const data = validate(migrate(raw));
  seedEpisodes(data);
  return data;
}
// The cloud journal returns the same immutable Blob until its revision changes.
// Never expose the cached snapshot to editors or reuse it for external imports.
const snapshots = new WeakMap<Blob, Data>();
async function memberSnapshot(blob: Blob) {
  const cached = snapshots.get(blob);
  if (cached) return structuredClone(cached);
  const data = await restore(blob);
  if (cloud) snapshots.set(blob, structuredClone(data));
  return data;
}

export class Local implements Repository {
  private temporary?: Data;
  constructor(readonly trial = false) {
    if (trial) this.temporary = initial();
  }
  private rev = "";
  member = "";
  private last: EventRow[] = [];
  async open(view: MemberView) {
    if (this.trial || !view.user) throw Error("invalid");
    this.member = view.user;
    this.rev = "";
    const d = await this.read();
    const migrateLegacy = !this.rev && view.items.length > 0;
    if (migrateLegacy) {
      const { pets, events } = legacyJournal(view.items);
      d.pets = pets;
      d.events = events;
      d.settings.activePetId = pets[0]?.id;
      await this.replace(d);
    }
    if (view.admin && !view.digest && migrateLegacy) {
      const published = view.items.flatMap((r, i) => {
        const event = d.events[i];
        if (
          !event ||
          !r.shared ||
          !d.pets.some((p) => p.id === event.petId && p.name === r.pet)
        )
          return [];
        return [makeCard(event, r.pet, event.notes, [])];
      });
      await this.display(() => published);
    }
  }
  async shareProfile(expected: string, name: string, profile?: PublicProfile) {
    if (!cloud || this.trial || !this.member) throw Error("invalid");
    await cloudPublish(this.rev, (cards) => cards, { expected, name, profile });
  }
  async display(fn: (cards: Card[]) => Card[], expected?: string) {
    if (this.trial || (!cloud && this.member !== "admin"))
      throw Error("invalid");
    await updateDisplay(this.rev, fn, expected);
  }
  async prepareRefresh(blob: Blob, rev: string) {
    const data = await memberSnapshot(blob);
    const last = structuredClone(data.events);
    return () => {
      this.rev = rev;
      this.last = last;
      return data;
    };
  }
  async read() {
    if (this.temporary) return structuredClone(this.temporary);
    if (this.member) {
      const row = await readJournal(this.member);
      const data = row ? await memberSnapshot(row.blob) : initial();
      this.rev = row?.rev || "";
      this.last = structuredClone(data.events);
      return data;
    }
    const row = await table.get("local");
    this.rev = row?.rev || "";
    return row ? loadSnapshot(row.data) : initial();
  }
  async replace(raw: Data, reset = true) {
    const data = validate(raw);
    await Promise.all(data.files.map(checkFile));
    for (const pet of data.pets) await verifyAvatar(pet.avatar);
    if (this.trial) {
      this.temporary = structuredClone(data);
      return;
    }
    if (this.member) {
      data.settings.demoMode = false;
      const demoIds = new Set(
        data.events.filter((e) => e.isDemo).map((e) => e.id),
      );
      data.pets = data.pets.filter((p) => !p.isDemo);
      data.events = data.events.filter((e) => !e.isDemo);
      data.files = data.files.filter((f) => !f.isDemo);
      data.episodes = data.episodes.filter((e) =>
        data.pets.some((p) => p.id === e.petId),
      );
      data.settings.preferences.separateEventIds =
        data.settings.preferences.separateEventIds.filter(
          (id) => !demoIds.has(id),
        );
      validate(data);
      const snapshot = await backup(data);
      this.rev = await writeJournal(
        this.member,
        this.rev,
        snapshot,
        data.events,
        this.last,
        reset,
      );
      if (cloud) snapshots.set(snapshot, data);
      return;
    }
    const rev = uid();
    await db.transaction("rw", table, async () => {
      if (((await table.get("local"))?.rev || "") !== this.rev)
        throw Error("stale");
      await table.put({ key: "local", rev, data });
    });
    this.rev = rev;
  }
  async change(fn: (d: Data) => void) {
    if (this.temporary) {
      const data = structuredClone(this.temporary);
      fn(data);
      return this.replace(data);
    }
    if (this.member) {
      const row = await readJournal(this.member);
      if ((row?.rev || "") !== this.rev) throw Error("stale");
      const data = row ? await memberSnapshot(row.blob) : initial();
      fn(data);
      return this.replace(data, false);
    }
    const row = await table.get("local");
    const d = row ? loadSnapshot(row.data) : initial();
    fn(d);
    await this.replace(d);
  }
  async save(
    e: EventRow,
    files: FileRow[],
    episode?: string,
    companions: EventRow[] = [],
    reuse?: string[],
  ) {
    await this.change((d) => {
      for (const extra of companions) {
        if (
          extra.petId !== e.petId ||
          extra.isDemo !== e.isDemo ||
          extra.id === e.id ||
          d.events.some((v) => v.id === extra.id)
        )
          throw Error("invalid");
        d.events.push(extra);
      }
      if (episode) {
        const ep = d.episodes.find(
          (a) => a.id === episode && a.petId === e.petId,
        );
        if (!ep) throw Error("invalid");
        if (!ep.relatedEventIds.includes(e.id)) ep.relatedEventIds.push(e.id);
        ep.relatedEventIds.push(...companions.map((v) => v.id));
        ep.updatedAt = e.updatedAt;
      }
      d.events = [...d.events.filter((x) => x.id !== e.id), e];
      d.files = [...d.files.filter((f) => f.eventId !== e.id), ...files];
      if (reuse) mergeDuplicates(d, e.petId, reuse);
    });
  }
  async delete(id: string) {
    await this.change((d) => remove(d, id));
  }
  async profile(p: Pet) {
    await this.change((d) => {
      const index = d.pets.findIndex((x) => x.id === p.id);
      if (index < 0) d.pets.push(p);
      else d.pets[index] = p;
      d.settings.demoMode = p.isDemo;
      if (!p.isDemo) d.settings.activePetId = p.id;
    });
  }
}
export async function backup(d: Data) {
  const files = [];
  for (const f of d.files) {
    const blob = await new Promise<string>((ok, fail) => {
      const reader = new FileReader();
      reader.onload = () => ok(String(reader.result).split(",")[1]!);
      reader.onerror = fail;
      reader.readAsDataURL(f.blob);
    });
    files.push({ ...f, blob });
  }
  return new Blob([JSON.stringify({ ...d, files })], {
    type: "application/json",
  });
}
function decodeAttachment(text: string) {
  // Avoid creating a boxed number for every byte of a large report.
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
export async function restore(file: Blob) {
  if (file.size > 160 * MB) throw Error("limit");
  const raw = z
    .strictObject({
      ...schema.shape,
      files: z
        .array(attachment.extend({ blob: z.string().max(67 * MB) }))
        .max(1000),
    })
    .parse(migrate(JSON.parse(await file.text())));
  const files = raw.files.map((f) => ({
    ...f,
    blob: new Blob([decodeAttachment(f.blob)], {
      type: f.mimeType,
    }),
  }));
  const d = validate({ ...raw, files });
  await Promise.all(files.map(checkFile));
  for (const pet of d.pets) await verifyAvatar(pet.avatar);
  return d;
}
