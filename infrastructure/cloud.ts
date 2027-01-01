import {
  tabStorage,
  forgetUnlock,
  rememberUnlock,
  resumeUnlock,
} from "./tabSession";
import { createClient } from "@supabase/supabase-js";
import Dexie from "dexie";
import { z } from "zod";
import { ref } from "vue";
import type { MemberView } from "../domain/member";
import { verifyAvatar } from "./avatar";
import { uid, petSchema, type EventRow } from "../domain/model";
import { recoveryKey, seal, unseal } from "./sealed";
import { card, digestOf, type Card } from "./vault";

const publicConfig = import.meta.env.VITE_OMO_CLOUD as unknown as
  { url: string; key: string } | undefined;
// Explicitly open the pre-membership IndexedDB journal without starting Auth.
export const deviceJournal =
  !!publicConfig &&
  typeof location !== "undefined" &&
  location.port !== "4180" &&
  location.pathname === "/settings" &&
  location.search === "?local=1" &&
  !location.hash;
const config = deviceJournal ? undefined : publicConfig;
const storage =
  typeof window !== "undefined" &&
  config &&
  location.port !== "4180" &&
  new URLSearchParams(location.search).get("demo") !== "1"
    ? tabStorage()
    : undefined;
const scope = "omo.tab." + config?.url;
const tab = storage?.getItem(scope) ?? crypto.randomUUID();
storage?.setItem(scope, tab);
const slot = "omo.auth." + config?.url + "." + tab;
const restoring = !!storage?.getItem(slot);
// Decide once per document, before any account client is created.
export const trial =
  typeof location !== "undefined" &&
  (new URLSearchParams(location.search).get("demo") === "1" ||
    (!!config &&
      location.port !== "4180" &&
      !restoring &&
      !new URLSearchParams(location.search).has("login") &&
      !new URLSearchParams(location.search).has("code") &&
      !/access_token=|error_description=/.test(location.hash)));
export const cloud =
  !trial &&
  !!config &&
  typeof location !== "undefined" &&
  location.port !== "4180";
const client =
  (cloud || (trial && location.port !== "4180")) && config
    ? createClient(config.url, config.key, {
        auth: {
          flowType: "pkce",
          persistSession: cloud && !!storage,
          storage: cloud ? storage : undefined,
          storageKey: trial ? "omo-trial" : slot,
          detectSessionInUrl: false,
        },
        global: {
          fetch: (input, init) => {
            if (trial) {
              const req = input instanceof Request ? input : undefined;
              const url = new URL(req?.url ?? String(input));
              const method = init?.method ?? req?.method ?? "GET";
              if (
                method !== "GET" ||
                url.origin !== new URL(config.url).origin ||
                !(
                  url.pathname === "/rest/v1/omo_display" ||
                  /^\/storage\/v1\/object\/(?:authenticated\/)?omo-showcase\//.test(
                    url.pathname,
                  )
                )
              )
                throw Error("invalid");
            }
            // A suspended radio can leave an upload unresolved after wake.
            const uploadRequest =
              init?.method === "POST" &&
              String(input).includes("/storage/v1/object/omo-private/");
            return fetch(input, {
              ...init,
              ...(uploadRequest &&
              !init?.signal &&
              typeof AbortSignal.timeout === "function"
                ? { signal: AbortSignal.timeout(120000) }
                : {}),
              cache: "no-store",
              referrerPolicy: "no-referrer",
            });
          },
        },
      })
    : null;
function api() {
  if (!client) throw Error("offline");
  return client;
}
export const status = ref<
  "ready" | "refreshing" | "pending" | "saving" | "failed" | "conflict" | "new"
>("ready");
export const account = ref("");
export const needsKey = ref(false);
export const firstUse = ref(false);
const local = new Dexie("omo-cloud-cache-v1");
local.version(1).stores({ outbox: "id" });
type Pending = {
  id: string;
  base: string | null;
  rev: string;
  payload: Blob;
  changes?: Blob;
  progress?: Blob;
};
const queue = local.table<Pending, string>("outbox");
// Disposable, confirmed snapshots are independent of the durable upload queue.
// Dropping this database must never drop an unsynced edit or upload checkpoint.
const mirror = new Dexie("omo-confirmed-v1");
mirror.version(1).stores({ snapshots: "id" });
type Copy = Pick<Pending, "id" | "rev" | "payload">;
const copies = mirror.table<Copy, string>("snapshots");
async function keep(copy: Copy) {
  try {
    await copies.put(copy);
  } catch {
    // A full device must not block a successful commit or serve the older copy.
    await copies.delete(copy.id).catch(() => {});
  }
}
let user = "",
  admin = false;
let key: CryptoKey | undefined;
let current: { rev: string; blob: Blob } | undefined;
let base: string | null = null;
let known: string[] = [];
let refs: Record<string, string[]> = {};
const PRIVATE = "omo-private",
  PUBLIC = "omo-showcase";
const cacheId = () => config!.url + "/" + user;
const path = z.string().regex(/^[a-f0-9-]{36}\/[a-f0-9-]{36}$/);
const head = z.strictObject({ rev: z.uuid(), parts: z.array(path).max(45) });
const vault = head.extend({ objects: z.array(path).max(1100) });
async function privateHead() {
  const r = await api()
    .from("omo_vaults")
    .select("rev,parts,objects")
    .eq("user_id", user)
    .maybeSingle();
  if (r.error) throw r.error;
  return r.data ? vault.parse(r.data) : null;
}
async function publicHead() {
  const r = await api().from("omo_display").select("rev,parts").maybeSingle();
  if (r.error) throw r.error;
  return r.data ? head.parse(r.data) : null;
}
export async function cloudView(): Promise<MemberView> {
  return {
    user,
    admin,
    items: [],
    samples: [],
    // Only showcase administration needs a publication revision. Sign-in
    // must not wait for public storage or its retries.
    digest: admin && user ? ((await publicHead())?.rev ?? "") : "",
  };
}
const publicProfile = petSchema
  .pick({
    name: true,
    avatar: true,
    breed: true,
    birthDate: true,
    sex: true,
    neuteredStatus: true,
  })
  .partial()
  .required({ name: true })
  .strict();
export type PublicProfile = z.infer<typeof publicProfile>;
const profileList = z
  .array(publicProfile)
  .max(20)
  .refine((list) => new Set(list.map((p) => p.name)).size === list.length);
type Snapshot = { cards: Card[]; profiles: PublicProfile[] };
async function checkSnapshot(data: Snapshot) {
  const profiles = profileList.parse(data.profiles);
  if (
    new Set([...profiles.map((p) => p.name), ...data.cards.map((c) => c.pet)])
      .size > 20
  )
    throw Error("limit");
  for (const p of profiles) if (p.avatar) await verifyAvatar(p.avatar);
  await digestOf(data.cards);
}
export async function trialCards(): Promise<Snapshot> {
  if (!trial) throw Error("invalid");
  if (!client) return { cards: [], profiles: [] };
  return loadShowcase(await publicHead());
}
async function identify(identity: { id: string; email?: string }) {
  user = identity.id;
  account.value = identity.email || "";
  const [role, existing, waiting] = await Promise.all([
    api()
      .from("omo_admins")
      .select("user_id")
      .eq("user_id", user)
      .maybeSingle(),
    copies
      .where(":id")
      .equals(cacheId())
      .count()
      .catch(() => undefined)
      .then(async (count) => !!count || !!(await privateHead())),
    queue.get(cacheId()),
  ]);
  if (role.error) throw role.error;
  admin = !!role.data;
  firstUse.value = !existing && !waiting;
  needsKey.value = true;
}
export async function rememberJournal(code: string) {
  if (!user || needsKey.value || !key) throw Error("invalid");
  await rememberUnlock(slot, cacheId(), code);
}
export function resumedCode() {
  return resumeUnlock(slot, cacheId());
}
async function resumeMember() {
  const auth = api().auth;
  const { data, error } = await auth.getSession();
  if (error) throw error;
  if (!data.session) {
    await forgetUnlock(slot);
    return;
  }
  const verified = await auth.getUser();
  if (verified.error || !verified.data.user) {
    if (verified.error?.status === 401 || verified.error?.status === 403) {
      storage?.removeItem(slot);
      await forgetUnlock(slot);
      location.replace("/?login=1");
      return;
    }
    throw Error("session");
  }
  await identify(verified.data.user);
}
export async function cloudAction(action: string, payload?: unknown) {
  if (trial) throw Error("invalid");
  if (action === "view" && !user && restoring) await resumeMember();
  const p = payload as { user: string; password: string; current: string };
  if (action === "register" || action === "login") {
    const creds = { email: p.user.trim(), password: p.password };
    if (creds.password.length < 12 || creds.password.length > 128)
      throw Error("password");
    const auth = api().auth;
    const result =
      action === "register"
        ? await auth.signUp({
            ...creds,
            options: { emailRedirectTo: location.origin + "/" },
          })
        : await auth.signInWithPassword(creds);
    if (result.error?.status === 429) throw Error("429");
    if (result.error) throw result.error;
    if (!result.data.session) throw Error("confirm");
    await forgetUnlock(slot);
    await identify(result.data.session.user);
  } else if (action === "logout" || action === "password") {
    if (action === "password") {
      const verify = await api().auth.signInWithPassword({
        email: account.value,
        password: p.current,
      });
      if (verify.error || verify.data.user?.id !== user) throw Error("invalid");
      const update = await api().auth.updateUser({ password: p.password });
      if (update.error) throw update.error;
    }
    const end = await api().auth.signOut({
      scope: action === "password" ? "global" : "local",
    });
    storage?.removeItem(slot);
    storage?.removeItem(scope);
    await forgetUnlock(slot);
    if (end.error && action === "password") location.replace("/");
    user = "";
    admin = false;
    account.value = "";
    current = undefined;
    key = undefined;
    prepareUpdate = undefined;
    needsKey.value = false;
    known = [];
    refs = {};
    return { user: "", admin: false, items: [], samples: [], digest: "" };
  }
  return cloudView();
}
async function download(bucket: string, parts: string[], decrypt = false) {
  const pieces: Blob[] = [];
  let bytesRead = 0;
  if (decrypt && parts.some((part) => !part.startsWith(user + "/")))
    throw Error("invalid");
  // Keep the original order while bounding in-flight memory on phones.
  const width = decrypt ? 1 : 3;
  for (let i = 0; i < parts.length; i += width) {
    const batch = await Promise.all(
      parts.slice(i, i + width).map(async (part) => {
        const r = await api().storage.from(bucket).download(part);
        if (r.error) throw r.error;
        bytesRead += r.data.size;
        if (bytesRead > 180000000 || r.data.size > 5000000)
          throw Error("limit");
        return decrypt ? unseal(key!, part, r.data) : r.data;
      }),
    );
    pieces.push(...batch);
  }
  return new Blob(pieces);
}
async function upload(bucket: string, blob: Blob, made: string[]) {
  const parts: string[] = [];
  for (let i = 0; i < blob.size; i += 4000000) {
    const name = user + "/" + uid();
    const piece = blob.slice(i, i + 4000000, "application/octet-stream");
    const bytes = bucket === PRIVATE ? await seal(key!, name, piece) : piece;
    const r = await api()
      .storage.from(bucket)
      .upload(name, await bytes.arrayBuffer(), {
        contentType: "application/octet-stream",
        cacheControl: "0",
        upsert: false,
      });
    if (r.error) throw r.error;
    parts.push(name);
    made.push(name);
  }
  return parts;
}
async function clean(bucket: string, names: string[]) {
  for (let i = 0; i < names.length; i += 100)
    await api()
      .storage.from(bucket)
      .remove(names.slice(i, i + 100))
      .catch(() => undefined);
}
const stringify = (x: unknown) => new Blob([JSON.stringify(x)]);
const strings = z.record(z.string(), z.array(path).max(18));
const manifest = z.object({
  rev: z.uuid(),
  snapshot: z.string(),
  refs: strings,
});
const sha = async (b: Blob) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await b.arrayBuffer()),
    ),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
type Vault = z.infer<typeof vault>;
async function metadata(remote: Vault) {
  const meta = manifest.parse(
    JSON.parse(await (await download(PRIVATE, remote.parts, true)).text()),
  );
  if (meta.rev !== remote.rev) throw Error("invalid");
  return meta;
}
async function fetchSnapshot(remote: Vault, previous?: Blob) {
  const meta = await metadata(remote);
  const chunks = meta.snapshot.split(",");
  if (chunks.length > 40) throw Error("limit");
  // Only reuse identical authenticated bytes, even if chunk positions changed.
  const reuse = new Map<string, Blob>();
  if (previous) {
    for (let i = 0; i < previous.size; i += 4000000) {
      const part = previous.slice(i, i + 4000000);
      reuse.set(await sha(part), part);
    }
  }
  const pieces: Blob[] = [];
  let size = 0;
  for (let i = 0; i < chunks.length; i += 3) {
    const batch = await Promise.all(
      chunks.slice(i, i + 3).map(async (id) => {
        const paths = meta.refs[id];
        if (!paths) throw Error("invalid");
        const data = reuse.get(id) ?? (await download(PRIVATE, paths, true));
        size += data.size;
        if (size > 160000000 || data.size > 4000000) throw Error("limit");
        if ((await sha(data)) !== id) throw Error("invalid");
        return data;
      }),
    );
    pieces.push(...batch);
  }
  return { rev: remote.rev, blob: new Blob(pieces), refs: meta.refs };
}
async function encryptedCopy(
  secret: CryptoKey,
  id: string,
  row: { rev: string; blob: Blob },
): Promise<Copy> {
  return {
    id,
    rev: row.rev,
    payload: await seal(secret, id + "/" + row.rev + "/snapshot", row.blob),
  };
}
type Prepare = (blob: Blob, rev: string) => Promise<() => boolean>;
let prepareUpdate: Prepare | undefined;
export async function unlock(code: string, prepare: Prepare) {
  const id = cacheId();
  const secret = await recoveryKey(code);
  key = secret;
  prepareUpdate = prepare;
  current = undefined;
  refs = {};
  known = [];
  base = null;
  const waiting = await queue.get(id);
  if (waiting) {
    const data = await unpack(waiting);
    current = { rev: waiting.rev, blob: data.blob };
    base = waiting.base;
    firstUse.value = false;
    status.value = "pending";
    needsKey.value = false;
    return;
  }
  const saved = await copies.get(id).catch(() => undefined);
  if (saved) {
    try {
      const rev = z.uuid().parse(saved.rev);
      if (saved.payload.size > 160000028) throw Error("limit");
      const blob = await unseal(
        secret,
        id + "/" + rev + "/snapshot",
        saved.payload,
      );
      await prepare(blob, rev);
      current = { rev, blob };
      base = rev;
      status.value = "refreshing";
      needsKey.value = false;
      return;
    } catch {
      // A wrong key or damaged local copy cannot replace the server version.
    }
  }
  const remote = await privateHead();
  if (!remote && !firstUse.value) throw Error("invalid");
  known = remote?.objects ?? [];
  base = remote?.rev ?? null;
  if (remote) {
    const row = await fetchSnapshot(remote);
    await prepare(row.blob, row.rev);
    current = row;
    refs = row.refs;
    firstUse.value = false;
    const copy = await encryptedCopy(secret, id, row);
    await navigator.locks.request(id + "/outbox", async () => {
      if (
        !(await queue.get(id)) &&
        (await copies.get(id).catch(() => undefined))?.rev === saved?.rev
      )
        await keep(copy);
    });
  }
  status.value = "ready";
  needsKey.value = false;
}
export function cloudRead(owner: string) {
  if (!user || owner !== user || !key) throw Error("invalid");
  return current;
}
// Older queued backups used one encrypted JSON envelope. New entries keep
// the snapshot binary so another save only needs to decrypt the small journal.
const journal = z.object({
  remove: z.array(z.uuid()).nullable(),
  parents: z.array(z.uuid()),
});
async function readChanges(item: Pending) {
  if (!item.changes) return legacy(item);
  const raw = await unseal(
    key!,
    item.id + "/" + item.rev + "/changes",
    item.changes,
  );
  return journal.parse(JSON.parse(await raw.text()));
}
async function unpack(item: Pending) {
  if (!item.changes) return legacy(item);
  const blob = await unseal(
    key!,
    item.id + "/" + item.rev + "/snapshot",
    item.payload,
  );
  return { blob, ...(await readChanges(item)) };
}
async function legacy(item: Pending) {
  const raw = await unseal(key!, item.id + "/" + item.rev, item.payload);
  const { snapshot, remove } = z
    .object({ snapshot: z.string(), remove: z.array(z.uuid()).nullable() })
    .parse(JSON.parse(await raw.text()));
  return { blob: new Blob([snapshot]), remove, parents: [] as string[] };
}
export async function cloudWrite(
  owner: string,
  previous: string,
  blob: Blob,
  events: EventRow[],
  old: EventRow[],
  reset: boolean,
) {
  if (owner !== user || !key || !user || blob.size > 160000000)
    throw Error("invalid");
  const id = cacheId(),
    secret = key;
  return navigator.locks.request(id + "/outbox", async () => {
    const waiting = await queue.get(id);
    if (secret !== key || id !== cacheId()) throw Error("stale");
    if (
      (current?.rev ?? "") !== previous ||
      (waiting && waiting.rev !== previous) ||
      status.value === "conflict" ||
      status.value === "new"
    )
      throw Error("stale");
    const prior = waiting
      ? await readChanges(waiting)
      : { remove: [], parents: [] };
    const before = prior.remove;
    // Authenticated predecessors allow recovery after an interrupted commit.
    const parents = waiting ? [...prior.parents, waiting.rev] : [];
    const updated = new Map(events.map((e) => [e.id, e.updatedAt]));
    const remove =
      reset || !before
        ? null
        : Array.from(
            new Set([
              ...before,
              ...old
                .filter((e) => updated.get(e.id) !== e.updatedAt)
                .map((e) => e.id),
            ]),
          );
    const rev = uid();
    const [payload, changes] = await Promise.all([
      seal(secret, id + "/" + rev + "/snapshot", blob),
      seal(secret, id + "/" + rev + "/changes", stringify({ remove, parents })),
    ]);
    if (
      secret !== key ||
      id !== cacheId() ||
      ["conflict", "new"].includes(status.value)
    )
      throw Error("stale");
    await queue.put({
      id,
      base,
      rev,
      payload,
      changes,
      progress: waiting?.progress,
    });
    current = { rev, blob };
    if (status.value !== "saving") status.value = "pending";
    return rev;
  });
}
export async function readCards(expected: string) {
  return (await readShowcase(expected)).cards;
}
export async function readShowcase(expected: string): Promise<Snapshot> {
  const row = await publicHead();
  if ((row?.rev ?? "") !== expected) throw Error("stale");
  return loadShowcase(row);
}
async function loadShowcase(
  row: z.infer<typeof head> | null,
): Promise<Snapshot> {
  if (!row?.parts.length) return { cards: [], profiles: [] };
  const raw = JSON.parse(await (await download(PUBLIC, row.parts)).text());
  const shared = Array.isArray(raw)
    ? { cards: raw, profiles: [] }
    : z
        .strictObject({
          version: z.literal(2),
          cards: z.array(z.unknown()),
          profiles: profileList,
        })
        .parse(raw);
  const cards = z
    .array(
      card.extend({
        files: z
          .array(
            card.shape.files.element.extend({ blob: z.string().max(67000000) }),
          )
          .max(10),
      }),
    )
    .max(10000)
    .parse(shared.cards);
  const visible = cards.map((c) => ({
    ...c,
    files: c.files.map((f) => ({
      ...f,
      blob: new Blob([Uint8Array.from(atob(f.blob), (v) => v.charCodeAt(0))], {
        type: f.mimeType,
      }),
    })),
  }));
  const result = { cards: visible, profiles: shared.profiles };
  await checkSnapshot(result);
  return result;
}
async function publicData(snapshot: Snapshot) {
  await checkSnapshot(snapshot);
  const { cards, profiles } = snapshot;
  const rows = [];
  for (const c of cards) {
    const files = [];
    for (const f of c.files) {
      const blob = await new Promise<string>((ok, fail) => {
        const r = new FileReader();
        r.onload = () => ok(String(r.result).split(",")[1]!);
        r.onerror = fail;
        r.readAsDataURL(f.blob);
      });
      files.push({ ...f, blob });
    }
    rows.push({ ...c, files });
  }
  return stringify(
    profiles.length ? { version: 2, cards: rows, profiles } : rows,
  );
}
// Only the sync worker changes checkpoints. Writers carry them forward under
// the short outbox lock. Reuse requires an identical plaintext chunk digest.
type Progress = Record<string, string>;
async function readProgress(item: Pending): Promise<Progress> {
  if (!item.progress) return {};
  const raw = await unseal(key!, item.id + "/progress", item.progress);
  const entries = z
    .record(z.string().regex(/^[0-9a-f]{64}$/), path)
    .parse(JSON.parse(await raw.text()));
  if (Object.values(entries).some((name) => !name.startsWith(user + "/")))
    throw Error("invalid");
  return entries;
}
async function checkpoint(item: Pending, secret: CryptoKey, entries: Progress) {
  const progress = await seal(
    secret,
    item.id + "/progress",
    stringify(entries),
  );
  await navigator.locks.request(item.id + "/outbox", async () => {
    if (
      secret !== key ||
      item.id !== cacheId() ||
      !(await queue.update(item.id, { progress }))
    )
      throw Error("stale");
  });
}
type Display = Snapshot & { before: z.infer<typeof head> | null };
async function commit(item?: Pending, display?: Display) {
  const secret = key,
    expected = base;
  let committed = false;
  const staged = item ? await readProgress(item) : {};
  const unused = new Set(Object.values(staged));
  const made: string[] = [],
    shared: string[] = [];
  try {
    const next: typeof refs = {},
      ids: string[] = [];
    let parts: string[] = [],
      objects: string[] = [];
    if (item) {
      const { blob, remove } = await unpack(item);
      if (admin && (remove === null || remove.length)) {
        const before = await publicHead();
        if (before?.parts.length) {
          const { cards, profiles } = await readShowcase(before.rev);
          const stay = cards.filter((c) => remove && !remove.includes(c.id));
          if (stay.length !== cards.length || remove === null)
            display = {
              before,
              cards: stay,
              profiles: remove === null ? [] : profiles,
            };
        }
      }
      for (let i = 0; i < blob.size; i += 4000000) {
        const piece = blob.slice(i, i + 4000000);
        const id = await sha(piece);
        ids.push(id);
        if (next[id]) continue;
        if (refs[id]) {
          next[id] = refs[id];
          continue;
        }
        if (!staged[id]) {
          if (secret !== key || item.id !== cacheId()) throw Error("stale");
          const [name] = await upload(PRIVATE, piece, made);
          staged[id] = name!;
          await checkpoint(item, secret!, staged);
          // The durable checkpoint now owns this object across failed retries.
          made.pop();
        }
        unused.delete(staged[id]!);
        next[id] = [staged[id]!];
      }
      parts = await upload(
        PRIVATE,
        stringify({ rev: item.rev, snapshot: ids.join(","), refs: next }),
        made,
      );
      objects = [...parts, ...Object.values(next).flat()];
    }
    if (display && (display.cards.length || display.profiles.length))
      await upload(PUBLIC, await publicData(display), shared);
    if (secret !== key || (item && item.id !== cacheId())) throw Error("stale");
    const result = await api().rpc("omo_commit", {
      expected,
      next_rev: item?.rev ?? null,
      manifest: parts,
      blobs: objects,
      display_expected: display?.before?.rev ?? null,
      display_next: display ? uid() : null,
      display_parts: shared,
    });
    if (result.error) {
      // The commit RPC verifies every object. If storage was pruned, rebuild
      // the staged set instead of repeatedly referring to missing paths.
      if (item && result.error.message === "missing") {
        await checkpoint(item, secret!, {});
        await clean(PRIVATE, Object.values(staged));
      }
      throw Error(result.error.message === "stale" ? "stale" : "sync");
    }
    committed = true;
    const stale = item ? known.filter((p) => !objects.includes(p)) : [];
    if (item) {
      await navigator.locks.request(item.id + "/outbox", async () => {
        if (secret !== key || item.id !== cacheId()) throw Error("stale");
        const latest = await queue.get(item.id);
        if (latest?.rev === item.rev) {
          if (item.changes)
            await keep({ id: item.id, rev: item.rev, payload: item.payload });
          else await copies.delete(item.id).catch(() => {});
          await queue.delete(item.id);
        } else if (
          latest &&
          (await readChanges(latest)).parents.includes(item.rev)
        )
          await queue.update(item.id, { base: item.rev, progress: undefined });
        else throw Error("stale");
        base = item.rev;
        refs = next;
        known = objects;
      });
    }
    await clean(
      PRIVATE,
      [...new Set([...stale, ...unused])].filter(
        (name) => !objects.includes(name),
      ),
    );
    await clean(PUBLIC, display?.before?.parts ?? []);
  } catch (e) {
    if (committed) throw e;
    await clean(PRIVATE, made);
    await clean(PUBLIC, shared);
    throw e;
  }
}
async function pull(remote: Vault, secret: CryptoKey, id: string) {
  const before = current;
  const prepare = prepareUpdate;
  if (!before || !prepare) throw Error("stale");
  status.value = "refreshing";
  const row = await fetchSnapshot(remote, before.blob);
  const apply = await prepare(row.blob, row.rev);
  const copy = await encryptedCopy(secret, id, row);
  await navigator.locks.request(id + "/outbox", async () => {
    if (secret !== key || id !== cacheId()) return;
    if (before !== current || (await queue.get(id))) throw Error("stale");
    await keep(copy);
    if (secret !== key || id !== cacheId()) return;
    // Do not change the editor's revision or selected pet under an open draft.
    if (!apply()) {
      status.value = "new";
      return;
    }
    current = row;
    base = row.rev;
    known = remote.objects;
    refs = row.refs;
    status.value = "ready";
  });
}
export async function syncCloud() {
  if (
    !user ||
    !key ||
    needsKey.value ||
    ["saving", "new", "conflict"].includes(status.value)
  )
    return;
  const id = cacheId(),
    secret = key;
  return navigator.locks.request(id, async () => {
    try {
      while (secret === key && id === cacheId()) {
        if (["new", "conflict"].includes(status.value)) return;
        const item = await queue.get(id);
        if (item && item.rev !== current?.rev) throw Error("stale");
        if (!navigator.onLine) {
          if (item) status.value = "pending";
          else if (status.value === "refreshing") status.value = "failed";
          return;
        }
        if (item) status.value = "saving";
        const remote = await privateHead();
        const rev = remote?.rev ?? null;
        if (secret !== key || id !== cacheId()) return;
        if (!item) {
          if (await queue.get(id)) continue;
          if (remote && rev !== base) await pull(remote, secret, id);
          else status.value = rev === base ? "ready" : "new";
          return;
        }
        if (rev === item.rev) {
          // The server accepted a previous attempt but the reply was lost.
          await navigator.locks.request(id + "/outbox", async () => {
            if ((await queue.get(id))?.rev === rev) {
              if (item.changes)
                await keep({ id, rev: item.rev, payload: item.payload });
              else await copies.delete(id).catch(() => {});
              await queue.delete(id);
            }
          });
          base = rev;
          known = [];
          refs = {};
        } else {
          if (rev !== base || item.base !== rev) {
            if (!rev || !(await readChanges(item)).parents.includes(rev))
              throw Error("stale");
            base = rev;
            known = [];
            refs = {};
          }
          if (remote && !known.length) {
            const meta = await metadata(remote);
            if (secret !== key || id !== cacheId()) return;
            refs = meta.refs;
            known = remote.objects;
          }
          await commit(item);
        }
        if (!(await queue.get(id))) {
          status.value = "ready";
          return;
        }
      }
    } catch (e) {
      if (secret === key)
        status.value =
          e instanceof Error && e.message === "stale" ? "conflict" : "failed";
    }
  });
}
export async function cloudPublish(
  rev: string,
  fn: (cards: Card[]) => Card[],
  change?: { expected: string; name: string; profile?: PublicProfile },
  expected?: string,
) {
  if (!admin || !user || !key || rev !== base || status.value !== "ready")
    throw Error("stale");
  await navigator.locks.request(cacheId(), async () => {
    if (rev !== base || (await queue.get(cacheId()))) throw Error("stale");
    const before = await publicHead();
    if (expected !== undefined && (before?.rev ?? "") !== expected)
      throw Error("stale");
    if (change && (before?.rev ?? "") !== change.expected) throw Error("stale");
    const snapshot = before
      ? await readShowcase(before.rev)
      : { cards: [], profiles: [] };
    const cards = fn(snapshot.cards);
    let profiles = snapshot.profiles;
    if (change) {
      profiles = profiles.filter((p) => p.name !== change.name);
      if (change.profile) {
        if (change.profile.name !== change.name) throw Error("invalid");
        profiles.push(change.profile);
      }
    }
    await commit(undefined, { before, cards, profiles });
  });
}
export async function discardPending() {
  await navigator.locks.request(cacheId(), async () => {
    const unused = await navigator.locks.request(
      cacheId() + "/outbox",
      async () => {
        const item = await queue.get(cacheId());
        if (!item || item.rev !== current?.rev) return [];
        const names = Object.values(await readProgress(item));
        await copies.delete(item.id);
        await queue.delete(item.id);
        return names;
      },
    );
    await clean(PRIVATE, unused);
  });
  location.reload();
}
