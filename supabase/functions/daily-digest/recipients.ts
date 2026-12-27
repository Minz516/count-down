/** As much of the Supabase client as this needs, so that tests/digest-recipients.spec.ts can run it in Node. */
export interface RecipientClient {
  rpc(
    name: "notification_recipients",
    args: { p_event_id: string },
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

/** Personal event -> just its owner; group event -> every member, not just whoever
 * created it, except members who blocked the person who did. That rule is SQL
 * (supabase/migrations/20261227100000_block_users.sql), next to the one for reading events. */
export async function resolveRecipients(
  supabase: RecipientClient,
  event: { id: string; user_id: string; group_id: string | null },
): Promise<string[]> {
  if (!event.group_id) return [event.user_id];

  const { data, error } = await supabase.rpc("notification_recipients", { p_event_id: event.id });
  if (error) throw new Error(`Reading notification_recipients failed: ${error.message}`);
  return (data ?? []) as string[];
}
