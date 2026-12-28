import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
const origin = "http://127.0.0.1:3000";
const project = readFileSync(
  ".local-model/cloud/public/index.html",
  "utf8",
).match(/connect-src 'self' (https:\/\/[a-z0-9]+\.supabase\.co)/)?.[1];
assert.ok(project, "Requires a cloud build");
const b = await chromium.launch();
const id = randomUUID();
const objects = new Map();
let vault,
  show,
  fail = false;
const privateText = "Private123";
const guestText = "Approved456";
let leaked = false;
async function page() {
  const context = await b.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  const p = await context.newPage();
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => console.log(e.message.slice(0, 140)));
  await context.route("**/*", async (route) => {
    const r = route.request(),
      u = new URL(r.url()),
      path = u.pathname;
    if (u.origin === origin) return route.continue();
    if (u.origin !== project) return route.abort();
    const json = (json, status = 200) =>
      route.fulfill({
        status,
        json,
        headers: {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Headers": "*",
          "Access-Control-Allow-Methods": "*",
        },
      });
    if (r.method() === "OPTIONS") return json({});
    if (path.endsWith("/token"))
      return json({
        access_token: "synthetic.jwt.token",
        refresh_token: "refresh",
        expires_in: 3600,
        token_type: "bearer",
        user: {
          id,
          email: "test@example.com",
          app_metadata: {},
          user_metadata: {},
        },
      });
    if (path.endsWith("/user"))
      return json({
        id,
        email: "test@example.com",
        app_metadata: {},
        user_metadata: {},
      });
    if (path.endsWith("/logout")) return json({});
    if (path.endsWith("/omo_vaults")) return json(vault ? [vault] : []);
    if (path.endsWith("/omo_admins")) return json([{ user_id: id }]);
    if (path.endsWith("/omo_display")) return json(show ? [show] : []);
    if (path.endsWith("/omo_commit")) {
      const a = r.postDataJSON();
      if ((vault?.rev ?? null) !== a.expected)
        return json({ message: "stale" }, 409);
      if (a.next_rev)
        vault = { rev: a.next_rev, parts: a.manifest, objects: a.blobs };
      if (a.display_next)
        show = { rev: a.display_next, parts: a.display_parts };
      return json(null);
    }
    if (path.startsWith("/storage/v1/object/")) {
      const key = path.split("/").slice(-2).join("/");
      if (r.method() === "DELETE") return json([]);
      if (r.method() === "POST") {
        const body = r.postDataBuffer();
        if (body.includes(privateText) || body.includes("blood.pdf"))
          leaked = true;
        if (fail) return json({ message: "offline" }, 400);
        objects.set(key, body);
        return json({ Key: key });
      }
      if (!objects.has(key)) return json({ message: "missing" }, 404);
      return route.fulfill({
        body: objects.get(key),
        headers: {
          "Access-Control-Allow-Origin": origin,
          "content-type": "application/octet-stream",
        },
      });
    }
    console.log("unhandled", path.split("/").slice(0, 4));
    return json({}, 400);
  });
  await p.goto(origin);
  return p;
}
async function login(p, code) {
  await p.getByRole("button", { name: "會員登入" }).click();
  const logo = p.locator(".identity img");
  await logo.waitFor();
  assert.ok(
    await logo.evaluate(async (el) => {
      await el.decode();
      return el.naturalWidth === 512;
    }),
  );
  await p.getByRole("button", { name: "註冊帳號" }).click();
  await p.locator("[autocomplete=new-password]").waitFor();
  await p.getByRole("button", { name: "返回登入" }).click();
  await p.getByRole("button", { name: "顯示密碼" }).click();
  assert.equal(
    await p.locator("#member-password").getAttribute("type"),
    "text",
  );
  await p.getByRole("button", { name: "隱藏密碼" }).click();
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.locator("[autocomplete=username]").fill("test@example.com");
  await p.locator("[autocomplete=current-password]").fill("synthetic-password");
  await p.getByRole("button", { name: "登入", exact: true }).click();
  if (!code) {
    await p
      .locator("code")
      .filter({ hasText: /[0-9a-f]{8}-/ })
      .waitFor();
    code = await p.locator("code").textContent();
    await p.getByLabel("已另存解鎖碼").check();
  }
  if (!(await p.locator(".keybox code").count()))
    await p.getByLabel(/私人裝置限定/).check();
  await p.locator(".keybox input[type=password]").fill(code);
  await p.locator(".keybox button").click();
  return code;
}
const button = (p, name) =>
  p.getByRole("button", { name, exact: true }).click();
const synced = (p) =>
  p.getByText("已同步", { exact: true }).waitFor({ timeout: 12000 });
try {
  const a = await page();
  const code = await login(a);
  await a.getByText("建立貓咪檔案").click();
  await a.getByLabel("名字").fill("Nova");
  await a.getByLabel("品種").fill("Sample breed");
  await a.getByLabel("出生日期").fill("2021-04-03");
  await a
    .locator(".photo-editor input[type=file]")
    .setInputFiles("public/omo.webp");
  await a.locator(".portrait img").waitFor();
  const avatar = await a.locator(".portrait img").getAttribute("src");

  await button(a, "儲存");
  await a.locator(".hero").waitFor();
  await synced(a);
  assert.ok(vault);
  const home = a.locator(".home-composer");
  await home
    .locator("input[multiple]")
    .setInputFiles(["public/demo/blood.pdf", "public/demo/photo.jpg"]);
  await a.locator(".file img").waitFor();
  await home.locator("#home-note").fill(privateText);
  await home.getByLabel("紀錄類別").selectOption("other");
  fail = true;
  await button(a, "確認並儲存");
  await a.getByText("同步失敗", { exact: false }).waitFor();
  fail = false;
  await button(a, "重試");
  await synced(a);
  console.log("new vault, offline queue and retry passed");
  await a.reload();
  await a.locator(".keybox input[type=password]").waitFor();
  assert.equal(await a.locator("#member-password").count(), 0);
  await a.locator(".keybox input[type=password]").fill(code);
  await a.locator(".keybox button").click();
  await a.locator(".hero").waitFor();
  await synced(a);
  console.log("refresh keeps login, journal locked by default");
  const c = await page();
  await login(c, code);
  await c.locator(".hero").waitFor();
  await c.goto(origin + "/records");
  await c.locator(".calendar").waitFor();
  await c.addInitScript(() => {
    if (location.pathname !== "/records") return;
    window.loginFlashed = false;
    new MutationObserver(() => {
      if (document.querySelector("#member-password,.keybox,.members.portal"))
        window.loginFlashed = true;
    }).observe(document, { childList: true, subtree: true });
  });
  await c.reload();
  await c.locator(".calendar").waitFor();
  assert.equal(await c.evaluate(() => window.loginFlashed), false);
  assert.equal(new URL(c.url()).pathname, "/records");
  assert.equal(
    await c.evaluate(
      (code) =>
        JSON.stringify(sessionStorage).includes(code) ||
        JSON.stringify(localStorage).includes(code),
      code,
    ),
    false,
  );
  await c.goto(origin + "/?demo=1");
  await c.getByText(/目前沒有公開紀錄/).waitFor();
  assert.equal(await c.locator(".account").count(), 0);
  await c.goto(origin + "/");
  await c.locator(".hero").waitFor();
  console.log(
    "optional reload unlock, direct routes and explicit guest isolation passed",
  );
  await synced(c);
  await button(c, "管理展示");
  await button(c, "單筆紀錄");
  const search = c.getByLabel("搜尋展示資料");
  await search.fill("not-present-001");
  await c.getByText("沒有符合的資料").waitFor();
  await search.fill(privateText);
  await c.locator(".account .pick").first().click();
  assert.equal(await c.locator(".account textarea").inputValue(), privateText);
  assert.equal(
    await c
      .locator(".account input[type=checkbox]:not(.profile-share input)")
      .count(),
    2,
  );
  await c.locator(".account textarea").fill(guestText);
  await c
    .locator(".account input[type=checkbox]:not(.profile-share input)")
    .last()
    .check();
  let decline = false;
  c.on("dialog", (d) => (decline ? d.dismiss() : d.accept()));
  await button(c, "確認展示");
  await c.getByText("展示內容已更新").waitFor();
  const g = await page();
  await g.getByText(guestText).waitFor();
  assert.equal(await g.locator(".hero img.own-photo").count(), 0);
  await g.locator(".row").filter({ hasText: guestText }).locator("a").click();
  await g.locator(".file img").waitFor();

  assert.ok(!(await g.locator("body").innerText()).includes(privateText));
  assert.equal(leaked, false);
  await c.locator(".group-row summary").first().click();
  await button(c, "撤下展示");
  await c.locator('.account[aria-busy="false"]').waitFor();
  await g.reload();
  await g.getByText(/目前沒有公開紀錄/).waitFor();
  console.log(
    "second device, encrypted PDF, selective photo, guest and revoke passed",
  );
  await c.locator("nav .medical").click();
  await c.locator('a[href="/medical/new"]').first().click();
  await c.getByText("AI 就醫筆記整理").click();
  await c
    .getByLabel("貼上就醫筆記")
    .fill(
      "2025/04/08 14:30\n醫院：SyntheticClinic\n症狀：SyntheticSymptom\n體重：4.35 kg\n體溫：38.4°C\n處置：SyntheticCare",
    );
  await button(c, "帶入表單並核對");
  if (
    (await c.getByLabel("醫療院所").inputValue()) !== "SyntheticClinic" ||
    (await c.getByLabel("一併新增體重").inputValue()) !== "4.35"
  )
    throw Error("visit draft");

  await c.getByLabel("一併新增症狀").selectOption("other");
  await c.getByLabel("自訂症狀").fill("SyntheticSymptom");

  await c
    .locator("input[multiple]")
    .setInputFiles(["public/demo/blood.pdf", "public/demo/photo.jpg"]);
  await c.locator(".file img").waitFor();
  await button(c, "儲存");
  await c.locator(".row").first().waitFor();
  await synced(c);
  await button(c, "管理展示");
  await c.locator(".account .pick").first().click();
  assert.equal(await c.locator(".account textarea").count(), 3);
  assert.equal(
    await c
      .locator(
        ".account input[type=checkbox]:not(.profile-share input):checked",
      )
      .count(),
    2,
  );
  for (const width of [1366, 320, 390]) {
    await c.setViewportSize({ width, height: 844 });
    const [cancel, publish] = await c
      .locator(".episode-actions button")
      .evaluateAll((nodes) =>
        nodes.map((n) => n.getBoundingClientRect().toJSON()),
      );
    assert.equal(cancel.top, publish.top);
    assert.equal(cancel.height, publish.height);
    assert.ok(
      cancel.left >= 0 &&
        cancel.right + 10 <= publish.left &&
        publish.right <= width &&
        publish.height >= 44,
    );
  }
  await button(c, "確認展示整個事件");
  await c.getByText("展示內容已更新").waitFor();
  await g.reload();
  await g.locator(".hero").waitFor();
  assert.equal(await g.locator(".try,.journal").count(), 0);
  await button(c, "貓咪檔案");
  const profile = c.locator(".profile-share");
  assert.equal(await profile.locator(":checked").count(), 0);
  await profile.getByLabel(/頭像/).check();
  await profile.getByLabel(/品種/).check();
  assert.equal(
    await profile.locator(".preview-profile img").getAttribute("src"),
    avatar,
  );
  await button(c, "確認公開檔案");
  await c.locator(".current-profile").waitFor();
  assert.ok(
    !(await c.locator(".current-profile").innerText()).includes("2021-04-03"),
  );
  await g.reload();
  await g.locator(".hero img.own-photo").waitFor();
  assert.equal(
    await g.locator(".hero img.own-photo").getAttribute("src"),
    avatar,
  );
  assert.ok((await g.locator(".hero").innerText()).includes("Sample breed"));
  await g.locator(".gear").click();
  assert.equal(await g.getByLabel("出生日期").inputValue(), "");
  await g.locator(".brand").click();
  const trial = g;
  trial.setDefaultTimeout(15000);
  const requests = [];
  trial.on("request", (r) => {
    if (
      !["GET", "OPTIONS"].includes(r.method()) ||
      r.url().includes("omo-private")
    )
      requests.push(r.method());
  });
  trial.on("pageerror", (e) => console.log(e.message.slice(0, 150)));
  trial.on("dialog", (d) => d.accept());
  await trial.locator(".hero").waitFor();
  assert.ok(!(await trial.locator("body").innerText()).includes(guestText));
  assert.ok((await trial.locator(".hero").innerText()).includes("4.35"));
  assert.equal(await trial.locator(".account").count(), 0);
  assert.ok(
    await trial.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await trial.locator("nav .timeline").click();
  await trial.locator('a[href*="ep="]').first().waitFor();

  await trial.locator("nav .medical").click();
  const original = trial.locator(".row").filter({ hasText: "SyntheticClinic" });
  await original.first().waitFor();
  const count = await original.count();
  await original.first().locator("a").click();
  await trial.locator(".file img").waitFor();
  await trial.getByRole("textbox", { name: /醫療院所/ }).fill("Trial changed");
  await button(trial, "儲存");
  const changed = trial.locator(".row").filter({ hasText: "Trial changed" });
  await changed.first().locator("a").click();
  await button(trial, "刪除");
  await trial.locator(".row").first().waitFor();
  assert.equal(await changed.count(), 0);
  await trial.locator("nav .medical").click();
  await trial.locator('a[href^="/medical/new"]').first().waitFor();
  assert.equal(await original.count(), count - 1);
  await trial.locator('a[href^="/medical/new"]').first().click();
  await trial.getByRole("textbox", { name: /醫療院所/ }).fill("Trial added");
  await trial.getByLabel("就醫原因").fill("Synthetic only");
  await button(trial, "儲存");
  await trial
    .locator(".row")
    .filter({ hasText: "Trial added" })
    .first()
    .waitFor();
  assert.equal(new URL(trial.url()).searchParams.get("demo"), "1");
  await button(trial, "還原公開紀錄");
  await trial.locator(".hero").waitFor();
  await trial.locator("nav .medical").click();
  await original.first().waitFor();
  assert.equal(await original.count(), count);
  assert.equal(await trial.getByText(/Trial added/).count(), 0);
  await trial.reload();
  await trial.locator(".hero").waitFor();
  assert.deepEqual(requests, []);
  await c.getByRole("button", { name: /撤下公開檔案/ }).click();
  await c.locator(".current-profile").waitFor({ state: "detached" });
  await g.reload();
  await g.locator(".hero").waitFor();
  assert.equal(await g.locator(".hero img.own-photo").count(), 0);
  assert.ok((await g.locator(".hero").innerText()).includes("4.35"));
  console.log(
    "direct guest view, selective profile, isolated edits, reset and profile removal passed",
  );
  await button(c, "已公開");
  await c.locator(".group-row summary").first().click();
  await c.getByRole("button", { name: /撤下整個事件/ }).click();
  await c.locator('.account[aria-busy="false"]').waitFor();
  await g.reload();
  await g.getByText(/目前沒有公開紀錄/).waitFor();
  console.log(
    "combined visit, full episode, grouped guest view and revoke passed",
  );
  await c.locator(".brand").click();
  const composer = c.locator(".home-composer");
  await composer
    .locator("#home-note")
    .fill("2025/6/3 第三劑四合一 體溫 38.6 松林動物醫院");
  await composer.locator("button.save").click();
  await c.locator(".account .show-tabs").waitFor({ state: "detached" });
  await synced(c);
  await composer
    .locator("#home-note")
    .fill(
      "喝水 10 ml，喝水 12 ml，喝水 14 ml，喝水 16 ml，喝水 18 ml，喝水 20 ml，喝水 22 ml",
    );
  await composer.locator("button.save").click();
  await c.locator(".account .show-tabs").waitFor({ state: "detached" });
  await synced(c);
  await button(c, "管理展示");
  await button(c, "單筆紀錄");
  const picks = c.locator(".account .pick");
  await c.getByLabel("展示類別").selectOption("hydration");
  assert.equal(await picks.count(), 6);
  await c.locator(".show-list").getByText("下一頁").click();
  assert.equal(await picks.count(), 1);
  await c.getByLabel("公開狀態").selectOption("all");
  await c.getByText("沒有符合的資料").waitFor();
  await c.getByLabel("公開狀態").selectOption("none");
  assert.equal(await picks.count(), 6);
  await c.locator(".dates summary").click();
  await c.locator(".dates input").last().fill("2010-01-01");
  await c.getByText("沒有符合的資料").waitFor();
  await button(c, "清除篩選");
  assert.equal(await picks.count(), 6);
  assert.ok(
    await c.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  console.log("mobile pagination, date, status, type and reset passed");
  await c.getByLabel("展示類別").selectOption("hydration");
  await button(c, "多選");
  await button(c, "全選本頁");
  await c.locator(".show-list").getByText("下一頁").click();
  await c.locator(".checkrow input").first().check();
  await button(c, "預覽公開");
  const batch = c.locator(".batch-review");
  assert.equal(await batch.locator("textarea").count(), 7);
  await batch.locator("textarea").first().fill("reviewed water");
  const newPage = c.context().waitForEvent("page");
  await c.getByRole("link", { name: /預覽展示/ }).click();
  const demo = await newPage;
  await demo.getByText(/目前沒有公開紀錄/).waitFor();
  assert.equal(await demo.evaluate(() => window.opener === null), true);
  assert.equal(await demo.locator(".account").count(), 0);
  assert.ok(
    !(await demo.locator("body").innerText()).includes("reviewed water"),
  );
  const closed = demo.waitForEvent("close", { timeout: 5000 });
  await button(demo, "關閉預覽");
  await closed;
  assert.equal(
    await batch.locator("textarea").first().inputValue(),
    "reviewed water",
  );
  await button(c, "返回勾選");
  await button(c, "預覽公開");
  assert.equal(
    await batch.locator("textarea").first().inputValue(),
    "reviewed water",
  );
  const before = show?.rev;
  decline = true;
  await button(c, "確認批次公開");
  assert.equal(show.rev, before);
  decline = false;
  await button(c, "確認批次公開");
  await c.getByText("已公開 7 筆紀錄。").waitFor();
  assert.notEqual(show.rev, before);
  const opened = c.context().waitForEvent("page");
  await c.getByRole("link", { name: /預覽展示/ }).click();
  const published = await opened;
  await published.locator(".hero").waitFor();
  await published.locator("nav .timeline").click();
  await published.getByText("完整時間軸", { exact: true }).click();
  await published
    .locator(".row")
    .filter({ hasText: "reviewed water" })
    .first()
    .waitFor({ timeout: 8000 });
  assert.equal(await published.locator(".account").count(), 0);
  assert.equal(new URL(published.url()).searchParams.get("demo"), "1");
  const finished = published.waitForEvent("close", { timeout: 5000 });
  await button(published, "關閉預覽");
  await finished;
  console.log(
    "guest preview before and after publishing, navigation, close and draft isolation passed",
  );
  await button(c, "多選");
  await button(c, "全選本頁");
  await button(c, "預覽撤下");
  assert.equal(await batch.locator("article").count(), 6);
  await button(c, "確認批次撤下");
  await c.getByText("已撤下 6 筆展示。").waitFor();
  assert.equal(await c.locator(".group-row").count(), 1);
  await button(c, "健康事件");
  await button(c, "多選");
  await button(c, "全選本頁");
  assert.equal(await c.locator(".checkrow input:checked").count(), 2);
  await button(c, "單筆紀錄");
  await c.getByLabel("展示類別").selectOption("medical_visit");
  await button(c, "全選本頁");
  await button(c, "預覽公開");
  assert.equal(await batch.locator("textarea").count(), 4);
  assert.equal(await batch.locator("input:checked").count(), 0);
  await batch.locator("input[type=checkbox]").first().check();
  await button(c, "確認批次公開");
  await c.getByText("已公開 4 筆紀錄。").waitFor();
  assert.equal(await c.locator(".group-row").count(), 3);
  await button(c, "健康事件");
  await button(c, "多選");
  await button(c, "全選本頁");
  await button(c, "預覽撤下");
  assert.equal(await batch.locator("article").count(), 4);
  await button(c, "確認批次撤下");
  await c.getByText("已撤下 4 筆展示。").waitFor();
  assert.equal(await c.locator(".group-row").count(), 1);
  console.log(
    "cross-page publication, partial withdrawal, mixed selections, independent bundles and no login flash passed",
  );
  await button(c, "多選");
  await button(c, "全選本頁");
  await button(c, "預覽撤下");
  const previousShowcase = show;
  show = { ...show, rev: randomUUID() };
  await button(c, "確認批次撤下");
  await c.getByText(/展示或日誌版本已變更/).waitFor();
  assert.notEqual(show.rev, previousShowcase.rev);
  show = previousShowcase;
  console.log("cancel, draft retention and stale showcase protection passed");
  await button(c, "登出");
  await c.getByRole("button", { name: "會員登入" }).waitFor();
  await c.reload();
  await c.getByRole("button", { name: "會員登入" }).waitFor();
  assert.equal(
    await c.evaluate(() =>
      Object.keys(sessionStorage).some(
        (k) => k.startsWith("omo.auth.") || k.startsWith("omo.reload."),
      ),
    ),
    false,
  );
  console.log("logout clears tab credentials");
} finally {
  await b.close();
}
