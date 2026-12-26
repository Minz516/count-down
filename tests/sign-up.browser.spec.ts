import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { mockAuth, refuse, session, USER } from "./mock-auth";

// Signing up with the code from the email, in a real browser against the production build.

const NEW_USER = { ...USER, identities: [{ provider: "email" }] };
const signedUp = { status: 200, body: NEW_USER };
const signedIn = () => ({ status: 200, body: session() });

async function signUp(page: Page) {
  await page.goto("/signup");
  await page.getByLabel("Username").fill("alice");
  await page.getByLabel("Email Address").fill("me@example.com");
  await page.getByLabel("Password", { exact: true }).fill("New-pass1");
  await page.getByLabel("Confirm Password").fill("New-pass1");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeFocused();
}

const code = (page: Page) => page.getByLabel("Code From the Email");

test("a wrong code can be corrected, and the right one signs the person in", async ({ page }) => {
  const requests = await mockAuth(page, { signup: [signedUp], verify: [refuse(403, "otp_expired"), signedIn()] });
  await signUp(page);
  await expect(page.getByText("We sent a code to me@example.com.")).toBeVisible();

  await code(page).fill("111111");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "wrong or has expired" })).toBeVisible();

  await code(page).fill(" 123 456 ");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await page.context().cookies()).some(({ name }) => name.includes("auth-token"))).toBe(true);
  expect(requests.filter(({ path }) => path === "verify").map(({ body }) => body)).toEqual([
    expect.objectContaining({ type: "email", email: "me@example.com", token: "111111" }),
    expect.objectContaining({ type: "email", email: "me@example.com", token: "123456" }),
  ]);
});

test("a new code can be asked for, but not twice in a minute", async ({ page }) => {
  const requests = await mockAuth(page, {
    signup: [signedUp],
    resend: [{ status: 200, body: {} }, refuse(429, "over_email_send_rate_limit")],
  });
  await signUp(page);
  const again = page.getByRole("button", { name: "Send a New Code" });
  await again.click();
  await expect(page.getByRole("status").filter({ hasText: "A new code is on its way" })).toBeVisible();
  await again.click();
  await expect(page.getByRole("alert").filter({ hasText: "less than a minute ago" })).toBeVisible();
  expect(requests.at(-1)).toEqual({
    path: "resend",
    body: expect.objectContaining({ type: "signup", email: "me@example.com" }),
  });
});

test("somebody who left before typing the code gets a new one when signing in", async ({ page }) => {
  const requests = await mockAuth(page, {
    token: [refuse(400, "email_not_confirmed")],
    resend: [{ status: 200, body: {} }],
  });
  await page.goto("/login");
  await page.getByLabel("Username or Email").fill("me@example.com");
  await page.getByLabel("Password", { exact: true }).fill("New-pass1");
  await page.keyboard.press("Enter");
  await expect(code(page)).toBeVisible();
  expect(requests.map(({ path }) => path)).toEqual(["token", "resend"]);

  await page.getByRole("button", { name: "Back to Sign In" }).click();
  await expect(page.getByLabel("Username or Email")).toHaveValue("me@example.com");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`the code step has no WCAG A/AA violations on a phone (${colorScheme})`, async ({ browser }) => {
    const context = await browser.newContext({ colorScheme, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await mockAuth(page, { signup: [signedUp], verify: [refuse(403, "otp_expired")] });
    await signUp(page);
    await code(page).fill("1");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert").filter({ hasText: "wrong or has expired" })).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map(({ id, help }) => `${id}: ${help}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: test.info().outputPath("code.png") });
    await context.close();
  });
}
