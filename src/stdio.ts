#!/usr/bin/env node
/**
 * stdio entry point — the default transport for local MCP clients
 * (Claude Desktop, Cursor, Claude Code, Smithery, Glama, …).
 *
 * Logs go to stderr only; stdout is reserved for the MCP protocol.
 */

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createMcpServer } from './mcp.js';
import { ENGINE_INFO } from './api.js';

async function main() {
  const server = createMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write(`[k-saju-mcp] v${ENGINE_INFO.version} ready on stdio (5 tools)\n`);
}

main().catch((error) => {
  process.stderr.write(`[k-saju-mcp] fatal: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exit(1);
});
