import { describe, expect, test } from "bun:test";
import { isOnRecibidosPage } from "./listReceivedDocuments.ts";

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
