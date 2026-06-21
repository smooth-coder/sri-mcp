import type { Locator, Page } from "playwright";
import type { SearchPeriod } from "../types.ts";
import { PortalError } from "../errors.ts";

const SEARCH_FIELD_SETTLE_MS = 300;
const SEARCH_SUBMIT_SETTLE_MS = 1200;
const SEARCH_RETRY_DELAY_MS = 1500;
const SEARCH_SUBMIT_ATTEMPTS = 2;

export type SearchOutcome = "ready" | "no_results";

export function hasCaptchaIncorrectMessage(text: string): boolean {
  return text.toLowerCase().includes("captcha incorrecto");
}

export function hasNoResultsMessage(text: string): boolean {
  return text
    .toLowerCase()
    .includes("no existen datos para los parámetros ingresados");
}

async function clickLikeUser(page: Page, locator: Locator): Promise<void> {
  await locator.scrollIntoViewIfNeeded().catch(() => {});
  await locator.hover().catch(() => {});

  const box = await locator.boundingBox();
  if (!box) {
    await locator.click();
    return;
  }

  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y, { steps: 8 });
  await page.waitForTimeout(150);
  await page.mouse.click(x, y, { delay: 75 });
}

async function waitForSearchResponse(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(2000);
}

export async function searchByPeriod(
  page: Page,
  period: SearchPeriod,
): Promise<SearchOutcome> {
  // The SRI recibidos portal uses 3 separate <select> dropdowns for the date
  // filter (not date-range text inputs): day (0=Todos..31), month (1..12),
  // year (5 most recent years). IDs contain colons (frmPrincipal:dia) so we
  // use attribute-based selectors with resilient fallbacks.

  // Year select
  const yearSelect = page
    .locator(
      'select[name="frmPrincipal:ano"], select[id="frmPrincipal:ano"], select[id*="ano"], select[name*="ano"]',
    )
    .first();
  // Month select
  const monthSelect = page
    .locator(
      'select[name="frmPrincipal:mes"], select[id="frmPrincipal:mes"], select[id*="mes"], select[name*="mes"]',
    )
    .first();
  // Day select
  const daySelect = page
    .locator(
      'select[name="frmPrincipal:dia"], select[id="frmPrincipal:dia"], select[id*="dia"], select[name*="dia"]',
    )
    .first();

  if ((await yearSelect.count()) === 0) {
    throw new PortalError(
      "Year select (frmPrincipal:ano) not found on recibidos search form",
    );
  }
  if ((await monthSelect.count()) === 0) {
    throw new PortalError(
      "Month select (frmPrincipal:mes) not found on recibidos search form",
    );
  }
  if ((await daySelect.count()) === 0) {
    throw new PortalError(
      "Day select (frmPrincipal:dia) not found on recibidos search form",
    );
  }

  // Select year, month, day. Day "0" = "Todos" (all days) when day is absent.
  await yearSelect.selectOption(String(period.year));
  await page.waitForTimeout(SEARCH_FIELD_SETTLE_MS);
  await monthSelect.selectOption(String(period.month));
  await page.waitForTimeout(SEARCH_FIELD_SETTLE_MS);
  await daySelect.selectOption(
    period.day !== undefined ? String(period.day) : "0",
  );

  await page.waitForTimeout(SEARCH_SUBMIT_SETTLE_MS);

  // Click the search/consultar button
  const consultarBtn = page
    .locator(
      'input[id*="btnConsultar"], button[id*="btnConsultar"], input[value*="Consultar"], button:not([type="reset"])',
    )
    .first();
  if ((await consultarBtn.count()) === 0) {
    throw new PortalError(
      "Consultar button not found on recibidos search form",
    );
  }
  for (let attempt = 1; attempt <= SEARCH_SUBMIT_ATTEMPTS; attempt++) {
    await clickLikeUser(page, consultarBtn);

    // Wait for results to load
    await waitForSearchResponse(page);

    const pageText = await page
      .locator("body")
      .innerText()
      .catch(() => "");
    if (hasCaptchaIncorrectMessage(pageText)) {
      if (attempt === SEARCH_SUBMIT_ATTEMPTS) {
        throw new PortalError("Search failed: captcha incorrecto");
      }
      await page.waitForTimeout(SEARCH_RETRY_DELAY_MS);
      continue;
    }

    if (hasNoResultsMessage(pageText)) {
      if (attempt === SEARCH_SUBMIT_ATTEMPTS) {
        return "no_results";
      }
      await page.waitForTimeout(SEARCH_RETRY_DELAY_MS);
      continue;
    }

    return "ready";
  }

  throw new Error("Unreachable search state");
}
