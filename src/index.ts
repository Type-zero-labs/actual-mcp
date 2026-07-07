#!/usr/bin/env node
// actual-mcp — an MCP server for Actual Budget with a per-tool safety layer.
//
// Wiring only: it turns the declarative table in tools.ts into MCP tools,
// enforces the confirmation gate from safety.ts before any guarded call, and
// shapes every result the same way. All behaviour lives in those two files.

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { zodToJsonSchema } from "zod-to-json-schema";
import { ensureActual, shutdown } from "./actual.js";
import { guard } from "./safety.js";
import { tools } from "./tools.js";

const byName = new Map(tools.map((t) => [t.name, t]));

const server = new Server(
  { name: "actual-mcp", version: "0.1.0" },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: tools.map((t) => ({
    name: t.name,
    // Surface the risk in the description so a host that shows tool metadata
    // (and the model itself) sees the seatbelt before calling.
    description:
      t.description +
      (t.risk.requiresConfirmation
        ? " [destructive · requires confirm:true]"
        : t.risk.destructive
          ? " [mutating]"
          : " [read-only]"),
    inputSchema: zodToJsonSchema(t.schema, { target: "openApi3" }),
    annotations: {
      readOnlyHint: !t.risk.destructive,
      destructiveHint: t.risk.destructive,
    },
  })),
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const tool = byName.get(req.params.name);
  if (!tool) {
    return errorResult(`Unknown tool: ${req.params.name}`);
  }

  const parsed = tool.schema.safeParse(req.params.arguments ?? {});
  if (!parsed.success) {
    return errorResult(`Invalid arguments: ${parsed.error.message}`);
  }
  const args = parsed.data as Record<string, unknown>;

  // The seatbelt: a guarded tool refuses until confirm:true comes back.
  const blocked = guard(tool.risk, tool.name, args);
  if (blocked) return blocked;

  try {
    await ensureActual();
    const data = await tool.run(args);
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? { ok: true }, null, 2) }],
    };
  } catch (e) {
    return errorResult((e as Error).message);
  }
});

function errorResult(text: string) {
  return { content: [{ type: "text" as const, text }], isError: true as const };
}

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.on("SIGINT", async () => {
    await shutdown();
    process.exit(0);
  });
}

main().catch((e) => {
  console.error("actual-mcp failed to start:", e);
  process.exit(1);
});
