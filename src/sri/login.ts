import type { Page } from "playwright";
import type { SriCredentials } from "../types.ts";
import { CaptchaDetectedError, LoginError } from "../errors.ts";

const SRI_LOGIN_URL = "https://srienlinea.sri.gob.ec/sri-en-linea/";
// SRI authentication portal. After login, navigates to the comprobantes
// electrónicos area. The recibidos search page lives at:
// https://srienlinea.sri.gob.ec/comprobantes-electronicos-internet/pages/consultas/recibidos/comprobantesRecibidos.jsf

export async function login(page: Page, creds: SriCredentials): Promise<void> {
  await page.goto(SRI_LOGIN_URL, { waitUntil: "domcontentloaded" });

  // Wait for the password field to render (SPA login form)
  const passInput = page.locator('input[type="password"]');
  await passInput.waitFor({ state: "visible", timeout: 15000 }).catch(async () => {
    // If the form never appears, check for captcha
    const captcha = await page.$('[id*="captcha"], img[src*="captcha"], .captcha, #captchaImg');
    if (captcha) throw new CaptchaDetectedError();
    throw new LoginError("Login form not found on portal");
  });

  // The SRI portal has a single "user" field (accepts cédula, RUC, or pasaporte)
  // plus a password field. Find the user field by its common names/IDs.
  const userInput = page.locator(
    'input[name*="usuario"], input[id*="usuario"], input[name*="user"], input[id*="user"], input[name*="login"], input[id*="login"], input[name*="username"]'
  ).first();

  if (await userInput.count() > 0) {
    await userInput.fill(creds.user);
  } else {
    // Fallback: the first non-password text input is the user field
    const textInput = page.locator('input[type="text"]').first();
    if (await textInput.count() > 0) {
      await textInput.fill(creds.user);
    } else {
      throw new LoginError("User input field not found on login form");
    }
  }

  await passInput.fill(creds.password);

  // Brief wait for any JS validation
  await page.waitForTimeout(500);

  // Click submit
  const submitBtn = page.locator('input[type="submit"], button[type="submit"], button[id*="ingresar"], button[id*="login"], input[id*="ingresar"]').first();
  if (await submitBtn.count() > 0) {
    await submitBtn.click();
  } else {
    // Try submitting the form directly
    const submitted = await page.evaluate(() => {
      const p = document.querySelector('input[type="password"]');
      const form = p?.closest("form");
      if (form) { form.submit(); return true; }
      return false;
    });
    if (!submitted) throw new LoginError("Submit button not found on login form");
  }

  // Wait briefly then check for inline errors
  await page.waitForTimeout(2000);

  // Check for captcha after login attempt
  const captchaAfter = await page.$('[id*="captcha"], img[src*="captcha"], .captcha, #captchaImg');
  if (captchaAfter) throw new CaptchaDetectedError();

  // Check for error messages (still on login page = failure)
  const errorEl = page.locator('.error, .alert-danger, [class*="error"], [id*="error"], .ui-messages-error').first();
  if (await errorEl.count() > 0) {
    const text = (await errorEl.textContent())?.trim().slice(0, 120);
    if (text) throw new LoginError(text);
  }

  // If we got here without error and navigated away from login, assume success.
  // Real confirmation happens when searchByPeriod finds the recibidos form.
}
