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

test("/admin/apps picks an app from the list instead of auto-selecting", async ({
  page,
}) => {
  test.skip(!local_admin(), "No local .eterc/dev-admin.txt credentials.");
  test.setTimeout(120_000);
  expect(await sign_in(page)).toBe(true);

  await page.goto("/admin/apps");
  await page.waitForTimeout(800);

  await expect(page).not.toHaveURL(/[?&]app=/);

  const rows = page.locator("table tbody tr");
  await expect(rows.first()).toBeVisible();

  const secondary_sidebars = await page.evaluate(
    () =>
      Array.from(document.querySelectorAll("aside")).filter((element) => {
        const style = window.getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return (
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          rect.width > 0 &&
          rect.height > 0 &&
          rect.left < window.innerWidth / 2
        );
      }).length
  );
  expect(secondary_sidebars).toBe(1);

  await rows.first().click();
  await expect
    .poll(() => page.url(), { message: "selection is written to the URL" })
    .toMatch(/[?&]app=[^&]+/);
  await expect(page.getByRole("button", { name: "Go back" })).toBeVisible();

  await page.getByRole("button", { name: "Go back" }).click();
  await expect
    .poll(() => page.url(), { message: "back returns to the app list" })
    .not.toContain("?app=");
  await expect(rows.first()).toBeVisible();
});
