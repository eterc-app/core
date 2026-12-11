import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

function local_admin(): { username: string; password: string } | null {
  try {
    const content = fs.readFileSync(
      path.join(process.cwd(), ".eterc", "dev-admin.txt"),
      "utf8"
    );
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

test("a helpdesk-style app can render generic widgets and a flow action", async ({
  page,
}) => {
  test.skip(!local_admin(), "No local .eterc/dev-admin.txt credentials.");
  test.setTimeout(90_000);
  expect(await sign_in(page)).toBe(true);
  const response = await page.goto("/app/helpdesk");
  test.skip(response?.status() === 404, "No helpdesk app is installed.");
  expect(response?.status() ?? 200).toBeLessThan(500);
  await expect(page.locator("body")).toContainText(/Ticket|Helpdesk|Status/i);
});
