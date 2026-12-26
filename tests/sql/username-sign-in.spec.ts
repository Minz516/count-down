import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { expect, test } from "@playwright/test";

const ALICE = "00000000-0000-0000-0000-00000000000a";

function migration(name: string): string {
  return fs.readFileSync(path.join(process.cwd(), "supabase", "migrations", name), "utf8");
}

/** The parts of the real schema the two migrations touch, with the old lookup still in place. */
async function createDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create table public.profiles (id uuid primary key references auth.users (id), username text not null unique);
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
    create function public.get_email_for_username(p_username text) returns text
      language sql security definer set search_path = public stable as $$
      select email from auth.users where id = (select id from public.profiles where username = p_username) $$;
    insert into auth.users values ('${ALICE}', 'alice@example.com');
    insert into public.profiles values ('${ALICE}', 'alice');
  `);
  await db.exec(migration("20261226100000_username_sign_in.sql"));
  return db;
}

async function as<T>(db: PGlite, role: string, run: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${role}`);
  try {
    return await run();
  } finally {
    await db.exec("reset role");
  }
}

async function findEmail(db: PGlite, username: string): Promise<string | null> {
  const { rows } = await db.query<{ email: string | null }>(
    "select public.email_for_username_sign_in($1) as email",
    [username],
  );
  return rows[0].email;
}

test("the service role finds the email, and null for a name nobody has", async () => {
  const db = await createDb();
  await as(db, "service_role", async () => {
    expect(await findEmail(db, "alice")).toBe("alice@example.com");
    expect(await findEmail(db, "nobody")).toBeNull();
  });
});

for (const role of ["anon", "authenticated"]) {
  test(`${role} can neither look an email up nor read the attempts`, async () => {
    const db = await createDb();
    await as(db, role, async () => {
      await expect(findEmail(db, "alice")).rejects.toThrow(/permission denied/);
      await expect(db.query("select * from public.username_sign_in_attempts")).rejects.toThrow(/permission denied/);
    });
  });
}

test("the eleventh attempt in ten minutes is refused, for that username only", async () => {
  const db = await createDb();
  for (let attempt = 0; attempt < 10; attempt++) await findEmail(db, "alice");
  await expect(findEmail(db, "alice")).rejects.toThrow("Too many sign-in attempts");
  expect(await findEmail(db, "nobody")).toBeNull();
});

test("names that do not exist are limited in the same way", async () => {
  const db = await createDb();
  for (let attempt = 0; attempt < 10; attempt++) await findEmail(db, "nobody");
  await expect(findEmail(db, "nobody")).rejects.toThrow("Too many sign-in attempts");
});

test("attempts older than ten minutes are forgotten and deleted", async () => {
  const db = await createDb();
  for (let attempt = 0; attempt < 10; attempt++) await findEmail(db, "alice");
  await db.exec("update public.username_sign_in_attempts set attempted_at = now() - interval '11 minutes'");
  expect(await findEmail(db, "alice")).toBe("alice@example.com");
  const { rows } = await db.query<{ n: number }>("select count(*)::int as n from public.username_sign_in_attempts");
  expect(rows[0].n).toBe(1);
});

test("the last migration removes the open lookup and can run twice", async () => {
  const db = await createDb();
  await db.exec(migration("20261226110000_drop_email_lookup.sql"));
  await db.exec(migration("20261226110000_drop_email_lookup.sql"));
  await as(db, "anon", () =>
    expect(db.query("select public.get_email_for_username('alice')")).rejects.toThrow(/does not exist/),
  );
});

test("the full schema no longer contains the open lookup", () => {
  const schema = fs.readFileSync(path.join(process.cwd(), "supabase", "schema.sql"), "utf8");
  expect(schema).not.toContain("get_email_for_username");
  expect(schema).toContain("revoke all on function public.email_for_username_sign_in(text) from public, anon, authenticated");
});
