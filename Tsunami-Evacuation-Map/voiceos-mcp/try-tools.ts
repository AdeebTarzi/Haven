/**
 * Smoke test for the MCP endpoint without VoiceOS: connects like VoiceOS does (Streamable HTTP),
 * lists the tools and calls a short demo sequence, printing what the agent would read aloud.
 * Watch the map in the browser while it runs: every call changes it.
 *
 *   npx tsx voiceos-mcp/try-tools.ts                          (local dev server)
 *   npx tsx voiceos-mcp/try-tools.ts https://<forwarded-host>/mcp   (through a tunnel)
 *   npx tsx voiceos-mcp/try-tools.ts stdio                    (the stdio entry point instead)
 */
import process from "node:process";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const DEFAULT_URL = "http://localhost:5173/mcp";
/** Pause between calls so each change can be seen on the map. Set STEP_MS=0 to run at full speed. */
const STEP_MS = Number(process.env.STEP_MS ?? 1_500);

/** The demo sequence: one call per tool, ending on a clean map. */
const CALLS: readonly [string, Record<string, string>][] = [
  ["reset_evacuation_map", {}],
  ["evacuate_from", { point: "F", mode: "walking" }],
  ["set_transport_mode", { mode: "driving" }],
  ["close_road", { from: "F", to: "H" }],
  ["close_road", { from: "A", to: "P" }],
  ["reopen_road", { from: "H", to: "F" }],
  ["report_refuge_full", { point: "H" }],
  ["report_refuge_open", { point: "H" }],
  ["set_tsunami_scenario", { scenario: "southern tsunami" }],
  ["set_starting_point", { point: "N" }],
  ["next_update", {}],
  ["get_evacuation_status", {}],
  ["explain_route", {}],
  ["evacuate_from", { point: "B", mode: "walking" }],
  ["explain_route", {}],
  ["reset_evacuation_map", {}],
  ["set_tsunami_scenario", { scenario: "normal" }],
];

const target = process.argv[2] ?? DEFAULT_URL;
const transport = target === "stdio"
  ? new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(import.meta.resolve("tsx/cli")), fileURLToPath(new URL("./server.ts", import.meta.url))] })
  : new StreamableHTTPClientTransport(new URL(target));

const client = new Client({ name: "try-tools", version: "1.0.0" });
await client.connect(transport);
const { tools } = await client.listTools();
process.stdout.write(`Connected to ${target}: ${tools.length} tools (${tools.map((tool) => tool.name).join(", ")})\n\n`);

for (const [name, args] of CALLS) {
  const result = await client.callTool({ name, arguments: args });
  const text = (result.content as { type: string; text?: string }[]).map((part) => part.text ?? "").join(" ");
  process.stdout.write(`${name}(${JSON.stringify(args)})\n  -> ${text}\n`);
  await new Promise((resolve) => setTimeout(resolve, STEP_MS));
}
await client.close();
