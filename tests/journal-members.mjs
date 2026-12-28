import { chromium } from "@playwright/test";
import { members } from "../infrastructure/members.mjs";
import { mkdtempSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
const dir = mkdtempSync(join(tmpdir(), "omo-journal-"));
const host = "http://127.0.0.1:4180";
const server = createServer(members(dir, host));
const legacy = new DatabaseSync(join(dir, "local.sqlite"));
legacy
  .prepare("INSERT INTO entries(owner,data,shared) VALUES('admin',?,1)")
  .run(
    JSON.stringify({
      pet: "Kit",
      when: "2025-01-18T02:00",
      zone: "America/Toronto",
      kind: "visit",
      first: 1,
      last: 2,
      detail: "Synthetic only",
      food: "",
    }),
  );
legacy.close();
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const b = await chromium.launch();
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => console.log(e.message.slice(0, 100)));
  p.on("response", (r) => {
    if (r.status() >= 400) console.log("http", r.status(), r.url().slice(-45));
  });
  if (process.env.OMO_TEST_STATIC === "1") {
    await p.route(host + "/**", async (route) => {
      const url = new URL(route.request().url());
      url.port = "4173";
      const response = await route.fetch({ url: url.toString() });
      await route.fulfill({ response });
    });
  }
  await p.route("**/member", async (r) => {
    const body = r.request().postData() || "";
    assert.ok(
      !body.includes("private-text") &&
        !body.includes("blood.pdf") &&
        !body.includes("photo.jpg"),
    );
    const response = await r.fetch({
      url: "http://127.0.0.1:" + server.address().port + "/member",
    });
    await r.fulfill({ response });
  });
  const btn = (name) => p.getByRole("button", { name, exact: true }).click();
  const admin = readFileSync(join(dir, "first-login.txt"), "utf8")
    .trim()
    .split("\n")[1];
  async function login(user, password, register = false) {
    await btn("會員登入");
    await p.locator("[autocomplete=username]").fill(user);
    await p.locator("[type=password]").fill(password);
    if (register) await btn("註冊一般會員");
    else await p.locator("[type=password]").press("Enter");
    await p.getByRole("button", { name: "修改密碼" }).waitFor();
  }
  await p.goto(host);
  await p.locator("article").first().waitFor();
  await login("admin", admin);
  await p.getByText("加入照片或報告", { exact: true }).click();
  await p.waitForURL("**/records/new*");
  await p
    .locator("input[type=file][multiple]")
    .first()
    .setInputFiles(["public/demo/photo.jpg", "public/demo/blood.pdf"]);
  await p.locator(".file img").waitFor();
  await p.getByLabel("補充觀察").fill("private-text");
  await btn("儲存");
  await p.waitForURL("**/timeline*");
  console.log("migration and attachments saved");
  await btn("管理展示");
  await btn("單筆紀錄");
  await p.locator(".account .pick").first().click();
  await p.locator(".account textarea").fill("selected only");
  await p.locator(".account input[type=checkbox]").first().check();
  p.on("dialog", (d) => d.accept());
  await btn("確認展示");
  await p.getByText("展示內容已更新").waitFor();
  await btn("修改密碼");
  const next = "second-test-password";
  await p.locator("[autocomplete=current-password]").fill(admin);
  await p.locator("[autocomplete=new-password]").first().fill(next);
  await p.locator("[autocomplete=new-password]").last().fill(next);
  await btn("更新並重新登入");
  const shared = p
    .locator(".journal details")
    .filter({ hasText: "selected only" });
  await shared.waitFor();
  if (!(await shared.evaluate((el) => el.hasAttribute("open"))))
    await shared.locator("summary").click();
  await p.getByText("selected only").waitFor();
  assert.equal(await p.locator(".file").count(), 1);
  assert.ok(!(await p.locator("body").innerText()).includes("private-text"));
  await login("admin", next);
  await btn("管理展示");
  await btn("單筆紀錄");
  await p.locator(".account .pick").first().click();
  assert.equal(await p.locator(".account input[type=checkbox]").count(), 2);
  assert.equal(
    await p.locator(".account textarea").inputValue(),
    "private-text",
  );
  await p.locator(".account input[type=checkbox]").last().check();
  await btn("確認展示");
  await p.getByText("展示內容已更新").waitFor();
  assert.equal(
    await p.locator('.account .file a[download="blood.pdf"]').count(),
    1,
  );
  await btn("單筆紀錄");
  await p.locator(".account .pick").first().click();
  await p.getByText("查看原紀錄", { exact: true }).click();
  await p.getByLabel("補充觀察").fill("revised");
  await btn("儲存");
  await p.waitForURL(host + "/");
  await btn("管理展示");
  await btn("已公開");
  await p.locator(".show-list").waitFor();
  assert.equal(await p.locator(".account .file").count(), 0);
  await btn("單筆紀錄");
  await p.locator(".account .pick").first().click();
  await btn("確認展示");
  await p.getByText("展示內容已更新").waitFor();
  await p.locator(".group-row summary").first().click();
  await p.getByRole("button", { name: "撤下展示" }).first().click();
  await p.locator('.account[aria-busy="false"]').waitFor();
  assert.equal(await p.locator(".account article").count(), 1);
  await btn("登出");
  await p.getByText("會員登入").waitFor();
  await p.getByText("Kit", { exact: true }).waitFor();
  assert.equal(await p.locator(".file").count(), 0);
  await login("tester", "synthetic-password", true);
  await p.getByText("建立貓咪檔案", { exact: true }).waitFor();
  assert.equal(await p.getByText("管理展示").count(), 0);
  console.log("redaction, password, decrypt, revoke, isolation passed");
} finally {
  await b.close();
  server.close();
}
