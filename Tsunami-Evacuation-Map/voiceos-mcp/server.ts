/**
 * Stdio entry point for the same MCP tools, for clients that launch a command instead of taking a
 * URL (the MCP Inspector, Claude Desktop). VoiceOS itself uses the HTTP endpoint at /mcp.
 *
 *   npx -y tsx C:\path\to\Tsunami-Evacuation-Map\voiceos-mcp\server.ts
 *
 * It reads and writes the shared state through the dev server's bridge (npm run dev), so the map
 * still updates live. If the app is not running the tools keep answering from a local copy and say
 * that the screen was not updated.
 * IMPORTANT: stdout is the MCP channel, so this file must never write to it.
 */
import process from "node:process";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { SharedVoiceState } from "../src/voice/sharedState";
import { createEvacuationMcpServer, type StateStore } from "./tools";

/** Where the dev server runs. Override with VOICE_BRIDGE_URL when Vite picked another port. */
const BRIDGE_URL = process.env.VOICE_BRIDGE_URL ?? "http://localhost:5173";
const STATE_URL = `${BRIDGE_URL}/api/voice/state`;
/** How long to wait for the dev server before answering without it. Local, so this is generous. */
const BRIDGE_TIMEOUT_MS = 1_500;

/** Last state seen or written: what the tools answer from while the app is not running. */
let localCopy: unknown = null;

const store: StateStore = {
  async read() {
    try {
      const response = await fetch(STATE_URL, { signal: AbortSignal.timeout(BRIDGE_TIMEOUT_MS) });
      if (response.ok) localCopy = (await response.json()) ?? localCopy;
    } catch {
      // The app is not running: answer from the local copy.
    }
    return localCopy;
  },
  async write(state: SharedVoiceState) {
    localCopy = state;
    try {
      const response = await fetch(STATE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-voice-agent": "stdio" },
        body: JSON.stringify(state),
        signal: AbortSignal.timeout(BRIDGE_TIMEOUT_MS),
      });
      if (!response.ok) return false;
      const { shown } = (await response.json()) as { shown?: boolean };
      return shown === true;
    } catch {
      return false;
    }
  },
};

await createEvacuationMcpServer(store).connect(new StdioServerTransport());
