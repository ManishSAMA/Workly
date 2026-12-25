// Playwright end-to-end tests. Viewports from SAD §12.9: low-end Android, iPhone, tablet, laptop.
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  // PLAYWRIGHT_CHROMIUM: path of an installed Chromium, when Playwright has not downloaded its own.
  use: { actionTimeout: 10_000, baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000", trace: "retain-on-failure", launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM } },
  projects: [
    { name: "android-360", use: { viewport: { width: 360, height: 800 } } },
    { name: "iphone-390", use: { viewport: { width: 390, height: 844 } } },
    { name: "tablet-768", use: { viewport: { width: 768, height: 1024 } } },
    { name: "laptop-1440", use: { viewport: { width: 1440, height: 900 } } },
  ],
});
