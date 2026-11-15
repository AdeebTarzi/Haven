/**
 * Proof table: every start point A–P, in both travel modes, under every provided scenario, checked
 * against the reference answers (nearest safe point, distance, path, travel time, alternative route).
 * The reference answers were computed independently before coding and are encoded in this file, so
 * a routing regression cannot silently change an answer the demo relies on.
 */
import { describe, expect, it } from "vitest";
import { scenarios } from "../data/Scenarios";
import { computeEvacuationPlan, type EvacuationPlan, type Route } from "./plan";
import { formatDuration, type TravelMode } from "./travelTime";
import type { NodeId } from "./types";

const NOW_MS = 1_700_000_000_000;
const MODES: TravelMode[] = ["walking", "driving"];
/** The provided scenarios; the reference answers are identical for all of them. */
const PROVIDED_SCENARIO_IDS = ["normal", "west", "south", "east", "road-closure"];
const ALREADY_SAFE: NodeId[] = ["A", "C", "D", "E", "G", "H", "K", "L"];

interface ReferenceRow {
  start: NodeId;
  nearest: string; // "destination distance path"
  walking: string;
  driving: string;
  alternative: string; // the reference's second-best route
}

/** The reference answers: nearest safe point and second-best route per start. B's tie resolves to C (higher elevation). */
const REFERENCE: ReferenceRow[] = [
  { start: "B", nearest: "C 1.5 B-C", walking: "5 h 0 min", driving: "1 h 30 min", alternative: "A 1.5 B-J1-A" },
  { start: "F", nearest: "H 2 F-H", walking: "6 h 40 min", driving: "2 h 0 min", alternative: "E 3 F-J2-E" },
  { start: "I", nearest: "G 3 I-G", walking: "10 h 0 min", driving: "3 h 0 min", alternative: "K 9 I-J-K" },
  { start: "J", nearest: "K 3 J-K", walking: "10 h 0 min", driving: "3 h 0 min", alternative: "G 6.5 J-G" },
  { start: "M", nearest: "L 4 M-L", walking: "13 h 20 min", driving: "4 h 0 min", alternative: "L 7 M-O-L" },
  { start: "N", nearest: "L 3 N-L", walking: "10 h 0 min", driving: "3 h 0 min", alternative: "L 6 N-O-L" },
  { start: "O", nearest: "L 4 O-L", walking: "13 h 20 min", driving: "4 h 0 min", alternative: "L 5 O-N-L" },
  { start: "P", nearest: "L 6 P-O-L", walking: "20 h 0 min", driving: "6 h 0 min", alternative: "L 7 P-N-L" },
];

/**
 * The one place the plan intentionally differs from the reference's second-best table, which was
 * computed with no hazard. In the southern scenario N is flooded, so from O the backup avoids it:
 * O-M-L (7, stays out of the hazard zone) is preferred over O-N-L (5, through flooded N).
 * This is the "prefer routes that avoid hazard-zone points" rule, not a routing error.
 */
const HAZARD_AWARE_ALTERNATIVES: Record<string, string> = { "south/O": "L 7 O-M-L" };

/** Computes the plan for one cell of the table. */
function planFor(start: NodeId, mode: TravelMode, scenarioId: string): EvacuationPlan {
  const scenario = scenarios.find((candidate) => candidate.id === scenarioId);
  if (!scenario) throw new Error(`missing scenario ${scenarioId}`);
  return computeEvacuationPlan({ start, mode, scenario, extraClosedRoads: [], extraFlooded: [], nowMs: NOW_MS });
}

/** A route written the way the reference writes it: "H 2 F-H". */
function summary(route: Route | null): string {
  return route ? `${route.destination} ${route.distance} ${route.path.join("-")}` : "none";
}

const CASES = PROVIDED_SCENARIO_IDS.flatMap((scenarioId) =>
  MODES.flatMap((mode) => REFERENCE.map((row) => ({ scenarioId, mode, ...row }))),
);

describe("Reference answers: every unsafe start × mode × provided scenario", () => {
  it.each(CASES)("$scenarioId / $mode / from $start -> $nearest", (row) => {
    const plan = planFor(row.start, row.mode, row.scenarioId);
    expect(plan.status).toBe("route-found");
    expect(summary(plan.nearest)).toBe(row.nearest);
    expect(formatDuration(plan.nearest?.travelTimeHours ?? -1)).toBe(row[row.mode]);
    expect(summary(plan.alternative)).toBe(HAZARD_AWARE_ALTERNATIVES[`${row.scenarioId}/${row.start}`] ?? row.alternative);
  });

  it("covers all 80 combinations", () => {
    expect(CASES).toHaveLength(PROVIDED_SCENARIO_IDS.length * MODES.length * REFERENCE.length);
  });
});

describe("Reference answers: starts that are already safe", () => {
  const SAFE_CASES = PROVIDED_SCENARIO_IDS.flatMap((scenarioId) =>
    MODES.flatMap((mode) => ALREADY_SAFE.map((start) => ({ scenarioId, mode, start }))),
  );

  it.each(SAFE_CASES)("$scenarioId / $mode / $start stays put", ({ scenarioId, mode, start }) => {
    const plan = planFor(start, mode, scenarioId);
    expect(plan.status).toBe("already-safe");
    expect(summary(plan.nearest)).toBe(`${start} 0 ${start}`);
    expect(plan.nearest?.travelTimeHours).toBe(0);
    // The backup is the nearest OTHER safe point, never the start itself and never a junction.
    expect(plan.alternative).not.toBeNull();
    expect(plan.alternative?.destination).not.toBe(start);
    expect(ALREADY_SAFE).toContain(plan.alternative?.destination);
  });
});

describe("Reference answers: southern scenario, start P", () => {
  it.each(MODES)("%s: falls back to P-O-L through the hazard zone with a warning", (mode) => {
    const plan = planFor("P", mode, "south");
    expect(plan.nearest?.passesThroughHazard).toBe(true);
    expect(plan.warnings.join(" ")).toMatch(/No route from P avoids the hazard zone/);
    expect(plan.warnings.join(" ")).toMatch(/Leave now/);
  });
});
