import type { Page } from "@playwright/test";

// Supabase Auth, played for the browser tests: nothing leaves the machine and no email is sent.

export type Answer = { status: number; body: object };
export const refuse = (status: number, code: string): Answer => ({ status, body: { code, msg: code } });

export const USER = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", email: "me@example.com" };
const inOneHour = () => Math.floor(Date.now() / 1000) + 3600;
const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
export const session = () => ({
  access_token: `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: USER.id, exp: inOneHour() })}.c2ln`,
  refresh_token: "refresh",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: inOneHour(),
  user: USER,
});

/** Answers each Auth path from its list, in order; the last answer repeats. */
export async function mockAuth(page: Page, answers: Record<string, Answer[]>) {
  const requests: { path: string; body: Record<string, unknown> }[] = [];
  await page.route("**/auth/v1/**", async (route) => {
    const request = route.request();
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*",
      // The client reads the error code only from an answer that names this version.
      "access-control-expose-headers": "*", "x-supabase-api-version": "2024-01-01" };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const path = new URL(request.url()).pathname.replace(/.*\/auth\/v1\//, "");
    requests.push({ path, body: request.postDataJSON() ?? {} });
    const list = answers[path] ?? [refuse(500, "unexpected_failure")];
    const answer = list.length > 1 ? list.shift()! : list[0];
    return route.fulfill({ status: answer.status, headers, json: answer.body });
  });
  return requests;
}
