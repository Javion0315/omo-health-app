import { afterEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { injectCsp, verifyOutput } from "../../headers.mjs";

const temporary: string[] = [];
function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "omo-csp-test-"));
  temporary.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of temporary.splice(0))
    rmSync(dir, { recursive: true, force: true });
});
const html =
  '<html><head><script>window.demo = "synthetic";</script></head><body>Demo</body></html>';

it("deploys the member build on Vercel so guests can sign in", () => {
  const config = JSON.parse(readFileSync("vercel.json", "utf8"));
  expect(config.buildCommand.split(" ").at(-1)).toBe("build:cloud");
  expect(config.outputDirectory).toBe(".output/public");
});

describe("static CSP build", () => {
  it("hashes exact inline bytes and preserves security directives", () => {
    const result = injectCsp(html);
    const hash = createHash("sha256")
      .update('window.demo = "synthetic";')
      .digest("base64");
    expect(result).toContain("'sha256-" + hash + "'");
    for (const directive of [
      "default-src 'self'",
      "script-src 'self'",
      "img-src 'self' blob: data:",
      "media-src 'self' blob:",
      "worker-src 'self'",
      "object-src 'none'",
    ])
      expect(result).toContain(directive);
    expect(result).not.toContain("unsafe-eval");
    expect(result).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(injectCsp(result)).toBe(result);
    expect(() => injectCsp("<body>incomplete</body>")).toThrow(/head/);
  });

  it("requires index, accepts absent optional fallbacks, and rejects stale CSP", () => {
    const dir = fixture();
    expect(() => verifyOutput(dir)).toThrow(/Required index.html is missing/);
    writeFileSync(join(dir, "index.html"), injectCsp(html));
    expect(verifyOutput(dir)).toEqual(["index.html"]);
    writeFileSync(join(dir, "404.html"), html);
    expect(() => verifyOutput(dir)).toThrow(/Missing or stale/);
    writeFileSync(
      join(dir, "404.html"),
      injectCsp(html).replace('"synthetic"', '"changed"'),
    );
    expect(() => verifyOutput(dir)).toThrow(/Missing or stale/);
  });

  it("CLI resolves its own root from a different cwd and never rewrites HTML", () => {
    const dir = fixture();
    const root = join(dir, "project with spaces");
    const output = join(root, ".output/public");
    mkdirSync(output, { recursive: true });
    const script = join(root, "headers.mjs");
    copyFileSync(new URL("../../headers.mjs", import.meta.url), script);
    expect(() =>
      execFileSync(process.execPath, [script], { cwd: dir, stdio: "pipe" }),
    ).toThrow();
    const contents = injectCsp(html);
    writeFileSync(join(output, "index.html"), contents);
    expect(
      execFileSync(process.execPath, [script], { cwd: dir, encoding: "utf8" }),
    ).toContain("Verified index.html");
    expect(readFileSync(join(output, "index.html"), "utf8")).toBe(contents);
  });
});
