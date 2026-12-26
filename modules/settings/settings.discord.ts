import { AppError, ValidationError } from "@/modules/shared/errors";
import {
  buildTestMessage,
  type DigestLanguage,
  type DiscordMessage,
} from "@/supabase/functions/daily-digest/message";

const WEBHOOK_URL_PATTERN = /^https:\/\/(discord|discordapp)\.com\/api\/webhooks\//;

/** The field is optional - only validate the shape when one is actually set.
 * Shared by both `settings.service.ts` (personal) and the group settings
 * service, so the two never validate against diverging patterns. */
export function assertValidWebhook(url: string | null): void {
  if (!url) return;
  if (!WEBHOOK_URL_PATTERN.test(url)) {
    throw new ValidationError("That doesn't look like a Discord webhook URL.");
  }
}

/**
 * Posts a message to a Discord webhook. Runs client-side - Discord
 * webhooks accept cross-origin POSTs, so the Settings page's "Send test
 * message" button can call this directly with no backend involved.
 *
 * The scheduled daily digest (supabase/functions/daily-digest/) needs the same
 * request but runs in a separately-deployed Deno function that can't import
 * this Next.js module, so it has its own ~5-line inline copy. What the message
 * looks like is shared: both build it with daily-digest/message.ts.
 */
export async function postDiscordMessage(webhookUrl: string, message: DiscordMessage): Promise<void> {
  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(message),
  });

  if (!response.ok) {
    throw new AppError("discord_failed", `Discord rejected the message (status ${response.status}).`);
  }
}

/** Sends a sample digest, for the "Send Test Message" button of a user or (with `groupName`) a group. */
export async function sendTestDigest(
  webhookUrl: string | null,
  language: DigestLanguage,
  groupName?: string,
): Promise<void> {
  if (!webhookUrl) {
    throw new ValidationError("Add a webhook URL first.");
  }
  assertValidWebhook(webhookUrl);
  await postDiscordMessage(webhookUrl, buildTestMessage(language, groupName));
}
