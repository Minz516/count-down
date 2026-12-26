import { defineConfig } from "@playwright/test";

// Fast config for tests that need no browser and no running app: SQL tests on PGlite, the MCP route and
// proxy tests, scrub tests and fake-client unit tests. `npm run test:unit` works on a fresh checkout
// without a production build. The browser tests (they need a built, running app) stay on the main
// config. CI runs these in backend.yml and the browser tests in frontend.yml.
export default defineConfig({
  testDir: "./tests",
  testIgnore: ["**/a11y.spec.ts", "**/*.browser.spec.ts"],
  fullyParallel: true,
  reporter: "list",
});
