import type { SupabaseClient } from "@supabase/supabase-js";
import { settingsRepository } from "./settings.repository";
import { sendTestDigest, assertValidWebhook } from "./settings.discord";
import { toUserSettingsDTO, type UserSettingsDTO } from "./settings.dto";
import type { Locale } from "@/lib/i18n";
import type { UserSettingsInput } from "@/types/settings";

export const settingsService = {
  async getSettings(supabase: SupabaseClient, userId: string): Promise<UserSettingsDTO | null> {
    const entity = await settingsRepository.get(supabase, userId);
    return entity ? toUserSettingsDTO(entity) : null;
  },

  async saveSettings(
    supabase: SupabaseClient,
    userId: string,
    input: UserSettingsInput,
  ): Promise<UserSettingsDTO> {
    assertValidWebhook(input.discord_webhook_url);
    return toUserSettingsDTO(await settingsRepository.upsert(supabase, userId, input));
  },

  async sendTestMessage(webhookUrl: string | null, language: Locale): Promise<void> {
    await sendTestDigest(webhookUrl, language);
  },
};
