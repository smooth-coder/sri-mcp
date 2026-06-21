import type { SriCredentials } from "./types.ts";

export function loadSriCredentials(): SriCredentials | undefined {
  const user = process.env.SRI_USER;
  const password = process.env.SRI_PASSWORD;
  if (!user || !password) {
    return undefined;
  }
  return { user, password };
}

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
