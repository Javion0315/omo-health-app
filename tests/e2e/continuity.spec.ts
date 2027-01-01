import { test, expect } from "@playwright/test";
test("confirmed updates carry counts and preserve negative observations into the bilingual visit", async ({
  page: p,
}) => {
  test.setTimeout(120000);
  await p.route("**/api/translate", () => {
    throw Error("No cloud consent");
  });
  await p.goto("/");
  await p.getByText("建立貓咪檔案").click();
  await p.getByLabel("名字").fill("Maple");
  const button = (name: string) => p.getByRole("button", { name, exact: true });
  await button("儲存").click();
  const note = p.locator("#home-note");
  async function save() {
    await button("確認並儲存").click();
    await expect(note).toHaveValue("");
  }
  await note.fill("吐了兩次");
  await save();
  await button("補充近況").first().click();
  await note.fill("下午又一次");
  await button("加入同一事件").click();
  await save();
  await note.fill("晚上沒有再吐了");
  await expect(p.locator(".continuation")).toContainText("不增加發作次數");
  await button("加入同一事件").click();
  await save();
  await p.reload();
  await p.getByRole("link", { name: "準備就醫", exact: true }).click();
  const paper = p.locator("article .course");
  await expect(paper).toContainText("3 次");
  await expect(paper).toContainText("No further episodes reported");
  await expect(paper).toContainText("Additional occurrences: 1");
  await expect(p.locator("article .quick-facts")).toContainText("Not recorded");
  await expect(p.getByLabel("摘要語言")).toHaveValue("both");
});
