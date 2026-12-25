/**
 * Public pages on every screen size in playwright.config.ts. They need no API.
 * Run against a running app: `npm run build && npm start`, then `npm run e2e`.
 */
import { expect, test } from "@playwright/test";

for (const path of ["/en", "/hi", "/en/register", "/en/sign-in", "/en/policies/privacy", "/en/policies/terms"]) {
  test(`${path} has one heading, no errors and fits the screen`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

test("the landing page leads to work and to hiring", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator('main a[href*="/hire"]').first()).toBeVisible();
  await expect(page.locator('main a[href*="/worker"]').first()).toBeVisible();
});

test("an unknown policy is a 404", async ({ page }) => {
  expect((await page.goto("/en/policies/nothing"))?.status()).toBe(404);
});
