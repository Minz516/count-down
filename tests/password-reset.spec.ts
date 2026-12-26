import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { authInterface } from "@/modules/auth/auth.interface";

const GOOD = "New-pass1";

/** A Supabase Auth client that answers what the test says and remembers what it was asked. */
function client(answers: { recover?: Error; verify?: Error; update?: Error; signOut?: Error } = {}) {
  const calls: [string, unknown][] = [];
  const reply = (name: string, error?: Error) => async (input: unknown) => {
    calls.push([name, input]);
    return { data: {}, error: error ?? null };
  };
  const auth = {
    resetPasswordForEmail: reply("recover", answers.recover),
    verifyOtp: reply("verify", answers.verify),
    updateUser: reply("update", answers.update),
    signOut: reply("signOut", answers.signOut),
  };
  return { supabase: { auth } as unknown as SupabaseClient, calls };
}

function reset(supabase: SupabaseClient, input: { tokenHash?: string | null; password?: string; confirmPassword?: string } = {}) {
  let linkUsed = false;
  const done = authInterface.resetPassword(supabase, {
    tokenHash: "hash",
    password: GOOD,
    confirmPassword: GOOD,
    ...input,
    onLinkUsed: () => {
      linkUsed = true;
    },
  });
  return { done, linkUsed: () => linkUsed };
}

test.describe("asking for the email", () => {
  test("sends the trimmed address", async () => {
    const { supabase, calls } = client();
    await authInterface.requestPasswordReset(supabase, " me@example.com ");
    expect(calls).toEqual([["recover", "me@example.com"]]);
  });

  test("an empty address is refused before any request", async () => {
    const { supabase, calls } = client();
    await expect(authInterface.requestPasswordReset(supabase, "  ")).rejects.toThrow("Email is required.");
    expect(calls).toEqual([]);
  });

  // Supabase answers this only for an address that has an account, so showing it would tell a stranger.
  test("a second request too soon looks like the first one", async () => {
    const { supabase } = client({ recover: new AuthApiError("only after 40 seconds", 429, "over_email_send_rate_limit") });
    await expect(authInterface.requestPasswordReset(supabase, "me@example.com")).resolves.toBeUndefined();
  });

  // The mail server is only asked for an address that has an account, so its failure would tell too.
  test("a mail server that fails looks like success", async () => {
    const { supabase } = client({ recover: new AuthRetryableFetchError("Error sending recovery email", 500) });
    await expect(authInterface.requestPasswordReset(supabase, "me@example.com")).resolves.toBeUndefined();
  });

  test("a service that is down for everyone is reported", async () => {
    const { supabase } = client({ recover: new AuthRetryableFetchError("Bad gateway", 502) });
    await expect(authInterface.requestPasswordReset(supabase, "me@example.com")).rejects.toMatchObject({ code: "auth_failed" });
  });

  test("too many requests from one place says to wait", async () => {
    const { supabase } = client({ recover: new AuthApiError("limit", 429, "over_request_rate_limit") });
    await expect(authInterface.requestPasswordReset(supabase, "me@example.com")).rejects.toThrow("Too many attempts.");
  });

  test("a lost connection is reported", async () => {
    const { supabase } = client({ recover: new AuthRetryableFetchError("Failed to fetch", 0) });
    await expect(authInterface.requestPasswordReset(supabase, "me@example.com")).rejects.toThrow("Failed to fetch");
  });
});

test.describe("setting the new password", () => {
  test("uses the link, then saves the password", async () => {
    const { supabase, calls } = client();
    const { done, linkUsed } = reset(supabase);
    await done;
    expect(calls).toEqual([
      ["verify", { type: "recovery", token_hash: "hash" }],
      ["update", { password: GOOD }],
    ]);
    expect(linkUsed()).toBe(true);
  });

  test("a weak or mistyped password does not use up the link", async () => {
    const { supabase, calls } = client();
    for (const weak of ["Shor-t1", "no-capital1", "NO-SMALL1", "No-number", "NoSymbol1"]) {
      await expect(reset(supabase, { password: weak, confirmPassword: weak }).done, weak).rejects.toThrow("at least 8 characters");
    }
    await expect(reset(supabase, { confirmPassword: "Other-pass1" }).done).rejects.toThrow("Passwords do not match.");
    expect(calls).toEqual([]);
  });

  test("a second try after the link was accepted goes straight to the password", async () => {
    const { supabase, calls } = client();
    await reset(supabase, { tokenHash: null }).done;
    expect(calls).toEqual([["update", { password: GOOD }]]);
  });

  test("an old or used link has its own error and changes nothing", async () => {
    const { supabase, calls } = client({ verify: new AuthApiError("Email link is invalid or has expired", 403, "otp_expired") });
    const { done, linkUsed } = reset(supabase);
    await expect(done).rejects.toMatchObject({ code: "reset_link_invalid" });
    expect(linkUsed()).toBe(false);
    expect(calls.map(([name]) => name)).toEqual(["verify"]);
  });

  test("a lost connection does not blame the link", async () => {
    const { supabase } = client({ verify: new AuthRetryableFetchError("Failed to fetch", 0) });
    await expect(reset(supabase).done).rejects.toMatchObject({ code: "auth_failed", message: "Failed to fetch" });
  });

  // Supabase ends the other sessions only when the password really changes.
  test("the password the account already has counts as done and still signs out other devices", async () => {
    const { supabase, calls } = client({ update: new AuthApiError("should be different", 422, "same_password") });
    await reset(supabase).done;
    expect(calls.at(-1)).toEqual(["signOut", { scope: "others" }]);
  });

  test("and says so when those devices could not be signed out", async () => {
    const { supabase } = client({
      update: new AuthApiError("should be different", 422, "same_password"),
      signOut: new AuthRetryableFetchError("Failed to fetch", 0),
    });
    await expect(reset(supabase).done).rejects.toThrow("Failed to fetch");
  });

  test("a password the server calls weak can be corrected without a new link", async () => {
    const { supabase } = client({ update: new AuthApiError("weak", 422, "weak_password") });
    const { done, linkUsed } = reset(supabase);
    await expect(done).rejects.toThrow("at least 8 characters");
    expect(linkUsed()).toBe(true);
  });

  test("a session that ended in between asks for a new link", async () => {
    const { supabase } = client({ update: new AuthSessionMissingError() });
    await expect(reset(supabase, { tokenHash: null }).done).rejects.toMatchObject({ code: "reset_link_invalid" });
  });
});

test.describe("signing in after the new password", () => {
  const sessionOf = (id: string) => ({ access_token: `access-${id}`, refresh_token: `refresh-${id}`, user: { id, email: `${id}@example.com` } });
  function browser(current: string | null) {
    const started: unknown[] = [];
    const auth = {
      getSession: async () => ({ data: { session: current && sessionOf(current) }, error: null }),
      setSession: async (tokens: unknown) => {
        started.push(tokens);
        return { error: null };
      },
    };
    return { supabase: { auth } as unknown as SupabaseClient, started };
  }

  for (const current of [null, "alice"]) {
    test(`a browser signed in as ${current ?? "nobody"} enters the account of the link`, async () => {
      const site = browser(current);
      expect(await authInterface.signInAfterReset(site.supabase, browser("alice").supabase)).toEqual({ signedIn: true });
      expect(site.started).toEqual([{ access_token: "access-alice", refresh_token: "refresh-alice" }]);
    });
  }

  test("a browser signed in as someone else keeps that account and names the one that changed", async () => {
    const site = browser("bob");
    expect(await authInterface.signInAfterReset(site.supabase, browser("alice").supabase)).toEqual({
      signedIn: false,
      email: "alice@example.com",
    });
    expect(site.started).toEqual([]);
  });
});
