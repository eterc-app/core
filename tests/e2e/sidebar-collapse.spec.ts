import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

function local_admin(): { username: string; password: string } | null {
  try {
    const file = path.join(process.cwd(), ".eterc", "dev-admin.txt");
    const content = fs.readFileSync(file, "utf8");
    const username = content.match(/username:\s*(.+)/)?.[1]?.trim() ?? "";
    const password = content.match(/password:\s*(.+)/)?.[1]?.trim() ?? "";
    return username && password ? { username, password } : null;
  } catch {
    return null;
  }
}

async function sign_in(page: Page): Promise<boolean> {
  const admin = local_admin();
  if (!admin) return false;
  await page.goto("/login/login/et-admin");
  await page.getByLabel("Username or Email").fill(admin.username);
  await page.getByLabel("Password").fill(admin.password);
  await page.getByRole("button", { name: /login|sign in/i }).click();
  await page.waitForURL(/\/admin/);
  return true;
}

const sidebar_pages = [
  "/admin/content",
  "/admin/apps",
  "/admin/forms",
  "/admin/reports",
  "/admin/print-formats",
  "/admin/website",
  "/admin/app-templates",
  "/admin/flows",
  "/admin/settings",
  "/admin/translations",
];

function collapse_toggle(page: Page) {
  return page
    .locator(
      'header button[aria-label="Collapse navigation"], header button[aria-label="Expand navigation"]'
    )
    .first();
}

test("every sidebar page exposes a working sidebar toggle", async ({ page }) => {
  test.skip(!local_admin(), "No local .eterc/dev-admin.txt credentials.");
  test.setTimeout(180_000);
  expect(await sign_in(page)).toBe(true);

  for (const target of sidebar_pages) {
    await page.goto(target);
    await page.waitForTimeout(500);

    const toggle = collapse_toggle(page);
    await expect(toggle, `${target} toggle`).toBeVisible();

    const sidebar = page.locator("aside").first();
    const before = await sidebar.boundingBox();
    expect(before?.width ?? 0, `${target} starts expanded`).toBeGreaterThan(150);

    await page
      .locator('header button[aria-label="Collapse navigation"]')
      .click();
    await expect
      .poll(async () => (await sidebar.boundingBox())?.width ?? 999, {
        message: `${target} collapses`,
      })
      .toBeLessThan(80);

    await page
      .locator('header button[aria-label="Expand navigation"]')
      .click();
    await expect
      .poll(async () => (await sidebar.boundingBox())?.width ?? 0, {
        message: `${target} expands`,
      })
      .toBeGreaterThan(150);
  }
});

test("collapsed state survives navigation and the terminal keeps the shell", async ({
  page,
}) => {
  test.skip(!local_admin(), "No local .eterc/dev-admin.txt credentials.");
  test.setTimeout(120_000);
  expect(await sign_in(page)).toBe(true);

  await page.goto("/admin/apps");
  await page.waitForTimeout(500);
  await page
    .locator('header button[aria-label="Collapse navigation"]')
    .click();
  await expect
    .poll(async () => (await page.locator("aside").first().boundingBox())?.width ?? 999)
    .toBeLessThan(80);

  await page.getByRole("link", { name: "Reports" }).click();
  await page.waitForURL(/\/admin\/reports/);
  await page.waitForTimeout(400);
  await expect(
    page.locator('header button[aria-label="Expand navigation"]')
  ).toBeVisible();

  await page
    .locator('header button[aria-label="Expand navigation"]')
    .click();
  await page.goto("/admin/flows");
  await page.waitForTimeout(800);
  await expect(page.locator("header").first()).toContainText("Flows");
  await expect(page.getByRole("link", { name: "Content" })).toBeVisible();
  await expect(collapse_toggle(page)).toBeVisible();
});
