import type { InvoiceRecord } from "../types.ts";

const COLUMN_COUNT = 8;
const CLAVE_ACCESO_RE = /^\d{49}$/;

function parseDecimal(raw: string | undefined): number {
  return parseFloat(raw?.replace(",", ".") ?? "0") || 0;
}

export function parseReport(txt: string): InvoiceRecord[] {
  const lines = txt.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length < 2) return [];

  const records: InvoiceRecord[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i]!.split("\t");
    if (cols.length < COLUMN_COUNT) continue;

    const claveAcceso = cols[2]?.trim() ?? "";
    if (!CLAVE_ACCESO_RE.test(claveAcceso)) continue;

    records.push({
      comprobante: cols[0]?.trim() ?? "",
      serie: cols[1]?.trim() ?? "",
      claveAcceso,
      fechaAutorizacion: cols[3]?.trim() ?? "",
      fechaEmision: cols[4]?.trim() ?? "",
      valorSinImpuestos: parseDecimal(cols[5]),
      iva: parseDecimal(cols[6]),
      importeTotal: parseDecimal(cols[7]),
    });
  }

  return records;
}
