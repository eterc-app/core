import { expect, test } from "@playwright/test";

test("portal login page renders", async ({ page }) => {
  const response = await page.goto("/portal");
  expect(response?.status()).toBeLessThan(500);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("root never exposes the web setup wizard", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBeLessThan(500);
  const body = page.locator("body");
  await expect(body).toContainText(/Setup is handled by the desktop app|Enjoy Eterc/);
  await expect(body).not.toContainText("Initialize database");
});

test("administrator login route is reachable", async ({ page }) => {
  const response = await page.goto("/login/login/et-admin");
  expect(response?.status()).toBeLessThan(500);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});
