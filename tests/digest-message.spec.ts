import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, test } from "@playwright/test";
import { createT } from "../lib/i18n";
import { sendTestDigest } from "../modules/settings/settings.interface";
import {
  buildDigestMessage,
  buildTestMessage,
  DIGEST_DAYS,
  digestWindowEnd,
  type DiscordMessage,
} from "../supabase/functions/daily-digest/message";

// 06:00 on Saturday 26 December 2026 in Vietnam, when the job runs. It is still the 25th in UTC.
const now = new Date("2026-12-26T06:00:00+07:00");
const at = (local: string, name = "Event") => ({ name, deadline: new Date(`${local}:00+07:00`).toISOString() });
const size = (message: DiscordMessage) =>
  (message.embeds ?? []).reduce((sum, embed) => sum + embed.title.length + embed.description.length, 0);

const week = [
  at("2026-12-26T23:59", "Report"),
  at("2026-12-27T09:00", "Meeting"),
  at("2026-12-29T14:30", "Flight"),
  at("2026-12-29T20:00", "Dinner"),
  at("2026-12-31T23:30", "Party"),
];

test("the window ends at midnight after the fifth day, in Vietnamese time", () => {
  expect(DIGEST_DAYS).toBe(5);
  expect(digestWindowEnd(now).toISOString()).toBe(new Date("2026-12-31T23:59:59.999+07:00").toISOString());
  // The hour of the run does not matter.
  expect(digestWindowEnd(new Date("2026-12-26T23:50:00+07:00"))).toEqual(digestWindowEnd(now));
});

test("the settings texts name the same number of days", () => {
  for (const locale of ["en", "vi"] as const) {
    for (const key of ["settings.digestBody", "groupSettings.digestBody"] as const) {
      expect(createT(locale)(key)).toMatch(new RegExp(`\\b${DIGEST_DAYS} (days|ngày)`));
    }
  }
});

test("English: one block for today, tomorrow and later, with Vietnamese times", () => {
  const message = buildDigestMessage(week, { now, language: "en" });
  expect(message.content).toBe("📅 **5 events due in the next 5 days**");
  expect(message.embeds).toEqual([
    { title: "Today, Saturday 26/12", description: "`23:59`  **Report**", color: 0xff7d57 },
    { title: "Tomorrow, Sunday 27/12", description: "`09:00`  **Meeting**", color: 0xffb84d },
    {
      title: "Coming up",
      description:
        "Tuesday 29/12 (in 3 days)\n`14:30`  **Flight**\n`20:00`  **Dinner**\n\nThursday 31/12 (in 5 days)\n`23:30`  **Party**",
      color: 0xa9dfec,
    },
  ]);
});

test("Vietnamese, with the name of the group", () => {
  const message = buildDigestMessage(week, { now, language: "vi", groupName: "Nhóm 13" });
  expect(message.content).toBe("📅 **Nhóm 13: 5 sự kiện đến hạn trong 5 ngày tới**");
  expect(message.embeds?.map((embed) => embed.title)).toEqual(["Hôm nay, Thứ Bảy 26/12", "Ngày mai, Chủ Nhật 27/12", "Sắp tới"]);
  expect(message.embeds?.[2].description).toContain("Thứ Ba 29/12 (còn 3 ngày)");
});

test("one event is singular in English, and empty blocks are left out", () => {
  const message = buildDigestMessage([week[1]], { now, language: "en" });
  expect(message.content).toContain("1 event due");
  expect(message.embeds).toHaveLength(1);
});

test("a name cannot format, link, mention or break the line", () => {
  const message = buildDigestMessage([at("2026-12-26T10:00", "**x** [a](b) <@1>\n# `y` @everyone")], {
    now,
    language: "en",
    groupName: "@here",
  });
  expect(message.embeds?.[0].description).toBe(
    "`10:00`  **\\*\\*x\\*\\* \\[a\\]\\(b\\) \\<\\@1\\> \\# \\`y\\` \\@everyone**",
  );
  expect(message.content).toContain("\\@here");
  expect(message.allowed_mentions).toEqual({ parse: [] });
});

test("the longest digest possible stays inside the limits of Discord", () => {
  for (const day of ["26", "27", "29"]) {
    const many = Array.from({ length: 60 }, () => at(`2026-12-${day}T10:00`, "*".repeat(200)));
    for (const language of ["en", "vi"] as const) {
      const message = buildDigestMessage(many, { now, language, groupName: "*".repeat(100) });
      expect(message.content.length).toBeLessThanOrEqual(2000);
      expect(size(message)).toBeLessThanOrEqual(6000);
      for (const embed of message.embeds ?? []) expect(embed.description.length).toBeLessThanOrEqual(4096);
      expect(message.content).toContain("60");
      expect(message.embeds?.at(-1)?.description).toContain("40");
    }
  }
});

test("the test message is a real digest in the chosen language", () => {
  const en = buildTestMessage("en", undefined, now);
  expect(en.content).toContain("Test message");
  expect(en.embeds?.map((embed) => embed.title)).toEqual(["Today, Saturday 26/12", "Tomorrow, Sunday 27/12", "Coming up"]);
  const vi = buildTestMessage("vi", "Nhóm 13", now);
  expect(vi.content).toContain("Tin nhắn thử");
  expect(vi.content).toContain("Nhóm 13: 3 sự kiện");
});

test("the test button sends it to the webhook, and refuses anything that is not one", async () => {
  const original = globalThis.fetch;
  const sent: { url: string; body: DiscordMessage }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(null, { status: 204 });
  }) as typeof fetch;
  try {
    await sendTestDigest("https://discord.com/api/webhooks/1/x", "en", "Team");
    await expect(sendTestDigest("https://example.com/x", "en")).rejects.toThrow("webhook URL");
    await expect(sendTestDigest(null, "en")).rejects.toThrow("Add a webhook URL first.");
  } finally {
    globalThis.fetch = original;
  }
  expect(sent).toHaveLength(1);
  expect(sent[0].body.embeds).toHaveLength(3);
});

test("migration: rows that exist keep Vietnamese, only en and vi are allowed, running it twice is safe", async () => {
  const db = new PGlite();
  await db.exec(`
    create table public.user_settings (user_id int primary key, digest_enabled boolean not null default true);
    create table public.group_settings (group_id int primary key, digest_enabled boolean not null default true);
    insert into public.user_settings values (1); insert into public.group_settings values (1);`);
  const migration = readFileSync("supabase/migrations/20261226000000_digest_language.sql", "utf8");
  await db.exec(migration);
  await db.exec(migration);
  for (const table of ["user_settings", "group_settings"]) {
    expect((await db.query(`select digest_language from public.${table}`)).rows).toEqual([{ digest_language: "vi" }]);
    await db.exec(`update public.${table} set digest_language = 'en'`);
    await expect(db.exec(`update public.${table} set digest_language = 'fr'`)).rejects.toThrow("digest_language_check");
  }
  await db.close();
});
