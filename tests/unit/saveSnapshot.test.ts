import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { Local, initial, backup, restore } from "../../infrastructure/repo";
import { readJournal, writeJournal } from "../../infrastructure/vault";
import { uid } from "../../domain/model";

vi.mock("../../infrastructure/cloud", () => ({ cloud: true }));
vi.mock("../../infrastructure/vault", () => ({
  readJournal: vi.fn(),
  writeJournal: vi.fn(),
}));

it("reuses only validated snapshots and isolates unsaved changes", async () => {
  const repo = new Local();
  repo.member = "synthetic";
  let row = { rev: uid(), blob: await backup(initial()) };
  vi.mocked(readJournal).mockImplementation(async () => row);
  const first = vi.spyOn(row.blob, "text");
  const draft = await repo.read();
  draft.settings.locale = "en";
  expect((await repo.read()).settings.locale).toBe("zh-TW");
  expect(first).toHaveBeenCalledTimes(1);
  vi.mocked(writeJournal).mockRejectedValueOnce(Error("limit"));
  await expect(
    repo.change((d) => {
      d.settings.locale = "en";
    }),
  ).rejects.toThrow("limit");
  expect((await repo.read()).settings.locale).toBe("zh-TW");
  vi.mocked(writeJournal).mockImplementation(async (owner, previous, blob) => {
    expect(owner).toBe(repo.member);
    expect(previous).toBe(row.rev);
    row = { blob, rev: uid() };
    return row.rev;
  });
  await repo.change((d) => {
    d.settings.locale = "en";
  });
  const saved = vi.spyOn(row.blob, "text");
  expect((await repo.read()).settings.locale).toBe("en");
  expect(saved).not.toHaveBeenCalled();
  expect((await restore(row.blob)).settings.locale).toBe("en");
  expect(saved).toHaveBeenCalledTimes(1);
  row = { rev: uid(), blob: await backup(initial()) };
  await expect(repo.change(() => {})).rejects.toThrow("stale");
  expect((await repo.read()).settings.locale).toBe("zh-TW");
  row = { rev: row.rev, blob: new Blob(["{}"]) };
  await expect(repo.read()).rejects.toThrow();
});
