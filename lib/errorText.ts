import { AppError } from "@/modules/shared/errors";
import type { MessageKey, TFunction } from "@/lib/i18n";

/** What browsers call a request that never arrived: Chrome, Firefox, Safari, Node. */
const NOT_SENT = /failed to fetch|networkerror|load failed|fetch failed/i;

/** Codes whose message was written by the database or the file store, not for the person reading it. */
const INTERNAL_CODES = new Set(["database_error", "avatar_upload_failed"]);

/**
 * The sentence to show for a caught error. Messages written for people (validation, sign-in, Discord)
 * are translated and shown; a lost connection gets its own advice; everything else becomes `fallback`,
 * so no database or JavaScript text ever reaches the screen.
 */
export function errorText(error: unknown, t: TFunction, fallback: MessageKey = "error.generic"): string {
  const message = error instanceof Error ? error.message : "";
  if (NOT_SENT.test(message)) return t("error.network");
  if (!(error instanceof AppError) || INTERNAL_CODES.has(error.code)) return t(fallback);
  // Supabase Auth passes on what its own database said, e.g. "Database error saving new user".
  return /^database error/i.test(message) ? t(fallback) : t.text(message);
}
