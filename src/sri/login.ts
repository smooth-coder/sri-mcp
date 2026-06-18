import type { Page } from "playwright";
import type { SriCredentials } from "../types.ts";
import { CaptchaDetectedError, LoginError } from "../errors.ts";

const SRI_RECIBIDOS_LOGIN_URL = "https://sri.gob.ec/";
// NOTE: The SRI recibidos portal entry. After login the user lands on the
// "Comprobantes Electrónicos" area. The exact deep link may need adjustment
// during manual smoke testing — start at the public portal and let it redirect.

export async function login(page: Page, creds: SriCredentials): Promise<void> {
  await page.goto(SRI_RECIBIDOS_LOGIN_URL, { waitUntil: "domcontentloaded" });

  // Wait for the password field to render (SPA login form)
  const passInput = page.locator('input[type="password"]');
  await passInput.waitFor({ state: "visible", timeout: 15000 }).catch(async () => {
    // If the form never appears, check for captcha
    const captcha = await page.$('[id*="captcha"], img[src*="captcha"], .captcha, #captchaImg');
    if (captcha) throw new CaptchaDetectedError();
    throw new LoginError("Login form not found on portal");
  });

  // RUC / cedula field (may or may not exist separately)
  const rucInput = page.locator('input[name*="ruc"], input[id*="ruc"], input[name*="RUC"], input[name*="cedula"]').first();
  // Username field
  const userInput = page.locator('input[name*="usuario"], input[id*="usuario"], input[name*="username"], input[name*="login"]').first();

  const hasRuc = await rucInput.count() > 0;
  const hasUser = await userInput.count() > 0;

  if (hasRuc) {
    await rucInput.fill(creds.ruc);
  }
  if (hasUser && !hasRuc) {
    await userInput.fill(creds.username);
  } else if (!hasRuc && !hasUser) {
    // No separate RUC field — put username in the first text input
    await page.locator('input[type="text"]').first().fill(creds.username);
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
