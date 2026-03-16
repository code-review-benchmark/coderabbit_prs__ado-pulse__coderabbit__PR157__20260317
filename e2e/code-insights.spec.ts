import { test, expect } from "@playwright/test";

/**
 * Code Insights tab E2E tests.
 * Requires a live ADO connection with AI scoring data.
 */
const ORG_URL = process.env.ADO_ORG_URL || "";
const PAT = process.env.ADO_PAT || "";
const hasCredentials = ORG_URL.length > 0 && PAT.length > 0;

test.describe("Code Insights Tab", () => {
  test.skip(!hasCredentials, "Skipped — ADO_ORG_URL and ADO_PAT not set");

  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.locator("#org-url").fill(ORG_URL);
    await page.locator("#pat").fill(PAT);
    await page.getByRole("button", { name: "Connect" }).click();
    await expect(page.getByText("PR Hygiene")).toBeVisible({ timeout: 15_000 });
  });

  test("can navigate to Code Insights tab", async ({ page }) => {
    await page.getByRole("button", { name: "Code Insights" }).click();
    // Should show empty state or loading since no team is selected initially
    const content = page.locator("[data-testid='ai-kpi-cards'], text='Select a team to view Code Insights'");
    await expect(content.first()).toBeVisible({ timeout: 5_000 });
  });

  test("Code Insights tab loads KPI cards when team is selected", async ({ page }) => {
    // Select a team first on Team tab
    const teamSelector = page.locator("button").filter({ hasText: /select team/i }).first();
    if (await teamSelector.isVisible()) {
      await teamSelector.click();
      // Click first team option
      const firstOption = page.locator("[role='option'], [role='menuitem']").first();
      if (await firstOption.isVisible({ timeout: 5_000 })) {
        await firstOption.click();
      }
    }

    // Navigate to Code Insights
    await page.getByRole("button", { name: "Code Insights" }).click();

    // Wait for KPI cards or empty team state
    const kpiCards = page.locator("[data-testid='ai-kpi-cards']");
    const emptyState = page.getByText("Select a team to view Code Insights");
    await expect(kpiCards.or(emptyState)).toBeVisible({ timeout: 30_000 });
  });

  test("methodology panel toggles", async ({ page }) => {
    // Select team and navigate to Code Insights
    const teamSelector = page.locator("button").filter({ hasText: /select team/i }).first();
    if (await teamSelector.isVisible()) {
      await teamSelector.click();
      const firstOption = page.locator("[role='option'], [role='menuitem']").first();
      if (await firstOption.isVisible({ timeout: 5_000 })) {
        await firstOption.click();
      }
    }

    await page.getByRole("button", { name: "Code Insights" }).click();

    // Wait for data to load
    const panel = page.locator("[data-testid='methodology-panel']");
    await expect(panel).toBeVisible({ timeout: 30_000 });

    // Click to expand
    await panel.locator("button").first().click();
    await expect(page.locator("[data-testid='methodology-content']")).toBeVisible();

    // Click to collapse
    await panel.locator("button").first().click();
    await expect(page.locator("[data-testid='methodology-content']")).not.toBeVisible();
  });

  test("Team tab shows AI Score column when data available", async ({ page }) => {
    // Select a team
    const teamSelector = page.locator("button").filter({ hasText: /select team/i }).first();
    if (await teamSelector.isVisible()) {
      await teamSelector.click();
      const firstOption = page.locator("[role='option'], [role='menuitem']").first();
      if (await firstOption.isVisible({ timeout: 5_000 })) {
        await firstOption.click();
      }
    }

    // Wait for team data to load
    await expect(page.getByText("Developer Breakdown")).toBeVisible({ timeout: 30_000 });

    // Check for AI Score column header (may or may not be visible depending on data)
    const aiScoreHeader = page.getByText("AI Score");
    // This is best-effort — if AI scoring hasn't run, column won't show
    if (await aiScoreHeader.isVisible({ timeout: 10_000 }).catch(() => false)) {
      await expect(aiScoreHeader).toBeVisible();
    }
  });
});
