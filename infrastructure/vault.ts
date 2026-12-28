import { cloud, cloudRead, cloudWrite, cloudPublish, readCards } from "./cloud";
import Dexie from "dexie";
import { z } from "zod";
import {
  attachment,
  cats,
  checkFile,
  MB,
  uid,
  type EventRow,
  type FileRow,
} from "../domain/model";
import type { MemberView } from "../domain/member";
const db = new Dexie("omo-member-v1");
db.version(1).stores({ private: "user", display: "digest" });
type Cipher = { iv: Uint8Array<ArrayBuffer>; bytes: ArrayBuffer };
const journals = db.table<{ user: string; rev: string; body: Cipher }, string>(
  "private",
);
export const card = z.strictObject({
  id: z.uuid(),
  pet: z.string().min(1).max(160),
  category: z.enum(cats),
  time: z.iso.datetime().or(z.iso.date()),
  zone: z.string().max(100),
  bundle: z.uuid().optional(),
  text: z.string().max(5000),
  files: z.array(attachment).max(10),
});
export type Card = z.infer<typeof card>;
const display = db.table<{ digest: string; cards: Card[] }, string>("display");
export async function request<T>(
  action: string,
  payload?: unknown,
): Promise<T> {
  const r = await fetch("/member", {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, payload }),
  });
  if (!r.ok) throw Error(String(r.status));
  return r.json();
}
async function key(user: string) {
  const { secret } = await request<{ secret: string }>("vault", { user });
  const bytes = Uint8Array.from(secret.match(/../g)!, (x) => parseInt(x, 16));
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, [
    "decrypt",
    "encrypt",
  ]);
}
export async function readJournal(user: string) {
  if (cloud) return cloudRead(user);
  const row = await journals.get(user);
  if (!row) return;
  const raw = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: row.body.iv },
    await key(user),
    row.body.bytes,
  );
  return { rev: row.rev, blob: new Blob([raw]) };
}
const hash = async (blob: Blob) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
export async function digestOf(cards: Card[]) {
  const clean = z.array(card).max(10000).parse(cards);
  let bytes = 0;
  const ids = new Set<string>();
  const fingerprint = [];
  for (const c of clean) {
    if (ids.has(c.id)) throw Error("invalid");
    ids.add(c.id);
    const files = [];
    for (const f of c.files) {
      bytes += f.size;
      if (f.eventId !== c.id || f.isDemo || ids.has(f.id) || bytes > 100 * MB)
        throw Error("invalid");
      ids.add(f.id);
      await checkFile(f);
      files.push({ ...f, blob: await hash(f.blob) });
    }
    fingerprint.push({ ...c, files });
  }
  return hash(new Blob([JSON.stringify(fingerprint)]));
}
export async function visible(digest: string) {
  if (cloud) return readCards(digest);
  if (!digest || digest === (await digestOf([]))) return [];
  const saved = await display.get(digest);
  if (!saved || (await digestOf(saved.cards)) !== digest)
    throw Error("invalid");
  return saved.cards;
}
async function publish(cards: Card[], previous: string) {
  const digest = await digestOf(cards);
  if (previous === digest) return;
  await display.put({ digest, cards });
  try {
    await request("publish", { digest, previous });
  } catch (error) {
    if (
      error instanceof Error &&
      ["400", "401", "403", "409"].includes(error.message)
    )
      await display.delete(digest);
    throw error;
  }
  if (previous) await display.delete(previous);
}
export async function updateDisplay(
  rev: string,
  fn: (cards: Card[]) => Card[],
  expected?: string,
) {
  if (cloud) return cloudPublish(rev, fn, undefined, expected);
  return navigator.locks.request("omo-admin", async () => {
    if ((await journals.get("admin"))?.rev !== rev) throw Error("stale");
    const view = await request<MemberView>("view");
    if (!view.admin) throw Error("invalid");
    if (expected !== undefined && view.digest !== expected)
      throw Error("stale");
    return publish(fn(await visible(view.digest)), view.digest);
  });
}
export async function writeJournal(
  user: string,
  previous: string,
  blob: Blob,
  events: EventRow[],
  old: EventRow[],
  reset: boolean,
) {
  if (cloud) return cloudWrite(user, previous, blob, events, old, reset);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await key(user),
    await blob.arrayBuffer(),
  );
  const rev = uid();
  return navigator.locks.request("omo-" + user, async () => {
    if (((await journals.get(user))?.rev || "") !== previous)
      throw Error("stale");
    if (user === "admin" && previous) {
      const { digest, admin } = await request<MemberView>("view");
      if (!admin) throw Error("invalid");
      if (digest) {
        const shown = await visible(digest);
        const stay = shown.filter(
          (c) =>
            !reset &&
            events.some(
              (e) =>
                e.id === c.id &&
                JSON.stringify(e) ===
                  JSON.stringify(old.find((o) => o.id === c.id)),
            ),
        );
        if (stay.length !== shown.length) await publish(stay, digest);
      }
    }
    await db.transaction("rw", journals, async () => {
      if (((await journals.get(user))?.rev || "") !== previous)
        throw Error("stale");
      await journals.put({ user, rev, body: { iv, bytes } });
    });
    return rev;
  });
}
export function makeCard(
  e: EventRow,
  pet: string,
  text: string,
  files: FileRow[],
): Card {
  if (e.isDemo) throw Error("invalid");
  return card.parse({
    id: e.id,
    pet,
    time: e.occurredAt,
    zone: e.timezone,
    category: e.category,
    text,
    files,
  });
}
