import { test, expect } from "@playwright/test";
test("one home input previews, corrects and saves care and observations without leaving home", async ({
  page: p,
}) => {
  const posts: string[] = [];
  p.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  await p.goto("/");
  await p.getByText("體驗展示模式").click();
  const box = p.locator(".home-composer"),
    note = box.getByLabel(/一句話記錄/),
    save = box.getByRole("button", { name: "確認並儲存" });
  await expect(p.locator(".quick a")).toHaveCount(0);
  await note.fill("打疫苗");
  await expect(box.getByLabel("醫療院所")).toBeVisible();
  await expect(box.getByLabel("就醫原因")).not.toBeVisible();
  await box.getByLabel("醫療院所").fill("Pine Clinic");
  await expect(save).toBeEnabled();
  await box.getByText("清除草稿").click();
  await note.fill("今天沒有嘔吐");
  await expect(save).toBeDisabled();
  await note.fill("喝水 30 ml，咳嗽兩次");
  await expect(box.locator("fieldset")).toHaveCount(2);
  await box.getByText("調整", { exact: true }).click();
  await box.getByLabel("次數").fill("3");
  await save.click();
  await expect(note).toHaveValue("");
  await expect(p.locator(".hero")).toBeVisible();
  await note.fill("到松林動物醫院打疫苗，體重 4.2 kg");
  await expect(box).toContainText("疫苗接種");
  await save.click();
  await expect(note).toHaveValue("");
  await expect(p.locator(".hero")).toContainText("4.20 kg");
  await p.reload();
  await expect(p.locator(".hero")).toContainText("4.20 kg");
  await p.goto("/timeline?view=all");
  await p
    .locator(".row")
    .filter({ hasText: "咳嗽兩次" })
    .first()
    .locator("a")
    .click();
  await expect(p.getByLabel("次數", { exact: true })).toHaveValue("3");
  expect(posts).toEqual([]);
});
test("dictation requires local support and never saves automatically", async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    Object.defineProperty(window, "SpeechRecognition", {
      configurable: true,
      value: class {
        static async available(o: { processLocally: boolean }) {
          return o.processLocally ? "available" : "unavailable";
        }
        processLocally = false;
        lang = "";
        onresult?: (e: unknown) => void;
        onend?: () => void;
        start() {
          if (this.processLocally && this.lang === "zh-TW")
            this.onresult?.({ results: [[{ transcript: "喝水三十毫升" }]] });
          this.onend?.();
        }
        abort() {}
      },
    });
  });
  await p.goto("/");
  await p.getByText("體驗展示模式").click();
  const box = p.locator(".home-composer");
  await box.getByRole("button", { name: "口述", exact: true }).click();
  await expect(box.getByLabel(/一句話記錄/)).toHaveValue("喝水三十毫升");
  await expect(box.locator("fieldset")).toContainText("30");
  await p.evaluate(() =>
    Object.defineProperty(window, "SpeechRecognition", {
      value: class {
        static async available() {
          return "unavailable";
        }
      },
    }),
  );
  await box.getByRole("button", { name: "口述", exact: true }).click();
  await expect(box).toContainText("請改用文字");
  await expect(box.getByLabel(/一句話記錄/)).toHaveValue("喝水三十毫升");
});
