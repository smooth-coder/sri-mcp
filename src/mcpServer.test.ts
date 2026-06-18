import { describe, test, expect } from "bun:test";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createServer } from "./mcpServer.ts";

describe("createServer", () => {
  test("returns an McpServer instance with both tools registered", () => {
    const server = createServer();

    expect(server).toBeInstanceOf(McpServer);

    const tools = (server as unknown as {
      _registeredTools: Record<string, unknown>;
    })._registeredTools;

    expect(tools["list_received_documents"]).toBeDefined();
    expect(tools["get_received_document_xml"]).toBeDefined();
  });
});
