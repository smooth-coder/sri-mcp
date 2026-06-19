import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./mcpServer.ts";
import { loadSriCredentials } from "./config.ts";

async function main(): Promise<void> {
  const server = createServer(loadSriCredentials());
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Fatal: MCP server failed to start", err);
  process.exit(1);
});
