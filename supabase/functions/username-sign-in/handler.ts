// The request and response rules of the username-sign-in function, without Deno or Supabase in them,
// so that tests/username-sign-in.spec.ts can run them in Node.

export interface SessionTokens {
  access_token: string;
  refresh_token: string;
}

export type PasswordResult = SessionTokens | "invalid" | "email_not_confirmed" | "rate_limited";

export interface SignInDeps {
  /** The email of a username, null when nobody has it, "rate_limited" after too many attempts. */
  findEmail(username: string): Promise<{ email: string | null } | "rate_limited">;
  checkPassword(email: string, password: string): Promise<PasswordResult>;
}

// Sessions travel in the body, never in cookies, so any origin may call this, as with Supabase Auth.
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-region",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const MAX_LENGTH = 200;

function reply(status: number, body: object): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function isUsable(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "" && value.length <= MAX_LENGTH;
}

async function readBody(request: Request): Promise<{ username: string; password: string } | null> {
  try {
    const body = await request.json();
    if (!isUsable(body?.username) || !isUsable(body?.password)) return null;
    return { username: body.username.trim(), password: body.password };
  } catch {
    return null;
  }
}

/** Never says whether the username exists, and never puts an email in an answer of its own. */
export async function handleSignIn(request: Request, deps: SignInDeps): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (request.method !== "POST") return reply(405, { error: "method_not_allowed" });

  const input = await readBody(request);
  if (!input) return reply(400, { error: "invalid_request" });

  try {
    const found = await deps.findEmail(input.username);
    if (found === "rate_limited") return reply(429, { error: "rate_limited" });
    if (!found.email) return reply(401, { error: "invalid_credentials" });

    const result = await deps.checkPassword(found.email, input.password);
    if (result === "invalid") return reply(401, { error: "invalid_credentials" });
    if (result === "email_not_confirmed") return reply(403, { error: "email_not_confirmed" });
    if (result === "rate_limited") return reply(429, { error: "rate_limited" });
    return reply(200, { access_token: result.access_token, refresh_token: result.refresh_token });
  } catch (error) {
    console.error("username-sign-in failed:", error instanceof Error ? error.message : String(error));
    return reply(500, { error: "server_error" });
  }
}
