import type { DocumentRecord } from "../types.ts";

// SRI recibidos TXT report format (12 tab-separated columns):
//   0  RUC_EMISOR
//   1  RAZON_SOCIAL_EMISOR
//   2  TIPO_COMPROBANTE
//   3  SERIE_COMPROBANTE
//   4  CLAVE_ACCESO (49 digits)
//   5  FECHA_AUTORIZACION
//   6  FECHA_EMISION
//   7  IDENTIFICACION_RECEPTOR
//   8  VALOR_SIN_IMPUESTOS
//   9  IVA
//  10  IMPORTE_TOTAL
//  11  NUMERO_DOCUMENTO_MODIFICADO (often empty)
const COLUMN_COUNT = 12;
const CLAVE_ACCESO_RE = /^\d{49}$/;

function parseDecimal(raw: string | undefined): number {
  return parseFloat(raw?.replace(",", ".") ?? "0") || 0;
}

export function parseReport(txt: string): DocumentRecord[] {
  const lines = txt.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length < 2) return [];

  const records: DocumentRecord[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i]!.split("\t");
    if (cols.length < COLUMN_COUNT) continue;

    const claveAcceso = cols[4]?.trim() ?? "";
    if (!CLAVE_ACCESO_RE.test(claveAcceso)) continue;

    records.push({
      rucEmisor: cols[0]?.trim() ?? "",
      razonSocialEmisor: cols[1]?.trim() ?? "",
      comprobante: cols[2]?.trim() ?? "",
      serie: cols[3]?.trim() ?? "",
      claveAcceso,
      fechaAutorizacion: cols[5]?.trim() ?? "",
      fechaEmision: cols[6]?.trim() ?? "",
      identificacionReceptor: cols[7]?.trim() ?? "",
      valorSinImpuestos: parseDecimal(cols[8]),
      iva: parseDecimal(cols[9]),
      importeTotal: parseDecimal(cols[10]),
      numeroDocumentoModificado: cols[11]?.trim() ?? "",
    });
  }

  return records;
}
