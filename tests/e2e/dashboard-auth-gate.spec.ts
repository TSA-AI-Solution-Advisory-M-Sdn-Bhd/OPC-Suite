import { test, expect } from "@playwright/test";

/**
 * Dashboard auth gate: hitting /dashboard while signed out should NEVER show
 * a broken horizontally-scrolling page — it should redirect to /login. This
 * is a cheap regression guard for the auth middleware + the mobile shell.
 */
test("dashboard redirects to /login on mobile when signed out", async ({ page }) => {
  await page.goto("/dashboard", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle").catch(() => {});
  await expect(page).toHaveURL(/\/login(\?|$)/);
  const overflow = await page.evaluate(
    () =>
      Math.max(
        0,
        document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
  );
  expect(overflow).toBeLessThanOrEqual(1);
});
