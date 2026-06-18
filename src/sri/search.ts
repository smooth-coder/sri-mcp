import type { Page } from "playwright";
import type { SearchPeriod } from "../types.ts";
import { PortalError } from "../errors.ts";

export async function searchByPeriod(page: Page, period: SearchPeriod): Promise<void> {
  // The SRI recibidos portal uses 3 separate <select> dropdowns for the date
  // filter (not date-range text inputs): day (0=Todos..31), month (1..12),
  // year (5 most recent years). IDs contain colons (frmPrincipal:dia) so we
  // use attribute-based selectors with resilient fallbacks.

  // Year select
  const yearSelect = page.locator('select[name="frmPrincipal:ano"], select[id="frmPrincipal:ano"], select[id*="ano"], select[name*="ano"]').first();
  // Month select
  const monthSelect = page.locator('select[name="frmPrincipal:mes"], select[id="frmPrincipal:mes"], select[id*="mes"], select[name*="mes"]').first();
  // Day select
  const daySelect = page.locator('select[name="frmPrincipal:dia"], select[id="frmPrincipal:dia"], select[id*="dia"], select[name*="dia"]').first();

  if (await yearSelect.count() === 0) {
    throw new PortalError("Year select (frmPrincipal:ano) not found on recibidos search form");
  }
  if (await monthSelect.count() === 0) {
    throw new PortalError("Month select (frmPrincipal:mes) not found on recibidos search form");
  }
  if (await daySelect.count() === 0) {
    throw new PortalError("Day select (frmPrincipal:dia) not found on recibidos search form");
  }

  // Select year, month, day. Day "0" = "Todos" (all days) when day is absent.
  await yearSelect.selectOption(String(period.year));
  await monthSelect.selectOption(String(period.month));
  await daySelect.selectOption(period.day !== undefined ? String(period.day) : "0");

  await page.waitForTimeout(500);

  // Click the search/consultar button
  const consultarBtn = page.locator('input[id*="btnConsultar"], button[id*="btnConsultar"], input[value*="Consultar"], button:not([type="reset"])').first();
  if (await consultarBtn.count() === 0) {
    throw new PortalError("Consultar button not found on recibidos search form");
  }
  await consultarBtn.click();

  // Wait for results to load
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(2000);
}
