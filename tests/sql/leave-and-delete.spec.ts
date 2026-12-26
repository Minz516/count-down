import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { expect, test } from "@playwright/test";
import { asAnon, asUser, mcpMigrationFiles } from "./fixtures";

const MINH = "00000000-0000-0000-0000-00000000000a";
const HA = "00000000-0000-0000-0000-00000000000b";
const BA = "00000000-0000-0000-0000-00000000000c";
const LINH = "00000000-0000-0000-0000-00000000000d";
const GROUP = "10000000-0000-0000-0000-000000000001";

const read = (...parts: string[]) => fs.readFileSync(path.join(process.cwd(), "supabase", ...parts), "utf8");

/** The real schema file and the real migrations on top of stand-ins for what Supabase brings itself. */
async function createDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create schema storage;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb not null default '{}');
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  `);
  await db.exec(read("schema.sql"));
  for (const file of mcpMigrationFiles()) await db.exec(read("migrations", file));
  await db.exec(read("migrations", "20261227000000_leave_groups_and_delete_account.sql"));

  for (const [id, name] of [[MINH, "minh"], [HA, "ha"], [BA, "ba"], [LINH, "linh"]]) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${name}@example.com`]);
  }
  // Minh made the group, then Ha joined, then Ba. Linh is not in it.
  await db.query("insert into public.groups (id, name, invite_code, created_by) values ($1, 'Home', 'OLDCODE1', $2)", [
    GROUP,
    MINH,
  ]);
  await db.query(
    `insert into public.group_members values ($1, $2, '2026-01-01'), ($1, $3, '2026-01-02'), ($1, $4, '2026-01-03')`,
    [GROUP, MINH, HA, BA],
  );
  return db;
}

const addEvent = async (db: PGlite, user: string, name: string, group: string | null = GROUP) =>
  (
    await asUser<{ id: string }>(
      db,
      user,
      "insert into public.events (user_id, name, deadline, group_id) values ($1, $2, now() + interval '3 days', $3) returning id",
      [user, name, group],
    )
  )[0].id;

const all = async (db: PGlite, sql: string, params: unknown[] = []) =>
  (await db.query<Record<string, unknown>>(sql, params)).rows;
const group = async (db: PGlite) => (await all(db, "select * from public.groups where id = $1", [GROUP]))[0];
const members = async (db: PGlite) =>
  (await all(db, "select user_id from public.group_members where group_id = $1 order by joined_at", [GROUP])).map(
    (row) => row.user_id,
  );
const ownerOf = async (db: PGlite, id: string) =>
  (await all(db, "select user_id from public.events where id = $1", [id]))[0]?.user_id;

test.describe("leave_group", () => {
  test("a member leaves, and what they added goes to the manager", async () => {
    const db = await createDb();
    const event = await addEvent(db, BA, "Bus tickets");
    await asUser(db, BA, "insert into public.todos (event_id, user_id, content) values ($1, $2, 'call')", [event, BA]);
    await asUser(db, HA, "insert into public.todos (event_id, user_id, content) values ($1, $2, 'pay')", [event, HA]);

    await asUser(db, BA, "select public.leave_group($1)", [GROUP]);

    expect(await members(db)).toEqual([MINH, HA]);
    expect(await ownerOf(db, event)).toBe(MINH);
    expect((await group(db)).created_by).toBe(MINH);
    expect((await all(db, "select user_id from public.todos")).map((row) => row.user_id)).toEqual([HA]);
    expect(await asUser(db, BA, "select id from public.events")).toEqual([]);
  });

  test("when the manager leaves, the first who joined takes over", async () => {
    const db = await createDb();
    const event = await addEvent(db, MINH, "Wedding");
    await asUser(db, MINH, "select public.leave_group($1)", [GROUP]);

    expect((await group(db)).created_by).toBe(HA);
    expect(await ownerOf(db, event)).toBe(HA);
    await asUser(db, HA, "select public.update_group_name($1, 'New name')", [GROUP]);
    expect((await group(db)).name).toBe("New name");
  });

  test("the same external_id on both sides does not stop the handover", async () => {
    const db = await createDb();
    for (const [user, target] of [[MINH, null], [BA, GROUP]] as const) {
      await asUser(
        db,
        user,
        "insert into public.events (user_id, name, deadline, group_id, external_id) values ($1, 'Tet', now(), $2, 'holiday:tet:2027')",
        [user, target],
      );
    }
    await asUser(db, BA, "select public.leave_group($1)", [GROUP]);
    expect(await all(db, "select external_id from public.events where group_id = $1", [GROUP])).toEqual([
      { external_id: null },
    ]);
  });

  test("a group without a manager gets one when somebody leaves", async () => {
    const db = await createDb();
    await db.query("update public.groups set created_by = null");
    await asUser(db, BA, "select public.leave_group($1)", [GROUP]);
    expect((await group(db)).created_by).toBe(MINH);
  });

  test("the last member takes the group along", async () => {
    const db = await createDb();
    const event = await addEvent(db, MINH, "Wedding");
    for (const user of [HA, BA, MINH]) await asUser(db, user, "select public.leave_group($1)", [GROUP]);
    expect(await group(db)).toBeUndefined();
    expect(await ownerOf(db, event)).toBeUndefined();
  });

  test("only members can leave", async () => {
    const db = await createDb();
    await expect(asUser(db, LINH, "select public.leave_group($1)", [GROUP])).rejects.toThrow("Not a member");
    expect(await members(db)).toEqual([MINH, HA, BA]);
  });
});

test.describe("remove_group_member", () => {
  test("takes the member out and changes the code", async () => {
    const db = await createDb();
    const event = await addEvent(db, HA, "Dinner");
    const [row] = await asUser<{ code: string }>(db, MINH, "select public.remove_group_member($1, $2) as code", [
      GROUP,
      HA,
    ]);

    expect(row.code).toMatch(/^[0-9A-F]{8}$/);
    expect((await group(db)).invite_code).toBe(row.code);
    expect(await members(db)).toEqual([MINH, BA]);
    expect(await ownerOf(db, event)).toBe(MINH);
    await expect(asUser(db, HA, "select public.join_group_by_code('OLDCODE1')")).rejects.toThrow("Invalid invite code");
  });

  test("a removed member can no longer read, add or change anything", async () => {
    const db = await createDb();
    const event = await addEvent(db, HA, "Dinner");
    const personal = await addEvent(db, HA, "Mine", null);
    await asUser(db, MINH, "select public.remove_group_member($1, $2)", [GROUP, HA]);

    await expect(addEvent(db, HA, "Back again")).rejects.toThrow("row-level security");
    await expect(
      asUser(db, HA, "update public.events set group_id = $1 where id = $2", [GROUP, personal]),
    ).rejects.toThrow("row-level security");
    expect(await asUser(db, HA, "update public.events set name = 'x' where id = $1 returning id", [event])).toEqual([]);
    expect(await asUser(db, HA, "select name from public.events")).toEqual([{ name: "Mine" }]);
  });

  test("only the manager can, and not to themselves", async () => {
    const db = await createDb();
    const remove = (by: string, who: string) =>
      asUser(db, by, "select public.remove_group_member($1, $2)", [GROUP, who]);
    await expect(remove(HA, BA)).rejects.toThrow("Only the group creator");
    await expect(remove(LINH, BA)).rejects.toThrow("Only the group creator");
    await expect(remove(MINH, MINH)).rejects.toThrow("leave_group");
    await expect(remove(MINH, LINH)).rejects.toThrow("Not a member");
    expect((await group(db)).invite_code).toBe("OLDCODE1");
  });
});

test.describe("delete_account", () => {
  test("removes everything personal and leaves the group to the others", async () => {
    const db = await createDb();
    const shared = await addEvent(db, MINH, "Wedding");
    const personal = await addEvent(db, MINH, "Exam", null);
    await asUser(db, MINH, "insert into public.todos (event_id, user_id, content) values ($1, $2, 'learn')", [
      personal,
      MINH,
    ]);
    const others = await addEvent(db, LINH, "Flight", null);

    await asUser(db, MINH, "select public.delete_account()");

    expect(await all(db, "select id from auth.users where id = $1", [MINH])).toEqual([]);
    expect(await all(db, "select id from public.profiles where id = $1", [MINH])).toEqual([]);
    expect(await all(db, "select id from public.todos")).toEqual([]);
    expect(await ownerOf(db, personal)).toBeUndefined();
    expect(await ownerOf(db, others)).toBe(LINH);
    expect(await ownerOf(db, shared)).toBe(HA);
    expect((await group(db)).created_by).toBe(HA);
    expect(await members(db)).toEqual([HA, BA]);
  });

  test("a group with nobody else in it is deleted too", async () => {
    const db = await createDb();
    await db.query("delete from public.group_members where user_id <> $1", [MINH]);
    await asUser(db, MINH, "select public.delete_account()");
    expect(await group(db)).toBeUndefined();
  });

  test("needs a signed-in person", async () => {
    const db = await createDb();
    await expect(asAnon(db, "select public.delete_account()")).rejects.toThrow("permission denied");
    await expect(db.query("select public.delete_account()")).rejects.toThrow("Not signed in");
  });
});

test.describe("report_group", () => {
  const report = (db: PGlite, by: string, reason: string) =>
    asUser(db, by, "select public.report_group($1, $2)", [GROUP, reason]);

  test("keeps the content as it was, also after the group and the account are gone", async () => {
    const db = await createDb();
    await addEvent(db, MINH, "Bad words");
    await report(db, HA, "  Insults  ");
    await asUser(db, MINH, "select public.delete_group($1)", [GROUP]);
    await asUser(db, HA, "select public.delete_account()");

    const [row] = await all(db, "select reason, reporter_id, group_id, content from public.content_reports");
    expect(row).toMatchObject({ reason: "Insults", reporter_id: null, group_id: null });
    expect(row.content).toMatchObject({ group: "Home", members: [MINH, HA, BA], events: [{ name: "Bad words" }] });
  });

  test("refuses strangers, empty reasons and floods, and nobody can read reports", async () => {
    const db = await createDb();
    await expect(report(db, LINH, "Bad")).rejects.toThrow("Not a member");
    await expect(report(db, HA, "   ")).rejects.toThrow("reason");
    await expect(report(db, HA, "a".repeat(1001))).rejects.toThrow("reason");
    for (let i = 0; i < 10; i++) await report(db, HA, "Bad");
    await expect(report(db, HA, "Bad")).rejects.toThrow("Too many reports");
    await expect(asUser(db, HA, "select * from public.content_reports")).rejects.toThrow("permission denied");
  });
});

test("the internal function cannot be called from outside", async () => {
  const db = await createDb();
  await expect(asUser(db, HA, "select public.take_out_of_group($1, $2)", [GROUP, MINH])).rejects.toThrow(
    "permission denied",
  );
  for (const call of ["leave_group($1)", "report_group($1, 'x')"]) {
    await expect(asAnon(db, `select public.${call}`, [GROUP])).rejects.toThrow("permission denied");
  }
});
