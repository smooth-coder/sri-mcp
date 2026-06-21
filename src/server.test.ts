import { describe, test, expect, mock } from "bun:test";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { createServer } from "./server.ts";
import type { SriCredentials } from "./types.ts";

const MOCK_CREDS: SriCredentials = { user: "u", password: "p" };

let listReceivedDocumentsCalled = false;

mock.module("./tools/list-received-documents.ts", () => ({
  listReceivedDocuments: () => {
    listReceivedDocumentsCalled = true;
    throw new Error(
      "listReceivedDocuments must NOT be called when credentials are undefined",
    );
  },
  listReceivedDocumentsSchema: z.object({}),
}));

function expectBothToolsRegistered(server: McpServer): void {
  expect(server).toBeInstanceOf(McpServer);

  const tools = (
    server as unknown as {
      _registeredTools: Record<string, unknown>;
    }
  )._registeredTools;

  expect(tools["list_received_documents"]).toBeDefined();
  expect(tools["get_received_document_xml"]).toBeDefined();
}

function getRegisteredTools(server: McpServer): Record<string, unknown> {
  return (
    server as unknown as {
      _registeredTools: Record<string, unknown>;
    }
  )._registeredTools;
}

type ListReceivedDocumentsHandler = (
  args: unknown,
  extra: unknown,
) => Promise<{
  isError: boolean;
  content: Array<{ type: string; text: string }>;
}>;

describe("createServer", () => {
  test("registers both tools when credentials are provided", () => {
    expectBothToolsRegistered(createServer(MOCK_CREDS));
  });

  test("registers read-only open-world annotations for both tools", () => {
    const tools = getRegisteredTools(createServer(MOCK_CREDS)) as Record<
      string,
      {
        annotations?: {
          readOnlyHint?: boolean;
          idempotentHint?: boolean;
          openWorldHint?: boolean;
        };
      }
    >;

    expect(tools.list_received_documents?.annotations).toEqual({
      readOnlyHint: true,
      idempotentHint: true,
      openWorldHint: true,
    });
    expect(tools.get_received_document_xml?.annotations).toEqual({
      readOnlyHint: true,
      idempotentHint: true,
      openWorldHint: true,
    });
  });

  test("registers both tools (and still starts) when credentials are undefined", () => {
    expectBothToolsRegistered(createServer(undefined));
  });

  test("returns an isError result and does not call list-received-documents when credentials are undefined", async () => {
    listReceivedDocumentsCalled = false;

    const server = createServer(undefined);
    const handler = (
      server as unknown as {
        _registeredTools: {
          list_received_documents: { handler: ListReceivedDocumentsHandler };
        };
      }
    )._registeredTools.list_received_documents.handler;

    const result = await handler({ year: 2026 }, {});

    expect(result.isError).toBe(true);
    expect(result.content[0]!.text).toContain("SRI_USER");
    expect(result.content[0]!.text).toContain("SRI_PASSWORD");
    expect(listReceivedDocumentsCalled).toBe(false);
  });
});
