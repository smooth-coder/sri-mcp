import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import {
  getReceivedDocumentXml,
  getReceivedDocumentXmlSchema,
} from "./tools/getReceivedDocumentXml.ts";
import {
  listReceivedDocuments,
  listReceivedDocumentsSchema,
} from "./tools/listReceivedDocuments.ts";
import {
  CaptchaDetectedError,
  LoginError,
  PortalError,
  ValidationError,
  WebServiceError,
} from "./errors.ts";
import type { SriCredentials } from "./types.ts";

function toErrorResult(err: unknown): CallToolResult {
  if (err instanceof WebServiceError) {
    return {
      content: [
        {
          type: "text",
          text: `SRI web service error: estado=${err.estado}, mensajes: ${
            err.mensajes.length > 0 ? err.mensajes.join("; ") : "(none)"
          }`,
        },
      ],
      isError: true,
    };
  }
  if (
    err instanceof CaptchaDetectedError ||
    err instanceof LoginError ||
    err instanceof PortalError
  ) {
    return { content: [{ type: "text", text: err.message }], isError: true };
  }
  if (err instanceof ValidationError) {
    return {
      content: [{ type: "text", text: `Validation error: ${err.message}` }],
      isError: true,
    };
  }
  return {
    content: [
      {
        type: "text",
        text: `Error: ${err instanceof Error ? err.message : String(err)}`,
      },
    ],
    isError: true,
  };
}

export function createServer(creds?: SriCredentials | undefined): McpServer {
  const server = new McpServer({
    name: "mcp-sri",
    version: "0.0.0",
  });

  server.registerTool(
    "list_received_documents",
    {
      description:
        "List all electronic documents (facturas, notas de crédito, notas de débito, retenciones, liquidaciones, etc.) received from the SRI (Ecuador tax authority) for a given period. Each document includes emitter details (RUC, business name), document type, serie, authorization and emission dates, receiver ID, tax breakdown (net, IVA, total), and the 49-digit clave de acceso. `month` must be a Spanish capitalized month name (`Enero`..`Diciembre`). `year` must be one of the 5 years currently exposed by the SRI portal; the exact allowed values are published in the input schema dynamically when the server starts. If no month is given, all 12 months of the year are queried; if no day is given, all days of the month. Requires SRI credentials, which must be configured via the SRI_USER and SRI_PASSWORD environment variables (not passed as tool arguments). Internally, the server still submits numeric year/month values to the SRI portal.",
      inputSchema: listReceivedDocumentsSchema,
    },
    async (args) => {
      if (creds === undefined) {
        return {
          content: [
            {
              type: "text",
              text: "SRI credentials not configured: set the SRI_USER and SRI_PASSWORD environment variables to use list_received_documents.",
            },
          ],
          isError: true,
        };
      }
      try {
        const records = await listReceivedDocuments(args, creds);
        return {
          content: [{ type: "text", text: JSON.stringify({ count: records.length, documents: records }, null, 2) }],
        };
      } catch (err) {
        return toErrorResult(err);
      }
    },
  );

  server.registerTool(
    "get_received_document_xml",
    {
      description:
        "Retrieve the authorized XML of a single electronic document from the SRI (Ecuador tax authority) by its 49-digit clave de acceso. The XML is the legally valid comprobante electrónico (factura, nota de crédito, retención, etc.) as authorized by the SRI. Returns the raw XML content and a filename ({claveAcceso}.xml). No login required — uses the SRI public authorization web service. Useful when you already have the clave de acceso from list_received_documents and need the full XML for storage, reprint, or integration.",
      inputSchema: getReceivedDocumentXmlSchema,
    },
    async (args) => getReceivedDocumentXml(args),
  );

  return server;
}
