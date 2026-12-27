import { expect, test } from "@playwright/test";

test("the pages are found from sign-in, link to each other and change language", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
  await expect(page).toHaveTitle("Privacy - Countdown");
  await expect(page.getByRole("link", { name: "tempity516@gmail.com" })).toHaveAttribute("href", "mailto:tempity516@gmail.com");

  await page.getByRole("link", { name: "Support" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Support" })).toBeVisible();
  await page.getByRole("button", { name: /Vietnamese|Tiếng Việt/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Hỗ trợ" })).toBeVisible();
});

test("the app can open a page in Vietnamese", async ({ page }) => {
  await page.goto("/privacy?lang=vi");
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "vi");
  await expect(page.getByRole("heading", { level: 1, name: "Quyền riêng tư" })).toBeVisible();
});
