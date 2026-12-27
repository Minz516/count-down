import { expect, test } from "@playwright/test";
import type { PGlite } from "@electric-sql/pglite";
import { asAnon, asUser } from "./fixtures";
import { GROUP, HA, MINH, all, createFullDb, read } from "./full-db";

const MIGRATION = "20261227140000_close_gaps.sql";
const HOOK = "https://discord.com/api/webhooks/123/abc-DEF_4";
const PICTURES = "https://project.supabase.co/storage/v1/object/public/avatars";

async function createDb(): Promise<PGlite> {
  const db = await createFullDb("20261002000000_group_with_members_rpc.sql", "20261227110000_word_filter.sql");
  await db.exec(read("cleanup_and_rollover.sql").replace(/create extension[^;]*;/, ""));
  // What a restore of the database left behind: the default rights of Supabase, on everything.
  await db.exec(`
    grant all on public.api_tokens, public.api_token_usage to anon, authenticated;
    grant execute on all functions in schema public to anon, authenticated;`);
  await db.exec(read("migrations", MIGRATION));
  return db;
}

const signUp = (db: PGlite, email: string, data: object = {}) =>
  db.query("insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), $1, $2)", [
    email,
    JSON.stringify(data),
  ]);

test("only the daily job can start the clean-up", async () => {
  const db = await createDb();
  const call = "select public.cleanup_and_roll_events()";
  await expect(asAnon(db, call)).rejects.toThrow("permission denied");
  await expect(asUser(db, HA, call)).rejects.toThrow("permission denied");
  await db.exec(`set role service_role; ${call}; reset role`);
});

test("only an address of Discord can be saved for a digest", async () => {
  const db = await createDb();
  const personal = (url: string | null) =>
    asUser(
      db,
      HA,
      `insert into public.user_settings (user_id, discord_webhook_url) values ($1, $2)
       on conflict (user_id) do update set discord_webhook_url = excluded.discord_webhook_url`,
      [HA, url],
    );
  const shared = (url: string | null) =>
    db.query(
      `insert into public.group_settings (group_id, discord_webhook_url) values ($1, $2)
       on conflict (group_id) do update set discord_webhook_url = excluded.discord_webhook_url`,
      [GROUP, url],
    );
  for (const save of [personal, shared]) {
    for (const url of [HOOK, HOOK.replace("discord.com", "discordapp.com"), null]) await save(url);
    for (const url of [
      "http://discord.com/api/webhooks/123/abc",
      "https://example.com/api/webhooks/123/abc",
      "https://discord.com.example.com/api/webhooks/123/abc",
      "https://discord.com@example.com/api/webhooks/123/abc",
      "https://example.com/?x=https://discord.com/api/webhooks/123/abc",
      "https://example.com/\nhttps://discord.com/api/webhooks/123/abc",
      "http://169.254.169.254/",
      "",
    ]) {
      await expect(save(url), url).rejects.toThrow("webhook");
    }
  }
});

test("a username has 1 to 50 characters", async () => {
  const db = await createDb();
  const rename = (name: string) => asUser(db, HA, "update public.profiles set username = $1 where id = $2", [name, HA]);
  await rename("ă".repeat(50));
  for (const name of ["", "a".repeat(51)]) await expect(rename(name)).rejects.toThrow("profiles_username_length");
  await expect(signUp(db, "new@example.com", { username: "a".repeat(51) })).rejects.toThrow("profiles_username_length");
});

test("a long email or account name still gets a username, twice as well", async () => {
  const db = await createDb();
  const long = "a".repeat(64);
  await signUp(db, `${long}@example.com`);
  await signUp(db, `${long}@example.org`);
  await signUp(db, "@example.com", { name: "b".repeat(300) });
  const names = (await all(db, "select username from public.profiles where username ~ '^(aa|bb)' order by 1")).map((r) => r.username);
  expect(names).toEqual(["a".repeat(40), `${"a".repeat(40)}1`, "b".repeat(40)]);
});

test("a picture is the own file in the store, not any address", async () => {
  const db = await createDb();
  const show = (url: string | null) => asUser(db, HA, "update public.profiles set avatar_url = $1 where id = $2", [url, HA]);
  for (const url of [`${PICTURES}/${HA}/avatar?v=1766850000000`, null]) await show(url);
  for (const url of [
    "https://example.com/pixel.png",
    `${PICTURES}/${MINH}/avatar?v=1`,
    `https://example.com/?x=${PICTURES}/${HA}/avatar`,
    `${PICTURES}/${HA}/avatar?v=${"1".repeat(500)}`,
    "javascript:alert(1)",
    "",
  ]) {
    await expect(show(url), url).rejects.toThrow("profiles_avatar_url");
  }
});

test("tokens are closed again, and people still see and revoke their own", async () => {
  const db = await createDb();
  const [made] = await asUser<{ id: string; token: string }>(db, HA, "select * from public.create_api_token('laptop', null)");
  expect(await asUser(db, HA, "select name from public.api_tokens")).toEqual([{ name: "laptop" }]);
  expect(await asUser(db, MINH, "select name from public.api_tokens")).toEqual([]);
  await expect(asUser(db, HA, "select token_hash from public.api_tokens")).rejects.toThrow("permission denied");
  await expect(asUser(db, HA, "delete from public.api_tokens")).rejects.toThrow("permission denied");
  await expect(asUser(db, HA, "select * from public.api_token_usage")).rejects.toThrow("permission denied");
  await expect(asUser(db, HA, "select public.api_token_user('x')")).rejects.toThrow("permission denied");
  await expect(asAnon(db, "select id from public.api_tokens")).rejects.toThrow("permission denied");
  for (const call of [
    "public.create_api_token('x', null)",
    `public.revoke_api_token('${made.id}')`,
    `public.get_group_with_members('${GROUP}')`,
    "public.list_groups_with_members(3)",
  ]) {
    await expect(asAnon(db, `select ${call}`), call).rejects.toThrow("permission denied");
  }
  await asUser(db, HA, "select * from public.list_groups_with_members(3)");
  // The MCP server has nothing but the token.
  const list = () => asAnon(db, "select public.mcp_list_events($1)", [made.token]);
  await list();
  await asUser(db, HA, "select public.revoke_api_token($1)", [made.id]);
  await expect(list()).rejects.toThrow("Invalid token");
});

test("the migration can run twice", async () => {
  const db = await createDb();
  await db.exec(read("migrations", MIGRATION));
});
