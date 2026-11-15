/**
 * The state the browser and the VoiceOS agent share through the dev-server bridge
 * (`voiceos-mcp/vite-voice-bridge.js`), and its mapping to and from our `EvacuationState`.
 *
 * Design decisions:
 * - Only INPUTS are shared (start, mode, scenario, the user's closures, occupancy overrides, how many
 *   feed events were delivered). The plan is never sent: each side recomputes it with
 *   `computeEvacuationPlan`, so the screen and the spoken answer cannot disagree.
 * - Everything received is sanitized: the bridge is plain JSON over HTTP, so an unknown point,
 *   scenario or road is dropped here instead of reaching the plan.
 * - `serializeSharedState` is canonical (fixed key order, sorted overrides), so two equal states
 *   always give the same string. The sync hook compares these strings to break feedback loops.
 * Pure: no React, no DOM, no clock.
 */
import { allScenarios } from "../data/demoScenarios";
import { DEMO_TIMELINE } from "../data/liveEvents";
import type { EvacuationState } from "../hooks/evacuationState";
import { isKnownRoad, isPointId, normalizeRoadId } from "../simulation/graph";
import type { TravelMode } from "../simulation/plan";
import type { GraphNodeId, NodeId } from "../simulation/types";
import { initialFeedState, stepFeed, type FeedState } from "../simulation/updates";

/** The evacuation inputs both sides agree on. Plain JSON. */
export interface SharedVoiceState {
  start: NodeId | null;
  mode: TravelMode;
  scenarioId: string;
  userClosedRoads: string[]; // normalized road ids
  occupancyOverrides: Partial<Record<NodeId, number>>; // people per refuge
  feedDelivered: number; // how many live-feed events have arrived
  resets: number; // bumped by every reset, so old alerts are discarded on both sides
}

/** The shared view of the app's state. O(roads + overrides). */
export function toSharedState(state: EvacuationState): SharedVoiceState {
  return {
    start: state.start,
    mode: state.mode,
    scenarioId: state.scenarioId,
    userClosedRoads: [...state.userClosedRoads],
    occupancyOverrides: sortedOverrides(state.occupancyOverrides),
    feedDelivered: state.feed.delivered,
    resets: state.resets,
  };
}

/** Canonical JSON for a shared state: equal states give equal strings. */
export function serializeSharedState(shared: SharedVoiceState): string {
  return JSON.stringify({
    start: shared.start,
    mode: shared.mode,
    scenarioId: shared.scenarioId,
    userClosedRoads: shared.userClosedRoads,
    occupancyOverrides: sortedOverrides(shared.occupancyOverrides),
    feedDelivered: shared.feedDelivered,
    resets: shared.resets,
  });
}

/** Overrides with keys in alphabetical order, so the JSON does not depend on insertion order. */
function sortedOverrides(overrides: Partial<Record<NodeId, number>>): Partial<Record<NodeId, number>> {
  return Object.fromEntries(Object.entries(overrides).sort(([a], [b]) => a.localeCompare(b)));
}

/** True for a string naming one of the points A–P (never a junction). */
function isPointName(value: unknown): value is NodeId {
  return typeof value === "string" && isPointId(value as GraphNodeId);
}

/** A whole number of at least zero, or `fallback` for anything else. */
function wholeNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

/** Keeps the overrides that name a real point and hold a sensible number of people. */
function cleanOverrides(value: unknown): Partial<Record<NodeId, number>> {
  if (typeof value !== "object" || value === null) return {};
  const valid = Object.entries(value).filter(
    ([id, people]) => isPointName(id) && typeof people === "number" && Number.isFinite(people) && people >= 0,
  );
  return sortedOverrides(Object.fromEntries(valid));
}

/** Keeps the roads that exist on the map, normalized and without duplicates. */
function cleanRoads(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const known = value.filter((id): id is string => typeof id === "string" && isKnownRoad(id)).map(normalizeRoadId);
  return [...new Set(known)];
}

/**
 * Validates anything received from the bridge. Returns null when it is not an object at all;
 * otherwise every field is checked on its own and a bad one falls back to a safe default
 * (no start, walking, normal conditions), so one bad field cannot poison the rest.
 */
export function sanitizeSharedState(raw: unknown): SharedVoiceState | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  const scenario = allScenarios.find((s) => s.id === value.scenarioId) ?? allScenarios[0];
  return {
    start: isPointName(value.start) ? value.start : null,
    mode: value.mode === "driving" ? "driving" : "walking",
    scenarioId: scenario?.id ?? "",
    userClosedRoads: cleanRoads(value.userClosedRoads),
    occupancyOverrides: cleanOverrides(value.occupancyOverrides),
    feedDelivered: Math.min(wholeNumber(value.feedDelivered, 0), DEMO_TIMELINE.length),
    resets: wholeNumber(value.resets, 0),
  };
}

/**
 * The feed with exactly `delivered` events. Going forward steps the feed like the "Next update"
 * button, so a running feed keeps running; zero is a fresh feed; going back (another tab) pauses
 * at that event so auto-advance cannot immediately re-deliver what was just taken away.
 */
function feedWithDelivered(feed: FeedState, delivered: number, nowMs: number): FeedState {
  if (delivered === feed.delivered) return feed;
  if (delivered === 0) return initialFeedState();
  if (delivered < feed.delivered) {
    return { delivered, elapsedMs: DEMO_TIMELINE[delivered - 1]?.offsetMs ?? 0, runningSinceMs: null };
  }
  let next = feed;
  while (next.delivered < delivered) next = stepFeed(next, DEMO_TIMELINE, nowMs);
  return next;
}

/**
 * Applies a (sanitized) shared state to the app's state. Returns `prev` itself when nothing differs,
 * so React skips the re-plan and the sync hook has nothing to post back: this is what stops an
 * incoming update from echoing forever.
 */
export function applySharedState(prev: EvacuationState, shared: SharedVoiceState, nowMs: number): EvacuationState {
  if (serializeSharedState(toSharedState(prev)) === serializeSharedState(shared)) return prev;
  return {
    ...prev,
    start: shared.start,
    mode: shared.mode,
    scenarioId: shared.scenarioId,
    userClosedRoads: [...shared.userClosedRoads],
    occupancyOverrides: { ...shared.occupancyOverrides },
    feed: feedWithDelivered(prev.feed, shared.feedDelivered, nowMs),
    resets: shared.resets,
    updatedAt: nowMs,
  };
}
