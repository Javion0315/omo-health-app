import { test, expect } from "@playwright/test";
test("duplicate review keeps drafts, skips repeats and allows an intentional second event", async ({
  page: p,
}) => {
  await p.goto("/");
  await p.getByText("體驗展示模式").click();
  const box = p.locator(".home-composer"),
    note = box.locator("#home-note"),
    save = box.locator("button.save"),
    dialog = p.getByRole("dialog");
  const text = "2025/6/3 咳嗽兩次";
  await note.fill(text);
  await save.click();
  await expect(note).toHaveValue("");
  await p.reload();
  await note.fill(text);
  await save.click();
  await expect(dialog).toContainText("填寫內容與附件相同");
  await dialog.getByText("返回修改").click();
  await expect(note).toHaveValue(text);
  await note.fill(text + "，喝水 30 ml");
  await save.click();
  await dialog.getByText(/只儲存新紀錄/).click();
  await expect(note).toHaveValue("");
  await note.fill(text);
  await save.click();
  await dialog.getByText(/確認是另一次/).click();
  await expect(note).toHaveValue("");
  await p.goto("/timeline?view=all");
  await expect(p.locator(".row").filter({ hasText: text })).toHaveCount(2);
});
test("duplicate visit with weight leaves only one linked pair", async ({
  page: p,
}) => {
  await p.goto("/");
  await p.getByText("體驗展示模式").click();
  const box = p.locator(".home-composer"),
    note = box.locator("#home-note");
  const text = "2025/6/3 到松林動物醫院初診，體重 4.2 kg";
  for (let i = 0; i < 2; i++) {
    await note.fill(text);
    await box.locator("button.save").click();
    if (i === 0) await expect(note).toHaveValue("");
  }
  await expect(p.getByRole("dialog")).toContainText("填寫內容與附件相同");
  await p.keyboard.press("Escape");
  await expect(note).toHaveValue(text);
  await box.getByText("清除草稿").click();
  await p.goto("/timeline?view=all");
  await expect(p.locator(".row").filter({ hasText: "2025-06-03" })).toHaveCount(
    2,
  );
});

test("batch can skip repeated lines; editing the original is safe", async ({
  page: p,
}) => {
  await p.goto("/");
  await p.getByText("體驗展示模式").click();
  await p.locator("nav .new").click();
  await p
    .getByLabel("一句話記錄", { exact: true })
    .fill("2025/6/3 咳嗽兩次，2025/6/3 咳嗽兩次");
  await p.getByText(/本機拆分與核對/).click();
  await p.getByText(/全部儲存/).click();
  const dialog = p.getByRole("dialog");
  await expect(dialog).toContainText("同批第 1 筆");
  await dialog.getByText(/只儲存新紀錄/).click();
  const rows = p.locator(".row").filter({ hasText: "2025/6/3 咳嗽兩次" });
  await expect(rows).toHaveCount(1);
  await rows.locator("a").first().click();
  await p.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(rows).toHaveCount(1);
});
test("full editor checks duplicate weights before navigating", async ({
  page: p,
}) => {
  await p.goto("/");
  await p.getByText("體驗展示模式").click();
  await expect(p.locator(".hero")).toBeVisible();
  for (let i = 0; i < 2; i++) {
    await p.goto("/records/new?cat=weight");
    await p.getByLabel("發生日期").fill("2025-04-12");
    await p.locator("input[type=number]").fill("3.72");
    await p.getByRole("button", { name: "儲存", exact: true }).click();
    if (!i) await expect(p.locator("h1")).toHaveText("健康時間軸");
  }
  await p.getByRole("dialog").getByText("返回修改").click();
  await expect(p.locator("input[type=number]")).toHaveValue("3.72");
  await p.locator("input[type=number]").fill("3.75");
  await p.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(p.locator(".row").filter({ hasText: "2025-04-12" })).toHaveCount(
    2,
  );
});

test("history review requires confirmation, retains photo and PDF, and can undo", async ({
  page: p,
}) => {
  await p.goto("/");
  await p.getByText("建立貓咪檔案").click();
  await p.getByLabel("名字").fill("Cedar");
  await p.getByRole("button", { name: "儲存", exact: true }).click();
  const h = p.locator(".home-composer");
  for (const filename of ["photo.jpg", "blood.pdf"]) {
    await h.locator("#home-note").fill("2025/6/3 到松林動物醫院初診");
    await h.locator("input[multiple]").setInputFiles("public/demo/" + filename);
    await expect(h.locator(".file")).toHaveCount(1);
    await h.locator("button.save").click();
    await expect(h.locator("#home-note")).toHaveValue("");
  }
  await p.goto("/records");
  const panel = p.locator(".review").filter({ hasText: "檢查重複紀錄" });
  await panel.getByText(/檢查重複紀錄/).click();
  await expect(panel.locator("article")).toHaveCount(2);
  await expect(panel.locator(".file")).toHaveCount(2);
  const submit = panel.getByText("確認合併");
  await expect(submit).toBeDisabled();
  await panel.locator("input[type=checkbox]").check();
  p.once("dialog", (d) => d.dismiss());
  await submit.click();
  await expect(panel.locator("article")).toHaveCount(2);
  p.once("dialog", (d) => d.accept());
  await submit.click();
  await panel.getByText("復原合併").click();
  await expect(panel.locator("article")).toHaveCount(2);
  await panel.locator("input[type=checkbox]").check();
  p.once("dialog", (d) => d.accept());
  await submit.click();
  await expect(panel.getByText("復原合併")).toBeVisible();
  await p.goto("/medical");
  await expect(p.locator(".row")).toHaveCount(1);
  await p.locator(".row a").first().click();
  await expect(p.locator(".file")).toHaveCount(2);
  await expect(p.locator(".file img")).toHaveCount(1);
  await expect(p.locator(".file")).toContainText(["photo.jpg", "blood.pdf"]);
});

test("reuse a timed weight on a date-only visit, or review both from the episode", async ({
  page: p,
}) => {
  await p.goto("/");
  await p.getByText("體驗展示模式").click();
  await expect(p.locator(".hero")).toBeVisible();
  for (const reuse of [true, false]) {
    await p.goto("/records/new?cat=weight");
    const day = reuse ? "2025-04-12" : "2025-04-22";
    await p.getByLabel("發生日期").fill(day);
    await p.getByLabel("發生時間").fill("07:35");
    await p.locator("input[type=number]").fill("3.72");
    await p.getByRole("button", { name: "儲存", exact: true }).click();
    await expect(p.locator("h1")).toHaveText("健康時間軸");
    await p.goto("/");
    const h = p.locator(".home-composer");
    const topic = reuse ? "耳朵破皮" : "腳掌擦傷";
    await h
      .locator("#home-note")
      .fill(day + " " + topic + " 3.72kg (松林動物醫院)");
    await h.locator("button.save").click();
    const dialog = p.getByRole("dialog");
    await expect(dialog).toContainText("07:35");
    await dialog.getByText(reuse ? /沿用已有體重/ : /確認是另一次/).click();
    await expect(h.locator("#home-note")).toHaveValue("");
    await p.goto("/timeline");
    await p.locator('a[href*="ep=auto-"]').filter({ hasText: topic }).click();
    await expect(p.locator(".track")).toHaveCount(reuse ? 2 : 3);
    await expect(p.locator(".track").filter({ hasText: "07:35" })).toHaveCount(
      1,
    );
    if (!reuse) {
      await p.getByText(/同日體重可能重複/).click();
      const panel = p.locator(".review");
      await expect(panel.locator("article")).toHaveCount(2);
      await expect(
        panel
          .locator("article")
          .filter({ hasText: "07:35" })
          .locator("input[type=radio]"),
      ).toBeChecked();
      await panel.locator("input[type=checkbox]").check();
      p.once("dialog", (d) => d.accept());
      await panel.getByText("確認合併").click();
      await expect(panel.getByText("復原合併")).toBeVisible();
    }
  }
});
