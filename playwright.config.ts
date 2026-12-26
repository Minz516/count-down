import { defineConfig, devices } from "@playwright/test";

// Browser tests (accessibility and the password pages) run against a production build served locally. The app only needs
// placeholder Supabase values to render the signed-out screens (login, signup), so no secrets or
// network access to a real project are required, in CI or on a laptop.
const PORT = 3100;

export default defineConfig({
  testDir: "./tests",
  // Only the tests that need a browser and the built app; the others run from playwright.unit.config.ts.
  testMatch: ["**/a11y.spec.ts", "**/*.browser.spec.ts"],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://placeholder.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "placeholder-anon-key",
    },
  },
});
