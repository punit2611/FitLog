import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const db = new PGlite(),
  a = crypto.randomUUID(),
  b = crypto.randomUUID(),
  c = crypto.randomUUID();
await db.exec(`create role anon;create role authenticated;create schema auth;
grant usage on schema auth to authenticated;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,is_anonymous boolean default false,banned_until timestamptz,last_sign_in_at timestamptz default now());
insert into auth.users(id,email_confirmed_at) values('${a}',now()),('${b}',now()),('${c}',null);
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz);
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',auth.uid())$$;
create function public.pulse_allowed() returns boolean language sql as $$select auth.uid()='${a}'::uuid$$;`);
await db.exec(`create table public.pulse_records(id text);
alter table public.pulse_records enable row level security;
create policy fitlog_owner_guard on public.pulse_records as restrictive for all to authenticated using(public.pulse_allowed());
revoke all on function public.pulse_allowed() from public,anon;
grant execute on function public.pulse_allowed() to authenticated;
grant select on public.pulse_records to anon;`);
await assert.rejects(db.exec(readFileSync("deployment/public.sql","utf8")),/owner restrictions/);
await db.exec("rollback; revoke select on public.pulse_records from anon;");
await db.exec(readFileSync("deployment/public.sql", "utf8"));
const run = (s) => db.exec(s),
  get = async (s) => (await db.query(s)).rows;
const as = (uid) => run(`set role authenticated;set test.uid='${uid}'`);
const vault = "insert into fit_vaults(proof) values(repeat('p',90))";
const add = (n, x) =>
  `insert into fit_entries(owner_id,id,stamp,box) values(auth.uid(),repeat('z',43),${n},repeat('${x}',80)) on conflict(owner_id,id) do update set box=excluded.box,stamp=excluded.stamp`;
await run("set role anon");
for (const table of ["fit_entries", "fit_vaults"])
  await assert.rejects(get("select * from " + table));
await as(c);
await assert.rejects(run(vault));
await as(a);
await run(vault);
await run(add(2, "a"));
await run(add(1, "b"));
await as(b);
assert.deepEqual(await get("select * from fit_entries"), []);
assert.deepEqual(await get("select * from fit_vaults"), []);
await run(vault);
await run(add(3, "b"));
await run(add(4, "c"));
await assert.rejects(run(add(7, "x").replace("auth.uid()", "'" + a + "'")));
assert.deepEqual(
  await get(
    `update fit_entries set stamp=8 where owner_id='${a}' returning id`,
  ),
  [],
);
await assert.rejects(run("delete from fit_entries"));
assert.equal((await get("select fit_totals() x"))[0].x, null);
await as(a);
assert.equal((await get("select fit_totals() x"))[0].x.vaults, 2);
assert.equal((await get("select box from fit_entries"))[0].box, "a".repeat(80));
await assert.rejects(run("select fit_delete_self()"));
await as(b);
await assert.rejects(run("select fit_delete_self()"));
await run(`reset role;insert into auth.sessions values('${b}','${b}',now())`);
await as(b);
await run("select fit_delete_self()");
await run("reset role");
assert.equal((await get("select * from fit_entries")).length, 1);
console.log(
  "RLS, collisions, stale updates, confirmation gate, admin and deletion OK",
);
await db.close();
