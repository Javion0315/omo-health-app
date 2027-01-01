import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page: p }) => {
  await p.goto("/");
  await p.getByText("體驗展示模式").click();
  await expect(p.locator(".hero")).toBeVisible();
});
test("vaccine shorthand stays editable with attachments", async ({
  page: p,
}) => {
  const h = p.locator(".home-composer"),
    note = h.locator("#home-note");
  const text = "2025/6/3 第三劑四合一 體溫 38.6 松林動物醫院";
  await note.fill(text);
  await expect(h.locator(".draft")).toContainText(
    "第三劑四合一 · 松林動物醫院",
  );
  await expect(h.getByLabel("體溫")).toHaveCount(0);
  await expect(h.locator(".draft")).toContainText("38.6");
  await h.getByText("調整", { exact: true }).click();
  await expect(h.getByLabel("體溫")).toHaveValue("38.6");
  await h.locator("input[type=time]").fill("11:15");
  await h.getByLabel("體溫").fill("38.3");
  await expect(note).toBeEditable();
  await note.fill(text + "，體重 4.5 kg");
  await expect(h.getByLabel("體溫")).toHaveValue("38.3");
  await expect(h.locator("input[type=time]")).toHaveValue("11:15");
  await h.locator("input[capture]").setInputFiles("public/demo/photo.jpg");
  await h.locator(".file img").waitFor();
  await h
    .locator("input[multiple]")
    .setInputFiles(["public/demo/clip.mp4", "public/demo/blood.pdf"]);
  await expect(h.locator(".file")).toHaveCount(3, { timeout: 20000 });
  await expect(h.locator(".file select").last()).toHaveValue("blood");
  await expect(h.getByText(/本機讀取 PDF/)).toBeVisible();
  await h.locator("button.save").click();
  await expect(note).toHaveValue("");
  await p.reload();
  await p.locator("nav .medical").click();
  await p
    .locator(".row")
    .filter({ hasText: "松林動物醫院" })
    .first()
    .locator("a")
    .click();
  await expect(p.locator(".file")).toHaveCount(3);
  await expect(p.getByLabel("體溫")).toHaveValue("38.3");
  await expect(p.getByLabel("就醫原因")).toHaveValue("第三劑四合一");
});
test("attachment only, invalid bytes, multiple targets and local vision", async ({
  page: p,
}) => {
  const h = p.locator(".home-composer"),
    note = h.locator("#home-note"),
    input = h.locator("input[multiple]");
  await input.setInputFiles({
    name: "bad.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("not an image"),
  });
  await expect(p.getByRole("alert")).toBeVisible();
  await expect(h.locator(".file")).toHaveCount(0);
  await input.setInputFiles("public/demo/photo.jpg");
  await expect(h.locator("button.save")).toBeEnabled();
  await note.fill("喝水30ml，吐了兩次");
  await expect(h.locator("button.save")).toBeDisabled();
  await h.getByLabel(/附件歸屬/).selectOption("1");
  await expect(h.locator(".ai-observation")).toBeVisible();
  await h.locator("button.save").click();
  await expect(note).toHaveValue("");
  await input.setInputFiles("public/demo/clinical.pdf");
  await h.locator("button.save").click();
  await expect(h.locator(".file")).toHaveCount(0);
  await p.goto("/timeline?view=all");
  await p
    .locator(".row")
    .filter({ hasText: "吐了兩次" })
    .first()
    .locator("a")
    .click();
  await expect(p.locator(".file img")).toBeVisible();
});

test("local text PDF fills only missing visit fields", async ({
  page: p,
  context,
}) => {
  const report = await context.newPage();
  await report.setContent(
    "<p>Blood test</p><p>Clinic: Synthetic Clinic</p><p>Weight: 4.7 kg</p><p>Temperature: 38.8 C</p><p>Reason: Follow up</p>",
  );
  const buffer = await report.pdf();
  await report.close();
  const h = p.locator(".home-composer");
  await h.locator("#home-note").fill("回診");
  await h.getByLabel("醫療院所").fill("Manual Clinic");
  await h
    .locator("input[multiple]")
    .setInputFiles({ name: "result.pdf", mimeType: "application/pdf", buffer });
  await expect(h.locator(".file select")).toHaveValue("blood", {
    timeout: 15000,
  });
  await expect(h.locator(".draft")).toContainText("4.7 kg");
  await h.getByText("調整", { exact: true }).click();
  await expect(h.getByLabel("醫療院所")).toHaveValue("Manual Clinic");
  await expect(h.getByLabel("體溫")).toHaveValue("38.8");
  await expect(h.locator(".draft")).toContainText("4.7 kg");
  await h.locator("#home-note").fill("回診，處理方式：追蹤");
  await expect(h.getByLabel("體溫")).toHaveValue("38.8");
  await expect(h.getByLabel("醫療院所")).toHaveValue("Manual Clinic");
});

test("home accepts date alone and lets the caregiver add or remove time later", async ({
  page: p,
}) => {
  const h = p.locator(".home-composer");
  await h
    .locator("#home-note")
    .fill("2025/6/3 第三劑四合一 體溫 38.6 松林動物醫院");
  await expect(h.locator("input[type=time]")).toHaveCount(0);
  await h.getByText("調整", { exact: true }).click();
  await expect(h.locator("input[type=time]")).toHaveValue("");
  await h.locator("button.save").click();
  await expect(h.locator("#home-note")).toHaveValue("");
  await p.reload();
  await p.locator("nav .medical").click();
  const row = p.locator(".row").filter({ hasText: "松林動物醫院" }).first();
  await expect(row).toContainText("2025-06-03");
  await row.locator("a").click();
  await expect(p.getByLabel("發生日期")).toHaveValue("2025-06-03");
  const time = p.getByLabel("發生時間");
  await expect(time).toHaveValue("");
  await time.fill("14:15");
  await p.getByRole("button", { name: "只記日期" }).click();
  await expect(time).toHaveValue("");
  await expect(p.getByLabel("發生日期")).toHaveValue("2025-06-03");
});

test("compact visit keeps its topic and linked weight on the timeline", async ({
  page: p,
}) => {
  const h = p.locator(".home-composer"),
    note = h.locator("#home-note");
  await note.fill("2025/6/9 耳朵破皮 3.65kg (松林動物醫院)");
  await expect(h.locator(".draft")).toContainText(
    "耳朵破皮 · 松林動物醫院 · 3.65 kg",
  );
  await h.getByText("調整", { exact: true }).click();
  await expect(h.getByLabel("醫療院所")).toHaveValue("松林動物醫院");
  await expect(h.getByLabel("就醫原因")).toHaveValue("耳朵破皮");
  await h.locator("button.save").click();
  await expect(note).toHaveValue("");
  await p.goto("/timeline");
  await p
    .locator('a[href*="ep=auto-"]')
    .filter({ hasText: "耳朵破皮" })
    .click();
  await expect(p.locator(".track")).toHaveCount(2);
});
