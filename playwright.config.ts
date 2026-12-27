import { defineConfig, devices } from "@playwright/test";

/**
 * Mobile-focused smoke test config.
 *
 * Tests boot a local Next.js production server (port 3100 to avoid clashing
 * with the dev server on 3000), then exercise public pages on the iPhone 13
 * viewport to catch horizontal-overflow / cramped-layout regressions.
 *
 * Authenticated dashboard tests run only if `E2E_USER_EMAIL` and
 * `E2E_USER_PASSWORD` env vars are set (skipped silently otherwise).
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? "github" : "list",
  timeout: 45_000,
  expect: { timeout: 8_000 },

  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },

  projects: [
    {
      name: "iphone-13",
      use: { ...devices["iPhone 13"] },
    },
    {
      name: "pixel-5",
      use: { ...devices["Pixel 5"] },
    },
    {
      name: "ipad-mini",
      use: { ...devices["iPad Mini"] },
    },
  ],

  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run build && PORT=3100 npx next start -p 3100",
        url: "http://localhost:3100",
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
        stdout: "ignore",
        stderr: "pipe",
      },
});
