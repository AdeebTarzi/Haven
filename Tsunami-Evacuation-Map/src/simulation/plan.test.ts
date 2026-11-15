/**
 * End-to-end tests of the plan contract. Expected values come from the reference answers computed
 * independently before coding (encoded in reference.test.ts).
 */
import { describe, expect, it } from "vitest";
import { edges } from "../data/GraphData";
import { scenarios } from "../data/Scenarios";
import { diffPlans } from "./changes";
import { isPointId } from "./graph";
import { computeEvacuationPlan, NO_ROUTE_MESSAGE, type EvacuationPlan, type PlanInput, type Route } from "./plan";
import { formatDuration } from "./travelTime";
import type { NodeId, Scenario } from "./types";

const NOW_MS = 1_700_000_000_000;
const ALL_POINTS = "ABCDEFGHIJKLMNOP".split("") as NodeId[];
const SAFE_WITH_NO_HAZARD: NodeId[] = ["A", "C", "D", "E", "G", "H", "K", "L"];
const EXTENDED_SOUTH: NodeId[] = ["N", "O", "P", "L", "M"];

/** Looks up one of the provided scenarios by id. */
function scenario(id: string): Scenario {
  const found = scenarios.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`missing scenario ${id}`);
  return found;
}

/** Computes a plan with sensible defaults (normal scenario, walking, no live updates). */
function planFor(start: NodeId | null, overrides: Partial<PlanInput> = {}): EvacuationPlan {
  return computeEvacuationPlan({
    start,
    mode: "walking",
    scenario: scenario("normal"),
    extraClosedRoads: [],
    extraFlooded: [],
    nowMs: NOW_MS,
    ...overrides,
  });
}

/** A route written as "destination distance path", e.g. "H 2 F-H". */
function summary(route: Route | null): string {
  return route ? `${route.destination} ${route.distance} ${route.path.join("-")}` : "none";
}

describe("nearest safe point: every start in the normal scenario", () => {
  const expected: [NodeId, string, string, string][] = [
    ["B", "C 1.5 B-C", "5 h 0 min", "1 h 30 min"],
    ["F", "H 2 F-H", "6 h 40 min", "2 h 0 min"],
    ["I", "G 3 I-G", "10 h 0 min", "3 h 0 min"],
    ["J", "K 3 J-K", "10 h 0 min", "3 h 0 min"],
    ["M", "L 4 M-L", "13 h 20 min", "4 h 0 min"],
    ["N", "L 3 N-L", "10 h 0 min", "3 h 0 min"],
    ["O", "L 4 O-L", "13 h 20 min", "4 h 0 min"],
    ["P", "L 6 P-O-L", "20 h 0 min", "6 h 0 min"],
  ];

  it.each(expected)("from %s: %s, walking %s, driving %s", (start, route, walking, driving) => {
    const walk = planFor(start);
    const drive = planFor(start, { mode: "driving" });
    expect(walk.status).toBe("route-found");
    expect(summary(walk.nearest)).toBe(route);
    expect(formatDuration(walk.nearest?.travelTimeHours ?? 0)).toBe(walking);
    expect(formatDuration(drive.nearest?.travelTimeHours ?? 0)).toBe(driving);
    // With the sample data no start's recommendation differs from its nearest point.
    expect(walk.recommended).toBe(walk.nearest);
  });

  it.each(["west", "east", "road-closure"])("gives the same routes in the provided %s scenario", (id) => {
    for (const [start, route] of expected) {
      expect(summary(planFor(start, { scenario: scenario(id) }).nearest)).toBe(route);
    }
  });

  it("breaks the B tie in favour of C (higher elevation) and offers A as the alternative", () => {
    const plan = planFor("B");
    expect(summary(plan.nearest)).toBe("C 1.5 B-C");
    expect(summary(plan.alternative)).toBe("A 1.5 B-J1-A");
  });

  it("explains the choice and reports the safe set", () => {
    const plan = planFor("F");
    expect(plan.recommendationReason).toBe("H is the nearest safe point by route distance (2 units).");
    expect(plan.safePoints.filter((point) => point.safe).map((point) => point.id)).toEqual(SAFE_WITH_NO_HAZARD);
    expect(plan.nearest?.congestionNote).toBe("H is at 60% of capacity (medium congestion).");
    expect(plan.warnings).toEqual([]);
  });
});

describe("start already safe", () => {
  it.each(SAFE_WITH_NO_HAZARD)("%s: stay here, with the nearest other safe point as alternative", (start) => {
    const plan = planFor(start);
    expect(plan.status).toBe("already-safe");
    expect(plan.nearest).toMatchObject({ destination: start, distance: 0, path: [start], steps: [], travelTimeHours: 0 });
    expect(plan.recommendationReason).toContain("Stay here");
    expect(plan.alternative).not.toBeNull();
    expect(plan.alternative?.destination).not.toBe(start);
    expect(SAFE_WITH_NO_HAZARD).toContain(plan.alternative?.destination);
  });

  it("names the point and its elevation", () => {
    const plan = planFor("C");
    expect(plan.recommendationReason).toBe("You are at a safe point (C, 60 m). Stay here.");
    expect(summary(plan.alternative)).toBe("D 0.5 C-D");
  });
});

describe("no start selected", () => {
  it("returns the safety table, hazard zone and closures but no route", () => {
    const plan = planFor(null, { scenario: scenario("south") });
    expect(plan).toMatchObject({ status: "no-start", nearest: null, recommended: null, alternative: null });
    expect(plan.hazardNodes).toEqual(["N", "O", "P"]);
    expect(plan.safePoints).toHaveLength(16);
  });
});

describe("hazard zones", () => {
  it("P in the south scenario: falls back to P-O-L with a leave-now and a hazard warning", () => {
    const plan = planFor("P", { scenario: scenario("south") });
    expect(summary(plan.nearest)).toBe("L 6 P-O-L");
    expect(plan.nearest?.passesThroughHazard).toBe(true);
    expect(plan.warnings).toEqual([
      "You are inside the active hazard zone at P. Leave now.",
      "No route from P avoids the hazard zone. The shortest route passes through O: keep moving and do not stop there.",
      "The alternative route passes through the hazard zone (N). Use it only if the recommended route is blocked.",
    ]);
  });

  it("N in the south scenario: leave-now warning, but the route itself is clean", () => {
    const plan = planFor("N", { scenario: scenario("south") });
    expect(summary(plan.nearest)).toBe("L 3 N-L");
    expect(plan.nearest?.passesThroughHazard).toBe(false);
    expect(plan.warnings[0]).toBe("You are inside the active hazard zone at N. Leave now.");
  });

  it("the alternative also avoids the hazard zone, and warns when it cannot", () => {
    const plan = planFor("N", { scenario: scenario("south") });
    expect(summary(plan.alternative)).toBe("L 6 N-O-L");
    expect(plan.alternative?.passesThroughHazard).toBe(true);
    expect(plan.warnings).toContain(
      "The alternative route passes through the hazard zone (O). Use it only if the recommended route is blocked.",
    );
  });

  it("extended southern inundation (live update): L is newly unsafe, N and M go to K", () => {
    const fromN = planFor("N", { scenario: scenario("south"), extraFlooded: ["L", "M"] });
    expect(fromN.hazardNodes).toEqual(EXTENDED_SOUTH.slice().sort());
    expect(fromN.safePoints.find((point) => point.id === "L")).toMatchObject({
      safe: false,
      reason: "Unsafe: inside the active hazard zone",
    });
    expect(summary(fromN.nearest)).toBe("K 6 N-L-J4-K");
    expect(fromN.nearest?.passesThroughHazard).toBe(true);
    expect(fromN.warnings.some((warning) => warning.includes("passes through L"))).toBe(true);

    const fromM = planFor("M", { extraFlooded: EXTENDED_SOUTH });
    expect(summary(fromM.nearest)).toBe("K 7 M-L-J4-K");
  });

  it("eastern inundation plus H flooded: F goes to E instead of H", () => {
    const plan = planFor("F", { scenario: scenario("east"), extraFlooded: ["H"] });
    expect(summary(plan.nearest)).toBe("E 3 F-J2-E");
    expect(plan.nearest?.passesThroughHazard).toBe(false);
  });

  it("does not list a hazard point twice when the scenario and a live update both report it", () => {
    expect(planFor("F", { scenario: scenario("south"), extraFlooded: ["N", "O"] }).hazardNodes).toEqual(["N", "O", "P"]);
  });
});

describe("road closures", () => {
  it("F-H closed: F reroutes to E via J2", () => {
    const plan = planFor("F", { extraClosedRoads: ["F-H"] });
    expect(summary(plan.nearest)).toBe("E 3 F-J2-E");
    expect(plan.closedRoads).toEqual(["F-H"]);
  });

  it("I-G closed: I reroutes to K via J", () => {
    expect(summary(planFor("I", { extraClosedRoads: ["I-G"] }).nearest)).toBe("K 9 I-J-K");
  });

  it("L-N closed: N reroutes via O, and the reversed id N-L behaves identically", () => {
    const stored = planFor("N", { extraClosedRoads: ["L-N"] });
    const reversed = planFor("N", { extraClosedRoads: ["N-L"] });
    expect(summary(stored.nearest)).toBe("L 6 N-O-L");
    expect(reversed).toEqual(stored);
    expect(reversed.closedRoads).toEqual(["L-N"]);
  });

  it("merges scenario and live closures without duplicates, using ids from GraphData", () => {
    const plan = planFor("F", { scenario: scenario("road-closure"), extraClosedRoads: ["E-C", "F-J2"] });
    expect(plan.closedRoads).toEqual(["C-E", "J2-F"]);
    const knownIds = edges.map((edge) => edge.id);
    for (const id of plan.closedRoads) expect(knownIds).toContain(id);
  });

  it("the alternative before a closure is the route taken after it", () => {
    const before = planFor("F");
    const after = planFor("F", { extraClosedRoads: before.recommended?.roadIds ?? [] });
    expect(summary(after.recommended)).toBe(summary(before.alternative));
  });

  it("warns about a closure for a road that does not exist instead of failing silently", () => {
    const plan = planFor("F", { extraClosedRoads: ["F-Z"] });
    expect(plan.closedRoads).toEqual([]);
    expect(plan.warnings).toEqual(['Road "F-Z" is not on the map, so its closure was ignored.']);
  });
});

describe("no route at all", () => {
  it("reports no-route when every road out of the start is closed", () => {
    const plan = planFor("I", { scenario: scenario("west"), extraClosedRoads: ["I-G", "J-I"] });
    expect(plan).toMatchObject({ status: "no-route", nearest: null, recommended: null, alternative: null });
    expect(plan.recommendationReason).toBe(NO_ROUTE_MESSAGE);
    expect(plan.warnings).toEqual(["You are inside the active hazard zone at I."]);
  });

  it("B with J1-B and B-C closed: the panel text and the alert are the same sentence", () => {
    const before = planFor("B", { extraClosedRoads: ["J1-B"] });
    const after = planFor("B", { extraClosedRoads: ["J1-B", "C-B"] });
    expect(NO_ROUTE_MESSAGE).toBe(
      "No safe route from here. Go to the upper floor of the tallest sturdy building nearby, and call 911.",
    );
    expect(after.status).toBe("no-route");
    expect(after.recommendationReason).toBe(NO_ROUTE_MESSAGE);
    const alert = diffPlans(before, after).find((notice) => notice.id === "no-route");
    expect(alert).toMatchObject({ severity: "critical", message: NO_ROUTE_MESSAGE });
  });

  it("has a primary but no alternative when only one road is left", () => {
    const plan = planFor("I", { extraClosedRoads: ["I-J"] });
    expect(summary(plan.nearest)).toBe("G 3 I-G");
    expect(plan.alternative).toBeNull();
  });
});

describe("contract invariants", () => {
  const liveFloods: NodeId[][] = [[], ["L", "M"], ["H"], ["G", "K"]];

  it("holds for every start, scenario and mode", () => {
    for (const current of scenarios) {
      for (const extraFlooded of liveFloods) {
        for (const start of ALL_POINTS) {
          const plan = planFor(start, { scenario: current, extraFlooded, mode: "driving" });
          const safe = new Set(plan.safePoints.filter((point) => point.safe).map((point) => point.id));
          for (const route of [plan.nearest, plan.recommended, plan.alternative]) {
            if (!route) continue;
            // Junctions are never destinations, and a destination is always a safe point.
            expect(isPointId(route.destination)).toBe(true);
            expect(safe.has(route.destination)).toBe(true);
            expect(route.path[0]).toBe(start);
            expect(route.path.at(-1)).toBe(route.destination);
            expect(route.steps).toHaveLength(route.roadIds.length);
            expect(route.steps.reduce((sum, step) => sum + step.distance, 0)).toBeCloseTo(route.distance);
            expect(route.steps.at(-1)?.cumulativeDistance ?? 0).toBeCloseTo(route.distance);
            expect(route.travelTimeHours).toBeCloseTo(route.distance);
          }
          if (plan.nearest && plan.recommended && plan.alternative && plan.status === "route-found") {
            expect(plan.alternative.path).not.toEqual(plan.recommended.path);
            expect(plan.recommended.distance).toBeGreaterThanOrEqual(plan.nearest.distance);
            expect(plan.alternative.distance).toBeGreaterThanOrEqual(plan.nearest.distance);
          }
        }
      }
    }
  });

  it("stamps the plan with the time passed in and is otherwise deterministic", () => {
    expect(planFor("F").computedAt).toBe(NOW_MS);
    expect(planFor("F")).toEqual(planFor("F"));
    expect(planFor("F", { nowMs: 42 }).computedAt).toBe(42);
  });

  it("gives directions a person can follow", () => {
    expect(planFor("F").nearest?.steps.map((step) => step.instruction)).toEqual([
      "From F, take the road to H (2 units, about 6 h 40 min walking). Arrive at H, safe point at 40 m elevation.",
    ]);
  });
});
