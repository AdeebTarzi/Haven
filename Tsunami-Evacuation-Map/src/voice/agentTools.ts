/**
 * The logic behind every VoiceOS agent tool, as one pure function: shared state + tool call in,
 * new shared state + the sentence to speak out.
 *
 * Design decisions:
 * - A tool call becomes the SAME `VoiceCommand`s the dictation box produces, folded through the
 *   same `applyVoiceCommand` reducer. There is one set of state transitions, however the user talks.
 * - The spoken answer is `speakPlan(computeEvacuationPlan(...))` on the new state, built with the
 *   app's own `buildPlanInput`, so the voice answer and the screen always agree.
 * - Bad arguments (a junction as a start, a road that is not on the map) change nothing and return
 *   a sentence explaining why: confirming something the plan ignores would be a lie to the user.
 * The MCP wiring (`voiceos-mcp/tools.ts`) only validates argument shapes and calls `runAgentTool`.
 */
import { allScenarios } from "../data/demoScenarios";
import { DEMO_TIMELINE } from "../data/liveEvents";
import { applyVoiceCommand, buildPlanInput, initialState, type EvacuationState } from "../hooks/evacuationState";
import { isKnownRoad, normalizeRoadId } from "../simulation/graph";
import { placeName, roadName, sentenceStart } from "../simulation/placeNames";
import { computeEvacuationPlan, type EvacuationPlan, type TravelMode } from "../simulation/plan";
import type { NodeId, Scenario } from "../simulation/types";
import { parseVoiceCommands, type VoiceCommand } from "../simulation/voiceCommands";
import { describeCommands, describeUnknownRoads } from "../simulation/voiceFeedback";
import { pointFromWord, roadEndFromWord } from "../simulation/voicePoints";
import { explainRoute } from "./explainRoute";
import { applySharedState, serializeSharedState, toSharedState, type SharedVoiceState } from "./sharedState";
import { speakPlan } from "./spokenSummary";

/** One tool call from the agent. Points, roads and scenarios arrive as free text and are checked here. */
export type AgentToolCall =
  | { tool: "evacuate_from"; point: string; mode?: TravelMode | undefined }
  | { tool: "set_starting_point"; point: string }
  | { tool: "set_transport_mode"; mode: TravelMode }
  | { tool: "set_tsunami_scenario"; scenario: string }
  | { tool: "close_road" | "reopen_road"; from: string; to: string }
  | { tool: "report_refuge_full" | "report_refuge_open"; point: string }
  | { tool: "next_update" | "reset_evacuation_map" | "get_evacuation_status" | "explain_route" };

/** What a tool call produced. */
export interface AgentToolResult {
  state: SharedVoiceState; // the state after the call (the same object when nothing changed)
  changed: boolean; // true when the map must be updated
  spoken: string; // what the agent reads back
}

/** Normal conditions: used before any browser has shared its state. */
const DEFAULT_SCENARIO: Scenario = (() => {
  const first = allScenarios[0];
  if (!first) throw new Error("No scenarios defined in src/data");
  return first;
})();

/** The app's full state for a shared state (fresh feed clock, no saved session). */
function toEvacuationState(shared: SharedVoiceState, nowMs: number): EvacuationState {
  return applySharedState(initialState(null, DEFAULT_SCENARIO.id, nowMs), shared, nowMs);
}

/** The shared state of a freshly opened app: no start, walking, normal conditions. */
export function defaultSharedState(): SharedVoiceState {
  return toSharedState(initialState(null, DEFAULT_SCENARIO.id, 0));
}

/** The plan the screen shows for a shared state: same input builder, same `computeEvacuationPlan`. */
export function planForSharedState(shared: SharedVoiceState, nowMs: number): EvacuationPlan {
  const state = toEvacuationState(shared, nowMs);
  const scenario = allScenarios.find((s) => s.id === state.scenarioId) ?? DEFAULT_SCENARIO;
  return computeEvacuationPlan(buildPlanInput(state, scenario));
}

/** Lowercase words of a free-text argument: "Point L." gives ["point", "l"]. */
function words(text: string): string[] {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
}

/** The point named by an argument ("C", "point c", "Charlie"), or a sentence saying why it is not one. */
function readPoint(raw: string): NodeId | string {
  const last = words(raw).at(-1);
  const point = pointFromWord(last);
  if (point) return point;
  const junction = roadEndFromWord(last);
  if (junction) return `${sentenceStart(placeName(junction))} is a road crossing, not a place you can start from or shelter at. Pick a letter from A to P.`;
  return `"${raw.trim()}" is not a point on the map. Points are the letters A to P.`;
}

/** The normalized id of the road between two arguments, or "There's no road between X and Y." */
function readRoad(from: string, to: string): { roadId: string } | string {
  const a = roadEndFromWord(words(from).at(-1));
  const b = roadEndFromWord(words(to).at(-1));
  const roadId = `${a ?? from.trim().toUpperCase()}-${b ?? to.trim().toUpperCase()}`;
  return a && b && isKnownRoad(roadId) ? { roadId: normalizeRoadId(roadId) } : describeUnknownRoads([roadId]);
}

/** The scenario id for an id ("south") or a spoken name ("southern tsunami"), or a sentence listing the options. */
function readScenario(raw: string): { scenarioId: string } | string {
  const byId = allScenarios.find((s) => s.id === raw.trim().toLowerCase());
  if (byId) return { scenarioId: byId.id };
  const spoken = parseVoiceCommands(raw, allScenarios).commands.find((c) => c.type === "setScenario");
  if (spoken?.type === "setScenario") return { scenarioId: spoken.scenarioId };
  return `I don't know the scenario "${raw.trim()}". The scenarios are: ${allScenarios.map((s) => s.name).join(", ")}.`;
}

/** Wraps a point argument into commands, passing a rejection sentence through unchanged. */
function withPoint(raw: string, build: (point: NodeId) => VoiceCommand[]): VoiceCommand[] | string {
  const point = readPoint(raw);
  return point.length === 1 ? build(point as NodeId) : point;
}

/** The commands a tool call stands for, or a sentence explaining why it cannot be done. */
function commandsFor(call: AgentToolCall): VoiceCommand[] | string {
  switch (call.tool) {
    case "evacuate_from":
      return withPoint(call.point, (point) => [{ type: "setStart", point }, ...(call.mode ? [{ type: "setMode", mode: call.mode } as const] : [])]);
    case "set_starting_point":
      return withPoint(call.point, (point) => [{ type: "setStart", point }]);
    case "set_transport_mode":
      return [{ type: "setMode", mode: call.mode }];
    case "set_tsunami_scenario": {
      const scenario = readScenario(call.scenario);
      return typeof scenario === "string" ? scenario : [{ type: "setScenario", scenarioId: scenario.scenarioId }];
    }
    case "close_road":
    case "reopen_road": {
      const road = readRoad(call.from, call.to);
      if (typeof road === "string") return road;
      return [{ type: call.tool === "close_road" ? "closeRoad" : "reopenRoad", roadId: road.roadId }];
    }
    case "report_refuge_full":
      return withPoint(call.point, (point) => [{ type: "setRefugeFull", point }]);
    case "report_refuge_open":
      return withPoint(call.point, (point) => [{ type: "setRefugeOpen", point }]);
    case "next_update":
      return [{ type: "nextUpdate" }];
    case "reset_evacuation_map":
      return [{ type: "reset" }];
    case "get_evacuation_status":
    case "explain_route":
      return [];
  }
}

/**
 * The confirmation that leads the answer. Mostly the dictation box's own read-back; two cases need
 * the result to be truthful: a live update names the event that arrived (or says there is none
 * left), and a reopened road that the scenario or feed still closes is reported as still closed.
 */
function confirmation(call: AgentToolCall, commands: readonly VoiceCommand[], before: SharedVoiceState, plan: EvacuationPlan): string {
  if (call.tool === "next_update") {
    const event = DEMO_TIMELINE[before.feedDelivered];
    return event ? `Live update: ${event.headline.replace(/[.!]$/, "")}.` : "There are no more live updates.";
  }
  const [command] = commands;
  if (command?.type === "reopenRoad" && plan.closedRoads.includes(command.roadId)) {
    return `${sentenceStart(roadName(command.roadId))} is still closed by the scenario or the live feed.`;
  }
  return describeCommands(commands, allScenarios);
}

/**
 * Runs one agent tool. Pure: the same state, call and time always give the same result.
 * O(plan): dominated by `computeEvacuationPlan` (a few Dijkstra runs on 20 nodes).
 */
export function runAgentTool(current: SharedVoiceState, call: AgentToolCall, nowMs: number): AgentToolResult {
  const commands = commandsFor(call);
  if (typeof commands === "string") return { state: current, changed: false, spoken: commands };

  const after = commands.reduce((state, command) => applyVoiceCommand(state, command, nowMs), toEvacuationState(current, nowMs));
  const next = toSharedState(after);
  const changed = serializeSharedState(next) !== serializeSharedState(current);
  const plan = planForSharedState(next, nowMs);
  const spoken = call.tool === "explain_route"
    ? explainRoute(plan)
    : [confirmation(call, commands, current, plan), speakPlan(plan)].filter(Boolean).join(" ");
  return { state: changed ? next : current, changed, spoken };
}
