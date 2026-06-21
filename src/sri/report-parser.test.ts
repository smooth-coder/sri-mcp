import { describe, test, expect } from "bun:test";
import { parseReport } from "./report-parser.ts";
import type { DocumentRecord } from "../types.ts";

const CLAVE_A = "1".repeat(49);
const CLAVE_B = "2".repeat(49);

const HEADER =
  "RUC_EMISOR\tRAZON_SOCIAL_EMISOR\tTIPO_COMPROBANTE\tSERIE_COMPROBANTE\tCLAVE_ACCESO\tFECHA_AUTORIZACION\tFECHA_EMISION\tIDENTIFICACION_RECEPTOR\tVALOR_SIN_IMPUESTOS\tIVA\tIMPORTE_TOTAL\tNUMERO_DOCUMENTO_MODIFICADO";

function row(
  rucEmisor: string,
  razonSocial: string,
  comprobante: string,
  serie: string,
  clave: string,
  fechaAut: string,
  fechaEmi: string,
  receptor: string,
  valorSin: string,
  iva: string,
  total: string,
  docMod: string = "",
): string {
  return [
    rucEmisor,
    razonSocial,
    comprobante,
    serie,
    clave,
    fechaAut,
    fechaEmi,
    receptor,
    valorSin,
    iva,
    total,
    docMod,
  ].join("\t");
}

describe("parseReport", () => {
  describe("valid TXT", () => {
    const txt = [
      HEADER,
      row(
        "1791287541001",
        "MEGADATOS S.A.",
        "Factura",
        "001-012-022553870",
        CLAVE_A,
        "15/01/2024 04:18:55",
        "10/01/2024",
        "1206316661",
        "100,00",
        "15,00",
        "115,00",
      ),
      row(
        "1790016919001",
        "CORPORACION FAVORITA C.A.",
        "Nota de Credito",
        "003-004",
        CLAVE_B,
        "20/02/2024 10:00:00",
        "18/02/2024",
        "1206316661001",
        "200,50",
        "48,12",
        "248,62",
      ),
    ].join("\n");

    test("returns one record per data row (header skipped)", () => {
      const result = parseReport(txt);
      expect(result).toHaveLength(2);
    });

    test("maps all 12 fields correctly on the first record", () => {
      const result = parseReport(txt);
      expect(result[0]).toEqual({
        rucEmisor: "1791287541001",
        razonSocialEmisor: "MEGADATOS S.A.",
        comprobante: "Factura",
        serie: "001-012-022553870",
        claveAcceso: CLAVE_A,
        fechaAutorizacion: "15/01/2024 04:18:55",
        fechaEmision: "10/01/2024",
        identificacionReceptor: "1206316661",
        valorSinImpuestos: 100,
        iva: 15,
        importeTotal: 115,
        numeroDocumentoModificado: "",
      } satisfies DocumentRecord);
    });

    test("maps all 12 fields correctly on the second record", () => {
      const result = parseReport(txt);
      expect(result[1]).toEqual({
        rucEmisor: "1790016919001",
        razonSocialEmisor: "CORPORACION FAVORITA C.A.",
        comprobante: "Nota de Credito",
        serie: "003-004",
        claveAcceso: CLAVE_B,
        fechaAutorizacion: "20/02/2024 10:00:00",
        fechaEmision: "18/02/2024",
        identificacionReceptor: "1206316661001",
        valorSinImpuestos: 200.5,
        iva: 48.12,
        importeTotal: 248.62,
        numeroDocumentoModificado: "",
      } satisfies DocumentRecord);
    });
  });

  describe("real-world data from SRI", () => {
    test("parses actual SRI recibidos TXT with leading-dot decimals (.72, .23)", () => {
      const txt = [
        HEADER,
        row(
          "1790710319001",
          "FARMACIAS Y COMISARIATOS DE MEDICINAS S.A. FARCOMED",
          "Factura",
          "003-028-000127344",
          CLAVE_A,
          "06/06/2026 21:58:58",
          "06/06/2026",
          "1206316661",
          "24.68",
          ".72",
          "25.4",
        ),
      ].join("\n");
      const result = parseReport(txt);
      expect(result).toHaveLength(1);
      expect(result[0]?.iva).toBe(0.72);
      expect(result[0]?.valorSinImpuestos).toBe(24.68);
      expect(result[0]?.importeTotal).toBe(25.4);
    });

    test("parses zero IVA (0) correctly", () => {
      const txt = [
        HEADER,
        row(
          "1791984722001",
          "FARMAENLACE CIA. LTDA.",
          "Factura",
          "013-005-000667440",
          CLAVE_A,
          "10/06/2026 00:47:41",
          "09/06/2026",
          "1206316661",
          "12.09",
          "0",
          "12.09",
        ),
      ].join("\n");
      const result = parseReport(txt);
      expect(result[0]?.iva).toBe(0);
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
        "1791287541001\tMEGADATOS S.A.\tonly-three-columns",
        row(
          "1791287541001",
          "MEGADATOS S.A.",
          "Factura",
          "001-012",
          CLAVE_A,
          "15/01/2024",
          "10/01/2024",
          "1206316661",
          "100,00",
          "15,00",
          "115,00",
        ),
      ].join("\n");
      const result = parseReport(txt);
      expect(result).toHaveLength(1);
      expect(result[0]?.claveAcceso).toBe(CLAVE_A);
    });

    test("multiple malformed rows among valid ones are all skipped", () => {
      const txt = [
        HEADER,
        "bad\trow",
        row(
          "1791287541001",
          "MEGADATOS S.A.",
          "Factura",
          "001-012",
          CLAVE_A,
          "15/01/2024",
          "10/01/2024",
          "1206316661",
          "100,00",
          "15,00",
          "115,00",
        ),
        "another\tbad\trow\twith\tfive\tcols\tonly",
        row(
          "1790016919001",
          "CORPORACION FAVORITA C.A.",
          "Nota de Credito",
          "003-004",
          CLAVE_B,
          "20/02/2024",
          "18/02/2024",
          "1206316661",
          "200,50",
          "48,12",
          "248,62",
        ),
      ].join("\n");
      const result = parseReport(txt);
      expect(result).toHaveLength(2);
    });

    test("blank lines between rows are skipped", () => {
      const txt = [
        HEADER,
        "",
        row(
          "1791287541001",
          "MEGADATOS S.A.",
          "Factura",
          "001-012",
          CLAVE_A,
          "15/01/2024",
          "10/01/2024",
          "1206316661",
          "100,00",
          "15,00",
          "115,00",
        ),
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
        row(
          "1791287541001",
          "MEGADATOS S.A.",
          "Factura",
          "001-012",
          "1".repeat(48),
          "15/01/2024",
          "10/01/2024",
          "1206316661",
          "100,00",
          "15,00",
          "115,00",
        ),
        row(
          "1790016919001",
          "CORPORACION FAVORITA C.A.",
          "Nota de Credito",
          "003-004",
          CLAVE_B,
          "20/02/2024",
          "18/02/2024",
          "1206316661",
          "200,50",
          "48,12",
          "248,62",
        ),
      ].join("\n");
      const result = parseReport(txt);
      expect(result).toHaveLength(1);
      expect(result[0]?.claveAcceso).toBe(CLAVE_B);
    });

    test("a 50-digit claveAcceso is skipped (must be exactly 49)", () => {
      const txt = [
        HEADER,
        row(
          "1791287541001",
          "MEGADATOS S.A.",
          "Factura",
          "001-012",
          "1".repeat(50),
          "15/01/2024",
          "10/01/2024",
          "1206316661",
          "100,00",
          "15,00",
          "115,00",
        ),
      ].join("\n");
      expect(parseReport(txt)).toEqual([]);
    });

    test("a non-numeric claveAcceso is skipped", () => {
      const clave = "X".repeat(49);
      const txt = [
        HEADER,
        row(
          "1791287541001",
          "MEGADATOS S.A.",
          "Factura",
          "001-012",
          clave,
          "15/01/2024",
          "10/01/2024",
          "1206316661",
          "100,00",
          "15,00",
          "115,00",
        ),
      ].join("\n");
      expect(parseReport(txt)).toEqual([]);
    });
  });

  describe("Ecuadorian decimal format", () => {
    test("comma decimal separator is converted to dot", () => {
      const txt = [
        HEADER,
        row(
          "1791287541001",
          "MEGADATOS S.A.",
          "Factura",
          "001-012",
          CLAVE_A,
          "15/01/2024",
          "10/01/2024",
          "1206316661",
          "1234,56",
          "15,99",
          "1250,55",
        ),
      ].join("\n");
      const result = parseReport(txt);
      expect(result[0]?.valorSinImpuestos).toBe(1234.56);
      expect(result[0]?.iva).toBe(15.99);
      expect(result[0]?.importeTotal).toBe(1250.55);
    });

    test("zero values parse correctly", () => {
      const txt = [
        HEADER,
        row(
          "1791287541001",
          "MEGADATOS S.A.",
          "Factura",
          "001-012",
          CLAVE_A,
          "15/01/2024",
          "10/01/2024",
          "1206316661",
          "0,00",
          "0,00",
          "0,00",
        ),
      ].join("\n");
      const result = parseReport(txt);
      expect(result[0]?.valorSinImpuestos).toBe(0);
      expect(result[0]?.iva).toBe(0);
      expect(result[0]?.importeTotal).toBe(0);
    });

    test("already-dot decimals parse correctly", () => {
      const txt = [
        HEADER,
        row(
          "1791287541001",
          "MEGADATOS S.A.",
          "Factura",
          "001-012",
          CLAVE_A,
          "15/01/2024",
          "10/01/2024",
          "1206316661",
          "1234.56",
          "15.99",
          "1250.55",
        ),
      ].join("\n");
      const result = parseReport(txt);
      expect(result[0]?.valorSinImpuestos).toBe(1234.56);
      expect(result[0]?.importeTotal).toBe(1250.55);
    });

    test("leading-dot decimals (.72) parse correctly", () => {
      const txt = [
        HEADER,
        row(
          "1791287541001",
          "MEGADATOS S.A.",
          "Factura",
          "001-012",
          CLAVE_A,
          "15/01/2024",
          "10/01/2024",
          "1206316661",
          "100,00",
          ".72",
          "100,72",
        ),
      ].join("\n");
      const result = parseReport(txt);
      expect(result[0]?.iva).toBe(0.72);
    });
  });

  describe("field trimming", () => {
    test("leading/trailing whitespace is trimmed from text fields", () => {
      const txt = [
        HEADER,
        row(
          "  1791287541001  ",
          "  MEGADATOS S.A.  ",
          "  Factura  ",
          "  001-012  ",
          CLAVE_A,
          "  15/01/2024  ",
          "  10/01/2024  ",
          "  1206316661  ",
          "100,00",
          "15,00",
          "115,00",
        ),
      ].join("\n");
      const result = parseReport(txt);
      expect(result[0]?.rucEmisor).toBe("1791287541001");
      expect(result[0]?.razonSocialEmisor).toBe("MEGADATOS S.A.");
      expect(result[0]?.comprobante).toBe("Factura");
      expect(result[0]?.serie).toBe("001-012");
      expect(result[0]?.fechaAutorizacion).toBe("15/01/2024");
      expect(result[0]?.fechaEmision).toBe("10/01/2024");
      expect(result[0]?.identificacionReceptor).toBe("1206316661");
    });
  });

  describe("numeroDocumentoModificado", () => {
    test("empty last column produces empty string", () => {
      const txt = [
        HEADER,
        row(
          "1791287541001",
          "MEGADATOS S.A.",
          "Factura",
          "001-012",
          CLAVE_A,
          "15/01/2024",
          "10/01/2024",
          "1206316661",
          "100,00",
          "15,00",
          "115,00",
          "",
        ),
      ].join("\n");
      const result = parseReport(txt);
      expect(result[0]?.numeroDocumentoModificado).toBe("");
    });

    test("non-empty last column is preserved", () => {
      const txt = [
        HEADER,
        row(
          "1791287541001",
          "MEGADATOS S.A.",
          "Factura",
          "001-012",
          CLAVE_A,
          "15/01/2024",
          "10/01/2024",
          "1206316661",
          "100,00",
          "15,00",
          "115,00",
          "001-012-000001234",
        ),
      ].join("\n");
      const result = parseReport(txt);
      expect(result[0]?.numeroDocumentoModificado).toBe("001-012-000001234");
    });
  });
});
