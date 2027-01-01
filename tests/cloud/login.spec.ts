import { expect, test } from "@playwright/test";

test("visitor can sign in even when the showcase is unavailable", async ({
  page,
  baseURL,
  isMobile,
}) => {
  const external: string[] = [];
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) return route.continue();
    external.push(url.pathname);
    return route.fulfill({
      status: 503,
      headers: { "access-control-allow-origin": "*" },
      json: { message: "Unavailable" },
    });
  });
  if (isMobile) await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  const login = page.getByRole("button", { name: "會員登入" });
  await expect(login).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".alert")).toBeVisible({ timeout: 30000 });
  const requestsBeforeLogin = external.length;
  await login.click();
  await expect(page.locator("#member-password")).toBeVisible();
  expect(external).toHaveLength(requestsBeforeLogin);
  await expect(page.locator("[autocomplete=username]")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "登入", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("link", { name: "開啟舊版本機日誌" }).click();
  await expect(page.getByText("舊版本機日誌", { exact: true })).toBeVisible();
  await expect(page.getByText("建立貓咪檔案")).toBeVisible();
  await login.click();
  await expect(page.locator("#member-password")).toBeVisible();
  await page.goto("/?login=1&lang=en");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.goto("/?demo=1&preview=1");
  await expect(page.getByRole("button", { name: "關閉預覽" })).toBeVisible();
  await expect(login).toHaveCount(0);
  expect([...new Set(external)]).toEqual(["/rest/v1/omo_display"]);
});

test("the public home offers sign-in and keeps the device journal separate", async ({
  page,
  baseURL,
}) => {
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) return route.continue();
    if (url.pathname !== "/rest/v1/omo_display") return route.abort();
    return route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: [],
    });
  });
  await page.goto("/settings?local=1");
  await page.getByText("建立貓咪檔案").click();
  await page.getByLabel("名字").fill("DeviceFixture");
  await page.getByRole("button", { name: "儲存", exact: true }).click();
  await expect(page.locator(".hero")).toBeVisible();
  await page.goto("/");
  await expect(page.getByText("目前沒有公開紀錄可供體驗。")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("DeviceFixture");
  const login = page.getByRole("button", { name: "會員登入" });
  await expect(login).toBeInViewport({ ratio: 1 });
  await login.click();
  await expect(page.locator("#member-password")).toBeVisible();
  await page.getByRole("link", { name: "開啟舊版本機日誌" }).click();
  await expect(page.locator("body")).toContainText("DeviceFixture");
});

test("slow showcase retains a sign-in action and reads the public head once", async ({
  page,
  baseURL,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  let reads = 0;
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL) return route.continue();
    if (url.pathname !== "/rest/v1/omo_display") return route.abort();
    reads++;
    await gate;
    return route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: [{ rev: crypto.randomUUID(), parts: [] }],
    });
  });
  await page.goto("/");
  try {
    await expect(
      page.locator(".omo-start").getByRole("button", { name: "會員登入" }),
    ).toBeInViewport();
    await expect(page.locator(".trial-bar")).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.getByText("目前沒有公開紀錄可供體驗。")).toBeVisible();
  await expect(page.locator(".omo-start")).toHaveCount(0);
  expect(reads).toBe(1);
});
