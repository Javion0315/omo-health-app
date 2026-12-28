import Dexie from "dexie";
import { seal, unseal } from "./sealed";

// Only ciphertext lives in the tab. The short-lived wrapping key is
// non-exportable and cannot open a journal without that ciphertext.
const db = new Dexie("omo-reload-keys");
db.version(1).stores({ wrappers: "id,expires" });
const keys = db.table<{ id: string; expires: number; key: CryptoKey }, string>(
  "wrappers",
);
const prefix = "omo.reload.";
const lifetime = 30 * 60 * 1000;
export function tabStorage() {
  try {
    const s = window.sessionStorage;
    s.setItem("omo.probe", "1");
    s.removeItem("omo.probe");
    return s;
  } catch {
    return undefined;
  }
}
export async function forgetUnlock(slot: string) {
  const store = tabStorage();
  const id = store?.getItem(prefix + slot);
  store?.removeItem(prefix + slot);
  store?.removeItem(prefix + slot + ".body");
  if (id) await keys.delete(id).catch(() => {});
}
export async function rememberUnlock(
  slot: string,
  owner: string,
  code: string,
) {
  const store = tabStorage();
  if (!store) throw Error("storage");
  await forgetUnlock(slot);
  await keys.where("expires").belowOrEqual(Date.now()).delete();
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const id = crypto.randomUUID(),
    expires = Date.now() + lifetime;
  const encrypted = await seal(key, owner + "/" + id, new Blob([code]));
  const body = btoa(
    String.fromCharCode(...new Uint8Array(await encrypted.arrayBuffer())),
  );
  await keys.put({ id, expires, key });
  store.setItem(prefix + slot, id);
  store.setItem(prefix + slot + ".body", body);
}
export async function resumeUnlock(slot: string, owner: string) {
  const store = tabStorage(),
    id = store?.getItem(prefix + slot),
    body = store?.getItem(prefix + slot + ".body");
  if (!id || !body) return;
  try {
    const saved = await keys.get(id);
    if (!saved || saved.expires <= Date.now()) throw Error("expired");
    const data = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
    return await (
      await unseal(saved.key, owner + "/" + id, new Blob([data]))
    ).text();
  } catch {
    await forgetUnlock(slot);
  }
}
