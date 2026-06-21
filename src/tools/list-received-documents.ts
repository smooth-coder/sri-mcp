import { z } from "zod";
import { firefox, type Browser, type Page } from "playwright";
import { loadSriHeadless } from "../config.ts";
import { expandPeriod } from "../sri/date-range.ts";
import { login } from "../sri/login.ts";
import { searchByPeriod, type SearchOutcome } from "../sri/search.ts";
import { downloadReport } from "../sri/report.ts";
import { parseReport } from "../sri/report-parser.ts";
import { PortalError } from "../errors.ts";
import type { DocumentRecord, SearchPeriod, SriCredentials } from "../types.ts";
import {
  SRI_ACTION_TIMEOUT_MS,
  SRI_LIST_OPERATION_TIMEOUT_MS,
} from "../sri/constants.ts";

const SRI_RECIBIDOS_URL =
  "https://srienlinea.sri.gob.ec/comprobantes-electronicos-internet/pages/consultas/recibidos/comprobantesRecibidos.jsf";
const SRI_BROWSER_LANGUAGES = ["es-EC", "es", "en-US"];
const MAX_SEARCH_ATTEMPTS = 2;
export const SRI_MONTH_OPTIONS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

export type SriMonthOption = (typeof SRI_MONTH_OPTIONS)[number];

const MONTH_NUMBER_BY_NAME: Record<SriMonthOption, number> = {
  Enero: 1,
  Febrero: 2,
  Marzo: 3,
  Abril: 4,
  Mayo: 5,
  Junio: 6,
  Julio: 7,
  Agosto: 8,
  Septiembre: 9,
  Octubre: 10,
  Noviembre: 11,
  Diciembre: 12,
};

export function getSriYearOptions(
  currentYear = new Date().getFullYear(),
): [string, string, string, string, string] {
  return [
    String(currentYear),
    String(currentYear - 1),
    String(currentYear - 2),
    String(currentYear - 3),
    String(currentYear - 4),
  ];
}

export function getMonthNumber(month?: SriMonthOption): number | undefined {
  if (month === undefined) {
    return undefined;
  }
  return MONTH_NUMBER_BY_NAME[month];
}

const sriYearOptions = getSriYearOptions();

export function isOnRecibidosPage(url: string): boolean {
  try {
    return new URL(url).pathname === new URL(SRI_RECIBIDOS_URL).pathname;
  } catch {
    return false;
  }
}

function isMissingReportLinkError(err: unknown): boolean {
  return (
    err instanceof PortalError &&
    err.message.includes("frmPrincipal:lnkTxtlistado")
  );
}

async function searchAndDownloadReport(
  page: Page,
  period: SearchPeriod,
): Promise<string> {
  for (let attempt = 1; attempt <= MAX_SEARCH_ATTEMPTS; attempt++) {
    const outcome: SearchOutcome = await searchByPeriod(page, period);
    if (outcome === "no_results") {
      throw new PortalError(
        "Search returned no results for the selected period",
      );
    }
    try {
      return await downloadReport(page);
    } catch (err) {
      if (!isMissingReportLinkError(err) || attempt === MAX_SEARCH_ATTEMPTS) {
        throw err;
      }
      await page.waitForTimeout(1500);
    }
  }

  throw new Error("Unreachable search retry state");
}

async function withDeadline<T>(
  promise: Promise<T>,
  timeoutMs: number,
): Promise<T> {
  const signal = AbortSignal.timeout(timeoutMs);

  return await new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(
        new PortalError(
          `list_received_documents timed out after ${timeoutMs}ms before the SRI portal completed the request`,
        ),
      );
    };

    signal.addEventListener("abort", onAbort, { once: true });

    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      },
    );
  });
}

export const listReceivedDocumentsSchema = z.object({
  year: z
    .enum(sriYearOptions)
    .describe(
      `One of the 5 years currently exposed by the SRI portal, newest first (${sriYearOptions.join(", ")}). This list is generated when the server starts.`,
    ),
  month: z
    .enum(SRI_MONTH_OPTIONS)
    .optional()
    .describe(
      "Spanish month name with capitalized first letter (Enero..Diciembre). Omit to query all 12 months of the selected year.",
    ),
  day: z
    .number()
    .int()
    .min(1)
    .max(31)
    .optional()
    .describe(
      "Day of month (1-31). Omit to query the whole month; when month is also omitted, this day-of-month is queried across all 12 months of the selected year.",
    ),
});

export type ListReceivedDocumentsInput = z.infer<
  typeof listReceivedDocumentsSchema
>;

export async function listReceivedDocuments(
  args: ListReceivedDocumentsInput,
  creds: SriCredentials,
): Promise<DocumentRecord[]> {
  const periods = expandPeriod(
    Number(args.year),
    getMonthNumber(args.month),
    args.day,
  );
  const headless = loadSriHeadless();

  let browser: Browser | undefined;
  try {
    return await withDeadline(
      (async () => {
        // Use Firefox: Playwright's Firefox does not expose navigator.webdriver
        // and leaves far fewer automation fingerprints than Chromium. The SRI
        // recibidos page uses invisible captcha that detects Chromium-controlled
        // automation (CDP runtime, webdriver flag, missing chrome.cdc properties).
        browser = await firefox.launch({ headless, slowMo: headless ? 0 : 75 });
        const context = await browser.newContext({
          locale: "es-EC",
          timezoneId: "America/Guayaquil",
          viewport: headless ? { width: 1366, height: 768 } : null,
          colorScheme: "light",
          extraHTTPHeaders: {
            "Accept-Language": "es-EC,es;q=0.9,en;q=0.8",
          },
        });

        // Reduce locale/viewport mismatches versus a real Ecuadorian user session.
        await context.addInitScript((languages) => {
          Object.defineProperty(navigator, "language", {
            configurable: true,
            get: () => languages[0],
          });
          Object.defineProperty(navigator, "languages", {
            configurable: true,
            get: () => languages,
          });
        }, SRI_BROWSER_LANGUAGES);

        const page = await context.newPage();
        page.setDefaultTimeout(SRI_ACTION_TIMEOUT_MS);
        page.setDefaultNavigationTimeout(SRI_ACTION_TIMEOUT_MS);

        await login(page, {
          user: creds.user,
          password: creds.password,
        });

        if (!isOnRecibidosPage(page.url())) {
          // If login did not already land on recibidos, navigate there with retry.
          // The SRI may redirect to OAuth if the session cookie isn't fully set
          // yet — retry up to 3 times.
          let navigated = false;
          for (let attempt = 0; attempt < 3; attempt++) {
            await page.goto(SRI_RECIBIDOS_URL, {
              waitUntil: "domcontentloaded",
              timeout: SRI_ACTION_TIMEOUT_MS,
            });
            await page.waitForLoadState("networkidle").catch(() => {});
            if (isOnRecibidosPage(page.url())) {
              navigated = true;
              break;
            }
            // Got bounced somewhere else — wait and retry.
            await page.waitForTimeout(1500);
          }
          if (!navigated) {
            throw new Error("Failed to navigate to recibidos page after login");
          }
        }

        const merged: DocumentRecord[] = [];
        for (const period of periods) {
          let txt: string;
          try {
            txt = await searchAndDownloadReport(page, period);
          } catch (err) {
            if (
              err instanceof PortalError &&
              err.message ===
                "Search returned no results for the selected period"
            ) {
              continue;
            }
            throw err;
          }
          const records = parseReport(txt);
          merged.push(...records);
        }
        return merged;
      })(),
      SRI_LIST_OPERATION_TIMEOUT_MS,
    );
  } finally {
    await browser?.close();
  }
}
