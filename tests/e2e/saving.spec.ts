import { expect, test, type Page } from "@playwright/test";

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
  await holdWrites(page);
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

async function holdWrites(page: Page) {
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
}

test.describe("uncached navigation", () => {
  test.use({ serviceWorkers: "block" });
  test("slow page imports keep navigation available and never cover the destination", async ({
    page,
    isMobile,
  }) => {
    await page.emulateMedia({
      reducedMotion: isMobile ? "reduce" : "no-preference",
    });
    await page.goto("/");
    await page.getByText("體驗展示模式").click();
    await expect(page.locator(".hero")).toBeVisible();
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/_nuxt/*.js", async (route) => {
      await pending;
      await route.continue();
    });
    try {
      await page.locator("nav .new").click();
      await expect(page.locator(".panel-wait")).toContainText("正在載入頁面");
      await expect(page.locator(".panel-wait i").first()).toHaveCSS(
        "animation-name",
        isMobile ? "none" : "omo-step",
      );
      await page.locator("nav .home").click();
      await expect(page.locator(".hero")).toBeVisible();
      await expect(page.locator(".panel-wait")).toHaveCount(0);
    } finally {
      release();
    }
    await page.locator("nav .new").click();
    await expect(page.locator("h1")).toHaveText("新增紀錄");
    await expect(page.locator(".panel-wait")).toHaveCount(0);
  });
});
test("deletion shows progress until committed and blocks repeated actions", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("體驗展示模式").click();
  await page.locator("nav .medical").click();
  await page.locator(".row a").first().click();
  const erase = page.locator("form .danger").last();
  await expect(erase).toHaveText("刪除");
  await holdWrites(page);
  try {
    page.once("dialog", (dialog) => dialog.accept());
    await erase.click();
    await expect(page.locator(".saving-progress")).toHaveText("刪除中…");
    await expect(erase).toBeDisabled();
    await expect(page.locator("header")).toHaveAttribute("inert", "");
  } finally {
    await page.evaluate(() => window.dispatchEvent(new Event("release-write")));
  }
  await expect(page.locator("h1")).toHaveText("健康時間軸");
  await expect(page.locator(".toast")).toHaveText("已刪除");
  await expect(page.locator("header")).not.toHaveAttribute("inert", "");
});
