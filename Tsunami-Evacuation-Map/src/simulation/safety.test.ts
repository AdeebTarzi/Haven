/**
 * Tests for safe-point evaluation against the reference answers computed independently before
 * coding (encoded in reference.test.ts).
 */
import { describe, expect, it } from "vitest";
import { scenarios } from "../data/Scenarios";
import { buildRefugeData, evaluateSafePoints } from "./safety";
import type { NodeId } from "./types";

/** Ids of the points judged safe for a given hazard zone. */
function safeIds(hazardNodes: NodeId[]): NodeId[] {
  return evaluateSafePoints(hazardNodes, buildRefugeData())
    .filter((point) => point.safe)
    .map((point) => point.id);
}

/** The status of one point for a given hazard zone. */
function statusOf(id: NodeId, hazardNodes: NodeId[] = []) {
  const status = evaluateSafePoints(hazardNodes, buildRefugeData()).find((point) => point.id === id);
  if (!status) throw new Error(`no status for ${id}`);
  return status;
}

describe("evaluateSafePoints", () => {
  it("returns exactly the 16 points A–P and never a junction", () => {
    const ids = evaluateSafePoints([], buildRefugeData()).map((point) => point.id);
    expect(ids).toEqual("ABCDEFGHIJKLMNOP".split(""));
  });

  it("marks A, C, D, E, G, H, K, L safe when there is no hazard", () => {
    expect(safeIds([])).toEqual(["A", "C", "D", "E", "G", "H", "K", "L"]);
  });

  it("keeps the same safe set in every provided scenario (their zones only cover low points)", () => {
    for (const scenario of scenarios) {
      expect(safeIds(scenario.floodedLocations)).toEqual(["A", "C", "D", "E", "G", "H", "K", "L"]);
    }
  });

  it("makes a high point unsafe once it is inside the hazard zone", () => {
    expect(safeIds(["N", "O", "P", "L", "M"])).toEqual(["A", "C", "D", "E", "G", "H", "K"]);
    expect(safeIds(["B", "F", "M", "H"])).not.toContain("H");
  });

  it("treats exactly 20 m as safe and just below as unsafe", () => {
    const at = (elevation: number) =>
      evaluateSafePoints([], [{ id: "A", elevation, capacity: 100, occupancy: 0 }])[0]?.safe;
    expect(at(20)).toBe(true);
    expect(at(19.9)).toBe(false);
  });

  it("gives a plain-language reason for each verdict", () => {
    expect(statusOf("C").reason).toBe("Safe: 60 m, outside hazard zone");
    expect(statusOf("B").reason).toBe("Unsafe: 12 m is below the 20 m minimum");
    expect(statusOf("L", ["L"]).reason).toBe("Unsafe: inside the active hazard zone");
    expect(statusOf("N", ["N"]).reason).toBe("Unsafe: inside the active hazard zone");
  });

  it("reports occupancy, capacity and a congestion level", () => {
    expect(statusOf("H")).toMatchObject({ occupancy: 180, capacity: 300, congestion: "medium" });
    const crowdedH = evaluateSafePoints([], buildRefugeData({ H: 255 })).find((point) => point.id === "H");
    expect(crowdedH?.congestion).toBe("high");
    expect(statusOf("C").congestion).toBe("low");
  });
});

describe("buildRefugeData", () => {
  it("lets a scenario override the baseline occupancy", () => {
    const refuges = buildRefugeData({ C: 590 });
    expect(refuges.find((refuge) => refuge.id === "C")?.occupancy).toBe(590);
    expect(refuges.find((refuge) => refuge.id === "A")?.occupancy).toBe(80);
  });
});
