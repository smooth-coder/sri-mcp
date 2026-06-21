import { describe, test, expect } from "bun:test";
import {
  getReceivedDocumentXml,
  getReceivedDocumentXmlSchema,
} from "./get-received-document-xml.ts";
import type { FetchImpl } from "../sri/authorization-ws.ts";
import { WebServiceError } from "../errors.ts";

const CLAVE = "1".repeat(49);
const XML =
  '<?xml version="1.0"?><factura id="comprobante"><total>12.50</total></factura>';

function fetchReturning(body: string): FetchImpl {
  return async () =>
    new Response(body, {
      status: 200,
      headers: { "Content-Type": "text/xml" },
    });
}

function fetchThrowing(err: unknown): FetchImpl {
  return async () => {
    throw err;
  };
}

describe("getReceivedDocumentXmlSchema", () => {
  test("accepts a 49-digit claveAcceso", () => {
    const parsed = getReceivedDocumentXmlSchema.safeParse({
      claveAcceso: CLAVE,
    });
    expect(parsed.success).toBe(true);
  });

  test("rejects a non-49-digit claveAcceso", () => {
    const parsed = getReceivedDocumentXmlSchema.safeParse({
      claveAcceso: "123",
    });
    expect(parsed.success).toBe(false);
  });
});

function textOf(result: {
  content: ReadonlyArray<{ type: string; text?: string }>;
}): string {
  return result.content[0]?.text ?? "";
}

describe("getReceivedDocumentXml handler", () => {
  test("returns XML + filename on a successful AUTORIZADO fetch", async () => {
    const soapBody = [
      '<?xml version="1.0"?>',
      '<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/">',
      "  <soapenv:Body>",
      "    <RespuestaAutorizacionComprobante>",
      "      <autorizaciones>",
      "        <autorizacion>",
      "          <estado>AUTORIZADO</estado>",
      `          <comprobante><![CDATA[${XML}]]></comprobante>`,
      "          <mensajes/>",
      "        </autorizacion>",
      "      </autorizaciones>",
      "    </RespuestaAutorizacionComprobante>",
      "  </soapenv:Body>",
      "</soapenv:Envelope>",
    ].join("\n");

    const result = await getReceivedDocumentXml(
      { claveAcceso: CLAVE },
      fetchReturning(soapBody),
    );

    expect(result.isError).toBeUndefined();
    expect(textOf(result)).toBe(XML);
    expect(result.structuredContent).toEqual({
      xml: XML,
      filename: `${CLAVE}.xml`,
    });
  });

  test("maps WebServiceError to an MCP error result with estado + mensajes", async () => {
    const result = await getReceivedDocumentXml(
      { claveAcceso: CLAVE },
      fetchThrowing(
        new WebServiceError("NO AUTORIZADO", [
          "30: CLAVE ACCESO NO ENCONTRADA",
        ]),
      ),
    );

    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("estado=NO AUTORIZADO");
    expect(textOf(result)).toContain("30: CLAVE ACCESO NO ENCONTRADA");
  });

  test("maps a generic error to an MCP error result", async () => {
    const result = await getReceivedDocumentXml(
      { claveAcceso: CLAVE },
      fetchThrowing(new Error("network down")),
    );

    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("network down");
  });
});
