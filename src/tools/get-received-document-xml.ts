import { z } from "zod";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { fetchDocumentXml, type FetchImpl } from "../sri/authorization-ws.ts";
import { toToolErrorResult } from "../utils/tool-error-result.ts";

export const getReceivedDocumentXmlSchema = z.object({
  claveAcceso: z.string().regex(/^\d{49}$/, "claveAcceso must be 49 digits"),
});

export type GetReceivedDocumentXmlInput = z.infer<
  typeof getReceivedDocumentXmlSchema
>;

export async function getReceivedDocumentXml(
  input: GetReceivedDocumentXmlInput,
  fetchImpl?: FetchImpl,
): Promise<CallToolResult> {
  try {
    const result = await fetchDocumentXml(
      input.claveAcceso,
      undefined,
      fetchImpl,
    );
    return {
      content: [{ type: "text", text: result.xml }],
      structuredContent: { xml: result.xml, filename: result.filename },
    };
  } catch (err) {
    return toToolErrorResult(err, {
      fallbackPrefix: "Error retrieving document XML",
    });
  }
}
