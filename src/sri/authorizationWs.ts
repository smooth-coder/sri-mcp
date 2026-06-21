import { XMLParser } from "fast-xml-parser";
import type { GetXmlResult } from "../types.ts";
import { ValidationError, WebServiceError } from "../errors.ts";
import { SRI_ACTION_TIMEOUT_MS } from "./constants.ts";

export const DEFAULT_ENDPOINT =
  "https://cel.sri.gob.ec/comprobantes-electronicos-ws/AutorizacionComprobantesOffline";

export type FetchImpl = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

const AUTORIZADO = "AUTORIZADO";
const CLAVE_ACCESO_REGEX = /^\d{49}$/;

function assertClaveAcceso(claveAcceso: string): void {
  if (!CLAVE_ACCESO_REGEX.test(claveAcceso)) {
    throw new ValidationError("claveAcceso must be 49 digits");
  }
}

function decodeXmlEntities(value: string): string {
  return value.replace(/&(?:lt|gt|amp|quot|apos);|&#(?:\d+|x[0-9a-fA-F]+);/g, (entity) => {
    switch (entity) {
      case "&lt;":
        return "<";
      case "&gt;":
        return ">";
      case "&amp;":
        return "&";
      case "&quot;":
        return '"';
      case "&apos;":
        return "'";
      default:
        if (entity.startsWith("&#x")) {
          return String.fromCodePoint(Number.parseInt(entity.slice(3, -1), 16));
        }
        return String.fromCodePoint(Number.parseInt(entity.slice(2, -1), 10));
    }
  });
}

function normalizeComprobanteXml(comprobante: string): string {
  return comprobante.includes("&") ? decodeXmlEntities(comprobante) : comprobante;
}

function getTransportErrorMessage(err: unknown): string {
  if (err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError")) {
    return `SOAP request timed out after ${SRI_ACTION_TIMEOUT_MS}ms`;
  }
  return err instanceof Error ? err.message : String(err);
}

function buildEnvelope(claveAcceso: string): string {
  assertClaveAcceso(claveAcceso);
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

export async function fetchDocumentXml(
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
    signal: AbortSignal.timeout(SRI_ACTION_TIMEOUT_MS),
  };

  let body: string;
  try {
    const response = await fetchImpl(resolvedEndpoint, init);
    if (!response.ok) {
      throw new WebServiceError("TRANSPORT_ERROR", [
        `HTTP ${response.status} ${response.statusText}`,
      ]);
    }
    body = await response.text();
  } catch (err) {
    if (err instanceof WebServiceError) throw err;
    throw new WebServiceError("TRANSPORT_ERROR", [getTransportErrorMessage(err)]);
  }

  const parsed = new XMLParser({
    removeNSPrefix: true,
    processEntities: false,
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
      xml: normalizeComprobanteXml(autorizado.comprobante as string),
      filename: `${claveAcceso}.xml`,
    };
  }

  const first = autorizaciones[0];
  throw new WebServiceError(
    first?.estado ?? "NO AUTORIZADO",
    extractMensajes(first?.mensajes),
  );
}
