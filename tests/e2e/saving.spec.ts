import { expect, test } from "@playwright/test";

test("saving shows progress, prevents double submission and retains drafts on failure", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("體驗展示模式").click();
  const note = page.locator("#home-note");
  const save = page.locator(".home-composer button.save");
  const progress = page.locator(".saving-progress");
  const text = "2025/6/3 咳嗽兩次";
  await note.fill(text);
  await expect(save).toBeEnabled();
  // Hold a separate transaction open until the UI has painted the busy state.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("omo-health");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction("state", "readwrite");
          const store = tx.objectStore("state");
          let active = true;
          const read = () => {
            store.getKey("local").onsuccess = () => {
              if (active) read();
            };
          };
          read();
          window.addEventListener(
            "release-write",
            () => {
              active = false;
              db.close();
            },
            { once: true },
          );
          resolve();
        };
      }),
  );
  await save.click();
  await expect(progress).toHaveText("儲存中…");
  await expect(progress.locator(".save-spinner")).toBeVisible();
  await expect(save).toBeDisabled();
  await save.evaluate((el) => el.closest("form")!.requestSubmit());
  await page.evaluate(() => window.dispatchEvent(new Event("release-write")));
  await expect(note).toHaveValue("");
  await expect(progress).toHaveCount(0);
  await expect(page.locator(".toast")).toHaveText("已儲存");
  await note.fill(text);
  await save.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(progress).toHaveCount(0);
  await page.getByText("返回修改").click();
  await expect(save).toBeEnabled();
  await note.fill("2025/6/4 咳嗽兩次");
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  await save.click();
  await expect(page.locator(".alert")).toBeVisible();
  await expect(progress).toHaveCount(0);
  await expect(page.locator(".toast")).toHaveCount(0);
  await expect(note).toHaveValue("2025/6/4 咳嗽兩次");
  await expect(save).toBeEnabled();
  await page.goto("/timeline?view=all");
  await expect(page.locator(".row").filter({ hasText: text })).toHaveCount(1);
});
