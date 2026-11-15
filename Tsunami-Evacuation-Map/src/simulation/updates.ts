/**
 * Simulated live-update feed: timed road closures, reopenings and new flooding.
 *
 * THIS SIMULATES A REAL FEED (e.g. provincial emergency alerts); the script is in
 * `data/liveEvents.ts`. Everything here is pure: time is always passed in, never read.
 *
 * Demo safety: the feed starts PAUSED, so nothing changes until the presenter presses play or
 * "Next update". `FeedState` supports play, pause, reset and manual stepping, and stepping moves
 * the feed clock to that event so auto-advance never re-delivers or skips an event afterwards.
 */
import { normalizeRoadId } from "./graph";
import type { NodeId } from "./types";

interface FeedEventBase {
  id: string;
  offsetMs: number; // when the event arrives, measured from the start of the feed
  headline: string;
}

/** One event in the feed. */
export type FeedEvent =
  | (FeedEventBase & { kind: "road-closed"; roadId: string })
  | (FeedEventBase & { kind: "road-reopened"; roadId: string })
  | (FeedEventBase & { kind: "area-flooded"; nodes: NodeId[] });

/** What the active events add to PlanInput. */
export interface PlanInputOverrides {
  extraClosedRoads: string[];
  extraFlooded: NodeId[];
}

/**
 * Events that have arrived by `nowMs` for a feed started at `startMs`, in timeline order.
 * Assumes the timeline is sorted by `offsetMs`. O(n).
 */
export function getActiveEvents(timeline: readonly FeedEvent[], startMs: number, nowMs: number): FeedEvent[] {
  return timeline.filter((event) => startMs + event.offsetMs <= nowMs);
}

/** The first `count` events, for a manual "Next update" button. Clamped to 0..timeline length. */
export function stepTimeline(timeline: readonly FeedEvent[], count: number): FeedEvent[] {
  return timeline.slice(0, Math.max(0, count));
}

/**
 * Folds active events, in order, into the extra closures and flooding the plan needs.
 * A reopening cancels an earlier closure of the same road in either direction ("H-F" reopens
 * "F-H"). Output is sorted and de-duplicated so equal states compare equal. O(n log n).
 */
export function toPlanInputOverrides(events: readonly FeedEvent[]): PlanInputOverrides {
  const closed = new Set<string>();
  const flooded = new Set<NodeId>();
  for (const event of events) {
    if (event.kind === "road-closed") closed.add(normalizeRoadId(event.roadId));
    else if (event.kind === "road-reopened") closed.delete(normalizeRoadId(event.roadId));
    else event.nodes.forEach((node) => flooded.add(node));
  }
  return { extraClosedRoads: [...closed].sort(), extraFlooded: [...flooded].sort() };
}

/** Playback state of the feed. Treat as immutable: every function returns a new state. */
export interface FeedState {
  delivered: number; // how many timeline events have arrived
  elapsedMs: number; // feed time accumulated before the current run
  runningSinceMs: number | null; // wall-clock time of the last play/step while running; null = paused
}

/** A fresh feed: paused at time zero, nothing delivered. Also what "reset" returns. */
export function initialFeedState(): FeedState {
  return { delivered: 0, elapsedMs: 0, runningSinceMs: null };
}

/** Feed time now (ms since the feed started, not counting pauses). */
export function feedElapsedMs(state: FeedState, nowMs: number): number {
  return state.runningSinceMs === null ? state.elapsedMs : state.elapsedMs + nowMs - state.runningSinceMs;
}

/** True while auto-advance is on. */
export function isFeedRunning(state: FeedState): boolean {
  return state.runningSinceMs !== null;
}

/** Starts or resumes auto-advance. No-op if already running. */
export function playFeed(state: FeedState, nowMs: number): FeedState {
  return state.runningSinceMs === null ? { ...state, runningSinceMs: nowMs } : state;
}

/** Pauses auto-advance, keeping feed time and delivered events. No-op if already paused. */
export function pauseFeed(state: FeedState, nowMs: number): FeedState {
  if (state.runningSinceMs === null) return state;
  return { ...state, elapsedMs: feedElapsedMs(state, nowMs), runningSinceMs: null };
}

/**
 * Delivers the next event now (the "Next update" button), whether running or paused. The feed
 * clock jumps to that event's time, so with auto-advance on the following event still arrives one
 * interval later. Returns the same state when the timeline is finished.
 */
export function stepFeed(state: FeedState, timeline: readonly FeedEvent[], nowMs: number): FeedState {
  const next = timeline[state.delivered];
  if (!next) return state;
  const elapsedMs = Math.max(feedElapsedMs(state, nowMs), next.offsetMs);
  return { delivered: state.delivered + 1, elapsedMs, runningSinceMs: state.runningSinceMs === null ? null : nowMs };
}

/**
 * Advances a RUNNING feed to `nowMs` (call it from a timer). Returns the SAME object when nothing
 * new arrived, so a React state setter can skip the re-render. Never removes delivered events.
 */
export function tickFeed(state: FeedState, timeline: readonly FeedEvent[], nowMs: number): FeedState {
  if (state.runningSinceMs === null) return state;
  const arrived = getActiveEvents(timeline, 0, feedElapsedMs(state, nowMs)).length;
  return arrived > state.delivered ? { ...state, delivered: arrived } : state;
}

/** Events delivered so far, in order. */
export function activeFeedEvents(state: FeedState, timeline: readonly FeedEvent[]): FeedEvent[] {
  return stepTimeline(timeline, state.delivered);
}

/** The next event and how long until it arrives (for a countdown); null when the feed is done. */
export function nextFeedEvent(
  state: FeedState,
  timeline: readonly FeedEvent[],
  nowMs: number,
): { event: FeedEvent; inMs: number } | null {
  const event = timeline[state.delivered];
  if (!event) return null;
  return { event, inMs: Math.max(0, event.offsetMs - feedElapsedMs(state, nowMs)) };
}
