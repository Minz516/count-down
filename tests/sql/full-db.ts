import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { asUser, mcpMigrationFiles } from "./fixtures";

export const MINH = "00000000-0000-0000-0000-00000000000a";
export const HA = "00000000-0000-0000-0000-00000000000b";
export const BA = "00000000-0000-0000-0000-00000000000c";
export const LINH = "00000000-0000-0000-0000-00000000000d";
export const GROUP = "10000000-0000-0000-0000-000000000001";

export const read = (...parts: string[]) => fs.readFileSync(path.join(process.cwd(), "supabase", ...parts), "utf8");

/**
 * The real schema file and the real migrations on top of stand-ins for what Supabase brings itself.
 * `migrations` are the files that a test needs after the one for leaving groups.
 */
export async function createFullDb(...migrations: string[]): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create role supabase_auth_admin nologin;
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
  for (const file of ["20261227000000_leave_groups_and_delete_account.sql", ...migrations]) {
    await db.exec(read("migrations", file));
  }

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

export const addEvent = async (db: PGlite, user: string, name: string, group: string | null = GROUP) =>
  (
    await asUser<{ id: string }>(
      db,
      user,
      "insert into public.events (user_id, name, deadline, group_id) values ($1, $2, now() + interval '3 days', $3) returning id",
      [user, name, group],
    )
  )[0].id;

export const all = async (db: PGlite, sql: string, params: unknown[] = []) =>
  (await db.query<Record<string, unknown>>(sql, params)).rows;
