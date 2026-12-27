import { expect, test } from "@playwright/test";
import type { PGlite } from "@electric-sql/pglite";
import { asAnon, asUser } from "./fixtures";
import { BA, GROUP, HA, MINH, addEvent, all, createFullDb, read } from "./full-db";

const MIGRATION = "20261227120000_report_notice.sql";
const createDb = () => createFullDb("20261227100000_block_users.sql", MIGRATION);

const report = (db: PGlite, by: string) => asUser(db, by, "select public.report_group($1, 'Insults')", [GROUP]);

/** As the scheduled function does it. */
async function asJob<T>(db: PGlite, run: () => Promise<T>): Promise<T> {
  await db.exec("set role service_role");
  try {
    return await run();
  } finally {
    await db.exec("reset role");
  }
}
const waiting = (db: PGlite) =>
  asJob(db, async () => (await all(db, "select public.reports_to_announce() as id")).map((row) => row.id as string));
const announced = (db: PGlite, ids: string[]) =>
  asJob(db, () => db.query("select public.mark_reports_announced($1)", [ids]));

test("a report waits until it was announced, and is announced once", async () => {
  const db = await createDb();
  expect(await waiting(db)).toEqual([]);
  await report(db, HA);
  await report(db, BA);

  const first = await waiting(db);
  expect(first).toHaveLength(2);
  expect(await waiting(db)).toEqual(first);
  await report(db, MINH);
  await announced(db, first);
  expect(await waiting(db)).toHaveLength(1);
});

test("a report that was dealt with is not announced, and is deleted after 180 days", async () => {
  const db = await createDb();
  for (const user of [HA, BA, MINH]) await report(db, user);
  await db.query("update public.content_reports set handled_at = now() - interval '181 days' where reporter_id = $1", [HA]);
  await db.query("update public.content_reports set handled_at = now() - interval '179 days' where reporter_id = $1", [BA]);
  await db.query("update public.content_reports set created_at = now() - interval '400 days' where reporter_id = $1", [MINH]);

  expect(await waiting(db)).toHaveLength(1);
  expect((await all(db, "select reporter_id from public.content_reports")).map((row) => row.reporter_id).sort()).toEqual([
    MINH,
    BA,
  ]);
});

test("a report keeps who was in the group, with their pictures, and who made each event", async () => {
  const db = await createDb();
  await db.query("update public.profiles set avatar_url = 'https://example.com/ha.png' where id = $1", [HA]);
  await addEvent(db, HA, "Bad words");
  await asUser(db, HA, "select public.leave_group($1)", [GROUP]);
  await report(db, BA);

  const [{ content }] = await all(db, "select content from public.content_reports");
  expect(content).toMatchObject({
    group: "Home",
    members: [MINH, BA],
    people: [
      { user_id: MINH, username: "minh", avatar_url: null },
      { user_id: BA, username: "ba", avatar_url: null },
    ],
    events: [{ name: "Bad words", user_id: MINH, author_id: HA }],
  });
});

test("a report has the events of people whom the reporter blocked", async () => {
  const db = await createDb();
  await addEvent(db, HA, "Bad words");
  await asUser(db, BA, "select public.block_user($1)", [HA]);
  await report(db, BA);
  const [{ content }] = await all(db, "select content from public.content_reports");
  expect(content).toMatchObject({ events: [{ name: "Bad words", author_id: HA }] });
});

test("names and addresses of any length do not fill the database", async () => {
  const db = await createDb();
  await asUser(db, HA, "update public.profiles set avatar_url = repeat('x', 3000000) where id = $1", [HA]);
  await report(db, HA);
  const [{ size }] = await all(db, "select length(content::text) as size from public.content_reports");
  expect(size).toBeLessThan(2_000);
});

test("marking as announced is not marking as dealt with, and nobody else writes to reports", async () => {
  const db = await createDb();
  await report(db, HA);
  await announced(db, await waiting(db));
  expect(await all(db, "select handled_at from public.content_reports")).toEqual([{ handled_at: null }]);
  for (const change of [
    "insert into public.content_reports (reason) values ('x')",
    "update public.content_reports set handled_at = now()",
    "delete from public.content_reports",
  ]) {
    await expect(asUser(db, HA, change), change).rejects.toThrow("permission denied");
  }
});

test("only the scheduled job may ask, and the migration can run twice", async () => {
  const db = await createDb();
  for (const call of ["reports_to_announce()", "mark_reports_announced('{}')"]) {
    await expect(asUser(db, HA, `select public.${call}`)).rejects.toThrow("permission denied");
    await expect(asAnon(db, `select public.${call}`)).rejects.toThrow("permission denied");
  }
  await expect(asAnon(db, "select public.report_group($1, 'x')", [GROUP])).rejects.toThrow("permission denied");
  await db.exec(read("migrations", MIGRATION));
});
