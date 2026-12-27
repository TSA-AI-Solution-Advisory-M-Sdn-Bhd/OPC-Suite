import { test, expect, type Page } from "@playwright/test";

/**
 * Authenticated mobile shell tests.
 *
 * Skipped by default — set E2E_USER_EMAIL and E2E_USER_PASSWORD to enable
 * (CI secrets or local .env). These verify the bottom tab bar, drawer search,
 * and that high-density modules render without horizontal overflow on a phone.
 */
const EMAIL = process.env.E2E_USER_EMAIL ?? "";
const PASSWORD = process.env.E2E_USER_PASSWORD ?? "";

test.describe("authenticated mobile dashboard", () => {
  test.skip(!EMAIL || !PASSWORD, "set E2E_USER_EMAIL + E2E_USER_PASSWORD to run");

  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel(/email/i).fill(EMAIL);
    await page.getByLabel(/password/i).fill(PASSWORD);
    await page.getByRole("button", { name: /sign in|log in/i }).click();
    await page.waitForURL(/\/dashboard/);
  });

  test("bottom tab bar is visible on phone viewport", async ({ page }) => {
    const tabBar = page.locator('[data-testid="mobile-tab-bar"]').first();
    await expect(tabBar).toBeVisible();
  });

  test("opening the mobile search drawer works", async ({ page }) => {
    const searchTrigger = page
      .locator('[data-testid="mobile-search-trigger"]')
      .first();
    if (!(await searchTrigger.isVisible().catch(() => false))) test.skip();
    await searchTrigger.tap();
    await expect(
      page.locator('[data-testid="mobile-search-input"]').first(),
    ).toBeVisible();
  });

  const DASHBOARD_PAGES = [
    "/dashboard",
    "/dashboard/contacts",
    "/dashboard/deals",
    "/dashboard/sales-orders",
    "/dashboard/inventory",
    "/dashboard/accounting",
  ];

  for (const path of DASHBOARD_PAGES) {
    test(`${path} has no horizontal overflow on phone`, async ({ page }) => {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.waitForTimeout(500);
      const overflow = await getOverflow(page);
      expect(
        overflow,
        `Horizontal overflow of ${overflow}px on ${path}`,
      ).toBeLessThanOrEqual(2);
    });
  }
});

async function getOverflow(page: Page) {
  return page.evaluate(
    () =>
      Math.max(
        0,
        document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
  );
}
