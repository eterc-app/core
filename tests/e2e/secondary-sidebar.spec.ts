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

const pages = [
  "/admin/apps",
  "/admin/forms",
  "/admin/reports",
  "/admin/print-formats",
];

test("secondary sidebars sit flush against the main sidebar", async ({
  page,
}) => {
  test.skip(!local_admin(), "No local .eterc/dev-admin.txt credentials.");
  test.setTimeout(120_000);
  expect(await sign_in(page)).toBe(true);

  for (const target of pages) {
    await page.goto(target);
    await page.waitForTimeout(800);
    const sidebars = await page.evaluate(() =>
      Array.from(document.querySelectorAll("aside"))
        .filter((element) => {
          const style = window.getComputedStyle(element);
          const rect = element.getBoundingClientRect();
          return (
            style.display !== "none" &&
            style.visibility !== "hidden" &&
            rect.width > 0 &&
            rect.height > 0 &&
            rect.left < window.innerWidth / 2
          );
        })
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return { left: rect.left, right: rect.right, width: rect.width };
        })
        .sort((a, b) => a.left - b.left)
    );

    expect(sidebars.length, `${target} secondary sidebar`).toBeGreaterThan(1);
    expect(
      Math.abs(sidebars[1]!.left - sidebars[0]!.right),
      `${target} gap between sidebars`
    ).toBeLessThan(1);
    expect(sidebars[1]!.width, `${target} secondary width`).toBeGreaterThan(150);
  }
});
