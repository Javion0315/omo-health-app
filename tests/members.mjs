import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { members } from "../infrastructure/members.mjs";
test("Local accounts, isolation and explicit sharing", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "omo-test-"));
  const server = createServer();
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  t.after(() => server.close());
  const origin = "http://127.0.0.1:" + server.address().port;
  server.on("request", members(dir, origin));
  async function call(cookie, action, payload, status = 200, source = origin) {
    const r = await fetch(origin, {
      method: "POST",
      headers: { cookie, origin: source, "content-type": "application/json" },
      body: JSON.stringify({ action, payload }),
    });
    assert.equal(r.status, status, action);
    return {
      cookie: r.headers.get("set-cookie")?.split(";")[0],
      ...(await r.json()),
    };
  }
  const creds = { user: "tester", password: "synthetic-only" };
  const a = (await call("", "register", creds)).cookie;
  await call("", "register", { ...creds, user: "ADMIN" }, 409);
  const b = (
    await call("", "login", {
      user: "admin",
      password: readFileSync(join(dir, "first-login.txt"), "utf8").split(
        "\n",
      )[1],
    })
  ).cookie;
  const grant = await call(a, "vault", { user: creds.user });
  await call(a, "vault", { user: "admin" }, 403);
  await call("", "vault", { user: "admin" }, 403);
  await call(a, "save", { id: null }, 403, "https://invalid.test");
  const share = { digest: "a".repeat(64), previous: "" };
  await call(a, "publish", share, 403);
  await call(b, "publish", { ...share, digest: "bad" }, 400);
  await call(b, "publish", share);
  await call(b, "publish", share, 409);
  const guest = await call("", "view");
  assert.equal(guest.digest, share.digest);
  assert.equal(guest.secret, undefined);
  assert.deepEqual(guest.items, []);
  const password = "new-synthetic-password";
  const change = { user: creds.user, current: creds.password, password };
  await call(a, "password", { ...change, user: "admin" }, 403);
  await call(a, "password", { ...change, current: "incorrect-key" }, 403);
  await call(a, "password", change);
  await call(a, "vault", { user: creds.user }, 403);
  await call("", "login", creds, 401);
  const second = await call("", "login", { user: creds.user, password });
  assert.equal(
    (await call(second.cookie, "vault", { user: creds.user })).secret,
    grant.secret,
  );
  await call(b, "logout");
  assert.equal((await call(b, "view")).user, "");
});
