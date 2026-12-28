import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
const browser = await chromium.launch();
try {
  const mark = readFileSync("brand/omo-emblem.png").toString("base64");
  const page = await browser.newPage();
  for (const variant of [32, 180, 192, 512, "mask"]) {
    const size = variant === "mask" ? 512 : variant;
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      "<style>body{margin:0;display:grid;place-items:center;height:100vh;background:" +
        (variant === "mask" || variant === 180 ? "#f8f7f2" : "transparent") +
        "}img{width:" +
        (variant === "mask" ? "80%" : "100%") +
        ";height:auto}</style><img src='data:image/png;base64," +
        mark +
        "'>",
    );
    await page.locator("img").evaluate((img) => img.decode());
    await page.screenshot({
      path: "public/icons/" + variant + ".png",
      omitBackground: true,
    });
  }
  const embedded = readFileSync("public/icons/512.png").toString("base64");
  writeFileSync(
    "public/icons/mark.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><image width="512" height="512" href="data:image/png;base64,${embedded}"/></svg>\n`,
  );
} finally {
  await browser.close();
}
