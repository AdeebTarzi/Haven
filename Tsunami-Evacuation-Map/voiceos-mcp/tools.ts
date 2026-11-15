/**
 * The MCP server VoiceOS talks to: tool names, descriptions and argument shapes.
 *
 * This file is wiring only. Each tool reads the shared state from a `StateStore`, hands the call to
 * the pure `runAgentTool` (src/voice/agentTools.ts) and writes the new state back. Two stores exist:
 * the Vite plugin's in-memory one (HTTP endpoint /mcp, same process as the bridge) and the stdio
 * entry point's HTTP one (server.ts). Both serve exactly the same tools.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { allScenarios } from "../src/data/demoScenarios";
import { defaultSharedState, runAgentTool, type AgentToolCall } from "../src/voice/agentTools";
import { sanitizeSharedState, type SharedVoiceState } from "../src/voice/sharedState";

/** Where the shared state lives. `read` returns whatever was stored (unchecked JSON) or null. */
export interface StateStore {
  read(): Promise<unknown>;
  /** Stores the new state. Resolves to false when no map could be updated (the app is not running). */
  write(state: SharedVoiceState): Promise<boolean>;
}

/** Appended to an answer when the state changed but no map received it. */
export const MAP_OFFLINE_NOTE = "The map is not open in a browser, so the screen was not updated.";

const point = z.string().describe("A map point letter from A to P, for example 'C'. Junctions J1 to J4 are not valid here.");
const mode = z.enum(["walking", "driving"]).describe("How the user is travelling.");
const roadEnd = z.string().describe("One end of the road: a point letter A to P, or a junction id for an unlabelled crossing: J1 = crossing between A and C, J2 = between E and F, J3 = between G and H, J4 = between K and L. Never say a junction id to the user.");
const scenarioHelp = allScenarios.map((s) => `${s.id} = ${s.name}`).join("; ");

/** Runs one tool against the store and wraps the spoken sentence as an MCP text result. */
async function answer(store: StateStore, call: AgentToolCall) {
  const current = sanitizeSharedState(await store.read()) ?? defaultSharedState();
  const result = runAgentTool(current, call, Date.now());
  const shown = result.changed ? await store.write(result.state) : true;
  const text = shown ? result.spoken : `${result.spoken} ${MAP_OFFLINE_NOTE}`;
  return { content: [{ type: "text" as const, text }] };
}

/**
 * Builds the MCP server with all evacuation tools. Every description ends by telling the agent to
 * read the result aloud, because the result is already written as short spoken sentences.
 */
export function createEvacuationMcpServer(store: StateStore): McpServer {
  const server = new McpServer({ name: "tsunami-evacuation", version: "1.0.0" });
  const read = " Read the result to the user.";

  server.registerTool("evacuate_from", {
    title: "Get the evacuation route from a point",
    description: `Use when the user says where they are on the tsunami evacuation map ("I'm at point F, walking, where do I go?"). Sets the starting point and optionally walking or driving, and returns the safe point to go to, the distance, travel time, first directions and a backup.${read}`,
    inputSchema: { point, mode: mode.optional() },
  }, ({ point, mode }) => answer(store, { tool: "evacuate_from", point, mode }));

  server.registerTool("set_starting_point", {
    title: "Set the starting point",
    description: `Set the user's current location on the map (a letter A to P).${read}`,
    inputSchema: { point },
  }, ({ point }) => answer(store, { tool: "set_starting_point", point }));

  server.registerTool("set_transport_mode", {
    title: "Set walking or driving",
    description: `Switch between walking and driving. Travel time is recalculated.${read}`,
    inputSchema: { mode },
  }, ({ mode }) => answer(store, { tool: "set_transport_mode", mode }));

  server.registerTool("set_tsunami_scenario", {
    title: "Set the tsunami scenario",
    description: `Change the active hazard scenario. Pass an id or a spoken name ("southern tsunami", "all clear"). Ids: ${scenarioHelp}.${read}`,
    inputSchema: { scenario: z.string().describe("Scenario id or spoken name.") },
  }, ({ scenario }) => answer(store, { tool: "set_tsunami_scenario", scenario }));

  server.registerTool("close_road", {
    title: "Report a closed road",
    description: `Mark the road between two map points as closed ("the road from F to H is blocked"). The route is recalculated around it.${read}`,
    inputSchema: { from: roadEnd, to: roadEnd },
  }, ({ from, to }) => answer(store, { tool: "close_road", from, to }));

  server.registerTool("reopen_road", {
    title: "Reopen a road",
    description: `Mark a road the user closed as open again.${read}`,
    inputSchema: { from: roadEnd, to: roadEnd },
  }, ({ from, to }) => answer(store, { tool: "reopen_road", from, to }));

  server.registerTool("report_refuge_full", {
    title: "Report a refuge as full",
    description: `Mark a safe point as full ("point L is full"). Nobody is sent there and the route is recalculated.${read}`,
    inputSchema: { point },
  }, ({ point }) => answer(store, { tool: "report_refuge_full", point }));

  server.registerTool("report_refuge_open", {
    title: "Report a refuge has space again",
    description: `Undo a "full" report for a safe point ("L is open again").${read}`,
    inputSchema: { point },
  }, ({ point }) => answer(store, { tool: "report_refuge_open", point }));

  server.registerTool("next_update", {
    title: "Show the next live update",
    description: `Deliver the next event of the simulated live feed (a road closure or new flooding) and recalculate the route.${read}`,
    inputSchema: {},
  }, () => answer(store, { tool: "next_update" }));

  server.registerTool("reset_evacuation_map", {
    title: "Reset the map",
    description: `Clear the starting point, the user's closed roads, capacity reports and the live feed.${read}`,
    inputSchema: {},
  }, () => answer(store, { tool: "reset_evacuation_map" }));

  server.registerTool("get_evacuation_status", {
    title: "Read out the current evacuation plan",
    description: `Return the current destination, distance, travel time, first two directions, backup and any warning, for reading aloud.${read}`,
    inputSchema: {},
  }, () => answer(store, { tool: "get_evacuation_status" }));

  server.registerTool("explain_route", {
    title: "Explain why this destination",
    description: `Use when the user asks why they are sent to this safe point, or why not another one ("why C and not A?"). Explains nearest versus recommended, any tie-break between equally distant points, crowding, flooding avoided and the backup.${read}`,
    inputSchema: {},
  }, () => answer(store, { tool: "explain_route" }));

  return server;
}
