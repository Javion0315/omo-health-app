import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const db = new PGlite();
await db.exec(`create role anon;create role authenticated;create schema auth;create schema storage;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text);
alter table storage.objects enable row level security;
grant usage on schema auth,storage to anon,authenticated;
grant select,insert,delete on storage.objects to anon,authenticated;`);
await db.exec(
  readFileSync("supabase/migrations/202612220001_omo.sql", "utf8").replace(
    /^\uFEFF/,
    "",
  ),
);
for (const migration of ["202612260002_owner", "202612260003_rpc"])
  await db.exec(
    readFileSync("supabase/migrations/" + migration + ".sql", "utf8").replace(
      /^\uFEFF/,
      "",
    ),
  );
const a = randomUUID(),
  b = randomUUID(),
  path = a + "/" + randomUUID(),
  pub = a + "/" + randomUUID(),
  rev = randomUUID(),
  v = randomUUID();
await db.exec(
  `insert into omo_internal.owner_invite(address) values('owner@example.test');insert into auth.users(id,email) values ('${a}','owner@example.test'),('${b}','other@example.test')`,
);
assert.equal(
  (await db.query("select * from public.omo_admins")).rows.length,
  0,
);
await db.exec("update auth.users set email_confirmed_at=now()");
assert.deepEqual(
  (await db.query("select user_id from public.omo_admins")).rows,
  [{ user_id: a }],
);
const as = async (u) =>
  db.exec(
    `reset role;set test.uid='${u}';set role ${u ? "authenticated" : "anon"};`,
  );
const n = async (table) =>
  (await db.query("select * from " + table)).rows.length;
await as(a);
await db.exec(
  `insert into storage.objects values ('omo-private','${path}'),('omo-showcase','${pub}')`,
);
await db.exec(
  `select public.omo_commit(null,'${rev}',array['${path}'],array['${path}'],null,'${v}',array['${pub}'])`,
);
await assert.rejects(
  db.exec("select public.omo_commit(null,null,null,null,null,null,null)"),
  /stale/,
);
await db.exec("delete from storage.objects");
assert.equal(await n("storage.objects"), 2);
await as(b);
assert.equal(await n("public.omo_vaults"), 0);
assert.equal(await n("storage.objects"), 1);
await assert.rejects(
  db.exec(`insert into storage.objects values ('omo-private','${path}')`),
);
await assert.rejects(db.exec(`insert into public.omo_admins values('${b}')`));
await assert.rejects(
  db.exec(
    `select public.omo_commit(null,null,null,null,'${v}','${randomUUID()}','{}')`,
  ),
  /unauthorized/,
);
await as("");
assert.equal(await n("storage.objects"), 1);
await assert.rejects(db.exec("select * from public.omo_vaults"));
await assert.rejects(
  db.exec("select public.omo_commit(null,null,null,null,null,null,null)"),
);
await as(a);
await db.exec(
  `select public.omo_commit('${rev}',null,null,null,'${v}','${randomUUID()}','{}')`,
);
await as("");
assert.equal(await n("storage.objects"), 0);
await db.close();
console.log(
  "PostgreSQL: owner, guest, role, CAS, cleanup and revocation passed",
);
