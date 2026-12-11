/** Web setup is opt-in. Desktop setup remains the default for security. */
export function web_setup_enabled(): boolean {
  const value = process.env.SETUP_WEB_ENABLED;
  if (value === undefined || value === "") return false;
  return !["0", "false", "off", "no"].includes(value.toLowerCase());
}
