import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { fetchDocumentXml, type FetchImpl } from "../sri/authorizationWs.ts";
import { WebServiceError } from "../errors.ts";

export const getReceivedDocumentXmlSchema = z.object({
  claveAcceso: z
    .string()
    .regex(/^\d{49}$/, "claveAcceso must be 49 digits"),
});

export type GetReceivedDocumentXmlInput = z.infer<
  typeof getReceivedDocumentXmlSchema
>;

export async function getReceivedDocumentXml(
  input: GetReceivedDocumentXmlInput,
  fetchImpl?: FetchImpl,
): Promise<CallToolResult> {
  try {
    const result = await fetchDocumentXml(input.claveAcceso, undefined, fetchImpl);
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
            text: `Error retrieving document XML: ${
            err instanceof Error ? err.message : String(err)
          }`,
        },
      ],
      isError: true,
    };
  }
}
