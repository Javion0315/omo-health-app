import { expect, test } from "@playwright/test";
test("residence switch, manual trip and duplicate attachments survive reload", async ({
  page: p,
}) => {
  await p.goto("/");
  await p.getByText("體驗展示模式").click();
  await p.getByText("設定居住地", { exact: true }).click();
  const history = p.locator("details.history");
  await expect(history.locator("summary")).toBeVisible();
  const add = history.getByRole("button", { name: /新增居住地/ });
  await add.click();
  await history.getByRole("button", { name: "台北", exact: true }).click();
  await add.click();
  const second = history.locator(".home-period").nth(1);
  await second.getByLabel("開始居住日期").fill("2025-05-01");
  await second.getByRole("button", { name: "多倫多", exact: true }).click();
  await p.getByRole("button", { name: "儲存", exact: true }).click();
  const h = p.locator(".home-composer"),
    note = h.locator("#home-note");
  await note.fill("2025/4/12 第三劑四合一 松林動物醫院");
  await expect(h.locator(".draft")).toContainText("台灣 · 台北");
  await h
    .locator("input[multiple]")
    .setInputFiles([
      "public/demo/clip.mp4",
      "public/demo/photo.jpg",
      "public/demo/blood.pdf",
    ]);
  await expect(h.locator(".file")).toHaveCount(3, { timeout: 15000 });
  await h.locator("input[multiple]").setInputFiles("public/demo/photo.jpg");
  await expect(h.getByText(/已略過相同附件/)).toBeVisible();
  const submit = await h.locator("button.save").boundingBox();
  const preview = await h.locator(".home-file").first().boundingBox();
  expect(submit!.y + submit!.height).toBeLessThanOrEqual(preview!.y);
  await expect(h.locator(".file")).toHaveCount(3);
  await expect(h.locator("button.save")).toBeEnabled();
  await h.locator("button.save").click();
  await expect(note).toHaveValue("");
  await note.fill("2025/6/12 第三劑四合一 松林動物醫院");
  await expect(h.locator("button.save")).toBeDisabled();
  await h
    .getByLabel("紀錄地點")
    .selectOption({ label: "加拿大 · 多倫多 · America/Toronto" });
  await expect(h.locator("button.save")).toBeEnabled();
  await h.locator("button.save").click();
  await expect(note).toHaveValue("");
  await note.fill("2025/6/13 第三劑四合一 白樺動物醫院");
  await expect(h.locator(".draft")).toContainText("加拿大 · 多倫多");
  await h.getByText("調整", { exact: true }).click();
  await h.getByLabel("紀錄地點").selectOption("custom");
  await h.getByRole("button", { name: "溫哥華", exact: true }).click();
  await expect(h.locator(".draft")).toContainText("加拿大 · 溫哥華");
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  await expect(h.locator("button.save")).toBeEnabled();
  await h.locator("button.save").click();
  await expect(note).toHaveValue("");
  await p.reload();
  await p.locator("nav .medical").click();
  for (const city of ["台北", "多倫多", "溫哥華"])
    await expect(
      p.locator(".row").filter({ hasText: city }).first(),
    ).toBeVisible();
});
