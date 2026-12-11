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

async function sign_in(page: import("@playwright/test").Page) {
  const admin = local_admin();
  test.skip(!admin, "No local .eterc/dev-admin.txt credentials.");
  await page.goto("/login/login/et-admin");
  await page.waitForTimeout(500);
  await page.getByLabel("Username or Email").fill(admin!.username);
  await page.getByLabel("Password").fill(admin!.password);
  await page.getByRole("button", { name: "Login" }).click();
  await expect(page).toHaveURL(/\/admin/);
}

test("right sidebar collapses, expands, and keeps AI available", async ({
  page,
}) => {
  await sign_in(page);
  await page.goto("/admin/forms");
  const sidebar = page.getByTestId("right-sidebar");
  await expect(sidebar).toBeVisible();
  if ((await sidebar.getAttribute("data-collapsed")) === "true") {
    await page.getByRole("button", { name: "Show right sidebar" }).click();
  }
  const expanded = await sidebar.boundingBox();
  expect(expanded?.width ?? 0).toBeGreaterThan(200);
  await expect(
    sidebar.getByRole("heading", { name: "AI Assistant", exact: true })
  ).toBeVisible();

  await page.getByRole("button", { name: "Hide right sidebar" }).click();
  await expect(sidebar).toHaveAttribute("data-collapsed", "true");
  const collapsed = await sidebar.boundingBox();
  expect(collapsed?.width ?? 999).toBeLessThan(100);

  const ai = page.getByRole("button", { name: "Open AI assistant" });
  await expect(ai).toBeVisible();
  const ai_box = await ai.boundingBox();
  expect(ai_box?.y ?? 0).toBeGreaterThan(
    (collapsed?.y ?? 0) + (collapsed?.height ?? 0) / 2
  );

  await page.getByRole("button", { name: "Show right sidebar" }).click();
  await expect(sidebar).toHaveAttribute("data-collapsed", "false");
  const reopened = await sidebar.boundingBox();
  expect(reopened?.width ?? 0).toBeGreaterThan(200);
});

test("page-specific export tools stay in the right sidebar", async ({
  page,
}) => {
  await sign_in(page);
  await page.goto("/admin/audit");
  const sidebar = page.getByTestId("right-sidebar");
  await expect(sidebar).toBeVisible();
  if ((await sidebar.getAttribute("data-collapsed")) === "true") {
    await page.getByRole("button", { name: "Show right sidebar" }).click();
  }
  await expect(sidebar.getByText("Export")).toBeVisible();
  await expect(sidebar.getByRole("button", { name: "JSON" })).toBeVisible();
  await expect(sidebar.getByRole("button", { name: "Types" })).toBeVisible();
});
