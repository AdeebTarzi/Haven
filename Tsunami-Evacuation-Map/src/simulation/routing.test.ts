/**
 * Tests for route finding. Expected values come from the reference answers computed independently
 * before coding (encoded in reference.test.ts).
 */
import { describe, expect, it } from "vitest";
import { scenarios } from "../data/Scenarios";
import { buildAdjacency, buildGraph, isPointId } from "./graph";
import {
  createDestinationComparator,
  findAlternativeRoute,
  findNearestSafeRoute,
  type RouteQuery,
} from "./routing";
import { buildRefugeData, evaluateSafePoints } from "./safety";
import type { NodeId } from "./types";

const ALL_POINTS = "ABCDEFGHIJKLMNOP".split("") as NodeId[];
const EXTENDED_SOUTH: NodeId[] = ["N", "O", "P", "L", "M"];
const EAST_PLUS_H: NodeId[] = ["B", "F", "M", "H"];

/** Builds a query on the real map for a start, a hazard zone and a list of closed roads. */
function queryFor(start: NodeId, flooded: NodeId[] = [], closedRoads: string[] = []): RouteQuery {
  const points = evaluateSafePoints(flooded, buildRefugeData());
  return {
    graph: buildGraph(closedRoads),
    start,
    targets: new Set(points.filter((point) => point.safe).map((point) => point.id)),
    hazardNodes: new Set(flooded),
    compareDestinations: createDestinationComparator(points),
  };
}

/** Nearest route written as "destination distance path", e.g. "H 2 F-H". */
function nearest(start: NodeId, flooded: NodeId[] = [], closedRoads: string[] = []): string {
  const route = findNearestSafeRoute(queryFor(start, flooded, closedRoads));
  return route ? `${route.destination} ${route.distance} ${route.path.join("-")}` : "none";
}

/** Alternative route in the same "destination distance path" form. */
function alternative(start: NodeId, flooded: NodeId[] = [], closedRoads: string[] = []): string {
  const query = queryFor(start, flooded, closedRoads);
  const primary = findNearestSafeRoute(query);
  const route = primary && findAlternativeRoute(query, primary);
  return route ? `${route.destination} ${route.distance} ${route.path.join("-")}` : "none";
}

describe("nearest safe point by route distance", () => {
  const expected: [NodeId, string][] = [
    ["B", "C 1.5 B-C"],
    ["F", "H 2 F-H"],
    ["I", "G 3 I-G"],
    ["J", "K 3 J-K"],
    ["M", "L 4 M-L"],
    ["N", "L 3 N-L"],
    ["O", "L 4 O-L"],
    ["P", "L 6 P-O-L"],
  ];

  it.each(expected)("from %s with no hazard: %s", (start, answer) => {
    expect(nearest(start)).toBe(answer);
  });

  it.each(["normal", "west", "east", "road-closure"])("gives the same answers in the %s scenario", (id) => {
    const scenario = scenarios.find((candidate) => candidate.id === id);
    if (!scenario) throw new Error(`missing scenario ${id}`);
    for (const [start, answer] of expected) {
      expect(nearest(start, scenario.floodedLocations, scenario.closedRoads)).toBe(answer);
    }
  });

  it.each(["A", "C", "D", "E", "G", "H", "K", "L"] as NodeId[])("from safe point %s: stays put, distance 0", (start) => {
    const route = findNearestSafeRoute(queryFor(start));
    expect(route).toMatchObject({ destination: start, distance: 0, path: [start], roadIds: [] });
  });

  it("returns road ids and per-road distances that add up to the total", () => {
    const route = findNearestSafeRoute(queryFor("P"));
    expect(route?.roadIds).toEqual(["O-P", "L-O"]);
    expect(route?.legDistances).toEqual([2, 4]);
    expect(route?.passesThroughHazard).toBe(false);
  });
});

describe("tie-break between equally distant safe points", () => {
  it("from B picks C (60 m) over A (45 m), both 1.5 away", () => {
    expect(nearest("B")).toBe("C 1.5 B-C");
  });

  it("falls back to lower congestion, then alphabetical order", () => {
    const point = (id: NodeId, occupancy: number) => ({
      id, elevation: 30, safe: true, reason: "", occupancy, capacity: 100, congestion: "low" as const,
    });
    const byCongestion = createDestinationComparator([point("A", 90), point("C", 10)]);
    expect((["A", "C"] as NodeId[]).sort(byCongestion)).toEqual(["C", "A"]);
    const alphabetical = createDestinationComparator([point("C", 10), point("A", 10)]);
    expect((["C", "A"] as NodeId[]).sort(alphabetical)).toEqual(["A", "C"]);
  });

  it("prefers the path with fewer roads when two paths to one point are equally long", () => {
    // From A (excluded as a target) both A-J1-C and A-J1-B-C are 3 units to C.
    const query = queryFor("A");
    const others = new Set([...query.targets].filter((id) => id !== "A"));
    const route = findNearestSafeRoute({ ...query, targets: others });
    expect(route?.path).toEqual(["A", "J1", "C"]);
  });
});

describe("hazard avoidance", () => {
  it("from P in the south scenario falls back through the hazard zone and flags it", () => {
    const route = findNearestSafeRoute(queryFor("P", ["N", "O", "P"]));
    expect(route).toMatchObject({ destination: "L", distance: 6, path: ["P", "O", "L"] });
    expect(route?.passesThroughHazard).toBe(true);
  });

  it("does not count a start inside the hazard zone as passing through it", () => {
    const route = findNearestSafeRoute(queryFor("N", ["N", "O", "P"]));
    expect(route).toMatchObject({ destination: "L", distance: 3, passesThroughHazard: false });
  });

  it("takes a longer route rather than cross the hazard zone", () => {
    // O flooded: P-O-L (6) is shorter, but P-N-L (7) avoids the hazard zone.
    const route = findNearestSafeRoute(queryFor("P", ["O"]));
    expect(route).toMatchObject({ destination: "L", distance: 7, path: ["P", "N", "L"] });
    expect(route?.passesThroughHazard).toBe(false);
  });

  it("extended southern inundation: L is unsafe, N and M go to K through the hazard zone", () => {
    expect(nearest("N", EXTENDED_SOUTH)).toBe("K 6 N-L-J4-K");
    expect(nearest("M", EXTENDED_SOUTH)).toBe("K 7 M-L-J4-K");
    expect(findNearestSafeRoute(queryFor("N", EXTENDED_SOUTH))?.passesThroughHazard).toBe(true);
  });

  it("eastern inundation plus H: F goes to E instead of H", () => {
    expect(nearest("F", EAST_PLUS_H)).toBe("E 3 F-J2-E");
  });
});

describe("road closures", () => {
  it("closing F-H sends F to E via J2", () => {
    expect(nearest("F", [], ["F-H"])).toBe("E 3 F-J2-E");
  });

  it("closing I-G sends I to K via J", () => {
    expect(nearest("I", [], ["I-G"])).toBe("K 9 I-J-K");
  });

  it("closing L-N sends N to L via O, for either spelling of the road", () => {
    expect(nearest("N", [], ["L-N"])).toBe("L 6 N-O-L");
    expect(nearest("N", [], ["N-L"])).toBe("L 6 N-O-L");
  });

  it("returns null when the start is cut off from every safe point", () => {
    expect(nearest("I", [], ["I-G", "I-J"])).toBe("none");
  });

  it("returns null when there is no safe point at all", () => {
    expect(findNearestSafeRoute({ ...queryFor("F"), targets: new Set() })).toBeNull();
  });
});

describe("alternative route", () => {
  const expected: [NodeId, string][] = [
    ["B", "A 1.5 B-J1-A"],
    ["F", "E 3 F-J2-E"],
    ["I", "K 9 I-J-K"],
    ["J", "G 6.5 J-G"],
    ["M", "L 7 M-O-L"],
    ["N", "L 6 N-O-L"],
    ["O", "L 5 O-N-L"],
    ["P", "L 7 P-N-L"],
  ];

  it.each(expected)("second-best from %s: %s", (start, answer) => {
    expect(alternative(start)).toBe(answer);
  });

  it("is never the same path as the primary", () => {
    for (const start of ALL_POINTS) {
      const query = queryFor(start);
      const primary = findNearestSafeRoute(query);
      const backup = primary && findAlternativeRoute(query, primary);
      if (primary && backup) expect(backup.path).not.toEqual(primary.path);
    }
  });

  it("prefers a longer hazard-free backup over a shorter one through the hazard zone", () => {
    // I flooded, start J: primary J-K (3). Backups: J-G (6.5, clean) vs J-I-G (9, through I).
    const query = queryFor("J", ["I"]);
    const primary = findNearestSafeRoute(query);
    const backup = primary && findAlternativeRoute(query, primary);
    expect(backup).toMatchObject({ destination: "G", distance: 6.5, passesThroughHazard: false });
  });

  it("falls back through the hazard zone only when no clean backup exists", () => {
    // O flooded, start N: primary N-L (3). The only other ways out of N go through O.
    const query = queryFor("N", ["O"]);
    const primary = findNearestSafeRoute(query);
    const backup = primary && findAlternativeRoute(query, primary);
    expect(backup).toMatchObject({ destination: "L", distance: 6, path: ["N", "O", "L"] });
    expect(backup?.passesThroughHazard).toBe(true);
  });

  it("is null when the primary is the only way out", () => {
    const query: RouteQuery = {
      ...queryFor("B"),
      graph: buildAdjacency(["B", "C"], [{ id: "B-C", from: "B", to: "C", weight: 1.5 }]),
    };
    const primary = findNearestSafeRoute(query);
    expect(primary?.destination).toBe("C");
    expect(primary && findAlternativeRoute(query, primary)).toBeNull();
  });
});

describe("junctions are never destinations", () => {
  const hazardZones: NodeId[][] = [[], ["I", "J"], ["N", "O", "P"], ["B", "F", "M"], EXTENDED_SOUTH, EAST_PLUS_H];

  it("every primary and alternative route ends at a safe point A–P", () => {
    for (const flooded of hazardZones) {
      for (const start of ALL_POINTS) {
        const query = queryFor(start, flooded);
        const primary = findNearestSafeRoute(query);
        const backup = primary && findAlternativeRoute(query, primary);
        for (const route of [primary, backup]) {
          if (!route) continue;
          expect(isPointId(route.destination)).toBe(true);
          expect(query.targets.has(route.destination)).toBe(true);
          expect(route.path.at(-1)).toBe(route.destination);
        }
      }
    }
  });
});
