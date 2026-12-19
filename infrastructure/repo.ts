import Dexie from "dexie";
import { z } from "zod";
import {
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
  pets: z.array(petSchema).max(2),
  events: z.array(eventSchema).max(10000),
  files: z.array(attachment).max(1000),
});
export type Data = z.infer<typeof schema>;
export const initial = (): Data => ({
  pets: [],
  events: [],
  files: [],
  settings: {
    locale: "zh-TW",
    displayTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    demoMode: false,
    schemaVersion: 1,
    preferences: {},
  },
});
export function validate(data: Data) {
  const d = schema.parse(data);
  const ids = [...d.pets, ...d.events, ...d.files].map((v) => v.id);
  if (
    new Set(ids).size !== ids.length ||
    new Set(d.pets.map((p) => p.isDemo)).size !== d.pets.length
  )
    throw Error("invalid");
  const map = new Map(d.events.map((e) => [e.id, e]));
  for (const e of d.events) {
    if (!d.pets.some((p) => e.petId === p.id && e.isDemo === p.isDemo))
      throw Error("invalid");
    for (const k of related(e)) {
      const target = map.get(k);
      if (
        !target ||
        target.petId !== e.petId ||
        target.category !==
          (e.category === "medication" ? "medical_visit" : "symptom")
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
  d.events = d.events.filter((e) => e.id !== id);
  d.files = d.files.filter((f) => f.eventId !== id);
  for (const e of d.events)
    if ("relatedEventIds" in e.details)
      e.details.relatedEventIds = related(e).filter((v) => v !== id);
}
export interface Repository {
  read(): Promise<Data>;
  save(e: EventRow, files: FileRow[]): Promise<void>;
  profile(p: Pet): Promise<void>;
  delete(id: string): Promise<void>;
  replace(d: Data): Promise<void>;
}
const db = new Dexie("omo-health");
db.version(1).stores({ state: "key" });
const table = db.table<{ key: string; rev: string; data: Data }, string>(
  "state",
);
export class Local implements Repository {
  private rev = "";
  async read() {
    const row = await table.get("local");
    this.rev = row?.rev || "";
    return row?.data || initial();
  }
  async replace(raw: Data) {
    const data = validate(raw);
    await Promise.all(data.files.map(checkFile));
    const rev = uid();
    await db.transaction("rw", table, async () => {
      if (((await table.get("local"))?.rev || "") !== this.rev)
        throw Error("stale");
      await table.put({ key: "local", rev, data });
    });
    this.rev = rev;
  }
  async change(fn: (d: Data) => void) {
    const row = await table.get("local");
    const d = row?.data || initial();
    fn(d);
    await this.replace(d);
  }
  async save(e: EventRow, files: FileRow[]) {
    await this.change((d) => {
      d.events = [...d.events.filter((x) => x.id !== e.id), e];
      d.files = [...d.files.filter((f) => f.eventId !== e.id), ...files];
    });
  }
  async delete(id: string) {
    await this.change((d) => remove(d, id));
  }
  async profile(p: Pet) {
    await this.change((d) => {
      d.pets = [...d.pets.filter((x) => x.id !== p.id), p];
      d.settings.demoMode = p.isDemo;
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
export async function restore(file: Blob) {
  if (file.size > 160 * MB) throw Error("limit");
  const raw = z
    .strictObject({
      ...schema.shape,
      files: z
        .array(attachment.extend({ blob: z.string().max(67 * MB) }))
        .max(1000),
    })
    .parse(JSON.parse(await file.text()));
  const files = raw.files.map((f) => ({
    ...f,
    blob: new Blob([Uint8Array.from(atob(f.blob), (c) => c.charCodeAt(0))], {
      type: f.mimeType,
    }),
  }));
  const d = validate({ ...raw, files });
  await Promise.all(files.map(checkFile));
  return d;
}
