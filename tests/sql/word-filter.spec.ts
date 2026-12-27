import { expect, test } from "@playwright/test";
import type { PGlite } from "@electric-sql/pglite";
import { asAnon, asUser } from "./fixtures";
import { GROUP, HA, MINH, addEvent, all, createFullDb, read } from "./full-db";

const MIGRATIONS = ["20261227100000_block_users.sql", "20261227110000_word_filter.sql"];
const REFUSED = "Content not allowed";

/** Harmless words stand in for the real list, which is not in this repository. */
async function createDb(): Promise<PGlite> {
  const db = await createFullDb(...MIGRATIONS);
  await db.exec("insert into public.blocked_terms (term) values ('củ cải'), ('đậu'), ('radish'), ('corn')");
  return db;
}

const rename = (db: PGlite, name: string) =>
  asUser(db, MINH, "select public.update_group_name($1, $2)", [GROUP, name]);

test("a listed word is refused as a group name, however it is written", async () => {
  const db = await createDb();
  for (const name of [
    "radish",
    "RADISH!",
    "my-radish_club",
    "Radish2027",
    "Củ  Cải",
    "CỦ CẢI",
    "“củ cải”",
    "củ cải".normalize("NFD"),
    "ra​dish",
    "ĐẬU",
    "ｒａｄｉｓｈ",
    "𝐫𝐚𝐝𝐢𝐬𝐡",
    // Characters that nobody sees, in the middle of the word.
    ...[0x34f, 0x61c, 0x180e, 0x202e, 0x2062, 0x2066, 0x3164, 0xfe0f, 0xffa0, 0xe0061].map(
      (code) => `ra${String.fromCodePoint(code)}dish`,
    ),
  ]) {
    await expect(rename(db, name), name).rejects.toThrow(REFUSED);
  }
  await expect(asUser(db, MINH, "select public.create_group('radish')")).rejects.toThrow(REFUSED);
});

test("other words that only look alike are fine", async () => {
  const db = await createDb();
  for (const name of ["lon nước", "Đầu", "Dau", "Popcorn", "radishes", "cu cai", "củ và cải", "🎉", "👨‍👩‍👧 1️⃣", ""]) {
    await rename(db, name);
  }
});

test("a group event is checked in its name and its description, a personal one is not", async () => {
  const db = await createDb();
  await expect(addEvent(db, HA, "Buy radish")).rejects.toThrow(REFUSED);
  const shared = await addEvent(db, HA, "Dinner");
  await expect(
    asUser(db, HA, "update public.events set description = 'a radish' where id = $1", [shared]),
  ).rejects.toThrow(REFUSED);

  const personal = await addEvent(db, HA, "Buy radish", null);
  await asUser(db, HA, "update public.events set description = 'radish' where id = $1", [personal]);
  await expect(
    asUser(db, HA, "update public.events set group_id = $1 where id = $2", [GROUP, personal]),
  ).rejects.toThrow(REFUSED);
});

test("the end of the name and the start of the description do not make a word together", async () => {
  const db = await createDb();
  const event = await addEvent(db, HA, "Củ");
  await asUser(db, HA, "update public.events set description = 'cải' where id = $1", [event]);
});

test("what was there before the word was listed can still move on, change hands and be deleted", async () => {
  const db = await createDb();
  const event = await addEvent(db, HA, "Old turnip");
  await rename(db, "Turnips and turnip");
  await db.exec("insert into public.blocked_terms (term) values ('turnip')");

  await asUser(db, MINH, "update public.events set deadline = deadline + interval '7 days' where id = $1", [event]);
  await asUser(db, HA, "select public.leave_group($1)", [GROUP]);
  expect(await all(db, "select user_id from public.events")).toEqual([{ user_id: MINH }]);
  await asUser(db, MINH, "delete from public.events");
});

test("the weekly job moves an event on although its name was listed later", async () => {
  const db = await createDb();
  await db.exec(read("cleanup_and_rollover.sql").replace(/create extension[^;]*;/, ""));
  const event = await addEvent(db, HA, "Weekly turnip");
  await db.query("update public.events set is_recurring = true, deadline = now() - interval '2 days' where id = $1", [event]);
  await db.exec("insert into public.blocked_terms (term) values ('turnip')");
  await db.exec("select public.cleanup_and_roll_events()");
  expect(await all(db, "select name, author_id, deadline > now() as is_ahead from public.events")).toEqual([
    { name: "Weekly turnip", author_id: HA, is_ahead: true },
  ]);
});

test("a text of any length is read once, not once for each listed word", async () => {
  const db = await createDb();
  await db.exec(`insert into public.blocked_terms (term)
    select 'word' || chr(97 + a) || chr(97 + b) from generate_series(0, 25) a, generate_series(0, 25) b`);
  const long = "abc def ".repeat(25_000);
  const started = Date.now();
  await expect(
    asUser(db, HA, "insert into public.events (user_id, name, deadline, group_id, description) values ($1, 'x', now(), $2, $3)", [
      HA,
      GROUP,
      long,
    ]),
  ).rejects.toThrow("events_description_length");
  // Once takes well under a second. For each of the 680 words it was about half a minute.
  expect(Date.now() - started).toBeLessThan(5_000);
});

test.describe("usernames", () => {
  const signUp = (db: PGlite, email: string, data: object = {}) =>
    db.query("insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), $1, $2)", [
      email,
      JSON.stringify(data),
    ]);
  const names = async (db: PGlite) =>
    (await all(db, "select username from public.profiles order by username")).map((row) => row.username);

  test("a chosen name with a listed word is refused, at sign-up and later", async () => {
    const db = await createDb();
    await expect(signUp(db, "new@example.com", { username: "radish_fan" })).rejects.toThrow(REFUSED);
    await expect(
      asUser(db, HA, "update public.profiles set username = 'Radish' where id = $1", [HA]),
    ).rejects.toThrow(REFUSED);
    await expect(signUp(db, "new@example.com", { username: "minh" })).rejects.toThrow("Username already taken");
  });

  test("signing in with Google and such a name works, and gives another name", async () => {
    const db = await createDb();
    await signUp(db, "radish@example.com");
    await signUp(db, "radish_1@example.com", { user_name: "radish" });
    await signUp(db, "lan@example.com");
    expect(await names(db)).toEqual(["ba", "ha", "lan", "linh", "minh", "user", "user1"]);
  });
});

test("nobody can read or change the list, or try words out", async () => {
  const db = await createDb();
  await expect(asUser(db, HA, "select * from public.blocked_terms")).rejects.toThrow("permission denied");
  await expect(asUser(db, HA, "delete from public.blocked_terms")).rejects.toThrow("permission denied");
  await expect(asAnon(db, "select * from public.blocked_terms")).rejects.toThrow("permission denied");
  await expect(asUser(db, HA, "select public.has_blocked_term('radish')")).rejects.toThrow("permission denied");
});

test("the list only takes words in the form that is compared, and the migration can run twice", async () => {
  const db = await createDb();
  for (const term of ["Radish", " radish", "củ-cải", "", "123"]) {
    await expect(db.query("insert into public.blocked_terms (term) values ($1)", [term]), term).rejects.toThrow("check");
  }
  await db.exec(read("migrations", MIGRATIONS[1]));
  expect(await all(db, "select count(*)::int as n from public.blocked_terms")).toEqual([{ n: 4 }]);
});
