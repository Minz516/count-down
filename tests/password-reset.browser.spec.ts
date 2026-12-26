import { expect, test, type Page } from "@playwright/test";

// The two password pages in a real browser, against the production build. Supabase is played by
// `mockAuth`, so nothing leaves the machine and no email is sent.

const PASSWORD = "New-pass1";
const LINK = "/reset-password#token_hash=abc123";

type Answer = { status: number; body: object };
const refuse = (status: number, code: string): Answer => ({ status, body: { code, msg: code } });

const USER = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", email: "me@example.com" };
const inOneHour = () => Math.floor(Date.now() / 1000) + 3600;
const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const session = () => ({
  access_token: `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: USER.id, exp: inOneHour() })}.c2ln`,
  refresh_token: "refresh",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: inOneHour(),
  user: USER,
});

/** Answers each Auth path from its list, in order; the last answer repeats. */
async function mockAuth(page: Page, answers: Record<string, Answer[]>) {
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

/** Waits until the page took the secret, so that typing never starts before the form is ready. */
async function openLink(page: Page) {
  await page.goto(LINK);
  await expect(page).toHaveURL(/\/reset-password$/);
}

async function fillPasswords(page: Page, password = PASSWORD, confirm = password) {
  await page.getByLabel("New Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm Password").fill(confirm);
  await page.getByRole("button", { name: "Save password" }).click();
}

test("from the sign-in page to the message that an email is on its way, by keyboard", async ({ page }) => {
  const requests = await mockAuth(page, { recover: [{ status: 200, body: {} }] });
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).focus();
  await page.keyboard.press("Enter");
  await page.waitForURL("**/forgot-password");

  await page.getByLabel("Email Address").fill("me@example.com");
  await page.keyboard.press("Enter");

  const heading = page.getByRole("heading", { name: "Check your email" });
  await expect(heading).toBeFocused();
  await expect(page.getByText("If me@example.com has an account")).toBeVisible();
  expect(requests).toEqual([{ path: "recover", body: expect.objectContaining({ email: "me@example.com" }) }]);

  await page.getByRole("button", { name: "Ask for Another Email" }).click();
  await expect(page.getByLabel("Email Address")).toHaveValue("me@example.com");
});

test("an address that was asked for a moment ago gets the same message", async ({ page }) => {
  await mockAuth(page, { recover: [refuse(429, "over_email_send_rate_limit")] });
  await page.goto("/forgot-password");
  await page.getByLabel("Email Address").fill("me@example.com");
  await page.getByRole("button", { name: "Send link" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
});

test("the secret leaves the address bar at once and does not come back", async ({ page }) => {
  const requests = await mockAuth(page, {});
  await openLink(page);
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.getByRole("button", { name: /Tiếng Việt|Switch/i }).first().click();
  await expect(page.getByRole("heading", { name: "Đặt mật khẩu mới" })).toBeVisible();
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.reload();
  await expect(page).toHaveURL(/\/reset-password$/);
  expect(requests).toEqual([]);
});

test("a password with a mistake is refused here and the link still works after that", async ({ page }) => {
  const requests = await mockAuth(page, { verify: [{ status: 200, body: session() }], user: [{ status: 200, body: USER }] });
  await openLink(page);
  await fillPasswords(page, PASSWORD, "Other-pass1");
  await expect(page.getByText("Passwords do not match.")).toBeVisible();
  expect(requests).toEqual([]);

  // The stand-in session means nothing to the server, so only the request for the home page counts.
  const home = page.waitForRequest((request) => new URL(request.url()).pathname === "/");
  await fillPasswords(page);
  await expect.poll(() => requests.map((request) => request.path).slice(0, 2)).toEqual(["verify", "user"]);
  expect(requests[0].body).toMatchObject({ type: "recovery", token_hash: "abc123" });
  expect(requests[1].body).toMatchObject({ password: PASSWORD });
  await home;
});

test("when only saving fails, trying again does not use the link a second time", async ({ page }) => {
  const requests = await mockAuth(page, {
    verify: [{ status: 200, body: session() }],
    user: [refuse(422, "weak_password"), { status: 200, body: USER }],
  });
  await openLink(page);
  await fillPasswords(page);
  await expect(page.getByText(/Password must be at least 8 characters/)).toBeVisible();
  await fillPasswords(page, "Better-pass2");
  await expect.poll(() => requests.map((request) => request.path).slice(0, 3)).toEqual(["verify", "user", "user"]);
});

test("an old link offers a new one, and a new link opened in the same tab works", async ({ page }) => {
  const requests = await mockAuth(page, { verify: [refuse(403, "otp_expired")] });
  await openLink(page);
  await fillPasswords(page);
  await expect(page.getByRole("heading", { name: "This link no longer works" })).toBeFocused();
  await expect(page.getByRole("link", { name: "Get a new link" })).toHaveAttribute("href", "/forgot-password");

  await page.evaluate(() => {
    window.location.hash = "token_hash=second";
  });
  await expect(page.getByRole("heading", { name: "Set a new password" })).toBeVisible();
  await fillPasswords(page);
  await expect.poll(() => requests.at(-1)?.body).toMatchObject({ token_hash: "second" });
});

test("the skip link does not throw away a link that was accepted", async ({ page }) => {
  await mockAuth(page, { verify: [{ status: 200, body: session() }], user: [refuse(422, "weak_password")] });
  await openLink(page);
  await fillPasswords(page);
  await expect(page.getByText(/Password must be at least 8 characters/)).toBeVisible();
  await page.getByRole("link", { name: "Skip to Main Content" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
  await expect(page.getByRole("heading", { name: "Set a new password" })).toBeVisible();
});

for (const path of ["/login", "/forgot-password", "/reset-password", LINK]) {
  test(`${path} fits a 320 px phone in Vietnamese`, async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "lang", value: "vi", url: baseURL! }]);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 2 })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "vi");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("the page without a link says so", async ({ page }) => {
  await page.goto("/reset-password");
  await expect(page.getByRole("heading", { name: "This link no longer works" })).toBeVisible();
});

test("signing up with an address that has an account says so and keeps the form", async ({ page }) => {
  await mockAuth(page, { signup: [{ status: 200, body: { ...USER, identities: [] } }] });
  await page.goto("/signup");
  await page.getByLabel("Username").fill("alice");
  await page.getByLabel("Email").fill(USER.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign Up" }).click();
  await expect(page.getByText("That email is already in use. Sign in or reset your password instead.")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(USER.email);
  await expect(page.getByText("Check your email")).toHaveCount(0);
});
