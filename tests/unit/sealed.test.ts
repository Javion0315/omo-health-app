import { test, expect } from "vitest";
import {
  newRecovery,
  recoveryKey,
  seal,
  unseal,
} from "../../infrastructure/sealed";
test("private attachments bind to a single owner, path and recovery key", async () => {
  const secret = newRecovery(),
    key = await recoveryKey(secret);
  const blob = new Blob(["private file test"]);
  const a = await seal(key, "owner/a", blob),
    b = await seal(key, "owner/a", blob);
  expect(await a.text()).not.toContain("private file test");
  expect(new Uint8Array(await a.arrayBuffer())).not.toEqual(
    new Uint8Array(await b.arrayBuffer()),
  );
  expect(
    await (await unseal(await recoveryKey(secret), "owner/a", a)).text(),
  ).toBe("private file test");
  await expect(unseal(key, "other/a", a)).rejects.toThrow();
  await expect(
    unseal(await recoveryKey(newRecovery()), "owner/a", a),
  ).rejects.toThrow();
  await expect(unseal(key, "owner/a", a.slice(0, -1))).rejects.toThrow();
});
