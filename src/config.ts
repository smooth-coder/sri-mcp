import type { SriCredentials } from "./types.ts";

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
 * Defaults to true so the browser stays hidden unless the operator opts out.
 *
 * Environment variables arrive as strings, so this parser intentionally
 * accepts only the boolean strings "true" and "false".
 */
export function loadSriHeadless(): boolean {
  const value = process.env.SRI_HEADLESS?.trim().toLowerCase();
  if (!value) {
    return true;
  }
  if (value === "true") {
    return true;
  }
  if (value === "false") {
    return false;
  }
  throw new Error('Invalid SRI_HEADLESS value: expected "true" or "false"');
}
