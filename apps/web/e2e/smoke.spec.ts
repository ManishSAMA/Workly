/**
 * Smoke test: the landing page and the worker dashboard render on every viewport in
 * playwright.config.ts. Run against a running app: `npm run build && npm start`, then `npm run e2e`.
 * (Install browsers once: npx playwright install chromium)
 */
import { expect, test } from "@playwright/test";

test("landing page shows the two main actions", async ({ page }) => {
  await page.goto("/en");
  await expect(page.getByRole("link", { name: "I want work" })).toBeVisible();
  await expect(page.getByRole("link", { name: "I want to hire" })).toBeVisible();
});

test("worker dashboard has navigation on every screen size", async ({ page }) => {
  await page.goto("/en/worker/dashboard");
  await expect(page.getByRole("navigation", { name: "Main navigation" }).first()).toBeVisible();
});
