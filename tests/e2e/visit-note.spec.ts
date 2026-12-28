import { test, expect } from "@playwright/test";
test("preview a private visit, protect hand edits and save only after review", async ({
  page: p,
}) => {
  const posts: string[] = [];
  p.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  await p.goto("/");
  await p.getByText("建立貓咪檔案").click();
  await p.getByLabel("名字").fill("Maple");
  const save = p.getByRole("button", { name: "儲存", exact: true });
  await save.click();
  await expect(p.locator(".hero")).toContainText("Maple");
  await p.goto("/medical/new");
  await p.getByLabel("醫療院所").fill("Manual Clinic");
  await p.getByText("AI 就醫筆記整理").click();
  const raw = p.getByLabel("貼上就醫筆記");
  await raw.fill("2025/04/08 咳嗽\n2025/04/09 咳嗽");
  await expect(p.getByText(/找到多個日期/)).toBeVisible();
  await expect(save).toBeDisabled();
  const note =
    "2025/04/08\n醫院：松林動物醫院\n症狀：咳嗽兩次\n處理方式：抽血\n體重：4200g\n體溫：38.4℃";
  await raw.fill(note);
  await expect(p.getByLabel(/另建同時間/)).not.toBeChecked();
  expect(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await p.getByRole("button", { name: "帶入表單並核對" }).click();
  await expect(p.getByLabel("醫療院所")).toHaveValue("Manual Clinic");
  await expect(p.getByLabel("就醫日期")).toHaveValue("2025-04-08");
  await expect(p.getByLabel("就醫時間")).toHaveValue("");
  await expect(p.getByLabel("就醫原因")).toHaveValue("咳嗽兩次");
  await expect(p.getByLabel("一併新增體重（g）")).toHaveValue("4200");
  await expect(p.getByLabel("體溫")).toHaveValue("38.4");
  await expect(p.getByLabel("治療處置")).toHaveValue("抽血");
  await expect(p.getByText(/已帶入，尚未儲存/)).toBeVisible();
  await p.getByLabel("就醫原因").fill("修正原因");
  await save.click();
  await expect(p.locator(".row")).toHaveCount(2);
  await p.reload();
  await expect(p.locator(".row")).toHaveCount(2);
  await p.locator(".row").filter({ hasText: "Manual Clinic" }).first().click();
  await expect(p.getByLabel("就醫原因")).toHaveValue("修正原因");
  const savedFields = p.locator(".visit-report details");
  await savedFields.locator("summary").click();
  await expect(savedFields.getByLabel("飼主觀察症狀")).toHaveValue("咳嗽兩次");
  await expect(p.getByLabel("發生日期")).toHaveValue("2025-04-08");
  await expect(p.getByLabel("發生時間")).toHaveValue("");
  expect(
    await p
      .locator("textarea")
      .evaluateAll((els) => els.map((e) => (e as HTMLTextAreaElement).value)),
  ).toContain(note);
  expect(posts).toEqual([]);
});

test("one visit form handles vaccine, linked medication and meds alone", async ({
  page: p,
}) => {
  await p.goto("/");
  await p.getByText("建立貓咪檔案").click();
  await p.getByLabel("名字").fill("Birch");
  await p.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(p.locator(".hero")).toContainText("Birch");
  await p.locator("nav .medical").click();
  await p.locator('a[href="/medical/new"]').first().click();
  await expect(p.getByLabel("一併新增症狀")).not.toBeVisible();
  await p.getByRole("button", { name: "疫苗接種", exact: true }).click();
  await p.getByLabel("醫療院所").fill("Clinic One");
  const confirm = p.getByRole("button", { name: "確認並記錄", exact: true });
  await confirm.click();
  await expect(p.locator(".row")).toHaveCount(1);
  await p.goto("/timeline");
  await expect(p.locator('a[href*="ep=auto-"]').first()).toContainText(
    "疫苗接種",
  );
  await p.goto("/records/new");
  await p
    .getByLabel("一句話記錄", { exact: true })
    .fill("到松林動物醫院初診，體重 4.2 kg，餵藥一次");
  await p.getByRole("button", { name: "整理就醫與用藥" }).click();
  await expect(p.getByLabel("醫療院所")).toHaveValue("松林動物醫院");
  await expect(p.getByLabel("一併新增體重")).toHaveValue("4.2");
  await expect(p.getByLabel("同次用藥")).toHaveValue("餵藥一次");
  await p.getByLabel("就醫原因").fill("新家初診");
  await p
    .getByLabel("今天做了什麼")
    .fill("到松林動物醫院初診，體重 4.3 kg，餵藥一次");
  await expect(p.getByLabel("就醫原因")).toHaveValue("新家初診");
  await confirm.click();
  await expect(p.locator(".row")).toHaveCount(4);
  await p.goto("/timeline");
  await p
    .locator('a[href*="ep=auto-"]')
    .filter({ hasText: "新家初診" })
    .click();
  await expect(p.locator(".track")).toHaveCount(3);
  await p.goto("/medical/new");
  await p.getByLabel("今天做了什麼").fill("餵藥一次");
  await expect(p.getByLabel("醫療院所")).not.toBeVisible();
  await confirm.click();
  const review = p.getByRole("dialog");
  await expect(review).toContainText("主要內容相同，時間或關聯紀錄不同");
  await review.getByRole("button", { name: /確認是另一次/ }).click();
  await expect(p.locator(".row")).toHaveCount(5);
});

test("one visit note with a paper photo and a local PDF keeps manual values", async ({
  page: p,
  context,
}) => {
  await p.goto("/");
  await p.getByText("體驗展示模式").click();
  await expect(p.locator(".hero")).toBeVisible();
  await p.goto("/medical/new");
  const form = p.locator(".visit-report");
  await p.getByText(/補充詳細資訊/).click();
  const menu = p.getByLabel("再補一項");
  await expect(menu).not.toContainText(
    /獸醫師評估|飼主觀察症狀|診斷狀態|轉述獸醫確診|疑似診斷|檢驗結果|影像結果/,
  );
  await p.getByLabel("醫療院所").fill("Manual Clinic");
  const report = await context.newPage();
  await report.setContent(
    "<p>Blood test</p><p>Visit date: 2025/04/08</p><p>Clinic: Sample Clinic</p><p>Weight: 4.7 kg</p><p>Temperature: 38.8 C</p><p>Reason: Follow up</p>",
  );
  const buffer = await report.pdf();
  await report.close();
  await form.locator("input[capture]").setInputFiles("public/demo/photo.jpg");
  await expect(form.locator(".file img")).toBeVisible();
  await form
    .locator("input[multiple]")
    .setInputFiles({ name: "visit.pdf", mimeType: "application/pdf", buffer });
  await form.getByText("帶入就醫空白欄位").click();
  await expect(p.getByLabel("醫療院所")).toHaveValue("Manual Clinic");
  await expect(p.getByLabel("發生日期")).toHaveValue("2025-04-08");
  await expect(p.getByLabel("發生時間")).toHaveValue("");
  await expect(p.getByLabel("一併新增體重")).toHaveValue("4.7");
  await expect(p.getByLabel("體溫")).toHaveValue("38.8");
  const note = "飼主觀察有咳嗽。醫師說報告待確認。";
  await p.getByLabel("今天做了什麼").fill(note);
  await expect(p.getByLabel("就醫原因")).toHaveValue("Follow up");
  await expect(form.locator(".file select").last()).toHaveValue("blood");
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  await p.getByRole("button", { name: "儲存", exact: true }).click();
  await p.locator(".row").filter({ hasText: "Manual Clinic" }).first().click();
  await expect(p.getByLabel("就醫筆記")).toHaveValue(note);
  await expect(form.locator(".file")).toHaveCount(2);
  await expect(form.locator(".file img")).toBeVisible();
  await expect(form.getByText("visit.pdf")).toBeVisible();
});
