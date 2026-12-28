import "fake-indexeddb/auto";
import { afterEach, it, expect, vi } from "vitest";
import {
  rememberUnlock,
  resumeUnlock,
  forgetUnlock,
} from "../../infrastructure/tabSession";
import { newRecovery } from "../../infrastructure/sealed";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it("bounds reload unlock to the owner and time window and forgets it on logout", async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("window", {
    sessionStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k),
    },
  });
  const code = newRecovery();
  await rememberUnlock("one", "account", code);
  expect(await resumeUnlock("one", "account")).toBe(code);
  expect([...storage.values()].join("")).not.toContain(code);
  expect(await resumeUnlock("two", "account")).toBeUndefined();
  expect(await resumeUnlock("one", "different")).toBeUndefined();
  await rememberUnlock("one", "account", code);
  await forgetUnlock("one");
  expect(await resumeUnlock("one", "account")).toBeUndefined();
  await rememberUnlock("one", "account", code);
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 31 * 60 * 1000);
  expect(await resumeUnlock("one", "account")).toBeUndefined();
  expect(storage.size).toBe(0);
});
