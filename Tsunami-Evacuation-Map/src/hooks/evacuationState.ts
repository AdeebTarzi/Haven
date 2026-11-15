/**
 * Pure state transitions behind `useEvacuation`. Kept out of the hook so every transition
 * (voice commands, resets, road toggles) is a plain function that can be unit-tested.
 *
 * Design decision: closures made by the user (map clicks, voice) live in `userClosedRoads`,
 * separate from the feed's closures. They are merged only when building the plan input, so a
 * feed update can never erase a closure the user made, and vice versa.
 */
import { DEMO_TIMELINE } from "../data/liveEvents";
import type { LastSession } from "../offline/persistence";
import { occupancyAtPercent } from "../simulation/congestion";
import { normalizeRoadId } from "../simulation/graph";
import type { PlanInput, TravelMode } from "../simulation/plan";
import type { NodeId, Scenario } from "../simulation/types";
import { activeFeedEvents, initialFeedState, stepFeed, toPlanInputOverrides, type FeedState } from "../simulation/updates";
import type { VoiceCommand } from "../simulation/voiceCommands";

export interface EvacuationState {
  start: NodeId | null;
  mode: TravelMode;
  scenarioId: string;
  feed: FeedState;
  userClosedRoads: string[]; // normalized ids, toggled by map clicks and voice
  occupancyOverrides: Partial<Record<NodeId, number>>; // people per refuge, from the sliders
  updatedAt: number; // when any input last changed; passed to the plan as nowMs
  resets: number; // how many times the user reset; alerts from before a reset are discarded
}

/** "X is full" by voice sets the refuge to this share of its sample capacity. */
const FULL_PERCENT = 100;

/** Initial state, restoring the last session when one was saved. */
export function initialState(saved: LastSession | null, defaultScenarioId: string, nowMs: number): EvacuationState {
  return {
    start: saved?.start ?? null,
    mode: saved?.mode ?? "walking",
    scenarioId: saved?.scenarioId ?? defaultScenarioId,
    feed: initialFeedState(),
    userClosedRoads: [],
    occupancyOverrides: {},
    updatedAt: nowMs,
    resets: 0,
  };
}

/** Full reset (button or voice): feed, user closures, occupancy sliders and the start. */
export function resetState(prev: EvacuationState, nowMs: number): EvacuationState {
  return { ...prev, start: null, feed: initialFeedState(), userClosedRoads: [], occupancyOverrides: {}, updatedAt: nowMs, resets: prev.resets + 1 };
}

/** Adds a road to the user's closures (normalized, no duplicates). */
function withClosedRoad(closed: readonly string[], roadId: string): string[] {
  const id = normalizeRoadId(roadId);
  return closed.includes(id) ? [...closed] : [...closed, id];
}

/** The occupancy overrides without `point`, so that refuge goes back to the scenario's sample occupancy. */
function withoutOverride(overrides: EvacuationState["occupancyOverrides"], point: NodeId): EvacuationState["occupancyOverrides"] {
  return Object.fromEntries(Object.entries(overrides).filter(([id]) => id !== point));
}

/** Opens the road if the user closed it, otherwise closes it. */
export function toggleUserRoad(prev: EvacuationState, roadId: string, nowMs: number): EvacuationState {
  const id = normalizeRoadId(roadId);
  const userClosedRoads = prev.userClosedRoads.includes(id)
    ? prev.userClosedRoads.filter((r) => r !== id)
    : withClosedRoad(prev.userClosedRoads, id);
  return { ...prev, userClosedRoads, updatedAt: nowMs };
}

/**
 * Applies one spoken/typed command. `runCommands` folds all commands of an utterance through
 * this, so one sentence ("start at F, driving") causes exactly one re-plan.
 */
export function applyVoiceCommand(prev: EvacuationState, command: VoiceCommand, nowMs: number): EvacuationState {
  switch (command.type) {
    case "setStart":
      return { ...prev, start: command.point, updatedAt: nowMs };
    case "setMode":
      return { ...prev, mode: command.mode, updatedAt: nowMs };
    case "setScenario":
      return { ...prev, scenarioId: command.scenarioId, updatedAt: nowMs };
    case "closeRoad":
      return { ...prev, userClosedRoads: withClosedRoad(prev.userClosedRoads, command.roadId), updatedAt: nowMs };
    case "reopenRoad":
      return { ...prev, userClosedRoads: prev.userClosedRoads.filter((r) => r !== normalizeRoadId(command.roadId)), updatedAt: nowMs };
    case "setRefugeFull":
      return { ...prev, occupancyOverrides: { ...prev.occupancyOverrides, [command.point]: occupancyAtPercent(command.point, FULL_PERCENT) }, updatedAt: nowMs };
    case "setRefugeOpen":
      return { ...prev, occupancyOverrides: withoutOverride(prev.occupancyOverrides, command.point), updatedAt: nowMs };
    case "nextUpdate":
      return { ...prev, feed: stepFeed(prev.feed, DEMO_TIMELINE, nowMs), updatedAt: nowMs };
    case "reset":
      return resetState(prev, nowMs);
    case "help":
      return prev; // CommandBox already lists the examples
  }
}

/** Builds the plan input: scenario + feed overrides + the user's own closures and sliders. */
export function buildPlanInput(state: EvacuationState, scenario: Scenario): PlanInput {
  const feed = toPlanInputOverrides(activeFeedEvents(state.feed, DEMO_TIMELINE));
  return {
    start: state.start,
    mode: state.mode,
    scenario,
    extraClosedRoads: [...feed.extraClosedRoads, ...state.userClosedRoads],
    extraFlooded: feed.extraFlooded,
    occupancyOverrides: state.occupancyOverrides,
    nowMs: state.updatedAt,
  };
}
