import { DatabaseSync } from "node:sqlite";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync, writeFileSync, unlinkSync } from "node:fs";
import { memberRecord, credentials } from "../domain/member.ts";
export function members(dir, origin) {
  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(dir + "/local.sqlite");
  db.exec(
    "CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY,salt TEXT,hash BLOB); CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY,owner TEXT REFERENCES users(name),data TEXT,shared INTEGER DEFAULT 0)",
  );
  const query = (s) => db.prepare(s);
  const token = () => randomBytes(32).toString("hex");
  function create(name, password) {
    const salt = token();
    query("INSERT INTO users VALUES (?,?,?)").run(
      name,
      salt,
      scryptSync(password, salt, 64),
    );
  }
  if (!query("SELECT 1 FROM users WHERE name='admin'").get()) {
    const pw = token().slice(0, 28);
    writeFileSync(dir + "/first-login.txt", "admin\n" + pw + "\n", {
      flag: "wx",
      mode: 0o600,
    });
    create("admin", pw);
  }
  db.exec(
    "CREATE TABLE IF NOT EXISTS vaults(name TEXT PRIMARY KEY REFERENCES users(name),secret TEXT NOT NULL);CREATE TABLE IF NOT EXISTS showcase(slot INTEGER PRIMARY KEY,digest TEXT NOT NULL)",
  );
  const sessions = new Map();
  let attempts = [];
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    function fail(status = 400) {
      res.writeHead(status).end("{}");
    }
    try {
      if (
        req.method !== "POST" ||
        req.headers.origin !== origin ||
        req.headers["content-type"] !== "application/json" ||
        !Number(req.headers["content-length"]) ||
        Number(req.headers["content-length"]) > 16000 ||
        req.headers["transfer-encoding"]
      )
        return fail(403);
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const { action, payload } = JSON.parse(Buffer.concat(chunks).toString());
      const sid = req.headers.cookie?.match(
        /(?:^|; *)omo_member=([a-f0-9]{64})(?:;|$)/,
      )?.[1];
      for (const [key, item] of sessions)
        if (item.until <= Date.now()) sessions.delete(key);
      let user = sessions.get(sid)?.name || "";
      const cookie = (key, age) =>
        res.setHeader(
          "Set-Cookie",
          "omo_member=" +
            key +
            "; Path=/member; HttpOnly; SameSite=Strict; Max-Age=" +
            age,
        );
      if (action === "login" || action === "register") {
        const { user: name, password } = credentials.parse(payload);
        attempts = attempts.filter((t) => Date.now() - t < 60000);
        if (attempts.length >= 12) return fail(429);
        attempts.push(Date.now());
        const row = query("SELECT * FROM users WHERE name=?").get(name);
        const hash = scryptSync(password, row?.salt || token(), 64);
        if (action === "register") {
          if (row || query("SELECT count(*) AS n FROM users").get().n >= 100)
            return fail(409);
          create(name, password);
        } else if (!row || !timingSafeEqual(hash, row.hash)) return fail(401);
        sessions.delete(sid);
        user = name;
        const key = token();
        sessions.set(key, { name, until: Date.now() + 1800000 });
        cookie(key, 1800);
      } else if (action === "logout") {
        sessions.delete(sid);
        cookie("", 0);
        user = "";
      } else if (action === "password") {
        if (!user || user !== payload.user) return fail(403);
        attempts = attempts.filter((t) => Date.now() - t < 60000);
        if (attempts.length >= 12) return fail(429);
        attempts.push(Date.now());
        const { password } = credentials.parse({
          user,
          password: payload.password,
        });
        const current = credentials.parse({
          user,
          password: payload.current,
        }).password;
        if (current === password) return fail(400);
        const row = query("SELECT * FROM users WHERE name=?").get(user);
        if (!timingSafeEqual(scryptSync(current, row.salt, 64), row.hash))
          return fail(403);
        const salt = token();
        query("UPDATE users SET hash=?,salt=? WHERE name=?").run(
          scryptSync(password, salt, 64),
          salt,
          user,
        );
        if (user === "admin") {
          try {
            unlinkSync(dir + "/first-login.txt");
          } catch {
            /* already moved or unavailable */
          }
        }
        for (const [key, item] of sessions)
          if (item.name === user) sessions.delete(key);
        user = "";
        cookie("", 0);
      } else if (action === "publish") {
        if (user !== "admin") return fail(403);
        if (
          typeof payload.digest !== "string" ||
          !/^[a-f0-9]{64}$/.test(payload.digest)
        )
          return fail(400);
        const current =
          query("SELECT digest FROM showcase WHERE slot=1").get()?.digest ?? "";
        if (payload.previous !== current) return fail(409);
        query("INSERT OR REPLACE INTO showcase VALUES(1,?)").run(
          payload.digest,
        );
      } else if (action === "vault") {
        if (!user || user !== payload.user) return fail(403);
        query("INSERT OR IGNORE INTO vaults VALUES (?,?)").run(user, token());
        return res.end(
          JSON.stringify({
            secret: query("SELECT secret FROM vaults WHERE name=?").get(user)
              .secret,
          }),
        );
      } else if (action !== "view") return fail(user ? 403 : 401);
      const digest =
        query("SELECT digest FROM showcase WHERE slot=1").get()?.digest ?? "";
      const unpack = (row) => ({
        ...memberRecord.parse(JSON.parse(row.data)),
        id: row.id,
        shared: Boolean(row.shared),
      });
      const rows = "SELECT id,data,shared FROM entries WHERE ";
      const order = " ORDER BY json_extract(data,'$.when') DESC,id DESC";
      res.end(
        JSON.stringify({
          user,
          admin: user === "admin",
          digest,
          items: user
            ? query(rows + "owner=?" + order)
                .all(user)
                .map(unpack)
            : [],
          samples: digest
            ? []
            : query(rows + "owner='admin' AND shared=1" + order)
                .all()
                .map(unpack),
        }),
      );
    } catch {
      return fail();
    }
  };
}
