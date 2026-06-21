import { describe, test, expect, afterEach } from "bun:test";
import { fetchDocumentXml, type FetchImpl } from "./authorizationWs.ts";
import { ValidationError, WebServiceError } from "../errors.ts";
import { SRI_ACTION_TIMEOUT_MS } from "./constants.ts";

const DEFAULT_ENDPOINT =
  "https://cel.sri.gob.ec/comprobantes-electronicos-ws/AutorizacionComprobantesOffline";
const CLAVE = "1".repeat(49);

const UNESCAPED_COMPROBANTE =
  '<?xml version="1.0" encoding="UTF-8"?><factura id="comprobante"><infoTributaria><razonSocial>ACME & Co</razonSocial></infoTributaria></factura>';
const ESCAPED_COMPROBANTE =
  '&lt;?xml version="1.0" encoding="UTF-8"?&gt;&lt;factura id="comprobante"&gt;&lt;infoTributaria&gt;&lt;razonSocial&gt;ACME &amp; Co&lt;/razonSocial&gt;&lt;/infoTributaria&gt;&lt;/factura&gt;';
const CDATA_INNER =
  '<?xml version="1.0" encoding="UTF-8"?><factura id="comprobante"><infoTributaria><razonSocial>ACME</razonSocial></infoTributaria></factura>';
const CDATA_COMPROBANTE = `<![CDATA[${CDATA_INNER}]]>`;
const MENSAJES_INNER =
  "<mensaje><identificador>30</identificador><mensaje>CLAVE ACCESO NO ENCONTRADA</mensaje><tipo>ERROR</tipo></mensaje>";

function soapResponse(inner: string): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ns2="http://ec.gob.sri.ws.autorizacion">',
    "  <soapenv:Body>",
    "    <ns2:autorizacionComprobanteResponse>",
    `      ${inner}`,
    "    </ns2:autorizacionComprobanteResponse>",
    "  </soapenv:Body>",
    "</soapenv:Envelope>",
  ].join("\n");
}

function autorizacionXml(
  estado: string,
  comprobante: string,
  mensajesInner = "",
): string {
  const mensajes = mensajesInner
    ? `<mensajes>${mensajesInner}</mensajes>`
    : "<mensajes/>";
  return [
    "<RespuestaAutorizacionComprobante>",
    "  <autorizaciones>",
    "    <autorizacion>",
    `      <estado>${estado}</estado>`,
    `      <comprobante>${comprobante}</comprobante>`,
    `      ${mensajes}`,
    "    </autorizacion>",
    "  </autorizaciones>",
    "</RespuestaAutorizacionComprobante>",
  ].join("\n");
}

type FetchCall = { url: string; init: RequestInit };

function makeFetch(
  responseBody: string,
  opts: { status?: number } = {},
): FetchImpl & { calls: FetchCall[] } {
  const calls: FetchCall[] = [];
  const fn: FetchImpl = async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    calls.push({ url: String(input), init: init ?? ({} as RequestInit) });
    return new Response(responseBody, { status: opts.status ?? 200 });
  };
  return Object.assign(fn, { calls });
}

async function rejectionError<T>(
  promise: Promise<T>,
): Promise<unknown> {
  try {
    await promise;
  } catch (err) {
    return err;
  }
  throw new Error("expected promise to reject but it resolved");
}

describe("fetchDocumentXml", () => {
  describe("SOAP request envelope", () => {
    test("builds envelope with namespace, autorizacionComprobante, claveAccesoComprobante; POST + text/xml", async () => {
      const fetchImpl = makeFetch(
        soapResponse(autorizacionXml("AUTORIZADO", ESCAPED_COMPROBANTE)),
      );
      await fetchDocumentXml(CLAVE, undefined, fetchImpl);
      expect(fetchImpl.calls).toHaveLength(1);
      const call = fetchImpl.calls[0]!;
      expect(call.url).toBe(DEFAULT_ENDPOINT);
      expect(call.init.method).toBe("POST");
      const headers = (call.init.headers ?? {}) as Record<string, string>;
      expect(headers["Content-Type"]).toBe("text/xml");
      expect(call.init.signal).toBeInstanceOf(AbortSignal);
      expect(typeof call.init.body).toBe("string");
      const body = call.init.body as string;
      expect(body).toContain("http://ec.gob.sri.ws.autorizacion");
      expect(body).toContain("<ec:autorizacionComprobante>");
      expect(body).toContain(
        `<claveAccesoComprobante>${CLAVE}</claveAccesoComprobante>`,
      );
    });

    test("rejects invalid claveAcceso before calling fetch", async () => {
      const fetchImpl = makeFetch(
        soapResponse(autorizacionXml("AUTORIZADO", ESCAPED_COMPROBANTE)),
      );
      const err = await rejectionError(
        fetchDocumentXml("not-a-49-digit-clave", undefined, fetchImpl),
      );
      expect(err).toBeInstanceOf(ValidationError);
      expect((err as ValidationError).message).toBe("claveAcceso must be 49 digits");
      expect(fetchImpl.calls).toHaveLength(0);
    });
  });

  describe("comprobante unescaping", () => {
    test("unescapes XML entities in <comprobante> and returns the real XML", async () => {
      const fetchImpl = makeFetch(
        soapResponse(autorizacionXml("AUTORIZADO", ESCAPED_COMPROBANTE)),
      );
      const result = await fetchDocumentXml(CLAVE, undefined, fetchImpl);
      expect(result.xml).toBe(UNESCAPED_COMPROBANTE);
      expect(result.xml).not.toContain("&lt;");
      expect(result.xml).not.toContain("&gt;");
      expect(result.xml).toContain("ACME & Co");
    });

    test("returns raw CDATA content from <comprobante> as-is", async () => {
      const fetchImpl = makeFetch(
        soapResponse(autorizacionXml("AUTORIZADO", CDATA_COMPROBANTE)),
      );
      const result = await fetchDocumentXml(CLAVE, undefined, fetchImpl);
      expect(result.xml).toBe(CDATA_INNER);
      expect(result.xml).toContain("<factura");
      expect(result.xml).not.toContain("<![CDATA[");
    });
  });

  describe("estado handling", () => {
    test("returns GetXmlResult { xml, filename: <clave>.xml } when estado = AUTORIZADO", async () => {
      const fetchImpl = makeFetch(
        soapResponse(autorizacionXml("AUTORIZADO", ESCAPED_COMPROBANTE)),
      );
      const result = await fetchDocumentXml(CLAVE, undefined, fetchImpl);
      expect(result.filename).toBe(`${CLAVE}.xml`);
      expect(typeof result.xml).toBe("string");
      expect(result.xml.length).toBeGreaterThan(0);
    });

    test("throws WebServiceError with estado and mensajes when estado != AUTORIZADO", async () => {
      const fetchImpl = makeFetch(
        soapResponse(
          autorizacionXml("NO AUTORIZADO", "", MENSAJES_INNER),
        ),
      );
      const err = await rejectionError(
        fetchDocumentXml(CLAVE, undefined, fetchImpl),
      );
      expect(err).toBeInstanceOf(WebServiceError);
      const wsErr = err as WebServiceError;
      expect(wsErr.estado).toBe("NO AUTORIZADO");
      expect(wsErr.mensajes.length).toBeGreaterThan(0);
      expect(
        wsErr.mensajes.some((m) => m.includes("CLAVE ACCESO NO ENCONTRADA")),
      ).toBe(true);
    });

    test("throws WebServiceError when autorizaciones is empty (no comprobante)", async () => {
      const fetchImpl = makeFetch(
        soapResponse(
          "<RespuestaAutorizacionComprobante><autorizaciones></autorizaciones></RespuestaAutorizacionComprobante>",
        ),
      );
      const err = await rejectionError(
        fetchDocumentXml(CLAVE, undefined, fetchImpl),
      );
      expect(err).toBeInstanceOf(WebServiceError);
      expect((err as WebServiceError).code).toBe("WEBSERVICE_ERROR");
    });
  });

  describe("network failure", () => {
    test("throws WebServiceError(TRANSPORT_ERROR) when fetch rejects", async () => {
      const failingFetch: FetchImpl = async () => {
        throw new Error("connection refused");
      };
      const err = await rejectionError(
        fetchDocumentXml(CLAVE, undefined, failingFetch),
      );
      expect(err).toBeInstanceOf(WebServiceError);
      const wsErr = err as WebServiceError;
      expect(wsErr.estado).toBe("TRANSPORT_ERROR");
      expect(wsErr.mensajes).toBeInstanceOf(Array);
      expect(wsErr.mensajes.length).toBeGreaterThan(0);
      expect(wsErr.mensajes.some((m) => m.includes("connection refused"))).toBe(
        true,
      );
    });

    test("normalizes timeout aborts into a transport timeout message", async () => {
      const timeoutFetch: FetchImpl = async (_input, init) => {
        const signal = init?.signal;
        expect(signal).toBeInstanceOf(AbortSignal);
        throw Object.assign(new Error("operation timed out"), { name: "TimeoutError" });
      };
      const err = await rejectionError(
        fetchDocumentXml(CLAVE, undefined, timeoutFetch),
      );
      expect(err).toBeInstanceOf(WebServiceError);
      const wsErr = err as WebServiceError;
      expect(wsErr.estado).toBe("TRANSPORT_ERROR");
      expect(wsErr.mensajes).toContain(
        `SOAP request timed out after ${SRI_ACTION_TIMEOUT_MS}ms`,
      );
    });
  });

  describe("endpoint resolution", () => {
    const prevEnv = process.env.SRI_WS_ENDPOINT;

    afterEach(() => {
      if (prevEnv === undefined) delete process.env.SRI_WS_ENDPOINT;
      else process.env.SRI_WS_ENDPOINT = prevEnv;
    });

    test("defaults to the production AutorizacionComprobantesOffline endpoint", async () => {
      delete process.env.SRI_WS_ENDPOINT;
      const fetchImpl = makeFetch(
        soapResponse(autorizacionXml("AUTORIZADO", ESCAPED_COMPROBANTE)),
      );
      await fetchDocumentXml(CLAVE, undefined, fetchImpl);
      expect(fetchImpl.calls[0]?.url).toBe(DEFAULT_ENDPOINT);
    });

    test("uses SRI_WS_ENDPOINT env var when set (cert endpoint)", async () => {
      process.env.SRI_WS_ENDPOINT =
        "https://celcer.sri.gob.ec/comprobantes-electronicos-ws/AutorizacionComprobantesOffline";
      const fetchImpl = makeFetch(
        soapResponse(autorizacionXml("AUTORIZADO", ESCAPED_COMPROBANTE)),
      );
      await fetchDocumentXml(CLAVE, undefined, fetchImpl);
      expect(fetchImpl.calls[0]?.url).toBe(
        "https://celcer.sri.gob.ec/comprobantes-electronicos-ws/AutorizacionComprobantesOffline",
      );
    });

    test("explicit endpoint arg overrides env var", async () => {
      process.env.SRI_WS_ENDPOINT = "https://env.example/ws";
      const fetchImpl = makeFetch(
        soapResponse(autorizacionXml("AUTORIZADO", ESCAPED_COMPROBANTE)),
      );
      await fetchDocumentXml(CLAVE, "https://arg.example/ws", fetchImpl);
      expect(fetchImpl.calls[0]?.url).toBe("https://arg.example/ws");
    });
  });
});
