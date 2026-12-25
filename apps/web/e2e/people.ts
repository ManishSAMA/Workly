/** Signing in the seeded demo people (`python -m seeds demo`). The API must run with OTP_MOCK_ECHO=true. */
import { type Browser, expect, type Page } from "@playwright/test";

export const PHONES = { hirer: "9000000010", worker: "9000000001", admin: "9000000099" } as const;

/** Opens a new browser window for this person (or a new 10-digit number), signed in and with the terms accepted. */
export async function signedIn(browser: Browser, who: string, viewport?: { width: number; height: number }): Promise<Page> {
  const page = await (await browser.newContext(viewport ? { viewport } : {})).newPage();
  await page.goto("/en/sign-in");
  await page.getByLabel("Mobile number").fill(who in PHONES ? PHONES[who as keyof typeof PHONES] : who);
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByRole("button", { name: /demo code/i }).click();
  await page.waitForURL((u) => !/sign-in|verify-otp/.test(u.pathname));
  const accept = page.getByRole("button", { name: "Accept and continue" });
  const account = page.getByRole("heading", { level: 1 });
  await expect(accept.or(account).first()).toBeVisible();
  if (await accept.isVisible()) {
    await page.getByRole("checkbox").check();
    await accept.click();
    await expect(accept).toBeHidden();
  }
  return page;
}
