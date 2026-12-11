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

/** Next keeps previous pages mounted but hidden; target the live one. */
function visible(page: Page, testId: string) {
  return page.locator(`[data-testid="${testId}"]:visible`);
}

test("the POS template is a composable canvas of elements", async ({ page }) => {
  test.skip(!local_admin(), "No local .eterc/dev-admin.txt credentials.");
  test.setTimeout(120_000);
  expect(await sign_in(page)).toBe(true);

  await page.goto("/app/pos/pos-terminal");
  await expect(visible(page, "collection-grid")).toBeVisible();
  await expect(visible(page, "collection-grid")).toHaveAttribute(
    "data-appearance",
    "row"
  );
  await expect(visible(page, "cart")).toBeVisible();
  await expect(visible(page, "totals")).toBeVisible();
  await expect(visible(page, "checkout")).toBeVisible();
  await expect(visible(page, "checkout")).toHaveAttribute("data-fill", "true");

  const products = visible(page, "collection-grid-item");
  await expect(products.first()).toBeVisible({ timeout: 10_000 });
  await products.first().click();
  await expect(visible(page, "cart-line").first()).toBeVisible();

  const totals = visible(page, "totals");
  await expect(totals).toHaveAttribute("data-details", "collapsed");
  await totals.getByTestId("totals-details-toggle").click();
  const discount = totals.getByLabel("Discount");
  await expect(discount).toBeVisible();
  await discount.fill("1");
  await expect(totals).toContainText("Discount");

  const cart = visible(page, "cart");
  await cart.getByRole("button", { name: "Increase quantity" }).first().click();
  await expect(cart).toContainText("2 item");

  await cart.getByRole("button", { name: "Remove line" }).first().click();
  await expect(visible(page, "cart-line")).toHaveCount(0);
});

test("the register panel can open and close a session", async ({ page }) => {
  test.skip(!local_admin(), "No local .eterc/dev-admin.txt credentials.");
  test.setTimeout(120_000);
  expect(await sign_in(page)).toBe(true);

  await page.goto("/app/pos/register-panel");
  const panel = visible(page, "register-panel");
  await expect(panel).toBeVisible();
  await expect(panel).toHaveAttribute("data-appearance", "rows");
  await expect(panel.getByTestId("register-row").first()).toBeVisible();

  const close = panel.getByRole("button", { name: "Close", exact: true });
  if (await close.isVisible().catch(() => false)) {
    await panel.getByLabel("Counted cash").fill("0");
    await close.click();
  }

  const open = panel.getByRole("button", { name: "Open", exact: true });
  await expect(open).toBeVisible({ timeout: 10_000 });
  await panel.getByLabel("Opening cash").fill("100");
  await open.click();
  await expect(panel.getByRole("button", { name: "Close", exact: true })).toBeVisible();
  await expect(panel.getByTestId("register-metric")).toHaveCount(6);
});
