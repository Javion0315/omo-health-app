import http from "node:http";
import fs from "node:fs";
import { resolve, relative, isAbsolute, extname } from "node:path";
const hosted = process.argv.includes("--cloud");
const root = resolve(hosted ? ".local-model/cloud/public" : ".output/public");
if (hosted && !fs.existsSync(resolve(root, "index.html")))
  throw Error("Run pnpm build:cloud first");
const portal = process.argv.includes("--members")
  ? (await import("./infrastructure/members.mjs")).members(
      resolve(".omo-private"),
      "http://127.0.0.1:4180",
    )
  : null;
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
    if (hosted) {
      if (
        !["localhost:3000", "127.0.0.1:3000"].includes(req.headers.host) ||
        (req.url.startsWith("/api/") && req.url !== "/api/translate")
      )
        return res.writeHead(403).end();
    }
    if (portal) {
      if (req.headers.host !== "127.0.0.1:4180")
        return res.writeHead(403).end();
      if (req.url === "/member") return portal(req, res);
      const url = req.url.split("?")[0];
      if (
        (!/^\/(?:(?:records|medical)(?:\/(?:new|[a-f0-9-]{36}))?|timeline|settings|vet-visit)?\/?$/.test(
          url,
        ) &&
          !/^\/(?:_nuxt|icons|semantic)\/[\w.-]+(?:\/[\w.-]+)*$/.test(url) &&
          url !== "/omo.webp") ||
        url.split("/").includes("..")
      )
        return res.writeHead(404).end();
    }
    if (req.url.split("?")[0] === "/api/translate") {
      if (
        !["127.0.0.1", "localhost"].includes(req.headers.host?.split(":")[0]) ||
        req.headers["transfer-encoding"] ||
        Number(req.headers["content-length"] || 0) > 4096
      ) {
        return res.writeHead(400, { "Cache-Control": "no-store" }).end();
      }
      try {
        const { default: api } = await import("./api/translate.ts");
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const response = await api.fetch(
          new Request("http://" + req.headers.host + req.url, {
            method: req.method,
            headers: req.headers,
            body: req.method === "POST" ? Buffer.concat(chunks) : undefined,
          }),
        );
        return res
          .writeHead(response.status, Object.fromEntries(response.headers))
          .end(await response.text());
      } catch {
        return res.writeHead(503, { "Cache-Control": "no-store" }).end();
      }
    }
    if (req.url.split("?")[0] === "/api/organize") {
      res.writeHead(410, { "Cache-Control": "private, no-store" }).end();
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
    if (portal) {
      headers["Permissions-Policy"] =
        "microphone=(self), geolocation=(), camera=()";
      headers["Cache-Control"] = "no-store";
      headers["X-Frame-Options"] = "DENY";
    }
    if (hosted) {
      headers["Permissions-Policy"] =
        "microphone=(self), geolocation=(), camera=(self)";
      headers["X-Frame-Options"] = "DENY";
    }
    res.writeHead(200, {
      ...headers,
      "Content-Type": types[extname(path)] || "application/octet-stream",
    });
    if (req.method === "HEAD") res.end();
    else fs.createReadStream(path).pipe(res);
  })
  .listen(hosted ? 3000 : portal ? 4180 : 4173, "127.0.0.1");
