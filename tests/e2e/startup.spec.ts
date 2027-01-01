import { test, expect } from "@playwright/test";
test("first paint covers the viewport before scripts run and releases after initialization", async ({
  page,
  isMobile,
}) => {
  let resume!: () => void;
  const gate = new Promise<void>((r) => {
    resume = r;
  });
  const workers: string[] = [];
  await page.emulateMedia({
    reducedMotion: isMobile ? "reduce" : "no-preference",
  });
  await page.route("**/_nuxt/*.js", async (route) => {
    if (route.request().url().includes(".worker"))
      workers.push(route.request().url());
    await gate;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  const screen = page.locator(".omo-start");
  try {
    await expect(screen).toBeVisible();
    const viewport = page.viewportSize()!;
    const bounds = await screen.boundingBox();
    expect(bounds?.width).toBeGreaterThanOrEqual(viewport.width - 1);
    expect(bounds?.height).toBeGreaterThanOrEqual(viewport.height - 1);
    await expect(screen.locator("i").first()).toHaveCSS(
      "animation-name",
      isMobile ? "none" : "omo-step",
    );
  } finally {
    resume();
  }
  await expect(page.getByText("體驗展示模式")).toBeVisible();
  await expect(screen).toHaveCount(0);
  expect(workers).toEqual([]);
});
