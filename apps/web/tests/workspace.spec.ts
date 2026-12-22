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
    await page.getByRole("button", { name: "Projects", exact: true }).click();
    await expect(page.locator("tbody tr").first()).toBeVisible();
    await page.getByRole("button", { name: "Units", exact: true }).click();
    await expect(page.locator("tbody tr").first()).toBeVisible();
    await page.getByRole("button", { name: "Leads", exact: true }).click();
    await expect(page.locator("tbody tr").first()).toBeVisible();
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
      await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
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

test("salesperson schedules a visit, records feedback and moves a lead", async ({
  page,
}) => {
  test.skip(process.env.ISOLATED_DB !== "1", "requires disposable database");
  await page.goto("/");
  await page.getByLabel("Username").fill("sales");
  await page.getByLabel("Password").fill(process.env.DEMO_SALES_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.locator("footer")).toContainText("Page 2");
  await page.getByLabel("Search", { exact: true }).fill("Demo buyer 03");
  await page.getByLabel("Activity Demo buyer 03").click();
  await page.getByText("Schedule call or site visit").click();
  await page.getByLabel("Scheduled time").fill("2035-02-03T10:30");
  await page.getByLabel("Activity details").fill("Demo lobby tour");
  await page.getByRole("button", { name: "Schedule activity" }).click();
  await expect(
    page.getByRole("dialog", { name: "Lead activity" }).getByRole("status"),
  ).toContainText("Scheduled.");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Tasks", exact: true }).click();
  await page.getByLabel("All activities").selectOption("visit");
  await page.getByRole("button", { name: "Upcoming" }).click();
  await expect(page.getByText("Demo lobby tour")).toBeVisible();
  await page.getByRole("button", { name: "Manage", exact: true }).click();
  await page.getByLabel("Outcome or notes").fill("Demo tour feedback");
  await page.getByRole("button", { name: "Save activity" }).click();
  await expect(page.getByText("No matching tasks")).toBeVisible();
  await page.getByRole("button", { name: "History", exact: true }).click();
  await expect(page.getByText("Demo tour feedback")).toBeVisible();
  await page.getByRole("button", { name: "Pipeline", exact: true }).click();
  await page
    .getByRole("region", { name: "Qualified", exact: true })
    .getByRole("button", { name: "Demo buyer 03", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Stage", exact: true })
    .selectOption("negotiation");
  await page.getByRole("button", { name: "Save lead" }).click();
  const lane = page.getByRole("region", { name: "Negotiation", exact: true });
  await lane.getByLabel("Activity Demo buyer 03").click();
  await expect(page.getByText("Stage changed")).toBeVisible();
  await expect(page.locator(".timeline")).toContainText("Demo tour feedback");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});

test("manage a salesperson call and check its history", async ({ page }) => {
  test.skip(process.env.ISOLATED_DB !== "1", "requires disposable database");
  await page.goto("/");
  await page.getByLabel("Username").fill("sales");
  await page.getByLabel("Password").fill(process.env.DEMO_SALES_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Search", { exact: true }).fill("Demo buyer 04");
  await page.getByLabel("Activity Demo buyer 04").click();
  await page.getByText("Schedule call or site visit").click();
  await page
    .getByRole("combobox", { name: "Activity type" })
    .selectOption("call");
  await page.getByLabel("Scheduled time").fill("2035-03-09T11:45");
  await page.getByLabel("Activity details").fill("Demo review call");
  await page.getByRole("button", { name: "Schedule activity" }).click();
  await expect(
    page.getByText("Scheduled. Manage this activity in Tasks."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Tasks", exact: true }).click();
  await page.getByLabel("Search tasks").fill("Demo review call");
  await page.getByRole("button", { name: "Manage", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Call outcome" })
    .selectOption("connected");
  await page.getByLabel("Outcome or notes").fill("Demo callback logged");
  await page.getByRole("button", { name: "Save activity" }).click();
  await expect(page.getByText("No matching tasks")).toBeVisible();
  await page.getByRole("button", { name: "Leads", exact: true }).click();
  await page.getByLabel("Search", { exact: true }).fill("Demo buyer 04");
  await page.getByLabel("Call history Demo buyer 04").click();
  await expect(page.getByText(/Demo callback logged/)).toBeVisible();
});

test("workspace finder opens lead activity and locates inventory", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  const password = page.getByLabel("Password", { exact: true });
  await page.getByRole("button", { name: "Reveal characters" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide characters" }).click();
  await expect(password).toHaveAttribute("type", "password");
  await page.getByLabel("Username").fill("sales");
  await password.fill(process.env.DEMO_SALES_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Demo data")).toBeVisible();
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Find in workspace" });
  await expect(dialog).toBeVisible();
  const input = dialog.getByRole("searchbox");
  await input.fill("Demo buyer 02");
  await expect(dialog.locator(".hit")).toHaveCount(1);
  await input.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Lead activity" }),
  ).toContainText("Demo buyer 02");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Find in workspace" }).click();
  await dialog.getByRole("button", { name: "Projects", exact: true }).click();
  await input.fill("Orchard");
  await dialog.getByText("Orchard Square", { exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Orchard Square brochures" }),
  ).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.keyboard.press("Control+k");
  await dialog.getByRole("button", { name: "Units", exact: true }).click();
  await expect(dialog.locator(".hit").nth(1)).toBeVisible();
  await input.press("ArrowDown");
  await expect(dialog.locator(".hit[data-selected=true] small")).toContainText(
    /Maple Court|Lakeview Gardens|Orchard Square/,
  );
  const unit = await dialog
    .locator(".hit[data-selected=true] span")
    .innerText();
  await input.press("Enter");
  await expect(page.locator("tbody .col-unit").first()).toHaveText(unit);
  await expect(page.getByRole("button", { name: "Add unit" })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("mobile lead shortcuts, filters and sorting", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByLabel("Username").fill("admin");
  await page.getByLabel("Password").fill(process.env.DEMO_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  const quick = page.getByRole("region", { name: "Lead shortcuts" });
  await quick.getByRole("button", { name: /^New/ }).click();
  await expect(page.locator("tbody .col-stage").first()).toHaveText("New");
  await expect(page.getByLabel("Filter", { exact: true })).toHaveValue("new");
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page.getByLabel("All priorities").selectOption("normal");
  await page.getByLabel("Search", { exact: true }).fill("Demo buyer");
  await page.getByLabel("Sort records").selectOption("-name");
  await expect(page.locator("tbody .col-name").first()).toContainText(
    "Demo buyer 13",
  );
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByLabel("Filter", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("All priorities")).toHaveValue("");
  await page.getByRole("button", { name: "Tasks", exact: true }).click();
  await expect(page.locator(".taskrow").first()).toBeVisible();
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  }
});

for (const role of ["admin", "sales"]) {
  test(
    role + " views filtered analytics and monthly reports",
    async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto("/");
      await page.getByLabel("Username").fill(role);
      await page
        .getByLabel("Password")
        .fill(process.env["DEMO_" + role.toUpperCase() + "_PASSWORD"]!);
      await page.getByRole("button", { name: "Sign in" }).click();
      await page.getByRole("button", { name: "Overview", exact: true }).click();
      await expect(
        page.getByText("Available units", { exact: true }),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Analytics", exact: true })
        .click();
      await expect(
        page.getByRole("heading", { name: "Sales funnel" }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "WhatsApp simulator" }),
      ).toBeVisible();
      await page.getByLabel("Trend metric").selectOption("available");
      await expect(
        page.getByRole("img", { name: "Available units by day" }),
      ).toBeVisible();
      await page
        .getByRole("combobox", { name: "Project", exact: true })
        .selectOption({ label: "Maple Court" });
      await page
        .getByRole("combobox", { name: "Stage", exact: true })
        .selectOption("won");
      await expect(
        page.getByRole("table", { name: "Project performance" }),
      ).toContainText("Maple Court");
      await expect(
        page.getByRole("table", { name: "Project performance" }),
      ).not.toContainText("Orchard Square");
      await page.getByRole("button", { name: "Reports", exact: true }).click();
      await page
        .getByRole("combobox", { name: "Period", exact: true })
        .selectOption("year");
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
        await expect(page.getByRole("button", { name: /Export/ })).toHaveCount(
          0,
        );
        await expect(
          page.getByRole("heading", { name: "Salesperson performance" }),
        ).toHaveCount(0);
      }
      for (const width of [320, 390, 768, 1366]) {
        await page.setViewportSize({ width, height: 844 });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBeTruthy();
      }
      await page.getByLabel("From", { exact: true }).fill("2099-01-01");
      await expect(page.getByRole("alert")).toContainText("valid range");
      await expect(table).toHaveCount(0);
      expect(errors).toEqual([]);
    },
  );
}
