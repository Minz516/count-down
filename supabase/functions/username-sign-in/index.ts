// Deno Edge Function: signs in with a username and a password. Deployed separately from the site, and
// open to people without a session because that is who signs in:
//   supabase functions deploy username-sign-in --no-verify-jwt
//
// It holds the second exception to the anon-key-only rule (see daily-digest/index.ts): only the
// service role may turn a username into an email, and that email stays in here.
//
// Two plain requests instead of supabase-js: somebody is waiting for the answer, and loading the
// library made every cold start noticeably slower.
import { handleSignIn, type SignInDeps } from "./handler.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;

function post(path: string, key: string, body: object): Promise<Response> {
  return fetch(`${SUPABASE_URL}${path}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const deps: SignInDeps = {
  async findEmail(username) {
    const response = await post(
      "/rest/v1/rpc/email_for_username_sign_in",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { p_username: username },
    );
    const body = await response.json();
    if (response.ok) return { email: body };
    if (body?.message === "Too many sign-in attempts") return "rate_limited";
    throw new Error(`Looking up the username failed: ${response.status} ${body?.code}`);
  },

  async checkPassword(email, password) {
    const response = await post("/auth/v1/token?grant_type=password", Deno.env.get("SUPABASE_ANON_KEY")!, {
      email,
      password,
    });
    const body = await response.json();
    if (response.ok) return body;
    if (response.status === 429) return "rate_limited";
    if (body?.error_code === "invalid_credentials") return "invalid";
    if (body?.error_code === "email_not_confirmed") return "email_not_confirmed";
    throw new Error(`Supabase Auth refused the sign-in: ${response.status} ${body?.error_code}`);
  },
};

Deno.serve((request) => handleSignIn(request, deps));
