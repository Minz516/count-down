import { expect, test } from "@playwright/test";
import type { PGlite } from "@electric-sql/pglite";
import { asAnon, asUser } from "./fixtures";
import { BA, GROUP, HA, LINH, MINH, addEvent, all, createFullDb, read } from "./full-db";

const MIGRATION = "20261227100000_block_users.sql";
const createDb = () => createFullDb(MIGRATION);

const block = (db: PGlite, by: string, who: string) => asUser(db, by, "select public.block_user($1)", [who]);
const unblock = (db: PGlite, by: string, who: string) => asUser(db, by, "select public.unblock_user($1)", [who]);
const seen = async (db: PGlite, by: string) =>
  (await asUser(db, by, "select name from public.events order by name")).map((row) => row.name);

test.describe("what a block hides", () => {
  test("the group events of the blocked person, for the one who blocked them only", async () => {
    const db = await createDb();
    await addEvent(db, HA, "From Ha");
    await addEvent(db, BA, "From Ba");
    await addEvent(db, MINH, "From Minh");
    await block(db, MINH, HA);

    expect(await seen(db, MINH)).toEqual(["From Ba", "From Minh"]);
    expect(await seen(db, BA)).toEqual(["From Ba", "From Ha", "From Minh"]);
    expect(await seen(db, HA)).toEqual(["From Ba", "From Ha", "From Minh"]);
  });

  test("they cannot be changed or deleted blindly either", async () => {
    const db = await createDb();
    const event = await addEvent(db, HA, "From Ha");
    await block(db, MINH, HA);

    await asUser(db, MINH, "update public.events set name = 'changed' where id = $1", [event]);
    await asUser(db, MINH, "update public.events set name = 'changed'");
    await asUser(db, MINH, "delete from public.events");
    expect(await all(db, "select name from public.events")).toEqual([{ name: "From Ha" }]);
  });

  test("they stay hidden after the blocked person has left and the events went to the manager", async () => {
    const db = await createDb();
    const event = await addEvent(db, HA, "From Ha");
    await block(db, MINH, HA);
    await block(db, BA, HA);
    await asUser(db, HA, "select public.leave_group($1)", [GROUP]);

    expect(await all(db, "select user_id, author_id from public.events where id = $1", [event])).toEqual([
      { user_id: MINH, author_id: HA },
    ]);
    expect(await seen(db, MINH)).toEqual([]);
    expect(await seen(db, BA)).toEqual([]);
  });

  test("they come back after unblocking, also when no group is shared any more", async () => {
    const db = await createDb();
    await addEvent(db, HA, "From Ha");
    await block(db, MINH, HA);
    await asUser(db, HA, "select public.leave_group($1)", [GROUP]);
    await unblock(db, MINH, HA);
    expect(await seen(db, MINH)).toEqual(["From Ha"]);
  });

  test("notifications about them go, the others stay", async () => {
    const db = await createDb();
    const hidden = await addEvent(db, HA, "From Ha");
    const other = await addEvent(db, BA, "From Ba");
    for (const user of [MINH, BA]) {
      for (const event of [hidden, other]) {
        await db.query(
          "insert into public.notifications (user_id, event_id, type, message) values ($1, $2, 'due_soon', 'soon')",
          [user, event],
        );
      }
    }
    await block(db, MINH, HA);
    expect(await all(db, "select event_id from public.notifications where user_id = $1", [MINH])).toEqual([
      { event_id: other },
    ]);
    expect(await all(db, "select event_id from public.notifications where user_id = $1", [BA])).toHaveLength(2);
  });
});

test.describe("who made an event", () => {
  test("is written by the database and cannot be changed", async () => {
    const db = await createDb();
    const [{ id }] = await asUser<{ id: string }>(
      db,
      HA,
      "insert into public.events (user_id, author_id, name, deadline, group_id) values ($1, $2, 'x', now(), $3) returning id",
      [HA, BA, GROUP],
    );
    const author = async () => (await all(db, "select author_id from public.events where id = $1", [id]))[0].author_id;
    expect(await author()).toBe(HA);
    for (const value of [BA, null]) {
      await expect(
        asUser(db, HA, "update public.events set author_id = $1 where id = $2", [value, id]),
      ).rejects.toThrow("permission denied");
      // Nor by a function of the database that forgets about it.
      await db.query("update public.events set author_id = $1 where id = $2", [value, id]);
      expect(await author()).toBe(HA);
    }
  });

  test("a personal event that is moved into a group keeps its author", async () => {
    const db = await createDb();
    const event = await addEvent(db, HA, "Mine", null);
    await block(db, MINH, HA);
    await asUser(db, HA, "update public.events set group_id = $1 where id = $2", [GROUP, event]);
    expect(await seen(db, MINH)).toEqual([]);
  });

  test("is whoever puts the event into another group, so a block cannot be passed around", async () => {
    const db = await createDb();
    const other = "10000000-0000-0000-0000-000000000002";
    await db.query("insert into public.groups (id, name, invite_code, created_by) values ($1, 'Other', 'CODE0002', $2)", [other, HA]);
    await db.query("insert into public.group_members (group_id, user_id) values ($1, $2), ($1, $3)", [other, HA, LINH]);
    const fromLinh = await addEvent(db, LINH, "From Linh", other);
    const orphan = await addEvent(db, LINH, "Orphan", other);
    await block(db, MINH, HA);
    await db.exec("alter table public.events disable trigger keep_event_author");
    await db.query("update public.events set author_id = null where id = $1", [orphan]);
    await db.exec("alter table public.events enable trigger keep_event_author");

    for (const event of [fromLinh, orphan]) {
      await asUser(db, HA, "update public.events set group_id = $1, name = 'Insult' where id = $2", [GROUP, event]);
      expect(await all(db, "select author_id from public.events where id = $1", [event])).toEqual([{ author_id: HA }]);
    }
    expect(await seen(db, MINH)).toEqual([]);
    expect(await seen(db, BA)).toEqual(["Insult", "Insult"]);
  });

  test("is forgotten with the account, and the event is shown again", async () => {
    const db = await createDb();
    await addEvent(db, HA, "From Ha");
    await addEvent(db, HA, "Mine", null);
    await block(db, MINH, HA);
    await block(db, HA, BA);
    await asUser(db, HA, "select public.delete_account()");

    expect(await all(db, "select name, user_id, author_id from public.events")).toEqual([
      { name: "From Ha", user_id: MINH, author_id: null },
    ]);
    expect(await all(db, "select * from public.user_blocks")).toEqual([]);
    expect(await seen(db, MINH)).toEqual(["From Ha"]);
  });

  test("an event without an author is shown to someone who has blocked others", async () => {
    const db = await createDb();
    await addEvent(db, HA, "From Ha");
    await block(db, MINH, BA);
    await asUser(db, HA, "select public.delete_account()");
    expect(await seen(db, MINH)).toEqual(["From Ha"]);
  });
});

test.describe("changing an event", () => {
  test("covers what the web site and the app change, and nothing else", async () => {
    const db = await createDb();
    const event = await addEvent(db, HA, "Dinner");
    await asUser(
      db,
      BA,
      `update public.events set name = 'Lunch', description = 'x', deadline = now(), is_recurring = true,
         recurrence_day_of_week = 2 where id = $1`,
      [event],
    );
    for (const change of [`user_id = '${LINH}'`, "created_at = '2099-01-01'", "external_id = 'x'", "id = gen_random_uuid()"]) {
      await expect(asUser(db, BA, `update public.events set ${change}`), change).rejects.toThrow("permission denied");
    }
    await expect(asAnon(db, "update public.events set name = 'x'")).rejects.toThrow("permission denied");
  });

  test("the time of adding is the real one, so the limit per minute holds", async () => {
    const db = await createDb();
    const add = () =>
      asUser(
        db,
        HA,
        "insert into public.events (user_id, name, deadline, created_at) values ($1, 'x', now(), '2020-01-01')",
        [HA],
      );
    for (let i = 0; i < 20; i++) await add();
    await expect(add()).rejects.toThrow("Too many events created recently");
  });
});

test.describe("block_user", () => {
  test("only works on somebody in a shared group, not on oneself, and twice is no error", async () => {
    const db = await createDb();
    await expect(block(db, MINH, LINH)).rejects.toThrow("Not a member of this group");
    await expect(block(db, MINH, MINH)).rejects.toThrow("yourself");
    await block(db, MINH, HA);
    await block(db, MINH, HA);
    expect(await all(db, "select blocker_id, blocked_id from public.user_blocks")).toEqual([
      { blocker_id: MINH, blocked_id: HA },
    ]);
  });

  test("nobody else can see it, and the table cannot be written directly", async () => {
    const db = await createDb();
    await block(db, MINH, HA);
    for (const user of [HA, BA]) {
      expect(await asUser(db, user, "select * from public.user_blocks")).toEqual([]);
      expect(await asUser(db, user, "select * from public.list_blocked_users()")).toEqual([]);
      await unblock(db, user, HA);
    }
    expect(await all(db, "select * from public.user_blocks")).toHaveLength(1);
    await expect(
      asUser(db, HA, "insert into public.user_blocks (blocker_id, blocked_id) values ($1, $2)", [HA, LINH]),
    ).rejects.toThrow("permission denied");
    await expect(asUser(db, HA, "delete from public.user_blocks")).rejects.toThrow("permission denied");
  });

  test("the list has the names, also without a shared group", async () => {
    const db = await createDb();
    await block(db, MINH, HA);
    await asUser(db, HA, "select public.leave_group($1)", [GROUP]);
    expect(await asUser(db, MINH, "select user_id, username from public.list_blocked_users()")).toEqual([
      { user_id: HA, username: "ha" },
    ]);
  });

  test("needs a signed-in person", async () => {
    const db = await createDb();
    for (const call of ["block_user($1)", "unblock_user($1)"]) {
      await expect(asAnon(db, `select public.${call}`, [HA])).rejects.toThrow("permission denied");
    }
    await expect(asAnon(db, "select * from public.list_blocked_users()")).rejects.toThrow("permission denied");
    await expect(asAnon(db, "select * from public.user_blocks")).rejects.toThrow("permission denied");
  });
});

test.describe("notification_recipients", () => {
  const recipients = async (db: PGlite, event: string) => {
    await db.exec("set role service_role");
    try {
      return (await all(db, "select public.notification_recipients($1) as id", [event])).map((row) => row.id).sort();
    } finally {
      await db.exec("reset role");
    }
  };

  test("a group event is for every member except those who blocked its author", async () => {
    const db = await createDb();
    const event = await addEvent(db, HA, "From Ha");
    const other = await addEvent(db, BA, "From Ba");
    await block(db, MINH, HA);
    expect(await recipients(db, event)).toEqual([HA, BA]);
    expect(await recipients(db, other)).toEqual([MINH, HA, BA]);

    await asUser(db, HA, "select public.leave_group($1)", [GROUP]);
    expect(await recipients(db, event)).toEqual([BA]);
    await asUser(db, HA, "select public.delete_account()");
    expect(await recipients(db, event)).toEqual([MINH, BA]);
  });

  test("a personal event is for its owner, and only the scheduled job may ask", async () => {
    const db = await createDb();
    const event = await addEvent(db, LINH, "Mine", null);
    expect(await recipients(db, event)).toEqual([LINH]);
    await expect(asUser(db, HA, "select public.notification_recipients($1)", [event])).rejects.toThrow(
      "permission denied",
    );
  });
});

test("events from before get their owner as the author, and a second run changes nothing", async () => {
  const db = await createFullDb();
  await addEvent(db, HA, "Old");
  await db.exec(read("migrations", MIGRATION));
  expect(await all(db, "select author_id from public.events")).toEqual([{ author_id: HA }]);

  await asUser(db, HA, "select public.delete_account()");
  await db.exec(read("migrations", MIGRATION));
  expect(await all(db, "select user_id, author_id from public.events")).toEqual([{ user_id: MINH, author_id: null }]);
});
