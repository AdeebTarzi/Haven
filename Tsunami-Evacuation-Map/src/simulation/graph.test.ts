/** Tests for the adjacency list and road-id normalization (the "closure in either direction" trap). */
import { describe, expect, it } from "vitest";
import { edges, nodes } from "../data/GraphData";
import { buildAdjacency, buildGraph, isKnownRoad, isPointId, normalizeRoadId, removeRoads } from "./graph";
import type { GraphNodeId } from "./types";

/** Sorted ids of the nodes directly reachable from `id`. */
function neighbourIds(closedRoads: string[], id: GraphNodeId): GraphNodeId[] {
  return (buildGraph(closedRoads).get(id) ?? []).map((neighbour) => neighbour.to).sort();
}

describe("normalizeRoadId", () => {
  it("returns the stored id for either direction", () => {
    expect(normalizeRoadId("C-E")).toBe("C-E");
    expect(normalizeRoadId("E-C")).toBe("C-E");
    expect(normalizeRoadId("N-L")).toBe("L-N");
    expect(normalizeRoadId("O-L")).toBe("L-O");
  });

  it("keeps the stored spelling for junction roads", () => {
    expect(normalizeRoadId("F-J2")).toBe("J2-F");
    expect(normalizeRoadId("J2-F")).toBe("J2-F");
  });

  it("ignores letter case and stray spaces", () => {
    expect(normalizeRoadId(" n - l ")).toBe("L-N");
  });

  it("maps every stored road id to itself", () => {
    for (const edge of edges) expect(normalizeRoadId(edge.id)).toBe(edge.id);
  });

  it("gives unknown roads one direction-independent spelling", () => {
    expect(normalizeRoadId("Z-A")).toBe(normalizeRoadId("A-Z"));
    expect(isKnownRoad("A-Z")).toBe(false);
    expect(isKnownRoad("E-C")).toBe(true);
  });
});

describe("buildGraph", () => {
  it("contains all 20 nodes and each of the 30 roads in both directions", () => {
    const graph = buildGraph([]);
    expect(graph.size).toBe(nodes.length);
    const directedRoads = [...graph.values()].reduce((sum, list) => sum + list.length, 0);
    expect(directedRoads).toBe(edges.length * 2);
  });

  it("is bidirectional with the map distance as weight", () => {
    const graph = buildGraph([]);
    expect(graph.get("F")).toContainEqual({ to: "H", roadId: "F-H", distance: 2 });
    expect(graph.get("H")).toContainEqual({ to: "F", roadId: "F-H", distance: 2 });
    expect(graph.get("G")).toContainEqual({ to: "J", roadId: "G-J", distance: 6.5 });
  });

  it("closes a road in both directions", () => {
    expect(neighbourIds([], "C")).toContain("E");
    expect(neighbourIds(["C-E"], "C")).not.toContain("E");
    expect(neighbourIds(["C-E"], "E")).not.toContain("C");
  });

  it("closes a road when the id is written in reverse", () => {
    expect(neighbourIds(["E-C"], "C")).toEqual(neighbourIds(["C-E"], "C"));
    expect(neighbourIds(["N-L"], "N")).toEqual(["O", "P"]);
    expect(neighbourIds(["N-L"], "L")).not.toContain("N");
  });

  it("ignores unknown road ids", () => {
    expect(neighbourIds(["A-Z"], "A")).toEqual(neighbourIds([], "A"));
  });

  it("does not mutate the shared full graph", () => {
    buildGraph(["F-H"]);
    expect(neighbourIds([], "F")).toEqual(["H", "J2"]);
  });
});

describe("removeRoads and buildAdjacency", () => {
  it("keeps isolated nodes as valid entries", () => {
    const graph = buildAdjacency(["A", "B"], [{ id: "A-B", from: "A", to: "B", weight: 1 }]);
    const isolated = removeRoads(graph, ["B-A"]);
    expect(isolated.get("A")).toEqual([]);
    expect(isolated.get("B")).toEqual([]);
  });
});

describe("isPointId", () => {
  it("accepts A–P and rejects junctions", () => {
    expect(isPointId("A")).toBe(true);
    expect(isPointId("P")).toBe(true);
    expect(isPointId("J1")).toBe(false);
    expect(isPointId("J4")).toBe(false);
  });
});
