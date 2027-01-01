import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";

test("encrypted local saves continue while attachment uploads are stalled", async ({
  page,
  baseURL,
  browser,
}) => {
  test.setTimeout(150000);
  let holdReads: Promise<void> | undefined;
  let reads = 0;
  const user = {
    id: crypto.randomUUID(),
    email: "test@example.com",
    app_metadata: {},
    user_metadata: {},
  };
  let vault: { rev: string; parts: string[]; objects: string[] } | undefined;
  const objects = new Map<string, Buffer>();
  const confirmed: string[] = [];
  let interruptAt = 0,
    interruptions = 0;
  let paused = false,
    blocked = false;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  async function login(p: Page, code = "") {
    await p.route("**/*", async (route) => {
      const r = route.request(),
        url = new URL(r.url()),
        path = url.pathname;
      if (url.origin === baseURL) return route.continue();
      const headers = {
        "Access-Control-Allow-Origin": baseURL!,
        "Access-Control-Allow-Headers": "*",
        "Access-Control-Allow-Methods": "*",
      };
      const json = (data: unknown, status = 200) =>
        route.fulfill({ headers, json: data, status });
      if (r.method() === "OPTIONS") return json({});
      if (path.endsWith("/token"))
        return json({
          access_token: "synthetic.jwt.token",
          refresh_token: "refresh",
          expires_in: 3600,
          token_type: "bearer",
          user,
        });
      if (path.endsWith("/user")) return json(user);
      if (path.endsWith("/omo_admins") || path.endsWith("/omo_display"))
        return json([]);
      if (path.endsWith("/omo_vaults")) return json(vault ? [vault] : []);
      if (path.endsWith("/omo_commit")) {
        const data = r.postDataJSON();
        if (data.expected !== (vault?.rev ?? null))
          return json({ message: "stale" }, 409);
        vault = {
          rev: data.next_rev,
          parts: data.manifest,
          objects: data.blobs,
        };
        return json(null);
      }
      if (path.startsWith("/storage/v1/object/")) {
        const key = path.split("/").slice(-2).join("/");
        if (r.method() === "DELETE") return json([]);
        if (r.method() === "POST") {
          if (paused) {
            blocked = true;
            await gate;
          }
          const body = r.postDataBuffer()!;
          expect(body.includes("blood.pdf")).toBe(false);
          if (body.length === 4000028) {
            if (confirmed.length === interruptAt && interruptAt > 0) {
              interruptions++;
              return json({ message: "interrupted" }, 400);
            }
            confirmed.push(key);
          }
          objects.set(key, body);
          return json({ Key: key });
        }
        if (p.context() === page.context()) {
          reads++;
          await holdReads;
        }
        return route.fulfill({
          headers,
          body: objects.get(key),
          contentType: "application/octet-stream",
        });
      }
      return route.abort();
    });
    await p.goto("/?login=1");
    await p.locator("[autocomplete=username]").fill(user.email);
    await p
      .locator("[autocomplete=current-password]")
      .fill("synthetic-password");
    await p.getByRole("button", { name: "登入", exact: true }).click();
    if (!code) {
      code = await p.locator(".keybox code").innerText();
      await p.getByLabel("已另存解鎖碼").check();
    }
    await p.locator(".keybox input[type=password]").fill(code);
    await p.locator(".keybox button").click();
    return code;
  }
  const code = await login(page);
  await page.getByText("建立貓咪檔案").click();
  await page.getByLabel("名字").fill("Nova");
  await page.getByLabel("品種").fill("Sample breed");
  await page.getByLabel("出生日期").fill("2021-04-03");
  await page.getByRole("button", { name: "儲存", exact: true }).click();
  const synced = page.getByText("已同步", { exact: true });
  await page.locator(".hero").waitFor();
  await expect(synced).toBeVisible();
  paused = true;
  const h = page.locator(".home-composer"),
    note = h.locator("#home-note");
  try {
    await note.fill("2025/6/3 第三劑四合一 體溫 38.6 松林動物醫院");
    await h
      .locator("input[multiple]")
      .setInputFiles([
        "public/demo/photo.jpg",
        "public/demo/clip.mp4",
        "public/demo/blood.pdf",
      ]);
    await expect(h.locator(".file")).toHaveCount(3);
    await h.locator("button.save").click();
    await expect(note).toHaveValue("");
    await expect.poll(() => blocked).toBe(true);
    for (const day of [4, 5]) {
      await note.fill("2025/6/" + day + " 第三劑四合一 體溫 38.6 青山動物醫院");
      await h.locator("button.save").click();
      await expect(note).toHaveValue("");
    }
    await expect(page.getByText(/背景同步中/)).toBeVisible();
  } finally {
    paused = false;
    release();
  }
  await expect(synced).toBeVisible({ timeout: 12000 });
  // An offline edit must survive losing the entire in-memory session.
  await page.context().setOffline(true);
  await note.fill("2025/6/6 第三劑四合一 體溫 38.6 青山動物醫院");
  await h.locator("button.save").click();
  await expect(note).toHaveValue("");
  await expect(page.getByText(/已在裝置加密，等待同步/)).toBeVisible();
  const restored = await page.context().newPage();
  await page.close();
  await restored.context().setOffline(false);
  await login(restored, code);
  await expect(restored.getByText("已同步", { exact: true })).toBeVisible({
    timeout: 12000,
  });
  // A valid MP4 with a large free atom and distinct chunk contents.
  const padding = Buffer.alloc(12000000);
  padding.writeUInt32BE(padding.length);
  padding.write("free", 4);
  for (let i = 8; i < padding.length; i += 100000) padding.writeUInt32BE(i, i);
  const video = Buffer.concat([readFileSync("public/demo/clip.mp4"), padding]);
  const form = restored.locator(".home-composer");
  await form.locator("#home-note").fill("2025/6/7 第三劑四合一 白樺動物醫院");
  await form
    .locator("input[multiple]")
    .setInputFiles({ name: "large.mp4", mimeType: "video/mp4", buffer: video });
  await form.locator(".file").waitFor();
  interruptAt = 1;
  await form.locator("button.save").click();
  const failed = restored.getByText(/同步失敗，請重試/);
  await expect(failed).toBeVisible({ timeout: 15000 });
  expect(confirmed).toHaveLength(1);
  interruptAt = 2;
  await restored.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect
    .poll(() => interruptions, { timeout: 8000 })
    .toBeGreaterThanOrEqual(2);
  await expect(failed).toBeVisible();
  expect(confirmed).toHaveLength(2);
  const reopened = await restored.context().newPage();
  await restored.close();
  interruptAt = 0;
  await login(reopened, code);
  await expect(reopened.getByText("已同步", { exact: true })).toBeVisible({
    timeout: 20000,
  });
  expect(confirmed).toHaveLength(4);
  for (const part of confirmed) expect(vault?.objects).toContain(part);
  const other = await browser.newPage({
    baseURL,
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
  });
  try {
    await login(other, code);
    await other.getByText("備份與匯入", { exact: true }).click();
    const downloaded = other.waitForEvent("download");
    await other.getByText(/完整備份（JSON/).click();
    const backup = JSON.parse(
      readFileSync(await (await downloaded).path(), "utf8"),
    );
    const file = backup.files.find(
      (entry: { filename: string }) => entry.filename === "large.mp4",
    );
    expect(Buffer.from(file.blob, "base64").equals(video)).toBe(true);
    await other.locator("nav .medical").click();
    await expect(
      other.locator(".row").filter({ hasText: "青山動物醫院" }),
    ).toHaveCount(3);
    await other
      .locator(".row")
      .filter({ hasText: "松林動物醫院" })
      .first()
      .locator("a")
      .click();
    await expect(other.locator(".file")).toHaveCount(3);

    // A warm sign-in reads no storage objects when the revision is unchanged.
    await reopened.close();
    const warm = await page.context().newPage();
    reads = 0;
    await login(warm, code);
    await expect(warm.locator(".hero")).toContainText("Nova");
    await expect(warm.getByText("已同步", { exact: true })).toBeVisible();
    expect(reads).toBe(0);
    await warm.close();

    await other.goto("/?login=1");
    await other.locator(".keybox input[type=password]").fill(code);
    await other.locator(".keybox button").click();
    const writer = other.locator(".home-composer");
    for (const [index, weight] of ["4.21", "4.22", "4.23"].entries()) {
      await writer
        .locator("#home-note")
        .fill("2025/07/" + (10 + index) + " 體重 " + weight + " kg");
      await writer.getByRole("spinbutton", { name: "體重" }).fill(weight);
      await writer.getByRole("combobox", { name: "單位" }).selectOption("kg");
      await writer.locator("button.save").click({ timeout: 5000 });
      await expect(writer.locator("#home-note")).toHaveValue("");
      await expect(other.getByText("已同步", { exact: true })).toBeVisible({
        timeout: 15000,
      });
      const reader = await page.context().newPage();
      let resume!: () => void;
      holdReads = new Promise<void>((resolve) => {
        resume = resolve;
      });
      reads = 0;
      const draft = reader.locator("#home-note");
      try {
        await login(reader, code);
        await expect.poll(() => reads).toBeGreaterThan(0);
        await expect(reader.locator(".hero")).toContainText("Nova");
        await expect(reader.locator(".hero")).not.toContainText(weight + " kg");
        await expect(reader.getByText(/先顯示本機紀錄/)).toBeVisible();
        if (index > 0) await draft.fill("體重 4.77 kg");
        if (index === 2) {
          const form = reader.locator(".home-composer");
          await form.locator("button.save").click({ timeout: 5000 });
          await expect(draft).toHaveValue("");
        }
      } finally {
        holdReads = undefined;
        resume();
      }
      if (index === 0) {
        await expect(reader.locator(".hero")).toContainText(weight + " kg", {
          timeout: 15000,
        });
        await expect(reader.getByText("已同步", { exact: true })).toBeVisible();
      } else if (index === 1) {
        await expect(reader.getByText(/雲端有新版/)).toBeVisible({
          timeout: 15000,
        });
        await expect(draft).toHaveValue("體重 4.77 kg");
      } else {
        await expect(reader.getByText(/裝置與雲端都有更新/)).toBeVisible({
          timeout: 15000,
        });
        await expect(reader.locator(".hero")).toContainText("4.77 kg");
      }
      await reader.close();
    }
  } finally {
    await other.close();
  }
});
