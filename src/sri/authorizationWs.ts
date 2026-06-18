import { XMLParser } from "fast-xml-parser";
import type { GetXmlResult } from "../types.ts";
import { PortalError, WebServiceError } from "../errors.ts";

export const DEFAULT_ENDPOINT =
  "https://cel.sri.gob.ec/comprobantes-electronicos-ws/AutorizacionComprobantesOffline";

export type FetchImpl = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

const AUTORIZADO = "AUTORIZADO";

function buildEnvelope(claveAcceso: string): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ec="http://ec.gob.sri.ws.autorizacion">',
    "  <soapenv:Body>",
    "    <ec:autorizacionComprobante>",
    `      <claveAccesoComprobante>${claveAcceso}</claveAccesoComprobante>`,
    "    </ec:autorizacionComprobante>",
    "  </soapenv:Body>",
    "</soapenv:Envelope>",
  ].join("\n");
}

type XmlObject = Record<string, unknown>;
type Autorizacion = {
  estado?: string;
  comprobante?: string;
  mensajes?: XmlObject;
};

function isObject(value: unknown): value is XmlObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function findAutorizaciones(root: unknown): Autorizacion[] {
  const found: Autorizacion[] = [];
  const walk = (node: unknown): void => {
    if (!isObject(node)) return;
    for (const key of Object.keys(node)) {
      if (key === "autorizacion") {
        const value: unknown = node[key];
        if (Array.isArray(value)) {
          for (const item of value) {
            if (isObject(item)) found.push(item as Autorizacion);
          }
        } else if (isObject(value)) {
          found.push(value as Autorizacion);
        }
      } else {
        walk(node[key]);
      }
    }
  };
  walk(root);
  return found;
}

function stringifyMensaje(m: unknown): string {
  if (typeof m === "string") return m;
  if (isObject(m)) {
    const id = m["identificador"];
    const rawText = m["mensaje"] ?? m["#text"] ?? "";
    const text = typeof rawText === "string" ? rawText : String(rawText ?? "");
    const idStr =
      typeof id === "string" || typeof id === "number" ? String(id) : "";
    return idStr.length > 0 ? `${idStr}: ${text}` : text;
  }
  return String(m ?? "");
}

function extractMensajes(mensajesNode: unknown): string[] {
  if (!isObject(mensajesNode)) return [];
  const value: unknown = mensajesNode["mensaje"];
  if (value === undefined || value === null || value === "") return [];
  const arr = Array.isArray(value) ? value : [value];
  return arr.map(stringifyMensaje).filter((s) => s.length > 0);
}

export async function fetchInvoiceXml(
  claveAcceso: string,
  endpoint?: string,
  fetchImpl: FetchImpl = fetch,
): Promise<GetXmlResult> {
  const resolvedEndpoint =
    endpoint ?? process.env.SRI_WS_ENDPOINT ?? DEFAULT_ENDPOINT;

  const init: RequestInit = {
    method: "POST",
    headers: { "Content-Type": "text/xml", SOAPAction: '""' },
    body: buildEnvelope(claveAcceso),
  };

  let body: string;
  try {
    const response = await fetchImpl(resolvedEndpoint, init);
    if (!response.ok) {
      throw new PortalError(
        `SRI web service returned HTTP ${response.status} ${response.statusText}`,
      );
    }
    body = await response.text();
  } catch (err) {
    if (err instanceof PortalError) throw err;
    if (err instanceof WebServiceError) throw err;
    throw new PortalError(
      `SRI web service request failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const parsed = new XMLParser({
    removeNSPrefix: true,
    processEntities: true,
  }).parse(body);

  const autorizaciones = findAutorizaciones(parsed);
  if (autorizaciones.length === 0) {
    throw new WebServiceError("SIN_AUTORIZACIONES", []);
  }

  const autorizado = autorizaciones.find(
    (a) =>
      a?.estado === AUTORIZADO &&
      typeof a?.comprobante === "string" &&
      a.comprobante.length > 0,
  );
  if (autorizado) {
    return {
      xml: autorizado.comprobante as string,
      filename: `${claveAcceso}.xml`,
    };
  }

  const first = autorizaciones[0];
  throw new WebServiceError(
    first?.estado ?? "NO AUTORIZADO",
    extractMensajes(first?.mensajes),
  );
}
