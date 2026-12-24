import http from "node:http";
import fs from "node:fs";
import { resolve, relative, isAbsolute, extname } from "node:path";
const root = resolve(".output/public");
const config = JSON.parse(
  fs.readFileSync(new URL("./vercel.json", import.meta.url), "utf8"),
);
const types = {
  ".bin": "application/octet-stream",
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
  .createServer(async (req, res) => {
    if (req.url.split("?")[0] === "/api/organize") {
      if (
        req.method !== "POST" ||
        req.headers["transfer-encoding"] ||
        Number(req.headers["content-length"] || 0) > 2048
      ) {
        res.writeHead(400, { "Cache-Control": "no-store" }).end();
        return;
      }
      const { default: api } = await import("./api/organize.ts");
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const reply = await api.fetch(
        new Request("http://localhost" + req.url, {
          method: "POST",
          headers: req.headers,
          body: Buffer.concat(chunks),
        }),
      );
      res
        .writeHead(reply.status, Object.fromEntries(reply.headers))
        .end(await reply.text());
      return;
    }
    if (req.url.split("?")[0] === "/api/demo") {
      const { default: api } = await import("./api/demo.ts");
      if (
        req.headers["transfer-encoding"] ||
        Number(req.headers["content-length"] || 0) !== 0
      ) {
        res.writeHead(400, { "Cache-Control": "no-store" }).end();
        return;
      }
      const reply = await api.fetch(
        new Request("http://localhost" + req.url, {
          method: req.method,
          headers: req.headers,
        }),
      );
      res
        .writeHead(reply.status, Object.fromEntries(reply.headers))
        .end(await reply.text());
      return;
    }
    let pathname;
    try {
      pathname = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (pathname.includes("\\") || pathname.includes("\0")) {
      res.writeHead(400).end();
      return;
    }
    let path = resolve(root, "." + pathname);
    const rel = relative(root, path);
    if (rel.startsWith("..") || isAbsolute(rel)) {
      res.writeHead(403).end();
      return;
    }
    const headers = Object.fromEntries(
      config.headers
        .filter((rule) => rule.source === "/(.*)" || rule.source === pathname)
        .flatMap((rule) => rule.headers.map(({ key, value }) => [key, value])),
    );
    if (!fs.statSync(path, { throwIfNoEntry: false })?.isFile()) {
      const rewrite = config.rewrites.find(({ source }) => {
        if (!source.endsWith("/:path*")) return pathname === source;
        const base = source.slice(0, -"/:path*".length);
        return pathname === base || pathname.startsWith(base + "/");
      });
      if (pathname === "/" || rewrite)
        path = resolve(root, "." + (rewrite?.destination || "/index.html"));
      else {
        res
          .writeHead(404, { ...headers, "Content-Type": "text/plain" })
          .end("Not found");
        return;
      }
    }
    res.writeHead(200, {
      ...headers,
      "Content-Type": types[extname(path)] || "application/octet-stream",
    });
    if (req.method === "HEAD") res.end();
    else fs.createReadStream(path).pipe(res);
  })
  .listen(4173, "127.0.0.1");
