import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig(base, {
  testDir: "tests/cloud",
  use: { serviceWorkers: "block" },
});
