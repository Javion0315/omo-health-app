import { test, expect } from "@playwright/test";

test("deep links and public assets keep their content types", async ({
  request,
}) => {
  for (const route of [
    "/",
    "/200",
    "/404",
    "/records",
    "/records/new",
    "/records/synthetic-id",
    "/medical",
    "/medical/new",
    "/medical/synthetic-id",
    "/timeline",
    "/vet-visit",
    "/settings",
  ]) {
    const response = await request.get(route);
    expect(response.status(), route).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/html");
    expect(await response.text()).toContain(
      'http-equiv="Content-Security-Policy"',
    );
    expect(response.headers()["x-frame-options"]).toBe("DENY");
  }
  const html = await (await request.get("/")).text();
  const bundles = [
    ...html.matchAll(/(?:src|href)="([^" ]+\.(?:js|css))"/g),
  ].map((match) => match[1]);
  expect(bundles.some((path) => path.endsWith(".js"))).toBeTruthy();
  expect(bundles.some((path) => path.endsWith(".css"))).toBeTruthy();
  for (const path of bundles) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()["content-type"]).toContain(
      path.endsWith(".js") ? "javascript" : "text/css",
    );
  }
  for (const [path, type] of [
    ["/manifest.webmanifest", "application/manifest+json"],
    ["/sw.js", "javascript"],
    ["/icons/192.png", "image/png"],
    ["/demo/photo.jpg", "image/jpeg"],
    ["/demo/blood.pdf", "application/pdf"],
    ["/demo/clip.mp4", "video/mp4"],
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()["content-type"]).toContain(type);
  }
  expect((await request.get("/sw.js")).headers()["cache-control"]).toBe(
    "no-cache",
  );
  for (const path of [
    "/_nuxt/missing.js",
    "/icons/missing.png",
    "/demo/missing.pdf",
    "/missing.woff2",
    "/workbox-missing.js",
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
    expect(response.headers()["content-type"]).not.toContain("text/html");
  }
});
