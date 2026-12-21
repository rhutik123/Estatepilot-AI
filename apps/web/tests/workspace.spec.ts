import { test, expect } from "@playwright/test";
for (const role of ["admin", "sales"]) {
  test(role + " demo workflow", async ({ page }) => {
    if (role === "sales")
      await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByLabel("Username").fill(role);
    await page
      .getByLabel("Password")
      .fill(process.env["DEMO_" + role.toUpperCase() + "_PASSWORD"]!);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Demo data")).toBeVisible();
    await page.getByLabel("Search").fill("Demo buyer 02");
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await page.getByLabel("Edit Demo buyer 02").click();
    await page.getByText("Sales assistant & approvals").click();
    await page.getByText("Run tool").click();
    await expect(
      page.getByText(/Get lead details · completed/).first(),
    ).toBeVisible();
    await page.getByText("Follow-ups · WhatsApp simulator").click();
    await expect(page.getByText("Scheduled tasks")).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByLabel("Call history Demo buyer 02").click();
    await expect(page.getByText("Call history", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Units", exact: true }).click();
    await page.getByLabel("Filter").selectOption("available");
    await expect(page.locator("tbody tr").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Add unit" })).toHaveCount(
      role === "admin" ? 1 : 0,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    if (role === "admin") {
      await page.getByText("Team & audit").click();
      await expect(page.getByText("Latest 100 audit entries")).toBeVisible();
      await page.keyboard.press("Escape");
      await page.getByText("Import", { exact: true }).click();
      await page.locator("input[type=file]").setInputFiles({
        name: "demo.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("number,price_inr\nA,-1"),
      });
      await page.getByText("Preview", { exact: true }).click();
      await expect(page.getByText("0 valid · 1 rejected")).toBeVisible();
      await page.keyboard.press("Escape");
    }
    await page.getByText("Overview", { exact: true }).click();
    await expect(page.getByText("Total leads", { exact: true })).toBeVisible();
    await page.getByText("Sign out").click();
    await expect(page.getByLabel("Username")).toBeVisible();
  });
}

test("create lead, approve call and stop sequence on reply", async ({
  page,
}) => {
  test.skip(process.env.ISOLATED_DB !== "1", "requires disposable database");
  await page.goto("/");
  await page.getByLabel("Username").fill("admin");
  await page.getByLabel("Password").fill(process.env.DEMO_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByText("Add lead", { exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Demo workflow");
  await page.getByLabel("Source", { exact: true }).fill("Website");
  await page.getByText("Save lead", { exact: true }).click();
  await page.getByLabel("Edit Demo workflow").click();
  await page.getByText("Sales assistant & approvals").click();
  await page
    .getByRole("combobox", { name: "Tool", exact: true })
    .selectOption("create_followup");
  await page.getByLabel("Call time").fill("2035-01-02T12:00");
  await page.getByText("Review proposal").click();
  await page.getByText("Approve", { exact: true }).click();
  await page.getByLabel("Edit Demo workflow").click();
  await page.getByText("Follow-ups · WhatsApp simulator").click();
  await expect(page.getByText(/Call customer/)).toBeVisible();
  await page.getByText("Record demo consent").click();
  await page.getByText("Sequence editor").click();
  await page.getByLabel("Sequence name").fill("Welcome");
  await page.getByLabel("Template").fill("Hi {name}");
  await page.getByText("Save sequence").click();
  await page
    .locator("section")
    .filter({ has: page.getByText("Welcome", { exact: true }) })
    .last()
    .getByText("Approve simulation")
    .click();
  await expect(page.getByText(/Hi Demo workflow/)).toBeVisible();
  await page.getByLabel("Simulated reply").fill("Please pause");
  await page.getByText("Simulate reply and pause").click();
  await expect(page.getByText("Paused", { exact: true })).toBeVisible();
  await expect(page.getByText(/Cancelled/)).toHaveCount(2);
});
