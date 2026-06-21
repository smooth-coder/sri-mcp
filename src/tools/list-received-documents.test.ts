import { describe, expect, test } from "bun:test";
import {
  getMonthNumber,
  getSriYearOptions,
  isOnRecibidosPage,
  SRI_MONTH_OPTIONS,
} from "./list-received-documents.ts";

describe("isOnRecibidosPage", () => {
  test("returns true for the recibidos page URL", () => {
    expect(
      isOnRecibidosPage(
        "https://srienlinea.sri.gob.ec/comprobantes-electronicos-internet/pages/consultas/recibidos/comprobantesRecibidos.jsf",
      ),
    ).toBe(true);
  });

  test("returns true when the recibidos path includes query params or hash", () => {
    expect(
      isOnRecibidosPage(
        "https://srienlinea.sri.gob.ec/comprobantes-electronicos-internet/pages/consultas/recibidos/comprobantesRecibidos.jsf?foo=bar#section",
      ),
    ).toBe(true);
  });

  test("returns false for non-recibidos URLs", () => {
    expect(
      isOnRecibidosPage(
        "https://srienlinea.sri.gob.ec/tuportal-internet/accederAplicacion.jspa?redireccion=57&idGrupo=55",
      ),
    ).toBe(false);
  });

  test("returns false for invalid URLs", () => {
    expect(isOnRecibidosPage("not a url")).toBe(false);
  });
});

describe("getSriYearOptions", () => {
  test("returns the current year plus the previous 4 years", () => {
    expect(getSriYearOptions(2026)).toEqual([
      "2026",
      "2025",
      "2024",
      "2023",
      "2022",
    ]);
  });

  test("keeps the list in descending order", () => {
    expect(getSriYearOptions(2030)).toEqual([
      "2030",
      "2029",
      "2028",
      "2027",
      "2026",
    ]);
  });
});

describe("getMonthNumber", () => {
  test("maps Spanish capitalized month names to month numbers", () => {
    expect(SRI_MONTH_OPTIONS.map((month) => getMonthNumber(month))).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
  });

  test("returns undefined when month is omitted", () => {
    expect(getMonthNumber()).toBeUndefined();
  });
});
