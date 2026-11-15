/** Tests for the tie-break explanation: real data through the plan, then each level of the rule. */
import { describe, expect, it } from "vitest";
import { scenarios } from "../data/Scenarios";
import { elevations } from "../data/ElevationData";
import { occupancyAtPercent } from "./congestion";
import { buildGraph } from "./graph";
import { computeEvacuationPlan, type EvacuationPlan, type PlanInput } from "./plan";
import { createDestinationComparator, findNearestSafeRoute, type RouteQuery } from "./routing";
import type { SafePointStatus } from "./safety";
import { describeTieBreak, explainTieBreak, tieBreakLevel } from "./tieBreak";
import type { NodeId } from "./types";

const normal = scenarios[0]!;
const ALL_POINTS = "ABCDEFGHIJKLMNOP".split("") as NodeId[];

function planFor(start: NodeId, overrides: Partial<PlanInput> = {}): EvacuationPlan {
  return computeEvacuationPlan({ start, mode: "walking", scenario: normal, extraClosedRoads: [], extraFlooded: [], nowMs: 0, ...overrides });
}

/** A safe point with chosen elevation and occupancy (capacity 100, so occupancy reads as a percentage). */
function point(id: NodeId, elevation: number, occupancy: number): SafePointStatus {
  return { id, elevation, safe: true, reason: "", occupancy, capacity: 100, congestion: "low" };
}

/** The tie-break sentence from B on the real road network, with A and C given these statuses. */
function fromB(a: SafePointStatus, c: SafePointStatus): { destination: NodeId; sentence: string | null } {
  const safePoints = [a, c];
  const query: RouteQuery = {
    graph: buildGraph([]), start: "B", targets: new Set<NodeId>(["A", "C"]), hazardNodes: new Set(),
    compareDestinations: createDestinationComparator(safePoints),
  };
  const nearest = findNearestSafeRoute(query)!;
  return { destination: nearest.destination, sentence: explainTieBreak(query, nearest, nearest, "walking", safePoints) };
}

describe("tie-break in the plan (real data)", () => {
  const sentence = "C and A are both 1.5 units away; C is higher (60 m vs A's 45 m), so C is recommended.";

  it("from B in normal conditions: C and A tie at 1.5 units and C wins on elevation", () => {
    const plan = planFor("B");
    expect(elevations.C).toBe(60);
    expect(elevations.A).toBe(45);
    expect(plan.recommended?.destination).toBe("C");
    expect(plan.recommended?.distance).toBe(1.5);
    expect(plan.tieBreak).toBe(sentence);
    expect(plan.recommendationReason).toBe(`C is the nearest safe point by route distance (1.5 units). ${sentence}`);
  });

  it("is the same for driving: the rule does not depend on the mode", () => {
    expect(planFor("B", { mode: "driving" }).tieBreak).toBe(sentence);
  });

  it("is absent when nothing ties (F -> H) and the reason is unchanged", () => {
    const plan = planFor("F");
    expect(plan.tieBreak).toBeUndefined();
    expect(plan.recommendationReason).toBe("H is the nearest safe point by route distance (2 units).");
  });

  it("is absent when the start is already safe or there is no start", () => {
    expect(planFor("G").tieBreak).toBeUndefined();
    expect(computeEvacuationPlan({ start: null, mode: "walking", scenario: normal, extraClosedRoads: [], extraFlooded: [], nowMs: 0 }).tieBreak).toBeUndefined();
  });

  it("is absent when crowding, not the rule, decided (C 95% full: A is recommended at the same distance)", () => {
    const plan = planFor("B", { occupancyOverrides: { C: occupancyAtPercent("C", 95) } });
    expect(plan.nearest?.destination).toBe("C");
    expect(plan.recommended?.destination).toBe("A");
    expect(plan.tieBreak).toBeUndefined();
    expect(plan.recommendationReason).toBe("C is nearest but 95% full, so A is recommended (same distance).");
  });

  it("never changes which route is chosen: every start gives the same routes as the searches alone", () => {
    for (const start of ALL_POINTS) {
      const plan = planFor(start);
      const safePoints = plan.safePoints;
      const nearest = findNearestSafeRoute({
        graph: buildGraph([]), start, targets: new Set(safePoints.filter((p) => p.safe).map((p) => p.id)),
        hazardNodes: new Set(), compareDestinations: createDestinationComparator(safePoints),
      });
      expect(plan.nearest?.path).toEqual(nearest?.path);
    }
  });

  it("only ever names a rival at exactly the destination's distance", () => {
    for (const start of ALL_POINTS) {
      const plan = planFor(start);
      if (plan.tieBreak) expect(plan.tieBreak).toContain(`are both ${plan.recommended?.distance} unit`);
    }
  });
});

describe("each level of the rule (A and C are both 1.5 units from B)", () => {
  it("elevation: the higher point wins, whichever letter it is", () => {
    expect(fromB(point("A", 80, 10), point("C", 60, 10))).toEqual({
      destination: "A",
      sentence: "A and C are both 1.5 units away; A is higher (80 m vs C's 60 m), so A is recommended.",
    });
  });

  it("occupancy: at equal elevation the less crowded point wins", () => {
    expect(fromB(point("A", 50, 70), point("C", 50, 20))).toEqual({
      destination: "C",
      sentence: "C and A are both 1.5 units away and equally high (50 m); C is less crowded (20% vs A's 70% full), so C is recommended.",
    });
  });

  it("alphabetical: at equal elevation and occupancy the first letter wins", () => {
    expect(fromB(point("A", 50, 20), point("C", 50, 20))).toEqual({
      destination: "A",
      sentence: "A and C are both 1.5 units away, equally high (50 m) and equally crowded (20% full); A comes first alphabetically, so A is recommended.",
    });
  });

  it("names the same winner as the routing comparator at every level", () => {
    const pairs: [SafePointStatus, SafePointStatus][] = [
      [point("A", 80, 10), point("C", 60, 10)], [point("A", 50, 70), point("C", 50, 20)], [point("A", 50, 20), point("C", 50, 20)],
    ];
    for (const [a, c] of pairs) {
      const winner = createDestinationComparator([a, c])("A", "C") < 0 ? "A" : "C";
      expect(fromB(a, c).destination).toBe(winner);
      expect(fromB(a, c).sentence).toContain(`so ${winner} is recommended.`);
    }
  });

  it("tieBreakLevel reports the first level that differs", () => {
    expect(tieBreakLevel(point("A", 80, 10), point("C", 60, 90))).toBe("elevation");
    expect(tieBreakLevel(point("A", 50, 10), point("C", 50, 90))).toBe("occupancy");
    expect(tieBreakLevel(point("A", 50, 10), point("C", 50, 10))).toBe("alphabetical");
  });

  it("uses the singular for one unit", () => {
    expect(describeTieBreak(point("A", 80, 10), point("C", 60, 10), 1)).toContain("are both 1 unit away");
  });
});
