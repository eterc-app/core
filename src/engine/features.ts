function enabled(name: string, fallback = true): boolean {
  const value = process.env[name];
  if (value === undefined || value === "") return fallback;
  return !["0", "false", "off", "no"].includes(value.toLowerCase());
}

/** Feature flags shared by runtime controllers. All default to on. */
export const features = {
  apps: () => enabled("APPS_ENABLED", true),
  portals: () => enabled("PORTALS_ENABLED", true),
  siteBuilder: () => enabled("SITE_BUILDER_ENABLED", true),
  forms: () => enabled("PUBLIC_FORMS_ENABLED", true),
  workflows: () => enabled("WORKFLOWS_ENABLED", true),
};

export function require_feature(name: keyof typeof features): void {
  if (!features[name]()) {
    throw new Error(`The '${name}' feature is disabled.`);
  }
}
