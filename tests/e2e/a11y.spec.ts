import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("public pages have no critical accessibility violations", async ({ page }) => {
  for (const path of ["/portal", "/portal/forgot", "/offline"]) {
    await page.goto(path);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .disableRules(["color-contrast"])
      .analyze();
    const serious = results.violations.filter(
      (violation) =>
        violation.impact === "critical" || violation.impact === "serious"
    );
    expect(
      serious.map((violation) => `${path} ${violation.id}: ${violation.help}`)
    ).toEqual([]);
  }
});
