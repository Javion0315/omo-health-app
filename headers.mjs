import fs from "node:fs";
import { createHash } from "node:crypto";
for (const name of ["index", "200", "404"]) {
  const path = ".output/public/" + name + ".html";
  const html = fs.readFileSync(path, "utf8");
  const hashes = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
    .filter((m) => m[1])
    .map(
      (m) =>
        "'sha256-" + createHash("sha256").update(m[1]).digest("base64") + "'",
    );
  const policy =
    "default-src 'self'; script-src 'self' " +
    hashes.join(" ") +
    "; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'self'; worker-src 'self'";
  fs.writeFileSync(
    path,
    html.replace(
      "<head>",
      '<head><meta http-equiv="Content-Security-Policy" content="' +
        policy +
        '">',
    ),
  );
}
