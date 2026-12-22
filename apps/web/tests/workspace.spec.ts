import { test, expect } from "@playwright/test";

for (const role of ["admin", "sales"]) {
  test(`${role} navigates redesigned workspace cleanly`, async ({ page }) => {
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

    await expect(page.getByText("Demo data")).toBeVisible();
    // Role-based Settings visibility
    if (role === "sales") {
      await page.getByRole("button", { name: "Open menu" }).click();
    }
    await expect(
      page.getByRole("button", { name: "Settings", exact: true }),
    ).toHaveCount(role === "admin" ? 1 : 0);
    if (role === "sales") {
      await page.getByRole("button", { name: "Close navigation" }).click();
    }

    // Leads list + Lead Details
    await page.getByLabel("Search leads").fill("Demo buyer 02");
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await page.getByRole("button", { name: "Open Demo buyer 02" }).click();
    await expect(
      page.getByRole("heading", { name: "Customer & property requirements" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /AI lead summary/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "WhatsApp & follow-up automation" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Find matching properties" }).click();
    await page.getByRole("button", { name: "Back to leads" }).click();

    // Board view
    await page.getByRole("tab", { name: "Board" }).click();
    await expect(page.locator(".pipeline")).toBeVisible();

    // Dashboard
    if (role === "sales") {
      await page.getByRole("button", { name: "Open menu" }).click();
    }
    await page.getByRole("button", { name: "Dashboard", exact: true }).click();
    await expect(
      page.getByRole("heading", {
        name: role === "admin" ? "Dashboard" : "My Dashboard",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Lead pipeline overview" }),
    ).toBeVisible();

    // Properties & Project Details
    if (role === "sales") {
      await page.getByRole("button", { name: "Open menu" }).click();
    }
    await page
      .getByRole("navigation", { name: "Workspace" })
      .getByRole("button", { name: "Properties", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Properties", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "View details & brochures" })
      .first()
      .click();
    await expect(
      page.getByRole("heading", { name: /Configurations, pricing & availability/ }),
    ).toBeVisible();
    await page.getByRole("button", { name: /All properties/ }).click();
    await page.getByRole("tab", { name: /Units & availability/ }).click();
    await expect(page.locator("tbody tr").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Add unit" })).toHaveCount(
      role === "admin" ? 1 : 0,
    );

    // Follow-ups
    if (role === "sales") {
      await page.getByRole("button", { name: "Open menu" }).click();
    }
    await page.getByRole("button", { name: "Follow-ups", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Follow-ups", exact: true }),
    ).toBeVisible();

    // Admin Settings
    if (role === "admin") {
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "Settings & administration" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Knowledge base" }).click();
      await expect(
        page.getByRole("heading", { name: "Property brochures & documents" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "WhatsApp settings" }).click();
      await expect(page.getByText(/disabled for safety/)).toBeVisible();
      await page.getByRole("button", { name: "AI settings" }).click();
      await expect(page.getByText(/Private & local/)).toBeVisible();
      await page.getByRole("button", { name: "Audit & privacy" }).click();
      await expect(
        page.getByRole("heading", { name: "Audit log" }),
      ).toBeVisible();
    }

    // Responsive overflow check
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
  test(`${role} uses Vue Reports view and exports`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await page.getByLabel("Username").fill(role);
    await page
      .getByLabel("Password", { exact: true })
      .fill(process.env["DEMO_" + role.toUpperCase() + "_PASSWORD"]!);
    await page.getByRole("button", { name: "Sign in" }).click();

    await page.getByRole("button", { name: "Reports", exact: true }).click();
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

    await page.getByLabel("From", { exact: true }).fill("2099-01-01");
    await expect(page.getByRole("alert")).toContainText("valid range");
    await expect(table).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test("create lead and schedule follow-up from Lead Details", async ({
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
  await page.getByLabel("Name", { exact: true }).fill("Redesign Test Buyer");
  await page.getByLabel("Source", { exact: true }).fill("Website");
  await page.getByRole("button", { name: "Save lead" }).click();

  await page.getByLabel("Search leads").fill("Redesign Test Buyer");
  await page.getByRole("button", { name: "Open Redesign Test Buyer" }).click();
  await page.getByLabel("Activity type").selectOption("call");
  await page.getByLabel("Date and time").fill("2035-02-03T10:30");
  await page.getByLabel("Note").fill("Intro call");
  await page.getByRole("button", { name: "Schedule follow-up" }).click();
  await expect(page.getByRole("status")).toContainText("Scheduled.");

  await page.getByRole("button", { name: "Follow-ups", exact: true }).click();
  await page.getByLabel("Search tasks").fill("Intro call");
  await expect(page.getByText("Intro call")).toBeVisible();
});
