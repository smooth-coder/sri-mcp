import type { DocumentRecord } from "../types.ts";

const COL_RUC_EMISOR = 0;
const COL_RAZON_SOCIAL_EMISOR = 1;
const COL_TIPO_COMPROBANTE = 2;
const COL_SERIE_COMPROBANTE = 3;
const COL_CLAVE_ACCESO = 4;
const COL_FECHA_AUTORIZACION = 5;
const COL_FECHA_EMISION = 6;
const COL_IDENTIFICACION_RECEPTOR = 7;
const COL_VALOR_SIN_IMPUESTOS = 8;
const COL_IVA = 9;
const COL_IMPORTE_TOTAL = 10;
const COL_NUMERO_DOCUMENTO_MODIFICADO = 11;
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

    const claveAcceso = cols[COL_CLAVE_ACCESO]?.trim() ?? "";
    if (!CLAVE_ACCESO_RE.test(claveAcceso)) continue;

    records.push({
      rucEmisor: cols[COL_RUC_EMISOR]?.trim() ?? "",
      razonSocialEmisor: cols[COL_RAZON_SOCIAL_EMISOR]?.trim() ?? "",
      comprobante: cols[COL_TIPO_COMPROBANTE]?.trim() ?? "",
      serie: cols[COL_SERIE_COMPROBANTE]?.trim() ?? "",
      claveAcceso,
      fechaAutorizacion: cols[COL_FECHA_AUTORIZACION]?.trim() ?? "",
      fechaEmision: cols[COL_FECHA_EMISION]?.trim() ?? "",
      identificacionReceptor: cols[COL_IDENTIFICACION_RECEPTOR]?.trim() ?? "",
      valorSinImpuestos: parseDecimal(cols[COL_VALOR_SIN_IMPUESTOS]),
      iva: parseDecimal(cols[COL_IVA]),
      importeTotal: parseDecimal(cols[COL_IMPORTE_TOTAL]),
      numeroDocumentoModificado:
        cols[COL_NUMERO_DOCUMENTO_MODIFICADO]?.trim() ?? "",
    });
  }

  return records;
}
