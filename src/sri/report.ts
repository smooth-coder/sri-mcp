import type { Page } from "playwright";
import { PortalError } from "../errors.ts";

export async function downloadReport(page: Page): Promise<string> {
  // The SRI recibidos portal exposes a "Descargar reporte" link. The proven
  // approach (from easy-sri-wxt content.ts:487-516) is NOT a Playwright
  // download event — it fetches the link's href from within the page context
  // using the page's cookies (credentials: 'include'). This returns the TXT
  // directly as a string, avoiding temp files and download-event flakiness.
  let txt: string | null;
  try {
    txt = await page.evaluate(async () => {
      const link = Array.from(document.querySelectorAll("a")).find((a) =>
        a.textContent?.includes("Descargar reporte"),
      ) as HTMLAnchorElement | undefined;
      if (!link) return null;
      const href = link.href;
      if (!href || href.startsWith("javascript") || href === "#") return null;
      const resp = await fetch(href, { credentials: "include" });
      if (!resp.ok) throw new Error(`Report fetch failed: HTTP ${resp.status}`);
      return await resp.text();
    });
  } catch (err) {
    throw new PortalError(
      `Report download failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  if (txt === null) {
    throw new PortalError('"Descargar reporte" link not found or has no usable href on the recibidos results page');
  }

  // No persistence: the TXT lives only in memory for the caller to parse.
  return txt;
}
