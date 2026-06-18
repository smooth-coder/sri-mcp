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

export function createServer(): McpServer {
  const server = new McpServer({
    name: "mcp-sri",
    version: "0.0.0",
  });

  server.registerTool(
    "list_received_documents",
    {
      description:
        "List received documents from the SRI portal for a given RUC and date range. Logs into the SRI recibidos portal with Playwright (headless), searches the specified period, downloads the TXT report, and parses it into document records. Each record includes a 49-digit claveAcceso. If no month/day is given, all 12 months of the year are queried. The server is stateless: no documents or credentials are persisted.",
      inputSchema: listReceivedDocumentsSchema,
    },
    async (args) => {
      try {
        const records = await listReceivedDocuments(args);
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
        "Retrieve the authorized XML for a single received document by its 49-digit claveAcceso. Calls the SRI AutorizacionComprobantesOffline SOAP web service and returns the AUTORIZADO comprobante XML plus a filename ({claveAcceso}.xml). The endpoint defaults to the SRI production URL and can be overridden with the SRI_WS_ENDPOINT environment variable.",
      inputSchema: getReceivedDocumentXmlSchema,
    },
    async (args) => getReceivedDocumentXml(args),
  );

  return server;
}
