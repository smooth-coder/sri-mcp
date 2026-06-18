import { describe, test, expect } from "bun:test";
import { parseReport } from "./reportParser.ts";
import type { InvoiceRecord } from "../types.ts";

const CLAVE_A = "1".repeat(49);
const CLAVE_B = "2".repeat(49);

const HEADER =
  "Comprobante\tSerie\tClave de Acceso\tFecha Autorizacion\tFecha Emision\tValor Sin Impuestos\tIVA\tImporte Total";

function row(
  comprobante: string,
  serie: string,
  clave: string,
  fechaAut: string,
  fechaEmi: string,
  valorSin: string,
  iva: string,
  total: string,
): string {
  return [comprobante, serie, clave, fechaAut, fechaEmi, valorSin, iva, total].join("\t");
}

describe("parseReport", () => {
  describe("valid TXT", () => {
    const txt = [
      HEADER,
      row("Factura", "001-002", CLAVE_A, "15/01/2024", "10/01/2024", "100,00", "15,00", "115,00"),
      row("Nota de Credito", "003-004", CLAVE_B, "20/02/2024", "18/02/2024", "200,50", "48,12", "248,62"),
    ].join("\n");

    test("returns one record per data row (header skipped)", () => {
      const result = parseReport(txt);
      expect(result).toHaveLength(2);
    });

    test("maps all 8 fields correctly on the first record", () => {
      const result = parseReport(txt);
      expect(result[0]).toEqual({
        claveAcceso: CLAVE_A,
        comprobante: "Factura",
        serie: "001-002",
        fechaAutorizacion: "15/01/2024",
        fechaEmision: "10/01/2024",
        valorSinImpuestos: 100,
        iva: 15,
        importeTotal: 115,
      } satisfies InvoiceRecord);
    });

    test("maps all 8 fields correctly on the second record", () => {
      const result = parseReport(txt);
      expect(result[1]).toEqual({
        claveAcceso: CLAVE_B,
        comprobante: "Nota de Credito",
        serie: "003-004",
        fechaAutorizacion: "20/02/2024",
        fechaEmision: "18/02/2024",
        valorSinImpuestos: 200.5,
        iva: 48.12,
        importeTotal: 248.62,
      } satisfies InvoiceRecord);
    });
  });

  describe("empty input", () => {
    test("empty string returns []", () => {
      expect(parseReport("")).toEqual([]);
    });

    test("whitespace-only string returns []", () => {
      expect(parseReport("   \n\n  \r\n")).toEqual([]);
    });

    test("header-only (no data rows) returns []", () => {
      expect(parseReport(HEADER)).toEqual([]);
    });
  });

  describe("malformed lines", () => {
    test("a row with too few columns is skipped, valid rows returned", () => {
      const txt = [
        HEADER,
        "Factura\t001-002\tonly-three-columns",
        row("Factura", "001-002", CLAVE_A, "15/01/2024", "10/01/2024", "100,00", "15,00", "115,00"),
      ].join("\n");
      const result = parseReport(txt);
      expect(result).toHaveLength(1);
      expect(result[0]?.claveAcceso).toBe(CLAVE_A);
    });

    test("multiple malformed rows among valid ones are all skipped", () => {
      const txt = [
        HEADER,
        "bad\trow",
        row("Factura", "001-002", CLAVE_A, "15/01/2024", "10/01/2024", "100,00", "15,00", "115,00"),
        "another\tbad\trow\twith\tfive\tcols\tonly",
        row("Nota de Credito", "003-004", CLAVE_B, "20/02/2024", "18/02/2024", "200,50", "48,12", "248,62"),
      ].join("\n");
      const result = parseReport(txt);
      expect(result).toHaveLength(2);
    });

    test("blank lines between rows are skipped", () => {
      const txt = [
        HEADER,
        "",
        row("Factura", "001-002", CLAVE_A, "15/01/2024", "10/01/2024", "100,00", "15,00", "115,00"),
        "   ",
      ].join("\n");
      const result = parseReport(txt);
      expect(result).toHaveLength(1);
    });
  });

  describe("claveAcceso validation", () => {
    test("a record whose claveAcceso is not 49 digits is skipped", () => {
      const txt = [
        HEADER,
        row("Factura", "001-002", "1".repeat(48), "15/01/2024", "10/01/2024", "100,00", "15,00", "115,00"),
        row("Nota de Credito", "003-004", CLAVE_B, "20/02/2024", "18/02/2024", "200,50", "48,12", "248,62"),
      ].join("\n");
      const result = parseReport(txt);
      expect(result).toHaveLength(1);
      expect(result[0]?.claveAcceso).toBe(CLAVE_B);
    });

    test("a 50-digit claveAcceso is skipped (must be exactly 49)", () => {
      const txt = [
        HEADER,
        row("Factura", "001-002", "1".repeat(50), "15/01/2024", "10/01/2024", "100,00", "15,00", "115,00"),
      ].join("\n");
      expect(parseReport(txt)).toEqual([]);
    });

    test("a non-numeric claveAcceso is skipped", () => {
      const clave = "X".repeat(49);
      const txt = [
        HEADER,
        row("Factura", "001-002", clave, "15/01/2024", "10/01/2024", "100,00", "15,00", "115,00"),
      ].join("\n");
      expect(parseReport(txt)).toEqual([]);
    });
  });

  describe("Ecuadorian decimal format", () => {
    test("comma decimal separator is converted to dot", () => {
      const txt = [
        HEADER,
        row("Factura", "001-002", CLAVE_A, "15/01/2024", "10/01/2024", "1234,56", "15,99", "1250,55"),
      ].join("\n");
      const result = parseReport(txt);
      expect(result[0]?.valorSinImpuestos).toBe(1234.56);
      expect(result[0]?.iva).toBe(15.99);
      expect(result[0]?.importeTotal).toBe(1250.55);
    });

    test("zero values parse correctly", () => {
      const txt = [
        HEADER,
        row("Factura", "001-002", CLAVE_A, "15/01/2024", "10/01/2024", "0,00", "0,00", "0,00"),
      ].join("\n");
      const result = parseReport(txt);
      expect(result[0]?.valorSinImpuestos).toBe(0);
      expect(result[0]?.iva).toBe(0);
      expect(result[0]?.importeTotal).toBe(0);
    });

    test("already-dot decimals parse correctly", () => {
      const txt = [
        HEADER,
        row("Factura", "001-002", CLAVE_A, "15/01/2024", "10/01/2024", "1234.56", "15.99", "1250.55"),
      ].join("\n");
      const result = parseReport(txt);
      expect(result[0]?.valorSinImpuestos).toBe(1234.56);
      expect(result[0]?.importeTotal).toBe(1250.55);
    });
  });

  describe("field trimming", () => {
    test("leading/trailing whitespace is trimmed from text fields", () => {
      const txt = [
        HEADER,
        row("  Factura  ", "  001-002  ", CLAVE_A, "  15/01/2024  ", "  10/01/2024  ", "100,00", "15,00", "115,00"),
      ].join("\n");
      const result = parseReport(txt);
      expect(result[0]?.comprobante).toBe("Factura");
      expect(result[0]?.serie).toBe("001-002");
      expect(result[0]?.fechaAutorizacion).toBe("15/01/2024");
      expect(result[0]?.fechaEmision).toBe("10/01/2024");
    });
  });
});
