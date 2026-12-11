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

test("website builder creates, saves and publishes a Puck page", async ({ page }) => {
  test.setTimeout(120_000);
  const admin = local_admin();
  test.skip(!admin, "No local .eterc/dev-admin.txt credentials.");

  await page.goto("/login/login/et-admin");
  await page.getByLabel("Username or Email").fill(admin!.username);
  await page.getByLabel("Password").fill(admin!.password);
  await page.getByRole("button", { name: "Login" }).click();
  await expect(page).toHaveURL(/\/admin/);

  await page.goto("/admin/website");
  await expect(page.locator(".app-page")).toBeVisible();

  const stamp = Date.now();
  const slug = `puck-smoke-${stamp}`;
  const pageTitle = `Puck smoke ${stamp}`;
  await page.getByRole("button", { name: "Create" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill(pageTitle);
  await dialog.getByLabel("Path").fill(slug);
  await dialog.getByRole("button", { name: "Create" }).click();

  await expect(page.locator(".eterc-puck")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("puck-page-title")).toHaveText(pageTitle);
  await expect(page.getByText("Layout").first()).toBeVisible();

  await page.getByTestId("puck-save").click();
  await expect(page.getByText("Page saved.")).toBeVisible({ timeout: 15_000 });

  await page.getByTestId("puck-publish").click();
  await expect(page.getByTestId("puck-page-status")).toHaveText("published", {
    timeout: 30_000,
  });

  await page.goto(`/site/${slug}`);
  await expect(
    page.getByRole("heading", { name: "A site you can build visually" })
  ).toBeVisible();
});

test("starter site builds a complete website from elements", async ({ page }) => {
  test.setTimeout(120_000);
  const admin = local_admin();
  test.skip(!admin, "No local .eterc/dev-admin.txt credentials.");

  await page.goto("/login/login/et-admin");
  await page.getByLabel("Username or Email").fill(admin!.username);
  await page.getByLabel("Password").fill(admin!.password);
  await page.getByRole("button", { name: "Login" }).click();
  await expect(page).toHaveURL(/\/admin/);

  await page.goto("/admin/website");
  await page.getByRole("button", { name: "Page actions" }).click();
  await page.getByRole("menuitem", { name: "Starter" }).click();
  await expect(page.getByText(/Starter ready/)).toBeVisible({ timeout: 30_000 });

  await page.goto("/site");
  await expect(
    page.getByRole("heading", { name: /builds the web visually/ })
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Services" }).first()).toBeVisible();
});
