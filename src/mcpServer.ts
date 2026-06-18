import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import {
  getReceivedInvoiceXml,
  getReceivedInvoiceXmlSchema,
} from "./tools/getReceivedInvoiceXml.ts";
import {
  listReceivedInvoices,
  listReceivedInvoicesSchema,
} from "./tools/listReceivedInvoices.ts";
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
    "list_received_invoices",
    {
      description:
        "List received invoices from the SRI portal for a given RUC and date range. Logs into the SRI recibidos portal with Playwright (headless), searches the specified period, downloads the TXT report, and parses it into invoice records. Each record includes a 49-digit claveAcceso. If no month/day is given, all 12 months of the year are queried. The server is stateless: no documents or credentials are persisted.",
      inputSchema: listReceivedInvoicesSchema,
    },
    async (args) => {
      try {
        const records = await listReceivedInvoices(args);
        return {
          content: [{ type: "text", text: JSON.stringify(records, null, 2) }],
          structuredContent: { count: records.length, invoices: records },
        };
      } catch (err) {
        return toErrorResult(err);
      }
    },
  );

  server.registerTool(
    "get_received_invoice_xml",
    {
      description:
        "Retrieve the authorized XML for a single received invoice by its 49-digit claveAcceso. Calls the SRI AutorizacionComprobantesOffline SOAP web service and returns the AUTORIZADO comprobante XML plus a filename ({claveAcceso}.xml). The endpoint defaults to the SRI production URL and can be overridden with the SRI_WS_ENDPOINT environment variable.",
      inputSchema: getReceivedInvoiceXmlSchema,
    },
    async (args) => getReceivedInvoiceXml(args),
  );

  return server;
}
