import fs from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";

if (fs.existsSync(".env.cloud.local")) process.loadEnvFile(".env.cloud.local");
const url = process.env.OMO_SUPABASE_URL?.replace(/\/$/, "");
const key = process.env.OMO_SUPABASE_PUBLISHABLE_KEY;
if (
  (url || key) &&
  (!url ||
    !key ||
    !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url) ||
    !/^sb_publishable_[\w-]{15,}$/.test(key))
)
  throw Error(
    "Set a valid OMO_SUPABASE_URL and public sb_publishable_ key together",
  );
export const cloudConfig = url && key ? { url, key } : null;
const scriptPath = fileURLToPath(import.meta.url);
export const projectRoot = dirname(scriptPath);
export const publicDir = resolve(projectRoot, ".output/public");
const cspMeta =
  /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/g;

/** @param {string} html */
export function contentSecurityPolicy(html) {
  const hashes = [
    ...new Set(
      [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
        .filter((match) => match[1])
        .map(
          (match) =>
            "'sha256-" +
            createHash("sha256").update(match[1]).digest("base64") +
            "'",
        ),
    ),
  ];
  return (
    "default-src 'self'; script-src 'self' " +
    hashes.join(" ") +
    "; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'self'" +
    (cloudConfig ? " " + cloudConfig.url : "") +
    "; worker-src 'self'"
  );
}

/** Inject before Nitro writes HTML and Workbox computes revisions. @param {string} html */
export function injectCsp(html) {
  if (!/<head\b[^>]*>/i.test(html))
    throw new Error("[CSP] Generated HTML has no head element.");
  const clean = html.replace(cspMeta, "");
  return clean.replace(
    /<head\b[^>]*>/i,
    (head) =>
      head +
      '<meta http-equiv="Content-Security-Policy" content="' +
      contentSecurityPolicy(clean) +
      '">',
  );
}

/** Validate only: never rewrite HTML after Workbox generation. @param {string} [directory] */
export function verifyOutput(directory = publicDir) {
  const index = join(directory, "index.html");
  if (!fs.statSync(index, { throwIfNoEntry: false })?.isFile()) {
    const alternatives = [
      ".vercel/output/static/index.html",
      "dist/index.html",
    ].filter((name) => fs.existsSync(resolve(projectRoot, name)));
    throw new Error(
      "[CSP] Required index.html is missing: " +
        index +
        ". Expected Nitro preset=static and output.publicDir=" +
        publicDir +
        ". cwd=" +
        process.cwd() +
        ". Other generated entries: " +
        (alternatives.join(", ") || "none") +
        ". Run nuxt generate successfully before validation; check preset/output overrides.",
    );
  }
  const checked = [];
  for (const name of ["index.html", "200.html", "404.html"]) {
    const path = join(directory, name);
    if (name !== "index.html" && !fs.existsSync(path)) continue;
    const html = fs.readFileSync(path, "utf8");
    const policies = [...html.matchAll(cspMeta)];
    if (
      policies.length !== 1 ||
      policies[0][1] !== contentSecurityPolicy(html)
    ) {
      throw new Error(
        "[CSP] Missing or stale inline-script policy in " +
          path +
          ". Check the prerender:generate hook.",
      );
    }
    checked.push(name);
  }
  return checked;
}

if (process.argv[1] && resolve(process.argv[1]) === scriptPath) {
  console.log(
    "[CSP] Verified " + verifyOutput().join(", ") + " in " + publicDir,
  );
}
