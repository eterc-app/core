/**
 * Reinstall every shipped app pack against the current database.
 *
 * This is the safe upgrade path: collections are never dropped, missing fields
 * and managed settings are added, and pages that already exist are kept.
 *
 * Usage:
 *   npm run apps:migrate
 */
import { install_template } from "../src/modules/templates/installer";
import { TEMPLATE_MANIFESTS } from "../src/modules/templates/manifests";

for (const manifest of TEMPLATE_MANIFESTS) {
  const summary = await install_template({
    manifest,
    userId: Number(process.env.ET_MIGRATE_USER_ID ?? 1) || 1,
    sampleData: false,
  });
  console.log(
    [
      summary.template,
      `collections created: ${summary.collections_created.length}`,
      `collections checked: ${summary.collections_skipped.length}`,
      `pages created: ${summary.pages_created.length}`,
      `reports created: ${summary.reports_created.length}`,
      `prints created: ${summary.prints_created.length}`,
    ].join(" · ")
  );
}
console.log("App pack migration finished.");
