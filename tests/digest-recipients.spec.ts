import { expect, test } from "@playwright/test";
import { resolveRecipients, type RecipientClient } from "../supabase/functions/daily-digest/recipients";

/** Notes what was asked and gives one answer. */
function client(answer: Awaited<ReturnType<RecipientClient["rpc"]>>) {
  const calls: unknown[] = [];
  const supabase: RecipientClient = {
    rpc: async (name, args) => {
      calls.push([name, args]);
      return answer;
    },
  };
  return { supabase, calls };
}

test("for a group event the database says who, because it knows who blocked whom", async () => {
  const { supabase, calls } = client({ data: ["ha", "ba"], error: null });
  expect(await resolveRecipients(supabase, { id: "e", user_id: "ha", group_id: "g" })).toEqual(["ha", "ba"]);
  expect(calls).toEqual([["notification_recipients", { p_event_id: "e" }]]);
});

test("a personal event is for its owner, without asking", async () => {
  const { supabase, calls } = client({ data: null, error: null });
  expect(await resolveRecipients(supabase, { id: "e", user_id: "ha", group_id: null })).toEqual(["ha"]);
  expect(calls).toEqual([]);
});

test("when the database refuses, nobody is guessed", async () => {
  const { supabase } = client({ data: null, error: { message: "no" } });
  await expect(resolveRecipients(supabase, { id: "e", user_id: "ha", group_id: "g" })).rejects.toThrow("no");
});
