import type { SriCredentials } from "./types.ts";

const TRUTHY_ENV_VALUES = new Set(["1", "true", "yes", "on"]);

/**
 * Loads SRI portal credentials from the SRI_USER and SRI_PASSWORD environment
 * variables. Returns undefined (never throws) when either variable is unset or
 * empty, so the server can still start and serve the public
 * get_received_document_xml tool without credentials.
 */
export function loadSriCredentials(): SriCredentials | undefined {
  const user = process.env.SRI_USER;
  const password = process.env.SRI_PASSWORD;
  if (!user || !password) {
    return undefined;
  }
  return { user, password };
}

/**
 * Loads the optional SRI_HEADLESS environment variable.
 *
 * Defaults to false so the browser stays visible unless the operator opts in.
 */
export function loadSriHeadless(): boolean {
  const value = process.env.SRI_HEADLESS?.trim().toLowerCase();
  if (!value) {
    return false;
  }
  return TRUTHY_ENV_VALUES.has(value);
}
