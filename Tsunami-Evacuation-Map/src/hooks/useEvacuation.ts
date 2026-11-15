/**
 * UI state for the evacuation map and the plan derived from it.
 *
 * The hook owns only inputs (start, mode, scenario, live feed, user closures, occupancy sliders);
 * the plan always comes from `computeEvacuationPlan`, so no routing or safety logic lives in the
 * UI. Transitions are pure functions in `evacuationState.ts`. The clock is read here, never in
 * `simulation/`.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { allScenarios } from "../data/demoScenarios";
import { DEMO_TIMELINE } from "../data/liveEvents";
import { loadLastSession, saveLastSession } from "../offline/persistence";
import { occupancyAtPercent } from "../simulation/congestion";
import { computeEvacuationPlan, type EvacuationPlan, type TravelMode } from "../simulation/plan";
import type { NodeId, Scenario } from "../simulation/types";
import { pauseFeed, playFeed, stepFeed, tickFeed } from "../simulation/updates";
import type { VoiceCommand } from "../simulation/voiceCommands";
import { applySharedState, type SharedVoiceState } from "../voice/sharedState";
import { useVoiceBridge } from "../voice/useVoiceBridge";
import {
  applyVoiceCommand,
  buildPlanInput,
  initialState,
  resetState,
  toggleUserRoad,
  type EvacuationState,
} from "./evacuationState";

/** Scenarios offered in the selector: the provided ones, then our labelled demo scenarios. */
export const SCENARIO_OPTIONS: readonly Scenario[] = allScenarios;

/** How often the live feed is checked and the "x s ago" labels refresh. */
const TICK_MS = 1_000;

/** Normal conditions: the scenario shown before the user picks one. */
const DEFAULT_SCENARIO: Scenario = (() => {
  const first = SCENARIO_OPTIONS[0];
  if (!first) throw new Error("No scenarios defined in src/data");
  return first;
})();

/** Looks up a scenario by id, falling back to normal conditions (e.g. a stale saved id). */
function findScenario(id: string): Scenario {
  return SCENARIO_OPTIONS.find((s) => s.id === id) ?? DEFAULT_SCENARIO;
}

export interface Evacuation {
  state: EvacuationState;
  scenario: Scenario;
  plan: EvacuationPlan;
  computeMs: number; // how long the last plan took, for the "route computed in" line
  clockMs: number; // ticks every second, for countdowns and "x s ago"
  routeKey: string; // changes exactly when the recommended route changes
  agentConnected: boolean; // true once the VoiceOS agent has called the dev-server bridge
  setStart: (start: NodeId | null) => void;
  setMode: (mode: TravelMode) => void;
  setScenario: (scenarioId: string) => void;
  toggleRoad: (roadId: string) => void;
  setOccupancyPercent: (id: NodeId, percent: number) => void;
  playFeed: () => void;
  pauseFeed: () => void;
  nextUpdate: () => void;
  reset: () => void;
  runCommands: (commands: VoiceCommand[]) => void;
}

/** Holds the evacuation inputs, runs the live feed, and recomputes the plan when inputs change. */
export function useEvacuation(): Evacuation {
  const [state, setState] = useState<EvacuationState>(() =>
    initialState(loadLastSession(), DEFAULT_SCENARIO.id, Date.now()),
  );
  const [clockMs, setClockMs] = useState(() => Date.now());

  /** Applies a pure transition with the current time. */
  const update = useCallback(
    (transition: (prev: EvacuationState, nowMs: number) => EvacuationState) =>
      setState((prev) => transition(prev, Date.now())),
    [],
  );

  // One timer drives both the clock and the feed. tickFeed returns the same object when nothing
  // new arrived, and returning `prev` unchanged lets React skip the re-plan entirely.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setClockMs(now);
      setState((prev) => {
        const feed = tickFeed(prev.feed, DEMO_TIMELINE, now);
        return feed === prev.feed ? prev : { ...prev, feed, updatedAt: now };
      });
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  const { start, mode, scenarioId } = state;
  useEffect(() => {
    saveLastSession({ start, mode, scenarioId });
  }, [start, mode, scenarioId]);

  const scenario = findScenario(state.scenarioId);
  const { plan, computeMs } = useMemo(() => {
    const t0 = performance.now();
    const result = computeEvacuationPlan(buildPlanInput(state, findScenario(state.scenarioId)));
    return { plan: result, computeMs: performance.now() - t0 };
  }, [state]);

  const runCommands = useCallback(
    (commands: VoiceCommand[]) =>
      update((prev, now) => commands.reduce((s, command) => applyVoiceCommand(s, command, now), prev)),
    [update],
  );

  // State arriving from the VoiceOS agent goes through the same `update` path as every click.
  const applyShared = useCallback(
    (shared: SharedVoiceState) => update((prev, now) => applySharedState(prev, shared, now)),
    [update],
  );
  const agentConnected = useVoiceBridge(state, applyShared);

  return {
    state,
    agentConnected,
    scenario,
    plan,
    computeMs,
    clockMs,
    routeKey: plan.recommended?.path.join("-") ?? "none",
    setStart: (next) => update((prev, now) => ({ ...prev, start: next, updatedAt: now })),
    setMode: (next) => update((prev, now) => ({ ...prev, mode: next, updatedAt: now })),
    setScenario: (id) => update((prev, now) => ({ ...prev, scenarioId: id, updatedAt: now })),
    toggleRoad: (roadId) => update((prev, now) => toggleUserRoad(prev, roadId, now)),
    setOccupancyPercent: (id, percent) =>
      update((prev, now) => ({
        ...prev,
        occupancyOverrides: { ...prev.occupancyOverrides, [id]: occupancyAtPercent(id, percent) },
        updatedAt: now,
      })),
    playFeed: () => update((prev, now) => ({ ...prev, feed: playFeed(prev.feed, now) })),
    pauseFeed: () => update((prev, now) => ({ ...prev, feed: pauseFeed(prev.feed, now) })),
    nextUpdate: () => update((prev, now) => ({ ...prev, feed: stepFeed(prev.feed, DEMO_TIMELINE, now), updatedAt: now })),
    reset: () => update(resetState),
    runCommands,
  };
}
