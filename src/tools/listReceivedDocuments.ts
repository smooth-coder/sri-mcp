import { z } from "zod";
import { firefox } from "playwright";
import { expandPeriod } from "../sri/dateRange.ts";
import { login } from "../sri/login.ts";
import { searchByPeriod } from "../sri/search.ts";
import { downloadReport } from "../sri/report.ts";
import { parseReport } from "../sri/reportParser.ts";
import type { DocumentRecord } from "../types.ts";

const SRI_RECIBIDOS_URL =
  "https://srienlinea.sri.gob.ec/comprobantes-electronicos-internet/pages/consultas/recibidos/comprobantesRecibidos.jsf";

export const listReceivedDocumentsSchema = z.object({
  user: z.string().min(1),
  password: z.string().min(1),
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12).optional(),
  day: z.number().int().min(1).max(31).optional(),
});

export type ListReceivedDocumentsInput = z.infer<
  typeof listReceivedDocumentsSchema
>;

export async function listReceivedDocuments(
  input: ListReceivedDocumentsInput,
): Promise<DocumentRecord[]> {
  const periods = expandPeriod(input.year, input.month, input.day);

  // Use Firefox: Playwright's Firefox does not expose navigator.webdriver
  // and leaves far fewer automation fingerprints than Chromium. The SRI
  // recibidos page uses invisible captcha that detects Chromium-controlled
  // automation (CDP runtime, webdriver flag, missing chrome.cdc properties).
  const browser = await firefox.launch({ headless: false });
  try {
    const page = await browser.newPage();

    await login(page, {
      user: input.user,
      password: input.password,
    });

    // Navigate to the recibidos search page. The SRI may redirect to OAuth
    // if the session cookie isn't fully set yet — retry up to 3 times.
    // (Mirrors the easy-sri-wxt jobOrchestrator navigation-retry pattern.)
    let navigated = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      await page.goto(SRI_RECIBIDOS_URL, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("networkidle").catch(() => {});
      const currentUrl = page.url();
      if (!currentUrl.includes("/auth/realms/")) {
        navigated = true;
        break;
      }
      // Got bounced back to login — wait and retry
      await page.waitForTimeout(1500);
    }
    if (!navigated) {
      throw new Error("Failed to navigate to recibidos page after login (stuck on OAuth redirect)");
    }

    const merged: DocumentRecord[] = [];
    for (const period of periods) {
      await searchByPeriod(page, period);
      const txt = await downloadReport(page);
      const records = parseReport(txt);
      merged.push(...records);
    }
    return merged;
  } finally {
    await browser.close();
  }
}
