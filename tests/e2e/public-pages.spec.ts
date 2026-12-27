import { expect, test, type Page } from "@playwright/test";

/**
 * Helper: returns the horizontal-overflow delta in CSS pixels.
 * Allows a 1px rounding tolerance.
 */
async function getOverflow(page: Page): Promise<number> {
  return page.evaluate(() => {
    const doc = document.documentElement;
    return Math.max(0, doc.scrollWidth - doc.clientWidth);
  });
}

const PUBLIC_PAGES = [
  { path: "/", name: "home redirect" },
  { path: "/login", name: "login" },
  { path: "/forgot-password", name: "forgot password" },
];

for (const { path, name } of PUBLIC_PAGES) {
  test(`${name} page has no horizontal overflow on mobile`, async ({ page }) => {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    // networkidle often never settles (Supabase auth calls). Cap the wait.
    await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});

    // Settle web fonts / lazy components.
    await page.waitForTimeout(400);

    const overflow = await getOverflow(page);
    expect(
      overflow,
      `Horizontal overflow of ${overflow}px detected on ${path}`,
    ).toBeLessThanOrEqual(1);
  });
}

test("login page links stay within the viewport", async ({ page }) => {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  const links = page.getByRole("link");
  const count = await links.count();
  for (let i = 0; i < Math.min(count, 6); i++) {
    const el = links.nth(i);
    if (!(await el.isVisible().catch(() => false))) continue;
    const box = await el.boundingBox();
    if (!box) continue;
    expect(box.x).toBeGreaterThanOrEqual(-1);
    expect(box.x + box.width).toBeLessThanOrEqual((viewport?.width ?? 0) + 1);
  }
});
