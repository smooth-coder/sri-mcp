import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { fetchInvoiceXml, type FetchImpl } from "../sri/authorizationWs.ts";
import { WebServiceError } from "../errors.ts";

export const getReceivedInvoiceXmlSchema = z.object({
  claveAcceso: z
    .string()
    .regex(/^\d{49}$/, "claveAcceso must be 49 digits"),
});

export type GetReceivedInvoiceXmlInput = z.infer<
  typeof getReceivedInvoiceXmlSchema
>;

export async function getReceivedInvoiceXml(
  input: GetReceivedInvoiceXmlInput,
  fetchImpl?: FetchImpl,
): Promise<CallToolResult> {
  try {
    const result = await fetchInvoiceXml(input.claveAcceso, undefined, fetchImpl);
    return {
      content: [{ type: "text", text: result.xml }],
      structuredContent: { xml: result.xml, filename: result.filename },
    };
  } catch (err) {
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
    return {
      content: [
        {
          type: "text",
          text: `Error retrieving invoice XML: ${
            err instanceof Error ? err.message : String(err)
          }`,
        },
      ],
      isError: true,
    };
  }
}
