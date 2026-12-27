import { expect, test } from "@playwright/test";
import { mayStart } from "@/supabase/functions/daily-digest/access";
import { isDiscordWebhook } from "@/supabase/functions/daily-digest/message";

test("the daily job only starts with its secret, and never when none was set", () => {
  expect(mayStart("right", "right")).toBe(true);
  for (const given of ["wrong", "", null]) expect(mayStart(given, "right"), String(given)).toBe(false);
  for (const secret of [undefined, ""]) {
    for (const given of ["anything", "", null]) expect(mayStart(given, secret), String(given)).toBe(false);
  }
});

test("a digest only goes to Discord", () => {
  for (const host of ["discord.com", "discordapp.com"]) expect(isDiscordWebhook(`https://${host}/api/webhooks/1/x`)).toBe(true);
  for (const url of [
    "http://discord.com/api/webhooks/1/x",
    "https://discord.com.example.com/api/webhooks/1/x",
    "https://discord.com@example.com/api/webhooks/1/x",
    "https://example.com/#https://discord.com/api/webhooks/1/x",
    "https://discord.com/login",
    "",
  ]) {
    expect(isDiscordWebhook(url), url).toBe(false);
  }
});
