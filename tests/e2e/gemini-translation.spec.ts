import { test, expect } from "@playwright/test";
test("Gemini preselects safe phrases for one confirmation and falls back on quota", async ({
  page: p,
}) => {
  test.setTimeout(90000);
  const phrase = "之後還要檢查嗎？";
  const other = "今天早上沒有嘔吐，但不太想吃東西。";
  const sent: unknown[] = [];
  await p.route("**/api/translate", async (route) => {
    const r = route.request();
    expect(r.headers().cookie).toBeUndefined();
    expect(r.headers().referer).toBeUndefined();
    sent.push(r.postDataJSON());
    if (sent.length === 1) return route.fulfill({ status: 429, json: {} });
    return route.fulfill({
      json: {
        translations: [
          "Is another check needed?",
          "No vomiting this morning, but appetite is poor.",
        ],
      },
    });
  });
  await p.goto("/");
  await p.getByText("建立貓咪檔案").click();
  await p.getByLabel("名字").fill("Maple");
  await p.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(p.locator(".hero")).toBeVisible();
  await p.goto("/medical/new");
  await p.getByLabel("醫療院所").fill("松林動物醫院");
  await p.getByLabel("就醫原因").fill("咳嗽");
  await p.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(p.locator(".row").first()).toBeVisible();
  await p.goto("/vet-visit");
  await p.getByLabel("摘要語言").selectOption("both");
  const choice = p.getByLabel(/本次可選用 Gemini/);
  await expect(choice).not.toBeChecked();
  await choice.check();
  await p.getByLabel("就醫原因").fill(phrase);
  await p.getByText("產生摘要草稿").click();
  const panel = p.locator(".gemini-review");
  const send = panel.getByRole("button", { name: /同意並翻譯/ });
  await expect(send).toHaveText("同意並翻譯 1 項");
  const question = p.getByLabel(/飼主問題/).first();
  await question.fill("王小明 test@example.com");
  await expect(panel).not.toContainText("王小明");
  await expect(panel).not.toContainText("松林");
  await question.fill(phrase);
  await expect(panel.locator("li")).toHaveCount(1);
  await question.fill(other);
  await expect(send).toHaveText("同意並翻譯 2 項");
  await panel.getByRole("button", { name: "排除 " + other }).click();
  await expect(send).toHaveText("同意並翻譯 1 項");
  await panel.getByRole("button", { name: "排除 " + phrase }).click();
  await expect(send).toBeDisabled();
  await panel.getByRole("button", { name: "加回 " + phrase }).click();
  expect(sent).toEqual([]);
  await send.click();
  await expect(p.getByText(/Gemini 額度不足/)).toBeVisible();
  await expect(p.locator("article")).toContainText(
    "Is an examination still needed later?",
    { timeout: 30000 },
  );
  await expect(choice).not.toBeChecked();
  await expect(p.locator("article")).toContainText("No vomiting this morning", {
    timeout: 30000,
  });
  await choice.check();
  await expect(send).toHaveText("同意並翻譯 2 項");
  await send.click();
  await expect(p.locator("article")).toContainText("Is another check needed?");
  await expect(p.locator("article")).toContainText("appetite is poor.");
  await question.fill("今天早上沒有嘔吐，但不太想吃罐頭。");
  await expect(p.locator("article")).toContainText("eating canned food", {
    timeout: 30000,
  });
  expect(sent).toEqual([[phrase], [phrase, other]]);
});
