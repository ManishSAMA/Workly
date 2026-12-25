/**
 * The product in one test: an instant job from posting to the two reviews, with a hirer and a
 * worker in two browser windows. Needs the API with demo data (see people.ts); runs once, not
 * per screen size, because both people would get in the way of a second copy.
 */
import path from "node:path";
import { expect, test } from "@playwright/test";
import { signedIn } from "./people";

const PHOTO = path.join(__dirname, "../public/icons/icon-512.png");

test("an instant job from posting to reviews", async ({ browser }, info) => {
  test.skip(info.project.name !== "laptop-1440", "one copy is enough");
  test.setTimeout(90_000);
  const [hirer, worker] = await Promise.all([signedIn(browser, "hirer"), signedIn(browser, "worker", { width: 390, height: 844 })]);
  const title = `Kitchen tap leaking ${Date.now() % 100000}`;

  await test.step("the hirer posts", async () => {
    await hirer.goto("/en/hire/jobs/new");
    await hirer.getByLabel("Title").fill(title);
    await hirer.getByLabel("Trade").selectOption({ label: "Plumber" });
    await hirer.getByLabel("Pay (₹)").fill("800");
    await hirer.getByLabel(/^Address/).fill("House 12, Lane 3");
    await hirer.getByRole("button", { name: "Find a worker now" }).click();
    await expect(hirer.getByRole("heading", { level: 1, name: title })).toBeVisible();
  });

  await test.step("the worker accepts", async () => {
    await worker.goto("/en/worker/dashboard");
    await expect(worker.getByText(title).first()).toBeVisible();
    await worker.getByRole("article").or(worker.locator("li")).filter({ hasText: title }).getByRole("button", { name: "Accept job" }).first().click();
    await expect(worker.getByText("You got the job!")).toBeVisible();
    await worker.goto("/en/worker/assignments");
    await worker.getByRole("link", { name: new RegExp(title) }).first().click();
    await expect(worker.getByText("House 12, Lane 3")).toBeVisible();
  });

  await test.step("the start code proves who came", async () => {
    await hirer.goto("/en/hire/assignments");
    await hirer.getByRole("link", { name: new RegExp(title) }).first().click();
    const code = (await hirer.getByText(/^\d{6}$/).textContent()) ?? "";
    await worker.getByLabel("Start code from the hirer").fill(code);
    await worker.getByRole("button", { name: "Start work" }).click();
    await expect(worker.getByRole("heading", { name: "Finished? Hand it in" })).toBeVisible();
  });

  await test.step("the worker hands in, the hirer confirms", async () => {
    await worker.locator('input[type="file"]').setInputFiles(PHOTO);
    await worker.getByLabel("What did you do?").fill("New washer, no more leak");
    await worker.getByLabel("The hirer paid me").check();
    await worker.getByRole("button", { name: "Hand in the work" }).click();
    await expect(worker.getByText(/You handed the work in/)).toBeVisible();
    await hirer.reload();
    await expect(hirer.getByText("New washer, no more leak")).toBeVisible();
    await hirer.getByRole("button", { name: "Yes, the work is done" }).click();
  });

  await test.step("both rate each other", async () => {
    await worker.reload();
    for (const page of [hirer, worker]) {
      await page.getByRole("radio", { name: "5 stars" }).check({ force: true });
      await page.getByRole("button", { name: "Send review" }).click();
      await expect(page.getByText(/You gave .* 5\/5/)).toBeVisible();
    }
  });
});
