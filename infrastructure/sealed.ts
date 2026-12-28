const encoder = new TextEncoder();
export function newRecovery() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) =>
    v.toString(16).padStart(2, "0"),
  )
    .join("")
    .match(/.{8}/g)!
    .join("-");
}
export async function recoveryKey(input: string) {
  const hex = input.replace(/[-\s]/g, "");
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw Error("key");
  return crypto.subtle.importKey(
    "raw",
    Uint8Array.from(hex.match(/../g)!, (v) => parseInt(v, 16)),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
}
export async function seal(key: CryptoKey, context: string, blob: Blob) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: encoder.encode("omo-v1/" + context),
    },
    key,
    await blob.arrayBuffer(),
  );
  return new Blob([iv, bytes], { type: "application/octet-stream" });
}
export async function unseal(key: CryptoKey, context: string, blob: Blob) {
  if (blob.size < 28) throw Error("invalid");
  const bytes = await blob.arrayBuffer();
  return new Blob([
    await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: bytes.slice(0, 12),
        additionalData: encoder.encode("omo-v1/" + context),
      },
      key,
      bytes.slice(12),
    ),
  ]);
}
