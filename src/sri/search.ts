import type { Page } from "playwright";
import type { SearchPeriod } from "../types.ts";
import { PortalError } from "../errors.ts";

export async function searchByPeriod(page: Page, period: SearchPeriod): Promise<void> {
  // Fill date range (DD/MM/YYYY — Ecuadorian format, matches dateFrom/dateTo)
  const dateFromInput = page.locator('input[id*="fecIni"], input[id*="fechaIni"], input[id*="desde"], input[name*="fechaIni"], input[name*="fecIni"]').first();
  const dateToInput = page.locator('input[id*="fecFin"], input[id*="fechaFin"], input[id*="hasta"], input[name*="fechaFin"], input[name*="fecFin"]').first();

  if (await dateFromInput.count() > 0) {
    await dateFromInput.fill(period.dateFrom);
  } else {
    throw new PortalError("Fecha inicial (fecIni) input not found on recibidos search form");
  }
  if (await dateToInput.count() > 0) {
    await dateToInput.fill(period.dateTo);
  } else {
    throw new PortalError("Fecha final (fecFin) input not found on recibidos search form");
  }

  // Leave comprobante type as "all" (do not change the select) so the report
  // includes every comprobante type. Only set it if the caller needs a type.
  // (The default select value already covers all types.)

  await page.waitForTimeout(300);

  // Click the search/consultar button
  const consultarBtn = page.locator('input[id*="btnConsultar"], button[id*="btnConsultar"], input[value*="Consultar"], button:not([type="reset"])').first();
  if (await consultarBtn.count() === 0) {
    throw new PortalError("Consultar button not found on recibidos search form");
  }
  await consultarBtn.click();

  // Wait for results to load
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(1000);
}
