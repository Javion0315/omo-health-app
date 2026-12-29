import { spawnSync } from "node:child_process";
import fs from "node:fs";
const { url, key } = JSON.parse(
  fs
    .readFileSync(new URL("./supabase/client.json", import.meta.url), "utf8")
    .replace(/^\uFEFF/, ""),
);
if (!process.env.npm_execpath || !url || !key)
  throw Error("Use pnpm build:cloud with a public client configuration");
const result = spawnSync(
  process.execPath,
  [process.env.npm_execpath, "run", "build"],
  {
    env: {
      ...process.env,
      OMO_SUPABASE_URL: url,
      OMO_SUPABASE_PUBLISHABLE_KEY: key,
    },
    stdio: "inherit",
  },
);
if (result.status !== 0) process.exit(result.status ?? 1);
const index = fs.readFileSync(".output/public/index.html", "utf8");
if (!index.includes("connect-src 'self' " + url + ";"))
  throw Error("Unexpected cloud origin");
if (!process.env.VERCEL)
  fs.cpSync(".output/public", ".local-model/cloud/public", { recursive: true });
