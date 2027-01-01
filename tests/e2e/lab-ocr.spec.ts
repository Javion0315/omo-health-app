import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
test("review lab photo, scanned and text PDF before saving; compare compatible readings", async ({
  page: p,
  context,
}) => {
  test.setTimeout(200000);
  const external: string[] = [];
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (
      (url.protocol.startsWith("http") && url.hostname !== "127.0.0.1") ||
      url.pathname.startsWith("/api/")
    ) {
      external.push(url.hostname + url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await p.goto("/");
  await p.getByText("建立貓咪檔案").click();
  await p.getByLabel("名字").fill("Fern");
  const save = p.getByRole("button", { name: "儲存", exact: true });
  await save.click();
  await expect(p.locator(".hero")).toBeVisible();
  const report = await context.newPage();
  await report.setViewportSize({ width: 850, height: 440 });
  const make = async (day: string, n: string, unit: string, type: string) => {
    const body =
      '<div style="background:white;color:black;font:30px/1.9 Arial;padding:40px">Blood Test<br>Visit date: ' +
      day +
      "<br>ALT &nbsp; " +
      n +
      " &nbsp; " +
      unit +
      " &nbsp; 10 - 90<br>GLU &nbsp; 85.5 &nbsp; mg/dL &nbsp; 70 - 120</div>";
    await report.setContent(body);
    const buffer = await report.screenshot({ type: "jpeg", quality: 95 });
    if (type === "photo")
      return { name: "lab.jpg", mimeType: "image/jpeg", buffer };
    if (type === "scan")
      await report.setContent(
        '<img style="width:690px" src="data:image/jpeg;base64,' +
          buffer.toString("base64") +
          '"/>',
      );
    return {
      name: "lab.pdf",
      mimeType: "application/pdf",
      buffer: await report.pdf(),
    };
  };
  let original: Buffer | undefined;
  for (const [i, type] of ["photo", "scan", "text"].entries()) {
    const day = "2025-03-0" + (i + 1);
    await p.goto("/medical/new");
    await p.getByLabel("醫療院所").fill("Maple Clinic");
    await p.getByLabel("就醫原因").fill("血液檢查");
    const file = await make(
      day,
      String(32 + i * 4),
      i === 2 ? "IU/L" : "U/L",
      type,
    );
    if (i === 0) original = file.buffer;
    const form = p.locator(".visit-report");
    await form
      .locator(i ? "input[multiple]" : "input[capture]")
      .setInputFiles(file);
    const review = form.locator(".lab-review");
    await expect(review).toContainText(/核對檢驗數值|未讀到可用/, {
      timeout: 65000,
    });
    await expect(review.locator(".lab-entry")).toHaveCount(2);
    await expect(save).toBeDisabled();
    if (!(await review.getByLabel("檢驗日期").inputValue()))
      await review.getByLabel("檢驗日期").fill(day);
    await review.getByLabel("檢驗方法").fill("Test A");
    await expect(review.getByLabel("檢驗日期")).toHaveValue(day);
    const row = review.locator(".lab-entry").first();
    await expect(row.getByLabel("項目")).toHaveValue("ALT");
    await expect(row.getByLabel("結果")).toHaveValue(String(32 + i * 4));
    await expect(row.getByLabel("單位")).toHaveValue(i === 2 ? "IU/L" : "U/L");
    const glucose = review.locator(".lab-entry").last();
    if ((await glucose.getByLabel("結果").inputValue()) === "") {
      await expect(glucose).toContainText("請對照原件手填結果");
      await expect(review.getByText("核對完成，帶入草稿")).toBeDisabled();
      await glucose.getByLabel("結果").fill("85.5");
    }
    await expect(glucose.getByLabel("結果")).toHaveValue("85.5");
    if (i === 0) await row.getByLabel("結果").fill("30");
    await review.getByText("核對完成，帶入草稿").click();
    await expect(review).toContainText("待儲存");
    await save.click();
    await expect(p.locator(".row").first()).toBeVisible();
  }
  await report.close();
  await p.goto("/medical");
  await p.reload();
  await p.getByText(/歷次檢驗比較/).click();
  const history = p.locator(".lab-history");
  await history.locator("select").selectOption({ label: "ALT" });
  await expect(history.locator("article")).toHaveCount(3);
  await expect(history.locator("article").first()).toContainText("僅並列原值");
  await expect(history.locator("article").nth(1)).toContainText("+6 U/L");
  await history.locator("article").last().getByRole("link").click();
  await expect(p.locator(".visit-report .file")).toHaveCount(1);
  const download = p.waitForEvent("download");
  await p.locator(".visit-report .file a[download]").click();
  expect(
    (await readFile(await (await download).path())).equals(original!),
  ).toBe(true);
  expect(external).toEqual([]);
});
test("home PDF review is a draft until explicitly saved and keeps the exact original", async ({
  page: p,
  context,
}) => {
  const report = await context.newPage();
  await report.setContent(
    "<p>Blood test</p><p>Visit date: 2025/04/08</p><p>Clinic: Maple Clinic</p><p>ALT 28 U/L 10-90</p>",
  );
  const buffer = await report.pdf();
  await report.close();
  await p.goto("/");
  await p.getByText("建立貓咪檔案").click();
  await p.getByLabel("名字").fill("Fern");
  await p.getByRole("button", { name: "儲存", exact: true }).click();
  const home = p.locator(".home-composer");
  await home
    .locator(".scan-file input")
    .setInputFiles({ name: "blood.pdf", mimeType: "application/pdf", buffer });
  const review = home.locator(".lab-review");
  await expect(review.getByLabel("檢驗日期")).toHaveValue("2025-04-08");
  await expect(review.locator(".lab-entry").getByLabel("結果")).toHaveValue(
    "28",
  );
  await expect(home.locator("button.save")).toBeDisabled();
  await expect(review.locator(".lab-entry").getByLabel("參考範圍")).toHaveValue(
    "10-90",
  );
  await review.getByText("核對完成，帶入草稿").click();
  await expect(review).toContainText("待儲存");
  const peek = await context.newPage();
  await peek.goto("/medical");
  await expect(peek.locator(".hero, main h1, main h2").first()).toBeVisible();
  await expect(peek.locator(".lab-history")).toHaveCount(0);
  await peek.close();
  const clinic = home.getByLabel("醫療院所");
  if (await clinic.isVisible()) await clinic.fill("Maple Clinic");
  await home.locator("button.save").click();
  await expect(home.locator(".home-file")).toHaveCount(0);
  await p.goto("/medical");
  await p.getByText(/歷次檢驗比較/).click();
  const article = p.locator(".lab-history article");
  await expect(article).toContainText("28 U/L");
  await article.getByRole("link").click();
  const download = p.waitForEvent("download");
  await p.locator(".visit-report .file a[download]").click();
  expect((await readFile(await (await download).path())).equals(buffer)).toBe(
    true,
  );
  await p.goto("/");
  await home
    .locator(".scan-file input")
    .setInputFiles({ name: "repeat.pdf", mimeType: "application/pdf", buffer });
  await review.getByText("取消核對").click();
  await review.getByText("手動填入數值").click();
  await expect(review.locator(".lab-entry").getByLabel("結果")).toHaveValue("");
  await expect(review.getByText("核對完成，帶入草稿")).toBeDisabled();
  await expect(home.locator("button.save")).toBeDisabled();
});
