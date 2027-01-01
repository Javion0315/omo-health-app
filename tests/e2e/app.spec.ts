import { test, expect, type Page } from "@playwright/test";
async function start(p: Page) {
  await p.goto("/");
  await p.getByText("體驗展示模式").click();
  await expect(p.locator("h1")).toHaveText("健康總覽");
}
const file = (p: Page) => p.locator("input[multiple]");
const save = async (p: Page, destination = "健康時間軸") => {
  await p.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(p.locator("h1")).toHaveText(destination);
};
test("journey, print, persistence, editing and deletion", async ({
  page: p,
}) => {
  const external: string[] = [];
  p.on("request", (r) => {
    if (
      /^https?:/.test(r.url()) &&
      !r.url().startsWith("http://127.0.0.1:4173/")
    )
      external.push(new URL(r.url()).origin);
  });
  await start(p);
  await p.goto("/records/new?cat=symptom");
  if (!(await p.getByLabel("補充觀察").isVisible()))
    await p.getByText(/補充詳細資訊/).click();
  await p.getByLabel("補充觀察").fill("Vomited after Demo meal 42");
  await expect(p.getByLabel("症狀類型")).toHaveValue("vomit");
  await file(p).setInputFiles("public/demo/photo.jpg");
  await expect(p.locator(".file img")).toBeVisible();
  await save(p);
  await p.reload();
  await p.getByText("Demo meal 42").click();
  await expect(p.locator(".file img")).toBeVisible();
  await expect(p.locator("h1")).toContainText("編輯");
  await p.getByLabel("補充觀察").fill("Meal 43");
  await save(p);
  await p.goto("/medical/new");
  await p.getByLabel("醫療院所").fill("Demo Care");
  await p.getByLabel("就醫原因").fill("Visit 47");
  await p.getByText(/補充詳細資訊/).click();
  await p.locator("fieldset input").first().check();
  await file(p).setInputFiles("public/demo/blood.pdf");
  await expect(p.locator(".file")).toBeVisible();
  await save(p);
  await expect(
    p.locator(".row").filter({ hasText: "Demo Care" }).first(),
  ).toBeVisible();
  await p.locator("nav .medical").click();
  await p.getByText(/建立就醫摘要/).click();
  await p.getByLabel("摘要語言").selectOption("both");
  await p.getByLabel(/列出原件/).check();
  await p.locator("summary").click();
  await p.getByText("取消全選").click();
  await p
    .locator(".row")
    .filter({ hasText: "Meal 43" })
    .locator("input")
    .check();
  await p
    .locator(".row")
    .filter({ hasText: "Demo Care" })
    .locator("input")
    .check();
  await p.getByLabel("就醫原因").fill("Check appetite");
  await p.getByText("產生摘要草稿").click();
  await p.getByLabel(/飼主問題/).fill("Follow up?");
  await p.getByLabel(/已核對/).check();
  for (const v of ["Meal 43", "Visit 47", "blood.pdf", "photo.jpg", "Vomiting"])
    await expect(p.locator("article")).toContainText(v);
  await expect(p.locator("article")).not.toContainText("示範藥物 A");
  await expect(p.locator("article")).not.toContainText(
    /[0-9a-f]{8}-[0-9a-f]{4}-/,
  );
  await expect(p.locator("article")).toContainText("Follow up?");
  await p.emulateMedia({ media: "print" });
  await expect(p.locator("nav")).toBeHidden();
  await expect(p.locator("article")).toBeVisible();
  expect((await p.pdf({ format: "A4" })).length).toBeGreaterThan(2000);
  await p.emulateMedia({ media: "screen" });
  expect(
    await p.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await p.locator(".row").getByText("Meal 43").click();
  p.once("dialog", (d) => d.accept());
  await p.getByRole("button", { name: "刪除", exact: true }).click();
  await expect(p.locator("h1")).toHaveText("健康時間軸");
  await expect(p.getByText("Meal 43")).toHaveCount(0);
  expect(external).toEqual([]);
});
test("unsupported files, limit and escaped HTML", async ({ page: p }) => {
  await start(p);
  await p.goto("/records/new?cat=symptom");
  await file(p).setInputFiles({
    name: "demo.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from("<svg/>"),
  });
  await expect(p.getByRole("alert")).toContainText("不支援");
  await file(p).setInputFiles({
    name: "demo.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.alloc(10000001),
  });
  await expect(p.getByRole("alert")).toContainText("超過");
  const v = '<script id="unsafe">alert(1)</script>';
  if (!(await p.getByLabel("補充觀察").isVisible()))
    await p.getByText(/補充詳細資訊/).click();
  await p.getByLabel("補充觀察").fill(v);
  await save(p);
  await expect(p.getByText(v)).toBeVisible();
  await expect(p.locator("#unsafe")).toHaveCount(0);
});
test("controlled offline reload, attachments, summary and local writes", async ({
  page: p,
  context,
}) => {
  await start(p);
  await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, {
    timeout: 9000,
  });
  expect(
    await p.evaluate(async () => (await navigator.serviceWorker.ready).scope),
  ).toBe("http://127.0.0.1:4173/");
  const manifest = await p.evaluate(async () =>
    (
      await fetch(
        document.querySelector<HTMLLinkElement>("link[rel=manifest]")!.href,
      )
    ).json(),
  );
  expect(manifest.display).toBe("standalone");
  for (const icon of manifest.icons)
    expect((await p.request.get(icon.src)).ok()).toBeTruthy();
  await context.setOffline(true);
  await p.reload();
  await expect(p.getByText(/目前處於離線/)).toBeVisible();
  await p.locator("nav .timeline").click();
  await p.getByRole("link", { name: "完整時間軸", exact: true }).click();
  await p.getByText("嘔吐", { exact: true }).last().click();
  await expect(p.locator(".file img")).toBeVisible();
  await p.goto("/records/new?cat=symptom");
  if (!(await p.getByLabel("補充觀察").isVisible()))
    await p.getByText(/補充詳細資訊/).click();
  await p.getByLabel("補充觀察").fill("Offline 77");
  await file(p).setInputFiles([
    "public/demo/clip.mp4",
    "public/demo/photo.jpg",
  ]);
  await expect(p.locator(".file")).toHaveCount(2);
  await save(p);
  await p.goto("/medical/new");
  await p.getByLabel("醫療院所").fill("Offline Clinic");
  await p.getByLabel("就醫原因").fill("Check");
  await file(p).setInputFiles("public/demo/clinical.pdf");
  await expect(p.locator(".file")).toBeVisible();
  await save(p);
  await p.goto("/vet-visit");
  await p.reload();
  await p.getByLabel(/列出原件/).check();
  await p.getByLabel("摘要期間").selectOption("30");
  await p.locator("summary").click();
  await p.getByText("產生摘要草稿").click();
  await expect(p.locator("article")).toContainText("Offline 77");
  await expect(p.locator("article")).toContainText("Offline Clinic");
  await expect(p.locator(".file video")).toHaveCount(2);
  await p.locator(".row").getByText("Offline 77").click();
  await expect(p.locator("h1")).toContainText("編輯");
  await p.getByLabel("補充觀察").fill("Offline 78");
  await save(p, "就醫摘要");
  await p.locator(".row").getByText("Offline 78").click();
  p.once("dialog", (d) => d.accept());
  await p.getByRole("button", { name: "刪除", exact: true }).click();
  await expect(p.locator("h1")).toHaveText("健康時間軸");
  await p.reload();
  await expect(
    p.getByText("Offline Clinic", { exact: false }).last(),
  ).toBeVisible();
  await expect(p.getByText("Offline 78")).toHaveCount(0);
});
test("keyboard, empty profile, English, demo isolation", async ({
  page: p,
}) => {
  await p.goto("/");
  await p.getByText("建立貓咪檔案").focus();
  await p.keyboard.press("Enter");
  await p.getByLabel("名字").fill("Nova");
  await p.getByText("儲存", { exact: true }).click();
  await expect(p.getByText("還沒有符合的紀錄").first()).toBeVisible();
  await p.getByText("English", { exact: true }).click();
  await expect(p.locator("h1")).toHaveText("Overview");
  await p.goto("/settings");
  await p.getByText("Try demo").click();
  await expect(p.locator(".hero")).toContainText("Omo");
  await p.goto("/settings");
  await p.getByText("Personal profile").click();
  await expect(p.locator(".hero")).toContainText("Nova");
});
test("all other categories, backup and restore, reset demo", async ({
  page: p,
}) => {
  await start(p);
  for (const cat of [
    "weight",
    "feeding",
    "medication",
    "hydration",
    "behavior",
    "elimination",
    "other",
  ]) {
    await p.goto("/records/new?cat=symptom");
    await p.getByLabel("紀錄類別").selectOption(cat);
    if (cat === "weight") await p.locator("input[type=number]").fill("3.88");
    if (!(await p.getByLabel("補充觀察").isVisible()))
      await p.getByText(/補充詳細資訊/).click();
    await p.getByLabel("補充觀察").fill("own-" + cat);
    await save(p);
  }
  await p.goto("/settings");
  p.once("dialog", (d) => d.accept());
  await p.getByText("重設展示資料").click();
  await expect(p.locator(".hero")).toContainText("3.88");
  await p.goto("/settings");
  const result = p.waitForEvent("download");
  await p.getByText(/完整備份/).click();
  const path = await (await result).path();
  p.on("dialog", (d) => d.accept());
  await p.getByText("清除所有資料").click();
  await expect(p.getByText("體驗展示模式")).toBeVisible();
  await p.getByText("體驗展示模式").click();
  await expect(p.locator(".hero")).toContainText("4.15");
  await p.goto("/settings");
  await p.locator('input[accept=".json"]').setInputFiles(path);
  await expect(p.locator(".hero")).toContainText("3.88");
  await p.goto("/timeline?view=all");
  await p.getByRole("button", { name: "飲水", exact: true }).click();
  await expect(p.locator(".row")).toHaveCount(1);
  await expect(p.locator(".row")).toContainText("own-hydration");
});
test("quota error keeps form, retry works, no CSP violations", async ({
  page: p,
}) => {
  const violations: string[] = [];
  p.on("console", (msg) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(msg.text()))
      violations.push(msg.text());
  });
  await start(p);
  await p.goto("/records/new?cat=symptom");
  if (!(await p.getByLabel("補充觀察").isVisible()))
    await p.getByText(/補充詳細資訊/).click();
  await p.getByLabel("補充觀察").fill("Draft survives");
  await p.evaluate(() => {
    const proto = IDBObjectStore.prototype;
    const put = proto.put;
    proto.put = function () {
      proto.put = put;
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  await p.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(p.getByRole("alert")).toBeVisible();
  await expect(p.getByLabel("補充觀察")).toHaveValue("Draft survives");
  await save(p);
  await expect(p.getByText("Draft survives")).toBeVisible();
  expect(violations).toEqual([]);
});

test("calendar, episode links, summary and independent deletion", async ({
  page: p,
}) => {
  await start(p);
  await p.locator("nav .new").click();
  await p.locator(".choices a").first().click();
  await p.getByLabel("次數").fill("3");
  await p.getByLabel("外觀").fill("白色泡沫");
  await save(p);
  await p.locator("nav .records").click();
  await expect(p.locator(".calendar")).toBeVisible();
  await expect(p.getByText(/白色泡沫/)).toBeVisible();
  await p.locator("nav .timeline").click();
  await p.getByText("建立健康事件").click();
  await p.getByLabel("標題").fill("Course 17");
  for (const k of ["symptom", "medical_visit", "medication"])
    await p
      .locator(".row")
      .filter({ has: p.locator("i." + k) })
      .first()
      .locator("input")
      .check();
  await p.getByText("儲存", { exact: true }).click();
  await p.getByText(/Course 17/).click();
  await expect(p.locator(".track")).toHaveCount(3);
  await p.getByText("編輯", { exact: true }).click();
  await p.getByLabel("追蹤狀態").selectOption("improving");
  await p.getByText("儲存", { exact: true }).click();
  await expect(p.getByText(/改善中/)).toBeVisible();
  await p
    .locator(".track")
    .filter({ hasText: "白色泡沫" })
    .locator("a")
    .click();
  await p.getByLabel("次數").fill("4");
  await save(p);
  await expect(p.getByText(/Course 17/)).toBeVisible();
  await expect(
    p.locator(".track").filter({ hasText: "白色泡沫" }),
  ).toContainText("次數 — 4");
  await p.getByText("匯出此次病程摘要").click();
  await p.getByText("產生摘要草稿").click();
  await expect(p.locator("article")).toContainText("Course 17");
  await p.locator(".back").last().click();
  await expect(p.locator(".track")).toHaveCount(3);
  p.once("dialog", (d) => d.accept());
  await p.getByText("刪除健康事件").click();
  await expect(p.getByText(/Course 17/)).toHaveCount(0);
  await p.getByRole("link", { name: "完整時間軸", exact: true }).click();
  await expect(p.locator(".row i.symptom").first()).toBeVisible();
});

test("unassigned document, later visit link, language and empty period", async ({
  page: p,
}) => {
  await start(p);
  await p.locator("nav .medical").click();
  await p.getByText("上傳醫療文件").click();
  await file(p).setInputFiles("public/demo/blood.pdf");
  await expect(p.locator(".file")).toBeVisible();
  await p.getByLabel("補充觀察").fill("Independent report");
  await save(p);
  await p.locator("nav .medical").click();
  await p.getByRole("button", { name: "醫療文件", exact: true }).click();
  await p.getByText("Independent report").click();
  await p.locator("fieldset input").first().check();
  await save(p, "就醫紀錄");
  await p.getByText("Independent report").click();
  await expect(p.locator("fieldset input").first()).toBeChecked();
  await p.goto("/vet-visit");
  await p.getByLabel("摘要語言").selectOption("en");
  await p.getByText("產生摘要草稿").click();
  await expect(p.locator("article")).toContainText("Veterinary Visit Summary");
  await p.getByLabel("摘要語言").selectOption("zh-TW");
  await expect(p.locator("article")).toContainText("未經獸醫審核");
  await p.getByLabel("開始日期").fill("1990-01-01");
  await p.getByLabel("結束日期").fill("1990-01-02");
  await expect(p.getByText("產生摘要草稿")).toBeDisabled();
  await expect(p.locator("article")).toHaveCount(0);
});

test("long bilingual A4 and responsive navigation", async ({ page: p }) => {
  await start(p);
  for (const width of [360, 768, 1280]) {
    await p.setViewportSize({ width, height: 850 });
    for (const route of [
      "/",
      "/records",
      "/medical",
      "/timeline",
      "/records/new",
      "/vet-visit",
    ]) {
      await p.goto(route);
      await expect(p.locator("h1")).toBeVisible();
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
        route + " " + width,
      ).toBeLessThanOrEqual(1);
    }
  }
  await p.getByLabel("摘要類型").selectOption("comprehensive");
  await p.getByLabel("摘要語言").selectOption("both");
  await p.getByLabel("就醫原因").fill("追蹤資料LongText".repeat(250));
  await p.getByText("產生摘要草稿").click();
  await p.getByLabel(/已核對/).check();
  await p.emulateMedia({ media: "print" });
  await expect(p.locator("article h2")).toContainText("就醫健康摘要");
  await expect(p.locator("article h2 [lang=en]")).toHaveText(
    "Veterinary Visit Summary",
  );
  await expect(p.locator(".back").first()).toBeHidden();
  await expect(p.locator("article .record").first().locator("p")).toHaveCount(
    2,
  );
  await expect(p.locator("article")).not.toContainText(/00000000-0000-4000/);
  const pdf = await p.pdf({ preferCSSPageSize: true });
  expect(
    pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length,
  ).toBeGreaterThan(1);
});

test("demo episodes, return from edit and retain calendar selection", async ({
  page: p,
}) => {
  await start(p);
  await p.locator("nav .timeline").click();
  await p.getByText(/嘔吐與食慾變化追蹤/).click();
  await expect(p.locator(".track")).toHaveCount(11);
  await p.locator(".track a").first().click();
  await p.getByText("返回上一頁").click();
  await expect(p.locator(".track")).toHaveCount(11);
  await p.getByText("刪除健康事件").waitFor();
  p.once("dialog", (d) => d.accept());
  await p.getByText("刪除健康事件").click();
  await expect(p).toHaveURL(/\/timeline$/);
  await expect(p.getByText(/嘔吐與食慾變化追蹤/)).toHaveCount(0);
  await p.reload();
  await expect(p.getByText(/體重與進食追蹤/)).toBeVisible();
  await expect(p.getByText(/嘔吐與食慾變化追蹤/)).toHaveCount(0);
  await p.goto("/records/new?cat=symptom");
  await p.getByLabel("發生日期").fill("2025-05-04");
  await p.getByLabel("發生時間").fill("12:00");
  await p.getByLabel("外觀").fill("Test day");
  await save(p);
  await p.goto("/records/new?cat=symptom");
  await p.getByLabel("外觀").fill("Journal test");
  await save(p);
  await p.locator("nav .records").click();
  await p.getByLabel("紀錄類別").selectOption("symptom");
  await p
    .locator(".calendar-layout .panel")
    .filter({ hasText: "Journal test" })
    .locator("a")
    .first()
    .click();
  await p.getByLabel("外觀").fill("Returned");
  await save(p, "健康日誌");
  await expect(p.getByLabel("紀錄類別")).toHaveValue("symptom");
  await expect(p.getByText(/Returned/)).toBeVisible();
});

test("episode return before preview and after direct reload, paired bilingual layout", async ({
  page: p,
}) => {
  await start(p);
  await p.locator("nav .timeline").click();
  await p.getByText(/嘔吐與食慾變化追蹤/).click();
  await expect(p.locator(".track")).toHaveCount(11);
  await expect(p).toHaveURL(/timeline\?ep=/);
  const source = p.url();
  await p.getByText("匯出此次病程摘要").click();
  await p.getByText("返回病程詳情").click();
  await expect(p).toHaveURL(source);
  await p.getByText("匯出此次病程摘要").click();
  await expect(p).toHaveURL(/vet-visit\?ep=/);
  await p.reload();
  await p.getByLabel("摘要語言").selectOption("both");
  await p.getByLabel("就醫原因").fill("Original / 原文");
  await p.getByText("產生摘要草稿").click();
  await expect(p.locator("article").getByText("Original / 原文")).toHaveCount(
    1,
  );
  const pair = p.locator("article .record").first();
  await expect(pair.locator("p[lang=en]")).toBeVisible();
  expect(await pair.evaluate((e) => getComputedStyle(e).display)).toBe(
    p.viewportSize()!.width < 701 ? "block" : "grid",
  );
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1);
  await p.locator(".back").last().click();
  await expect(p).toHaveURL(source);
  await expect(p.locator(".track")).toHaveCount(11);
});
test("local quick note requires review and preserves the source", async ({
  page: p,
}) => {
  await start(p);
  await p.locator("nav .new").click();
  const note = p.getByLabel("一句話記錄", { exact: true });
  await note.fill("沒有嘔吐");
  await expect(p.getByText("套用並核對")).toHaveCount(0);
  await note.fill("早餐後嘔吐兩次");
  await expect(p.getByText("建議分類 · 嘔吐")).toBeVisible();
  await p.getByText("套用並核對").click();
  await expect(p.getByLabel("補充觀察")).toHaveValue("早餐後嘔吐兩次");
  await expect(p.locator("form select").first()).toHaveValue("symptom");
  await expect(p.locator("form input[type=number]").first()).toHaveValue("2");
  expect(p.url()).not.toContain("%E5");
  await save(p);
  await p.reload();
  await expect(
    p.locator(".row").filter({ hasText: "早餐後嘔吐兩次" }),
  ).toHaveCount(1);
});

test("count conflict blocks saving until the caregiver corrects the ordered bilingual card", async ({
  page: p,
}) => {
  await start(p);
  await p.locator("nav .new").click();
  await p
    .getByLabel("一句話記錄", { exact: true })
    .fill("吐了四次，前兩次是未消化食物，後一次是液體");
  await p.getByText("套用並核對").click();
  const card = p.getByTestId("handoff");
  await expect(card).toContainText("Check counts");
  await expect(
    p.getByRole("button", { name: "儲存", exact: true }),
  ).toBeDisabled();
  await card.locator("..").locator("input[type=number]").last().fill("2");
  await expect(card).toContainText("2 × 未消化食物 / Undigested food");
  await expect(card).toContainText("2 × 液體 / Liquid");
  await expect(card).toContainText("Not recorded");
  const submit = p.getByRole("button", { name: "儲存", exact: true });
  await submit.click();
  const review = p.getByTestId("note-review");
  await expect(review.locator(".primary")).toBeDisabled();
  await p.keyboard.press("Escape");
  await expect(review).toHaveCount(0);
  await submit.click();
  await review
    .locator("textarea")
    .fill("吐了四次，前兩次是未消化食物，後兩次是液體");
  await review.locator(".primary").click();
  await expect(p.locator("h1")).toHaveText("健康時間軸");
  await p.reload();
  await expect(
    p.locator(".row").filter({ hasText: "前兩次是未消化食物" }),
  ).toHaveCount(1);
});
test("demo sends only fixed IDs and falls back on quota exhaustion", async ({
  page: p,
}) => {
  await start(p);
  const urls: string[] = [];
  await p.route("**/api/demo**", async (route) => {
    const req = route.request();
    urls.push(req.url());
    expect(req.postData()).toBeNull();
    await route.fulfill(
      urls.length === 1
        ? { json: { model: "gemini-3.1-flash-lite", intent: "vomit" } }
        : { status: 503, json: {} },
    );
  });
  await p.locator("nav .new").click();
  await p.getByText("試用 Gemini 內建範例").click();
  await p.getByText("用 Gemini 分析範例").click();
  await expect(p.getByText("gemini-3.1-flash-lite")).toBeVisible();
  await p.getByLabel("一句話記錄", { exact: true }).fill("私人筆記");
  await expect(p.getByText("gemini-3.1-flash-lite")).toHaveCount(0);
  await p.getByLabel("一句話記錄", { exact: true }).clear();
  await p.getByText("用 Gemini 分析範例").click();
  await expect(p.getByText(/Gemini 暫時無法使用/)).toBeVisible();
  expect(urls).toEqual(
    Array(2).fill("http://127.0.0.1:4173/api/demo?sample=0"),
  );
});
test("private note uses real MiniLM and survives offline reload without cloud", async ({
  page: p,
  context,
}) => {
  test.setTimeout(150000);
  const outbound: string[] = [];
  p.on("request", (r) => {
    if (r.url().includes("/api/") || r.url().startsWith("https:"))
      outbound.push(r.url());
  });
  await p.goto("/");
  await p.getByText("建立貓咪檔案").click();
  await p.getByLabel("名字").fill("Nova");
  await p.getByText("儲存", { exact: true }).click();
  await p.locator("nav .new").click();
  await expect(p.getByText("試用 Gemini 內建範例")).toHaveCount(0);
  await p.getByText(/下載到此裝置/).click();
  await expect(p.getByText("已啟用，可離線使用")).toBeVisible({
    timeout: 90000,
  });
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await p.reload();
  await expect(p.getByText("已啟用，可離線使用")).toBeVisible({
    timeout: 30000,
  });
  await p
    .getByLabel("一句話記錄", { exact: true })
    .fill("牠把剛吃下去的食物全吐回來了");
  await expect(p.getByText("MiniLM", { exact: true })).toBeVisible({
    timeout: 10000,
  });
  await expect(p.getByText("建議分類 · 嘔吐")).toBeVisible();
  await p
    .getByLabel("一句話記錄", { exact: true })
    .fill("牠一下就把晚餐掃光了");
  await expect(p.getByText("建議分類 · 飲食")).toBeVisible({ timeout: 10000 });
  await expect(p.getByText("MiniLM", { exact: true })).toBeVisible();
  await p.getByLabel("一句話記錄", { exact: true }).fill("今天沒有嘔吐");
  await expect(p.getByText("套用並核對")).toHaveCount(0);
  await p.getByText("移除本機模型").click();
  await expect(p.getByText(/下載到此裝置/)).toBeVisible();
  expect(outbound).toEqual([]);
});

test("vomiting photo and paused video stay local, with owner confirmation", async ({
  page: p,
}) => {
  await start(p);
  await p.goto("/records/new?cat=symptom");
  test.setTimeout(120000);
  await expect(p.getByText(/有任一警訊/)).toBeVisible();
  const calls: string[] = [];
  p.on("request", (r) => {
    if (r.url().includes("/api/") || r.url().startsWith("https:"))
      calls.push(r.url());
  });
  const png = await p.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 180;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#f7eed0";
    ctx.fillRect(0, 0, 180, 180);
    ctx.fillStyle = "#ba2525";
    ctx.fillRect(0, 0, 60, 60);
    return canvas.toDataURL().split(",")[1]!;
  });
  await file(p).setInputFiles({
    name: "synthetic.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await p
    .locator(".file img")
    .evaluate((img: HTMLImageElement) => img.decode());
  await expect(
    p.locator(".ai-observation .color-note, .ai-observation .urgent"),
  ).toBeVisible({ timeout: 60000 });
  await expect(p.locator(".prediction")).toBeVisible({ timeout: 60000 });
  await p.getByText("查看嘔吐物外觀").click();
  await p.getByRole("button", { name: "區域 1", exact: true }).click();
  await expect(p.getByText(/局部偏紅/)).toBeVisible();
  await expect(p.locator(".ai-observation")).toContainText("選取區域 1");
  await expect(p.locator(".prediction")).toBeVisible({ timeout: 30000 });
  const appearance = p.locator('input[list="looks"]');
  await expect(appearance).toHaveValue("");
  await appearance.fill("原始觀察");
  await p.getByText(/還看得出飼料/).click();
  await p.getByText("我看到食物顆粒，加入外觀").click();
  await expect(appearance).toHaveValue("原始觀察 · 可見食物顆粒");
  await file(p).setInputFiles("public/demo/clip.mp4");
  const clip = p.locator(".file video");
  await clip.evaluate(async (v: HTMLVideoElement) => {
    v.muted = true;
    await v.play();
    v.pause();
  });
  await p.getByText("暫停並查看這一格").click();
  await expect(p.locator(".inspection:visible")).toHaveCount(2);
  await expect(p.locator(".prediction")).toHaveCount(2, { timeout: 30000 });
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await save(p);
  await p.locator(".row").first().click();
  await expect(appearance).toHaveValue("原始觀察 · 可見食物顆粒");
  expect(calls).toEqual([]);
});
test("automatic CLIP inference for synthetic food and red samples offline", async ({
  page: p,
  context,
}) => {
  test.setTimeout(120000);
  await start(p);
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await p.goto("/records/new?cat=symptom");
  async function attach(mode: number) {
    const png = await p.evaluate((mode) => {
      let seed = 45;
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const pellets = Array.from({ length: 70 }, () => {
        const angle = random() * 6.28,
          r = Math.sqrt(random()) * 78;
        return [
          110 + Math.cos(angle) * r,
          110 + Math.sin(angle) * r * 0.76,
          6 + random() * 7,
        ] as const;
      });
      const data = new Uint8ClampedArray(224 * 224 * 4);
      for (let y = 0; y < 224; y++)
        for (let x = 0; x < 224; x++) {
          let rgb = [232, 228, 220];
          for (const [cx, cy, size] of pellets) {
            const u = (x - cx) / size,
              v = (y - cy) / size;
            const radius = Math.hypot(u, v * 1.3);
            if (radius > 1.15) continue;
            const k =
              1 - 0.15 * (u + v) - 0.27 * radius + 0.36 * (random() - 0.5);
            const base =
              mode === 0
                ? [159, 90, 40]
                : mode === 1
                  ? [170, 125, 79]
                  : [134, 29, 22];
            rgb = radius > 1 ? [83, 46, 29] : base.map((c) => c * k);
          }
          data.set([...rgb, 255], (y * 224 + x) * 4);
        }

      const c = document.createElement("canvas");
      c.width = c.height = 224;
      c.getContext("2d")!.putImageData(new ImageData(data, 224, 224), 0, 0);
      return c.toDataURL().split(",")[1]!;
    }, mode);
    await file(p).setInputFiles({
      name: "sample-" + mode + ".png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
  }
  await attach(0);
  await expect(p.locator(".prediction")).toContainText("食物塊", {
    timeout: 60000,
  });
  await expect(p.locator(".color-note")).toContainText("背景或食物");
  await expect(p.locator(".ai-observation .urgent")).toHaveCount(0);
  const appearance = p.locator('input[list="looks"]');
  await expect(appearance).toHaveValue("");
  await p.getByText("將未確認的 AI 描述加入外觀").click();
  await expect(appearance).toHaveValue(/AI 外觀推測（未確認）/);
  await p.getByText("查看嘔吐物外觀").click();
  await p.getByText(/還看得出飼料/).click();
  await expect(p.getByText("我看到食物顆粒，加入外觀")).toHaveCount(0);
  await expect(p.getByText("外觀欄位已記錄，儲存前請核對。")).toBeVisible();
  await save(p);
  await context.setOffline(true);
  await p.goto("/records/new?cat=symptom");
  await attach(2);
  await expect(p.locator(".prediction")).toContainText("血色", {
    timeout: 30000,
  });
  await expect(p.locator(".urgent")).toContainText("急診");
  await expect(appearance).toHaveValue("");
});

test("automatic episode, review, separate, resume and save corrections", async ({
  page: p,
}) => {
  await start(p);
  await p.goto("/records/new?cat=symptom");
  await p.getByLabel("外觀").fill("Episode fixture");
  await save(p);
  await p.goto("/medical/new");
  await p.getByLabel("醫療院所").fill("Episode clinic");
  await p.getByLabel("就醫原因").fill("餐後嘔吐");
  await save(p);
  await p.getByText(/查看自動整理的健康事件/).click();
  const open = () => p.locator('a[href*="ep=auto-"]').first().click();
  await open();
  await expect(p.locator(".track")).toHaveCount(2);
  await p.getByText("匯出此次病程摘要").click();
  await p.getByText("產生摘要草稿").click();
  await expect(p.locator("article")).toContainText("關聯待核對");
  await p.goto("/timeline");
  await open();
  p.once("dialog", (d) => d.accept());
  await p.getByText("拆開此組").click();
  await expect(p).toHaveURL(/\/timeline$/);
  await p.reload();
  await p.getByText(/恢復所有已拆開/).click();
  await open();
  await p.getByRole("button", { name: "編輯", exact: true }).click();
  await p.getByLabel("標題").fill("Corrected group");
  await p.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(p).toHaveURL(/ep=[0-9a-f]{8}-/);
  await p.reload();
  await expect(p.getByText(/Corrected group/)).toBeVisible();
  await expect(p.locator(".track")).toHaveCount(2);
});
