import type { Page } from "playwright";
import type { SriCredentials } from "../types.ts";
import { CaptchaDetectedError, LoginError } from "../errors.ts";
import { SRI_ACTION_TIMEOUT_MS } from "./constants.ts";

const SRI_LOGIN_URL =
  "https://srienlinea.sri.gob.ec/tuportal-internet/accederAplicacion.jspa" +
  "?redireccion=57&idGrupo=55";
// accederAplicacion.jspa scopes the Keycloak session to tuportal-internet,
// the domain that also hosts comprobantes-electronicos-internet (recibidos).
// The raw Keycloak endpoint (client_id=app-sri-claves-angular) instead scopes
// the session to sri-en-linea, which recibidos rejects — navigating straight
// to comprobantesRecibidos.jsf with that session bounces back to login.

export async function login(page: Page, creds: SriCredentials): Promise<void> {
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

  let retries = 4;
  while (retries > 0) {
    try {
      await page.waitForSelector("#kc-form-login", {
        state: "visible",
        timeout: 5000,
      });

      const captcha = await page.$(
        '[id*="captcha"], img[src*="captcha"], .captcha, #captchaImg',
      );
      if (captcha) throw new CaptchaDetectedError();

      await page.fill("#usuario", creds.user);
      await page.fill("#password", creds.password);

      await Promise.all([
        page.click("#kc-login"),
        page.waitForURL((url) => !url.pathname.includes("/auth/realms/"), {
          timeout: SRI_ACTION_TIMEOUT_MS,
        }),
      ]);

      // Settles cookie/token setup before the caller acts on the new session.
      await page.waitForLoadState("networkidle").catch(() => {});

      // No post-navigation captcha check: captcha is a Keycloak login-page
      // feature only — [id*="captcha"] also matches unrelated elements on the
      // post-login page, producing false positives.
      return;
    } catch (err) {
      if (!shouldRetryLogin(err)) {
        throw err;
      }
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
