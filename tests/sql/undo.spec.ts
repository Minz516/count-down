import { expect, test } from "@playwright/test";
import type { PGlite } from "@electric-sql/pglite";
import { asUser } from "./fixtures";
import { GROUP, HA, MINH, addEvent, all, createFullDb, read } from "./full-db";

const MIGRATIONS = ["20261227100000_block_users.sql", "20261227110000_word_filter.sql", "20261227120000_report_notice.sql"];

/** The statements in the comment "To undo" at the end of a migration. */
const undo = (file: string) =>
  read("migrations", file).split("-- To undo:")[1].replace(/^--\s*/gm, "").match(/^(drop|alter|grant)[^;]*;/gm)!.join("\n");

/** The newest version of a function in a file. */
function functionIn(sql: string, name: string) {
  const start = sql.lastIndexOf(`create or replace function public.${name}(`);
  const body = sql.indexOf("$$", start);
  return sql.slice(start, sql.indexOf("$$;", body + 2) + 3);
}

/** Every column, function, policy, trigger and right in the schema public. */
const shape = (db: PGlite) =>
  all(
    db,
    `select 'column ' || table_name || '.' || column_name || ' ' || data_type as what
       from information_schema.columns where table_schema = 'public'
     union all select 'function ' || p.oid::regprocedure || ' ' || md5(replace(p.prosrc, chr(13), ''))
       from pg_proc p where p.pronamespace = 'public'::regnamespace
     union all select 'policy ' || tablename || ' ' || policyname || ' ' || coalesce(qual, '') || coalesce(with_check, '')
       from pg_policies where schemaname = 'public'
     union all select 'trigger ' || tgrelid::regclass || ' ' || tgname from pg_trigger where not tgisinternal
     union all select 'right ' || grantee || ' ' || privilege_type || ' ' || table_name
       from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated')
     order by 1`,
  );

test("the three migrations can be undone, with the data in place", async () => {
  const before = await shape(await createFullDb());
  const db = await createFullDb(...MIGRATIONS);
  expect(await shape(db)).not.toEqual(before);
  await addEvent(db, HA, "Dinner");
  await asUser(db, MINH, "select public.block_user($1)", [HA]);
  await asUser(db, MINH, "select public.report_group($1, 'x')", [GROUP]);
  await db.exec("insert into public.blocked_terms (term) values ('radish')");

  await db.exec(undo(MIGRATIONS[2]));
  await db.exec(functionIn(read("migrations", "20261227000000_leave_groups_and_delete_account.sql"), "report_group"));
  // In the order of the comment: the function for new accounts stops using the filter before it goes.
  await db.exec(functionIn(read("schema.sql"), "handle_new_user"));
  await db.exec(undo(MIGRATIONS[1]));
  await db.exec(undo(MIGRATIONS[0]));

  expect(await shape(db)).toEqual(before);
  expect(await asUser(db, MINH, "select name from public.events")).toEqual([{ name: "Dinner" }]);
  expect(await all(db, "select reason from public.content_reports")).toEqual([{ reason: "x" }]);
  await db.query("insert into auth.users (id, email) values (gen_random_uuid(), 'radish@example.com')");
});
