import type { SupabaseClient } from "@supabase/supabase-js";
import { groupSettingsRepository } from "./group-settings.repository";
import { toGroupSettingsDTO, type GroupSettingsDTO } from "./groups.dto";
import { sendTestDigest, assertValidWebhook } from "@/modules/settings/settings.interface";
import type { Locale } from "@/lib/i18n";
import type { GroupSettingsInput } from "@/types/group";

export const groupSettingsService = {
  async getSettings(supabase: SupabaseClient, groupId: string): Promise<GroupSettingsDTO | null> {
    const entity = await groupSettingsRepository.get(supabase, groupId);
    return entity ? toGroupSettingsDTO(entity) : null;
  },

  async saveSettings(
    supabase: SupabaseClient,
    groupId: string,
    input: GroupSettingsInput,
  ): Promise<GroupSettingsDTO> {
    assertValidWebhook(input.discord_webhook_url);
    return toGroupSettingsDTO(await groupSettingsRepository.upsert(supabase, groupId, input));
  },

  async sendTestMessage(webhookUrl: string | null, language: Locale, groupName: string): Promise<void> {
    await sendTestDigest(webhookUrl, language, groupName);
  },
};
