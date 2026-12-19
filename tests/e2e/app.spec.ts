import { test, expect, type Page } from "@playwright/test";
async function start(p: Page) {
  await p.goto("/");
  await p.getByText("體驗展示模式").click();
  await expect(p.locator("h1")).toHaveText("健康總覽");
}
const file = (p: Page) => p.locator("input[multiple]");
const save = async (p: Page) => {
  await p.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(p.locator("h1")).toHaveText("健康時間軸");
};
test("journey, print, persistence, editing and deletion", async ({
  page: p,
}) => {
  const external: string[] = [];
  p.on("request", (r) => {
    if (
      /^https?:/.test(r.url()) &&
      !r.url().startsWith("http://127.0.0.1:4173/")
    )
      external.push(new URL(r.url()).origin);
  });
  await start(p);
  await p.locator(".quick a").first().click();
  await p.getByLabel("補充觀察").fill("Demo meal 42");
  await file(p).setInputFiles("public/demo/photo.jpg");
  await expect(p.locator(".file img")).toBeVisible();
  await save(p);
  await p.reload();
  await p.getByText("Demo meal 42").click();
  await expect(p.locator(".file img")).toBeVisible();
  await p.getByLabel("補充觀察").fill("Meal 43");
  await save(p);
  await p.goto("/medical/new");
  await p.getByLabel("醫療院所").fill("Demo Care");
  await p.getByLabel("就醫原因").fill("Visit 47");
  await p.locator("fieldset input").first().check();
  await file(p).setInputFiles("public/demo/blood.pdf");
  await expect(p.locator(".file")).toBeVisible();
  await save(p);
  await expect(
    p.locator(".row").filter({ hasText: "Demo Care" }).first(),
  ).toBeVisible();
  await p.locator("nav .vet").click();
  await p.getByText("取消全選").click();
  await p
    .locator(".row")
    .filter({ hasText: "Meal 43" })
    .locator("input")
    .check();
  await p
    .locator(".row")
    .filter({ hasText: "Demo Care" })
    .locator("input")
    .check();
  for (const v of ["Meal 43", "Visit 47", "blood.pdf", "photo.jpg", "Vomiting"])
    await expect(p.locator("article")).toContainText(v);
  await expect(p.locator("article")).not.toContainText("示範藥物 A");
  await expect(p.locator("article section")).toHaveCount(9);
  await p.emulateMedia({ media: "print" });
  await expect(p.locator("nav")).toBeHidden();
  await expect(p.locator("article")).toBeVisible();
  expect((await p.pdf({ format: "A4" })).length).toBeGreaterThan(2000);
  await p.emulateMedia({ media: "screen" });
  expect(
    await p.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await p.locator(".row").getByText("Meal 43").click();
  p.once("dialog", (d) => d.accept());
  await p.getByRole("button", { name: "刪除", exact: true }).click();
  await expect(p.locator("h1")).toHaveText("健康時間軸");
  await expect(p.getByText("Meal 43")).toHaveCount(0);
  expect(external).toEqual([]);
});
test("unsupported files, limit and escaped HTML", async ({ page: p }) => {
  await start(p);
  await p.goto("/records/new");
  await file(p).setInputFiles({
    name: "demo.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from("<svg/>"),
  });
  await expect(p.getByRole("alert")).toContainText("不支援");
  await file(p).setInputFiles({
    name: "demo.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.alloc(10000001),
  });
  await expect(p.getByRole("alert")).toContainText("超過");
  const v = '<script id="unsafe">alert(1)</script>';
  await p.getByLabel("補充觀察").fill(v);
  await save(p);
  await expect(p.getByText(v)).toBeVisible();
  await expect(p.locator("#unsafe")).toHaveCount(0);
});
test("controlled offline reload, attachments, summary and local writes", async ({
  page: p,
  context,
}) => {
  await start(p);
  await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, {
    timeout: 9000,
  });
  expect(
    await p.evaluate(async () => (await navigator.serviceWorker.ready).scope),
  ).toBe("http://127.0.0.1:4173/");
  const manifest = await p.evaluate(async () =>
    (
      await fetch(
        document.querySelector<HTMLLinkElement>("link[rel=manifest]")!.href,
      )
    ).json(),
  );
  expect(manifest.display).toBe("standalone");
  for (const icon of manifest.icons)
    expect((await p.request.get(icon.src)).ok()).toBeTruthy();
  await context.setOffline(true);
  await p.reload();
  await expect(p.getByText(/目前處於離線/)).toBeVisible();
  await p.locator("nav .timeline").click();
  await p.getByText("嘔吐", { exact: true }).last().click();
  await expect(p.locator(".file img")).toBeVisible();
  await p.goto("/records/new");
  await p.getByLabel("補充觀察").fill("Offline 77");
  await file(p).setInputFiles([
    "public/demo/clip.mp4",
    "public/demo/photo.jpg",
  ]);
  await expect(p.locator(".file")).toHaveCount(2);
  await save(p);
  await p.goto("/medical/new");
  await p.getByLabel("醫療院所").fill("Offline Clinic");
  await p.getByLabel("就醫原因").fill("Check");
  await file(p).setInputFiles("public/demo/clinical.pdf");
  await expect(p.locator(".file")).toBeVisible();
  await save(p);
  await p.goto("/vet-visit");
  await p.reload();
  await expect(p.locator("article")).toContainText("Offline 77");
  await expect(p.locator("article")).toContainText("Offline Clinic");
  await expect(p.locator(".file video")).toHaveCount(2);
  await p.locator(".row").getByText("Offline 77").click();
  await p.getByLabel("補充觀察").fill("Offline 78");
  await save(p);
  await p.getByText("Offline 78").click();
  p.once("dialog", (d) => d.accept());
  await p.getByRole("button", { name: "刪除", exact: true }).click();
  await expect(p.locator("h1")).toHaveText("健康時間軸");
  await p.reload();
  await expect(
    p.getByText("Offline Clinic", { exact: false }).last(),
  ).toBeVisible();
  await expect(p.getByText("Offline 78")).toHaveCount(0);
});
test("keyboard, empty profile, English, demo isolation", async ({
  page: p,
}) => {
  await p.goto("/");
  await p.getByText("建立貓咪檔案").focus();
  await p.keyboard.press("Enter");
  await p.getByLabel("名字").fill("Nova");
  await p.getByText("儲存", { exact: true }).click();
  await expect(p.getByText("還沒有符合的紀錄").first()).toBeVisible();
  await p.getByText("English", { exact: true }).click();
  await expect(p.locator("h1")).toHaveText("Overview");
  await p.goto("/settings");
  await p.getByText("Try demo").click();
  await expect(p.locator(".hero")).toContainText("Omo");
  await p.goto("/settings");
  await p.getByText("Personal profile").click();
  await expect(p.locator(".hero")).toContainText("Nova");
});
test("all other categories, backup and restore, reset demo", async ({
  page: p,
}) => {
  await start(p);
  for (const cat of [
    "weight",
    "feeding",
    "medication",
    "hydration",
    "behavior",
    "elimination",
    "other",
  ]) {
    await p.goto("/records/new");
    await p.getByLabel("紀錄類別").selectOption(cat);
    if (cat === "weight") await p.locator("input[type=number]").fill("3.88");
    await p.getByLabel("補充觀察").fill("own-" + cat);
    await save(p);
  }
  await p.goto("/settings");
  p.once("dialog", (d) => d.accept());
  await p.getByText("重設展示資料").click();
  await expect(p.locator(".hero")).toContainText("3.88");
  await p.goto("/settings");
  const result = p.waitForEvent("download");
  await p.getByText(/完整備份/).click();
  const path = await (await result).path();
  p.on("dialog", (d) => d.accept());
  await p.getByText("清除所有資料").click();
  await expect(p.getByText("體驗展示模式")).toBeVisible();
  await p.getByText("體驗展示模式").click();
  await expect(p.locator(".hero")).toContainText("4.15");
  await p.goto("/settings");
  await p.locator("input[type=file]").setInputFiles(path);
  await expect(p.locator(".hero")).toContainText("3.88");
  await p.goto("/timeline");
  await p.getByRole("button", { name: "飲水", exact: true }).click();
  await expect(p.locator(".row")).toHaveCount(1);
  await expect(p.locator(".row")).toContainText("own-hydration");
});
test("quota error keeps form, retry works, no CSP violations", async ({
  page: p,
}) => {
  const violations: string[] = [];
  p.on("console", (msg) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(msg.text()))
      violations.push(msg.text());
  });
  await start(p);
  await p.locator(".quick a").first().click();
  await p.getByLabel("補充觀察").fill("Draft survives");
  await p.evaluate(() => {
    const proto = IDBObjectStore.prototype;
    const put = proto.put;
    proto.put = function () {
      proto.put = put;
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  await p.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(p.getByRole("alert")).toBeVisible();
  await expect(p.getByLabel("補充觀察")).toHaveValue("Draft survives");
  await save(p);
  await expect(p.getByText("Draft survives")).toBeVisible();
  expect(violations).toEqual([]);
});
