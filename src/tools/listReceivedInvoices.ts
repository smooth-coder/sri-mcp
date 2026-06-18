import { z } from "zod";
import { chromium } from "playwright";
import { expandPeriod } from "../sri/dateRange.ts";
import { login } from "../sri/login.ts";
import { searchByPeriod } from "../sri/search.ts";
import { downloadReport } from "../sri/report.ts";
import { parseReport } from "../sri/reportParser.ts";
import type { InvoiceRecord } from "../types.ts";

const SRI_RECIBIDOS_URL =
  "https://srienlinea.sri.gob.ec/comprobantes-electronicos-internet/pages/consultas/recibidos/comprobantesRecibidos.jsf";

export const listReceivedInvoicesSchema = z.object({
  user: z.string().min(1),
  password: z.string().min(1),
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12).optional(),
  day: z.number().int().min(1).max(31).optional(),
});

export type ListReceivedInvoicesInput = z.infer<
  typeof listReceivedInvoicesSchema
>;

export async function listReceivedInvoices(
  input: ListReceivedInvoicesInput,
): Promise<InvoiceRecord[]> {
  const periods = expandPeriod(input.year, input.month, input.day);

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await login(page, {
      user: input.user,
      password: input.password,
    });

    // Navigate to the received invoices search page after login
    await page.goto(SRI_RECIBIDOS_URL, { waitUntil: "domcontentloaded" });

    const merged: InvoiceRecord[] = [];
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
