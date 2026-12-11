import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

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

test("local administrator can sign in", async ({ page }) => {
  const admin = local_admin();
  test.skip(!admin, "No local .eterc/dev-admin.txt credentials.");
  await page.goto("/login/login/et-admin");
  await page.waitForTimeout(1000);
  await page.getByLabel("Username or Email").fill(admin!.username);
  await page.getByLabel("Password").fill(admin!.password);
  await page.getByRole("button", { name: /login|sign in/i }).click();
  await expect(page).toHaveURL(/\/admin/);
  await expect(page.getByRole("link", { name: "Apps" })).toBeVisible();
});
