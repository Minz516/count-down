import { FunctionsFetchError, FunctionsHttpError, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { authInterface } from "@/modules/auth/auth.interface";
import { handleSignIn, type PasswordResult, type SignInDeps } from "../supabase/functions/username-sign-in/handler";

const EMAIL = "alice@example.com";
const TOKENS = { access_token: "access", refresh_token: "refresh" };

function post(body: unknown): Request {
  return new Request("https://example.test/username-sign-in", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function deps(result: PasswordResult = TOKENS, email: string | null = EMAIL) {
  const checked: string[][] = [];
  const value: SignInDeps = {
    findEmail: async () => ({ email }),
    checkPassword: async (...args) => {
      checked.push(args);
      return result;
    },
  };
  return { value, checked };
}

test.describe("username-sign-in function", () => {
  test("a right password returns the two tokens and nothing else", async () => {
    const fake = deps({ ...TOKENS, user: { email: EMAIL } } as PasswordResult);
    const response = await handleSignIn(post({ username: " alice ", password: " p " }), fake.value);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(TOKENS);
    expect(fake.checked).toEqual([[EMAIL, " p "]]);
  });

  test("an unknown name and a wrong password get the same answer", async () => {
    const unknown = await handleSignIn(post({ username: "nobody", password: "x" }), deps(TOKENS, null).value);
    const wrong = await handleSignIn(post({ username: "alice", password: "x" }), deps("invalid").value);
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(await unknown.text()).toBe(await wrong.text());
  });

  test("no refusal contains the email", async () => {
    for (const [result, status] of [["invalid", 401], ["email_not_confirmed", 403], ["rate_limited", 429]] as const) {
      const response = await handleSignIn(post({ username: "alice", password: "x" }), deps(result).value);
      expect(response.status).toBe(status);
      expect(await response.text()).not.toContain(EMAIL);
    }
  });

  test("too many attempts stop before the password is checked", async () => {
    const fake = deps();
    fake.value.findEmail = async () => "rate_limited";
    expect((await handleSignIn(post({ username: "alice", password: "x" }), fake.value)).status).toBe(429);
    expect(fake.checked).toEqual([]);
  });

  test("a failure inside is not explained to the caller", async () => {
    const fake = deps();
    fake.value.findEmail = async () => {
      throw new Error(`secret detail about ${EMAIL}`);
    };
    const response = await handleSignIn(post({ username: "alice", password: "x" }), fake.value);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "server_error" });
  });

  for (const [name, body] of [
    ["text that is not JSON", "nope"],
    ["null", null],
    ["a missing password", { username: "alice" }],
    ["an empty name", { username: "  ", password: "x" }],
    ["a name that is not text", { username: { a: 1 }, password: "x" }],
    ["a very long name", { username: "a".repeat(201), password: "x" }],
  ] as const) {
    test(`refuses ${name}`, async () => {
      const fake = deps();
      expect((await handleSignIn(post(body), fake.value)).status).toBe(400);
      expect(fake.checked).toEqual([]);
    });
  }

  test("answers the browser's preflight and refuses GET", async () => {
    const url = "https://example.test/username-sign-in";
    const preflight = await handleSignIn(new Request(url, { method: "OPTIONS" }), deps().value);
    expect(preflight.status).toBe(204);
    for (const header of ["authorization", "x-client-info", "apikey", "content-type", "x-region"]) {
      expect(preflight.headers.get("Access-Control-Allow-Headers")).toContain(header);
    }
    expect((await handleSignIn(new Request(url), deps().value)).status).toBe(405);
  });
});

test.describe("signing in on the site", () => {
  function fakeClient(answer: { data: unknown; error: unknown }) {
    const calls: { name: string; args: unknown }[] = [];
    const record = (name: string, value: unknown) => async (args: unknown, options?: unknown) => {
      calls.push({ name, args: options ? [args, options] : args });
      return value;
    };
    const client = {
      functions: { invoke: record("invoke", answer) },
      auth: { setSession: record("setSession", { error: null }), signInWithPassword: record("password", { error: null }) },
    };
    return { client: client as unknown as SupabaseClient, calls };
  }
  const refused = (status: number) => ({
    data: null,
    error: new FunctionsHttpError(new Response("{}", { status })),
  });

  test("a username goes to the function and its tokens become the session", async () => {
    const { client, calls } = fakeClient({ data: TOKENS, error: null });
    await authInterface.signInWithIdentifier(client, " alice ", "secret");
    expect(calls).toEqual([
      { name: "invoke", args: ["username-sign-in", { body: { username: "alice", password: "secret" }, region: "ap-southeast-1" }] },
      { name: "setSession", args: TOKENS },
    ]);
  });

  test("an email goes straight to Supabase Auth", async () => {
    const { client, calls } = fakeClient({ data: null, error: null });
    await authInterface.signInWithIdentifier(client, EMAIL, "secret");
    expect(calls).toEqual([{ name: "password", args: { email: EMAIL, password: "secret" } }]);
  });

  for (const [status, message] of [
    [401, "Invalid username/email or password."],
    [403, "Your email is not confirmed yet."],
    [429, "Too many attempts. Please wait a few minutes and try again."],
  ] as const) {
    test(`status ${status} is explained and no session is set`, async () => {
      const { client, calls } = fakeClient(refused(status));
      await expect(authInterface.signInWithIdentifier(client, "alice", "x")).rejects.toThrow(message);
      expect(calls.map((call) => call.name)).toEqual(["invoke"]);
    });
  }

  test("a lost connection and a broken function are told apart", async () => {
    const offline = fakeClient({ data: null, error: new FunctionsFetchError(new Error("x")) });
    await expect(authInterface.signInWithIdentifier(offline.client, "alice", "x")).rejects.toMatchObject({
      code: "network_error",
    });
    await expect(authInterface.signInWithIdentifier(fakeClient(refused(500)).client, "alice", "x")).rejects.toMatchObject({
      code: "database_error",
    });
  });
});
