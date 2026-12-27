import { expect, test } from "@playwright/test";
import type { PGlite } from "@electric-sql/pglite";
import { asAnon, asUser } from "./fixtures";
import { HA, createFullDb, read } from "./full-db";

const MIGRATION = "20261227130000_username_check.sql";

/** A harmless word stands in for the real list, which is not in this repository. */
async function createDb(): Promise<PGlite> {
  const db = await createFullDb("20261227110000_word_filter.sql", MIGRATION);
  await db.exec("insert into public.blocked_terms (term) values ('radish')");
  return db;
}

/** Calls the check the way Supabase Auth does: as its own role, with the account it is about to make. */
async function check(db: PGlite, userMetadata: object | null): Promise<unknown> {
  await db.exec("set role supabase_auth_admin");
  try {
    const { rows } = await db.query<{ answer: unknown }>("select public.check_new_username($1) as answer", [
      JSON.stringify({ metadata: { name: "before-user-created" }, user: { email: "new@example.com", user_metadata: userMetadata } }),
    ]);
    return rows[0].answer;
  } finally {
    await db.exec("reset role");
  }
}

const refusal = (message: string) => ({ error: { http_code: 400, message } });

test("a name with a listed word is refused with the reason", async () => {
  const db = await createDb();
  for (const username of ["radish", "Radish_fan", "my radish 2027"]) {
    expect(await check(db, { username }), username).toEqual(refusal("Content not allowed"));
  }
});

test("a name that somebody has is refused with the reason", async () => {
  expect(await check(await createDb(), { username: "minh" })).toEqual(refusal("Username already taken"));
});

test("a free name may go on, and so may an account that brings no name", async () => {
  const db = await createDb();
  for (const metadata of [{ username: "lan" }, { user_name: "radish", full_name: "Radish" }, {}, { username: null }, null]) {
    expect(await check(db, metadata), JSON.stringify(metadata)).toEqual({});
  }
});

test("nobody else can call the check, and Supabase Auth reads nothing else through it", async () => {
  const db = await createDb();
  const call = "select public.check_new_username('{}')";
  await expect(asUser(db, HA, call)).rejects.toThrow("permission denied");
  await expect(asAnon(db, call)).rejects.toThrow("permission denied");

  await db.exec("set role supabase_auth_admin");
  await expect(db.query("select username from public.profiles")).rejects.toThrow("permission denied");
  await expect(db.query("select * from public.blocked_terms")).rejects.toThrow("permission denied");
  await db.exec("reset role");
});

test("the migration can run twice", async () => {
  const db = await createDb();
  await db.exec(read("migrations", MIGRATION));
  expect(await check(db, { username: "radish" })).toEqual(refusal("Content not allowed"));
});
