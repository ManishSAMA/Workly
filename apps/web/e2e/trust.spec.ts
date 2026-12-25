/** A new worker sets up a profile, applies to a new hirer's job, is turned down, reports the job, and an admin answers. Needs the API with demo data. */
import { expect, test } from "@playwright/test";
import { signedIn } from "./people";

test("set up a profile, apply, report, and get an answer", async ({ browser }, info) => {
  test.skip(info.project.name !== "laptop-1440", "one copy is enough");
  test.setTimeout(90_000);
  const phone = `98${String(Date.now()).slice(-8)}`;
  const name = "Sunil Painter";
  const title = `Paint two rooms ${phone.slice(-5)}`;
  const [hirer, admin, worker] = await Promise.all([
    signedIn(browser, `97${phone.slice(2)}`),
    signedIn(browser, "admin"),
    signedIn(browser, phone, { width: 390, height: 844 }),
  ]);

  await test.step("three steps to a published profile", async () => {
    await worker.goto("/en/worker/onboarding");
    await worker.getByLabel("Your name").fill(name);
    await worker.getByRole("button", { name: "Start my profile" }).click();
    await worker.getByRole("button", { name: "Next" }).click();
    await worker.getByLabel("Trade").selectOption({ label: "Painter" });
    await worker.getByRole("button", { name: "Next" }).click();
    await worker.getByRole("button", { name: "Publish and go on duty" }).click();
    await expect(worker.getByRole("heading", { name: "You are live" })).toBeVisible();
  });

  await test.step("the hirer posts a project job", async () => {
    await hirer.goto("/en/hire/jobs/new");
    await hirer.getByLabel("Your name").fill("Meera");
    await hirer.getByRole("button", { name: "Start hiring" }).click();
    await hirer.getByLabel("What kind of work?").selectOption("PROJECT");
    await hirer.getByLabel("Title").fill(title);
    await hirer.getByLabel("Trade").selectOption({ label: "Painter" });
    await hirer.getByLabel("Pay (₹)").fill("900");
    const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 16);
    await hirer.getByLabel("Start").fill(tomorrow);
    await hirer.getByRole("button", { name: "Post job" }).click();
    await expect(hirer.getByRole("heading", { level: 1, name: title })).toBeVisible();
  });

  await test.step("the worker applies and is turned down", async () => {
    await worker.goto("/en/worker/jobs");
    await worker.getByRole("link", { name: new RegExp(title) }).first().click();
    await worker.getByLabel(/Message to the hirer/).fill("I have done this for 5 years");
    await worker.getByRole("button", { name: "Apply" }).click();
    await expect(worker.getByText(/The hirer has your application/).first()).toBeVisible();
    await hirer.reload();
    await expect(hirer.getByText("I have done this for 5 years")).toBeVisible();
    await hirer.getByRole("button", { name: "Not this time" }).click();
    await hirer.getByRole("dialog").getByRole("button", { name: "Not this time" }).click();
    await expect(hirer.getByText("We told them it is not this time.")).toBeVisible();
  });

  await test.step("the worker reports the job", async () => {
    await worker.getByRole("button", { name: "Report" }).click();
    await worker.getByLabel("What happened?").selectOption("FAKE_JOB");
    await worker.getByLabel("Tell us more").fill(`${title}: the hirer asked me for money first.`);
    await worker.getByRole("button", { name: "Send report" }).click();
    await expect(worker.getByText(/Report sent/)).toBeVisible();
  });

  await test.step("the admin answers, the worker reads it", async () => {
    await admin.goto("/en/admin/reports");
    await admin.getByRole("link", { name: new RegExp(title) }).first().click();
    await admin.getByLabel("Decision").selectOption("JOB_SUSPENDED");
    await admin.getByLabel("Reason").fill("Asking workers for money is not allowed.");
    await admin.getByRole("button", { name: "Close the report" }).click();
    await admin.getByRole("dialog").getByRole("button", { name: "Close the report" }).click();
    await expect(admin.getByText("Report closed.")).toBeVisible();
    await worker.goto("/en/reports");
    await worker.getByRole("link", { name: /fake/i }).first().click();
    await expect(worker.getByText("Asking workers for money is not allowed.")).toBeVisible();
  });
});
