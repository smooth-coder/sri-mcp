import type { Page } from "playwright";
import type { SriCredentials } from "../types.ts";
import { CaptchaDetectedError, LoginError } from "../errors.ts";
import { SRI_ACTION_TIMEOUT_MS } from "./constants.ts";

const SRI_LOGIN_URL =
  "https://srienlinea.sri.gob.ec/tuportal-internet/accederAplicacion.jspa" +
  "?redireccion=57&idGrupo=55";
// The SRI portal uses accederAplicacion.jspa to initiate a Keycloak session
// scoped to tuportal-internet, which is the same domain that hosts the
// comprobantes-electronicos-internet (recibidos) app. Using the raw Keycloak
// endpoint with client_id=app-sri-claves-angular sets a session for the
// sri-en-linea app instead, which is NOT valid for recibidos — that's why
// navigating to comprobantesRecibidos.jsf bounced back to login.

export async function login(page: Page, creds: SriCredentials): Promise<void> {
  // Load the login page with retry (the SRI portal can be flaky).
  let pageLoadRetries = 4;
  let loaded = false;
  while (pageLoadRetries > 0 && !loaded) {
    try {
      await page.goto(SRI_LOGIN_URL, {
        waitUntil: "networkidle",
        timeout: SRI_ACTION_TIMEOUT_MS,
      });
      loaded = true;
    } catch {
      pageLoadRetries--;
      if (pageLoadRetries === 0) {
        throw new LoginError(
          "No se pudo cargar la página de login después de varios intentos",
        );
      }
      await page.waitForTimeout(4000);
    }
  }

  // Wait for the Keycloak login form and fill credentials, with retries.
  let retries = 4;
  while (retries > 0) {
    try {
      // Wait for the Keycloak form to render
      await page.waitForSelector("#kc-form-login", {
        state: "visible",
        timeout: 5000,
      });

      // Check for captcha before filling
      const captcha = await page.$(
        '[id*="captcha"], img[src*="captcha"], .captcha, #captchaImg',
      );
      if (captcha) throw new CaptchaDetectedError();

      // Fill user + password
      await page.fill("#usuario", creds.user);
      await page.fill("#password", creds.password);

      // Click submit and wait for navigation away from the login form
      await Promise.all([
        page.click("#kc-login"),
        page.waitForURL((url) => !url.pathname.includes("/auth/realms/"), {
          timeout: SRI_ACTION_TIMEOUT_MS,
        }),
      ]);

      // Give the portal a moment to finish cookie/token setup
      await page.waitForLoadState("networkidle").catch(() => {});

      // Login succeeded — we navigated away from Keycloak.
      // No post-navigation captcha check: the captcha is a Keycloak login-page
      // feature only. Checking for [id*="captcha"] on the post-login page
      // produces false positives (elements unrelated to actual captchas).
      return;
    } catch (err) {
      if (!shouldRetryLogin(err)) {
        throw err;
      }
      // Retry on transient errors (form not ready, timeout, etc.)
      retries--;
      if (retries === 0) {
        throw new LoginError(
          `No se pudo completar el login después de varios intentos: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
      await page
        .reload({ waitUntil: "networkidle", timeout: SRI_ACTION_TIMEOUT_MS })
        .catch(() => {});
    }
  }
}

export function shouldRetryLogin(err: unknown): boolean {
  return !(err instanceof CaptchaDetectedError || err instanceof LoginError);
}
