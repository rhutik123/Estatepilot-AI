import { test, expect } from "@playwright/test";

for (const role of ["admin", "sales"]) {
  test(`${role} completes daily workflow cleanly`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    if (role === "sales") {
      await page.setViewportSize({ width: 390, height: 844 });
    }
    await page.goto("/");
    await page.getByLabel("Username").fill(role);
    await page
      .getByLabel("Password", { exact: true })
      .fill(process.env["DEMO_" + role.toUpperCase() + "_PASSWORD"]!);
    await page.getByRole("button", { name: "Sign in" }).click();

    // Lands directly on Home ("Today's work")
    await expect(
      page.getByRole("heading", { name: `Welcome, ${role}` }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Needs your attention today" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "New inquiries" }),
    ).toBeVisible();

    const nav = page.getByRole("navigation", { name: "Workspace" });
    if (role === "sales") {
      await page.getByRole("button", { name: "Open menu" }).click();
    }
    await expect(
      nav.getByRole("button", { name: "Settings", exact: true }),
    ).toHaveCount(role === "admin" ? 1 : 0);

    // Leads queue with workflow tabs & labelled actions
    await nav.getByRole("button", { name: "Leads", exact: true }).click();
    await expect(
      page.getByRole("tab", { name: "New inquiries" }),
    ).toBeVisible();
    await page.getByLabel("Search leads").fill("Demo buyer 02");
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await page.getByRole("button", { name: "Open Demo buyer 02" }).click();

    // Lead Details customer workspace
    await expect(page.getByText(/Next step:/)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "What the customer is looking for" }),
    ).toBeVisible();
    await expect(page.getByLabel("Lead stage")).toBeVisible();
    await page.getByRole("button", { name: "Find matching properties" }).click();
    await page.getByRole("button", { name: "Back to leads" }).click();

    // Board view
    await page.getByRole("tab", { name: "Board" }).click();
    await expect(page.locator(".pipeline")).toBeVisible();

    // Properties & Project Details
    if (role === "sales") {
      await page.getByRole("button", { name: "Open menu" }).click();
    }
    await nav.getByRole("button", { name: "Properties", exact: true }).click();
    await page
      .getByRole("button", { name: "View details & brochures" })
      .first()
      .click();
    await expect(
      page.getByRole("heading", {
        name: /Configurations, pricing & availability/,
      }),
    ).toBeVisible();
    await page.getByRole("button", { name: /All properties/ }).click();

    // Follow-ups
    if (role === "sales") {
      await page.getByRole("button", { name: "Open menu" }).click();
    }
    await nav.getByRole("button", { name: "Follow-ups", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Follow-ups", exact: true }),
    ).toBeVisible();

    // Admin Settings
    if (role === "admin") {
      await nav.getByRole("button", { name: "Settings", exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "Settings & administration" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Audit & privacy" }).click();
      await expect(
        page.getByRole("heading", { name: "Audit log" }),
      ).toBeVisible();
    }

    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
    }
    expect(errors).toEqual([]);
  });
}

for (const role of ["admin", "sales"]) {
  test(`${role} uses Vue Reports view`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await page.getByLabel("Username").fill(role);
    await page
      .getByLabel("Password", { exact: true })
      .fill(process.env["DEMO_" + role.toUpperCase() + "_PASSWORD"]!);
    await page.getByRole("button", { name: "Sign in" }).click();

    await page
      .getByRole("navigation", { name: "Workspace" })
      .getByRole("button", { name: "Reports", exact: true })
      .click();
    await expect(page.locator("[data-vue-island='reports']")).toBeVisible();
    const table = page.getByRole("table", { name: "Performance report" });
    await expect(table.locator("tbody tr")).toHaveCount(12);
    await page.getByLabel("Group report by").selectOption("daily");
    await page
      .getByRole("combobox", { name: "Period", exact: true })
      .selectOption("week");
    await expect(table.locator("tbody tr")).toHaveCount(7);

    if (role === "admin") {
      for (const format of ["CSV", "XLSX"]) {
        const event = page.waitForEvent("download");
        await page.getByRole("button", { name: "Export " + format }).click();
        const download = await event;
        expect(download.suggestedFilename()).toMatch(
          new RegExp("estatepilot-demo-.*\\." + format.toLowerCase() + "$"),
        );
        expect(await download.failure()).toBeNull();
        await download.delete();
      }
    } else {
      await expect(page.getByRole("button", { name: /Export/ })).toHaveCount(0);
      await expect(
        page.getByRole("heading", { name: "Salesperson performance" }),
      ).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });
}

test("add lead, update stage inline, and schedule call from workspace", async ({
  page,
}) => {
  test.skip(process.env.ISOLATED_DB !== "1", "requires disposable database");
  await page.goto("/");
  await page.getByLabel("Username").fill("admin");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.DEMO_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();

  await page.getByRole("button", { name: "Add lead" }).first().click();
  await page.getByLabel("Name", { exact: true }).fill("UX Rework Buyer");
  await page.getByLabel("Source", { exact: true }).fill("WhatsApp");
  await page.getByRole("button", { name: "Save lead" }).click();

  await page
    .getByRole("navigation", { name: "Workspace" })
    .getByRole("button", { name: "Leads", exact: true })
    .click();
  await page.getByLabel("Search leads").fill("UX Rework Buyer");
  await page.getByRole("button", { name: "Open UX Rework Buyer" }).click();

  await page.getByLabel("Lead stage").selectOption("qualified");
  await expect(page.getByText("Stage updated to Qualified.")).toBeVisible();

  await page.getByLabel("Activity type").selectOption("call");
  await page.getByLabel("Date and time").fill("2035-02-03T10:30");
  await page.getByLabel("Note").fill("Discuss 2BHK options");
  await page.getByRole("button", { name: "Schedule follow-up" }).click();
  await expect(page.getByRole("status").last()).toContainText("Scheduled.");
});
