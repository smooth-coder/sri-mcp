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
