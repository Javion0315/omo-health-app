import http from "node:http";
import fs from "node:fs";
import { resolve, extname } from "node:path";
const root = resolve(".output/public");
const types = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".pdf": "application/pdf",
  ".mp4": "video/mp4",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};
http
  .createServer((req, res) => {
    let path = resolve(
      root,
      "." + new URL(req.url, "http://localhost").pathname,
    );
    if (
      !path.startsWith(root + "/") ||
      !fs.statSync(path, { throwIfNoEntry: false })?.isFile()
    )
      path = root + "/index.html";
    res.writeHead(200, {
      "Content-Type": types[extname(path)] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    });
    fs.createReadStream(path).pipe(res);
  })
  .listen(4173, "127.0.0.1");
