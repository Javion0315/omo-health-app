import { test, expect } from "@playwright/test";
test("English visit values and temporary edits appear in bilingual and print output", async ({
  page: p,
}) => {
  test.setTimeout(90000);
  const external: string[] = [];
  p.on("request", (r) => {
    if (r.method() === "POST" || r.url().startsWith("https:"))
      external.push(r.url());
  });
  await p.goto("/");
  await p.getByText("建立貓咪檔案").click();
  await p.getByLabel("名字").fill("Maple");
  await p.getByLabel("品種").fill("英國短毛貓（銀虎斑）");
  await expect(p.getByText("British Shorthair, Silver tabby")).toBeVisible();
  const save = p.getByRole("button", { name: "儲存", exact: true });
  await save.click();
  await expect(p.locator(".hero")).toBeVisible();
  await p.goto("/medical/new");
  await p.getByLabel("醫療院所").fill("松林動物醫院");
  await p.getByLabel("就醫原因").fill("咳嗽");
  await p.getByText(/症狀、體重或用藥/).click();
  await p.getByLabel("藥物處方").fill("抗生素 2 mg");
  await p
    .getByLabel("治療處置")
    .fill("抽血，觀察三天\n加強梳毛,補充益生菌\n未列出的說明");
  await save.click();
  await expect(p.locator(".row").first()).toBeVisible();
  await p.goto("/vet-visit");
  const lang = p.getByLabel("摘要語言");
  const workers: string[] = [];
  p.on("worker", (w) => workers.push(w.url()));
  await lang.selectOption("both");
  await expect(p.getByLabel(/自動翻譯中文內容/)).toBeChecked();
  await p.getByLabel("就醫原因").fill("初診");
  await p.getByText("產生摘要草稿").click();
  const paper = p.locator("article");
  await expect(paper).toContainText("British Shorthair, Silver tabby");
  await expect(paper).toContainText("Reason — Cough");
  await expect(paper).toContainText(
    "Treatments — Blood draw, Observation for 3 days",
  );
  await expect(paper).toContainText(
    "More frequent brushing, Probiotic supplementation",
  );
  await expect(paper).toContainText("就醫原因 — 咳嗽");
  await expect(paper).toContainText("First visit");
  await p.getByLabel(/飼主問題/).fill("之後還要檢查嗎？");
  await expect(paper).toContainText("Untranslated (see original)");
  // Generating the draft automatically translates the latest text, even on first use.
  await expect(paper).toContainText("Is an examination still needed later?", {
    timeout: 30000,
  });
  await expect(paper).toContainText("AI draft — Antibiotics 2 mg", {
    timeout: 20000,
  });
  await p.context().setOffline(true);
  await p
    .getByLabel(/飼主問題/)
    .first()
    .fill("今天早上沒有嘔吐，但不太想吃東西。");
  await expect(paper).toContainText("No vomiting this morning", {
    timeout: 20000,
  });
  expect(workers).toHaveLength(1);
  await p.context().setOffline(false);
  await p.locator(".translations summary").click();
  await p
    .locator(".translations")
    .getByLabel(/飼主問題/)
    .fill("Are further tests needed?");
  await expect(paper).toContainText("Are further tests needed?");
  await p.locator(".translations summary").click();
  await p.getByLabel(/已核對/).check();
  await expect(p.getByRole("button", { name: "複製文字" })).toBeEnabled();
  await p.locator(".translations summary").click();
  await p
    .locator(".translations")
    .getByLabel(/醫療院所/)
    .fill("Pine Animal Hospital");
  await expect(p.getByLabel(/已核對/)).not.toBeChecked();
  await expect(paper).toContainText("Clinic — Pine Animal Hospital");
  await expect(paper).toContainText("醫療院所 — 松林動物醫院");
  await lang.selectOption("en");
  await expect(paper).toContainText("Original — 抗生素 2 mg");
  const only = p
    .locator(".translations label")
    .filter({ hasText: "抗生素 2 mg" })
    .locator("..")
    .getByRole("checkbox");
  await only.check();
  await expect(paper).not.toContainText("Antibiotics");
  await expect(paper).toContainText("抗生素 2 mg");
  await only.uncheck();
  await p.getByLabel(/已核對/).check();
  await expect(p.getByRole("button", { name: "複製文字" })).toBeEnabled();
  await p.emulateMedia({ media: "print" });
  await expect(paper).toContainText("Clinic — Pine Animal Hospital");
  await expect(paper).not.toContainText("咳嗽");
  await expect(paper).toContainText("AI draft — Antibiotics 2 mg");
  await expect(paper).toContainText("Original — 抗生素 2 mg");
  await expect(p.locator(".translations")).toBeHidden();
  expect((await p.pdf({ format: "A4" })).length).toBeGreaterThan(2000);
  await p.emulateMedia({ media: "screen" });
  await p.reload();
  await p.getByLabel("摘要語言").selectOption("both");
  const automatic = p.getByLabel(/自動翻譯中文內容/);
  await automatic.uncheck();
  await p.getByText("產生摘要草稿").click();
  await expect(p.getByRole("button", { name: "AI 翻譯摘要" })).toBeVisible();
  expect(workers).toHaveLength(1);
  await expect(paper).toContainText("Clinic — Pine Animal Hospital");
  await p.locator(".translations summary").click();
  const saved = p
    .locator(".translations label")
    .filter({ hasText: "松林動物醫院" })
    .locator("..")
    .getByRole("button", { name: /移除此譯文/ });
  await expect(saved).toBeVisible();
  await expect(p.getByLabel(/已核對/)).not.toBeChecked();
  // A pending translation must not consume a tap on a saved clinic name.
  await automatic.check();
  await expect(p.getByRole("button", { name: "停止翻譯" })).toBeVisible();
  await expect(saved).toBeEnabled();
  await saved.click();
  await expect(paper).not.toContainText("Pine Animal Hospital");
  await p.goto("/medical");
  await expect(p.locator(".row").first()).toContainText("松林動物醫院");
  expect(external).toEqual([]);
});
