/** Tests for the congestion-aware recommendation, through the plan contract. */
import { describe, expect, it } from "vitest";
import { scenarios } from "../data/Scenarios";
import { CROWDING_PENALTY_UNITS } from "../data/congestion";
import { occupancyAtPercent } from "./congestion";
import { buildGraph } from "./graph";
import { computeEvacuationPlan, type EvacuationPlan, type PlanInput, type Route } from "./plan";
import { congestionLevels, scoreRoute } from "./recommend";
import { createDestinationComparator, findNearestSafeRoute } from "./routing";
import type { TravelMode } from "./travelTime";
import type { NodeId } from "./types";

const ALL_POINTS = "ABCDEFGHIJKLMNOP".split("") as NodeId[];
const normal = scenarios[0]!;
const southern = scenarios.find((candidate) => candidate.id === "south")!;

/** Plan for a start with the normal scenario and walking unless overridden. */
function planFor(start: NodeId, overrides: Partial<PlanInput> = {}): EvacuationPlan {
  return computeEvacuationPlan({
    start, mode: "walking", scenario: normal, extraClosedRoads: [], extraFlooded: [], nowMs: 0, ...overrides,
  });
}

/** "E 3 F-J2-E". */
function summary(route: Route | null): string {
  return route ? `${route.destination} ${route.distance} ${route.path.join("-")}` : "none";
}

describe("congestion-aware recommendation", () => {
  const hAt95 = { occupancyOverrides: { H: occupancyAtPercent("H", 95) } };

  it("recommends E over the nearest H from F once the slider pushes H to 95%", () => {
    for (const mode of ["walking", "driving"] as const) {
      const plan = planFor("F", { mode, ...hAt95 });
      expect(summary(plan.nearest)).toBe("H 2 F-H");
      expect(summary(plan.recommended)).toBe("E 3 F-J2-E");
      expect(plan.recommendationReason).toBe("H is nearest but 95% full, so E is recommended (1 extra unit).");
      expect(summary(plan.alternative)).toBe("H 2 F-H");
    }
  });

  it("no start differs from its nearest with the default sample data (both modes, normal scenario)", () => {
    for (const mode of ["walking", "driving"] as const) {
      const differing = ALL_POINTS.filter((start) => {
        const plan = planFor(start, { mode });
        return plan.recommended?.destination !== plan.nearest?.destination;
      });
      expect(differing).toEqual([]);
    }
  });

  it("sends F to H by default (H is 60% full: medium congestion, no crowding penalty)", () => {
    const plan = planFor("F");
    expect(plan.recommended).toBe(plan.nearest);
    expect(plan.recommendationReason).toBe("H is the nearest safe point by route distance (2 units).");
  });

  it("excludes a full refuge and says so", () => {
    const plan = planFor("I", { occupancyOverrides: { G: occupancyAtPercent("G", 100) } });
    expect(summary(plan.nearest)).toBe("G 3 I-G");
    // Passing THROUGH a full refuge is fine; it just cannot be the destination.
    expect(summary(plan.recommended)).toBe("H 6 I-G-J3-H");
    expect(plan.recommendationReason).toBe("G is nearest but full (100%), so H is recommended (3 extra units).");
  });

  it("moves on to D when both H and E are pushed to 95%", () => {
    const plan = planFor("F", { occupancyOverrides: { H: occupancyAtPercent("H", 95), E: occupancyAtPercent("E", 95) } });
    // Scores: H 2 x 1.1 + 2 = 4.2, E 1 + 2 x 1.1 + 2 = 5.2, D (empty) 1 + 3 = 4.
    expect(summary(plan.recommended)).toBe("D 4 F-J2-D");
  });

  it("falls back to the nearest when every safe point is full", () => {
    const allFull = Object.fromEntries(ALL_POINTS.map((id) => [id, occupancyAtPercent(id, 100)]));
    const plan = planFor("F", { occupancyOverrides: allFull });
    expect(plan.recommended).toBe(plan.nearest);
    expect(plan.recommendationReason).toContain("Every reachable safe point is full");
  });

  it("applies the road multipliers to the congested travel time", () => {
    const walking = planFor("F").nearest;
    const driving = planFor("F", { mode: "driving" }).nearest;
    expect(walking?.congestedTravelTimeHours).toBeCloseTo(2.1 / 0.3); // F-H into a "medium" refuge, x1.05
    expect(driving?.congestedTravelTimeHours).toBeCloseTo(2.4); // x1.2
  });

  it("never recommends anything when already safe", () => {
    const plan = planFor("H");
    expect(plan.status).toBe("already-safe");
    expect(plan.recommended).toBe(plan.nearest);
  });
});

describe("capacity overflow at L (the only refuge near the southern starts)", () => {
  const SOUTHERN: NodeId[] = ["M", "N", "O", "P"];
  const MODES: TravelMode[] = ["walking", "driving"];
  const cases = SOUTHERN.flatMap((start) => MODES.map((mode) => [start, mode] as const));
  const lAt = (percent: number) => ({ occupancyOverrides: { L: occupancyAtPercent("L", percent) } });

  /** The crowding penalty inside L's score for this start: score minus the congested route distance. */
  function penaltyAtL(start: NodeId, mode: TravelMode, percent: number): number {
    const { safePoints } = planFor(start, { mode, ...lAt(percent) });
    const route = findNearestSafeRoute({
      graph: buildGraph([]),
      start,
      targets: new Set<NodeId>(["L"]),
      hazardNodes: new Set(),
      compareDestinations: createDestinationComparator(safePoints),
    });
    const pointL = safePoints.find((point) => point.id === "L");
    if (!route || !pointL) throw new Error("L must be reachable");
    const scored = scoreRoute(route, mode, pointL, congestionLevels(safePoints));
    return scored.score - scored.congestedDistance;
  }

  it.each(cases)("%s %s: no penalty at 79%%, the documented penalty at 80%% and 95%%", (start, mode) => {
    expect(penaltyAtL(start, mode, 79)).toBe(0);
    expect(penaltyAtL(start, mode, 80)).toBeCloseTo(CROWDING_PENALTY_UNITS);
    expect(penaltyAtL(start, mode, 95)).toBeCloseTo(CROWDING_PENALTY_UNITS);
  });

  it.each(cases)("%s %s: a crowded L still wins, because the next point K is 3 units further", (start, mode) => {
    const plan = planFor(start, { mode, ...lAt(95) });
    expect(plan.recommended).toBe(plan.nearest);
    expect(plan.recommended?.destination).toBe("L");
    expect(plan.recommended?.congestionNote).toBe("L is at 95% of capacity (high congestion).");
  });

  it.each(cases)("%s %s: at 100%% L is excluded and K is recommended with the reason", (start, mode) => {
    const plan = planFor(start, { mode, ...lAt(100) });
    expect(plan.nearest?.destination).toBe("L");
    expect(plan.recommended?.destination).toBe("K");
    expect(plan.recommended?.distance).toBe((plan.nearest?.distance ?? 0) + 3);
    expect(plan.recommendationReason).toBe("L is nearest but full (100%), so K is recommended (3 extra units).");
  });

  it.each(cases)("%s %s: the backup never ends at the full L either", (start, mode) => {
    const plan = planFor(start, { mode, ...lAt(100) });
    expect(plan.alternative).not.toBeNull();
    expect(plan.alternative?.destination).not.toBe("L");
  });

  it("southern scenario, N with L full: the backup is H through L, not the full L itself", () => {
    const plan = planFor("N", { scenario: southern, ...lAt(100) });
    expect(summary(plan.recommended)).toBe("K 6 N-L-J4-K");
    // Passing THROUGH the full L is fine; it just cannot be where the backup ends.
    expect(summary(plan.alternative)).toBe("H 8 N-L-H");
  });

  it("already safe at K with L full: the backup skips the full L", () => {
    const plan = planFor("K", lAt(100));
    expect(plan.status).toBe("already-safe");
    expect(plan.alternative).not.toBeNull();
    expect(plan.alternative?.destination).not.toBe("L");
  });

  it("every safe point full: a full backup is still offered rather than none", () => {
    const allFull = Object.fromEntries(ALL_POINTS.map((id) => [id, occupancyAtPercent(id, 100)]));
    expect(planFor("N", { occupancyOverrides: allFull }).alternative).not.toBeNull();
  });
});
