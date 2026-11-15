/** Tests for step-by-step directions. */
import { describe, expect, it } from "vitest";
import { buildSteps, formatDistance, type DirectionsContext } from "./directions";
import type { GraphNodeId } from "./types";

const walkingToH: DirectionsContext = { mode: "walking", destinationElevation: 40, hazardNodes: new Set() };

describe("formatDistance", () => {
  it("uses the singular only for exactly 1", () => {
    expect(formatDistance(1)).toBe("1 unit");
    expect(formatDistance(2)).toBe("2 units");
    expect(formatDistance(0.5)).toBe("0.5 units");
  });
});

describe("buildSteps", () => {
  it("describes a one-road route, with the arrival in the same step", () => {
    const steps = buildSteps(
      { destination: "H", path: ["F", "H"], roadIds: ["F-H"], legDistances: [2] },
      walkingToH,
    );
    expect(steps).toEqual([
      {
        from: "F",
        to: "H",
        roadId: "F-H",
        distance: 2,
        cumulativeDistance: 2,
        instruction:
          "From F, take the road to H (2 units, about 6 h 40 min walking). Arrive at H, safe point at 40 m elevation.",
      },
    ]);
  });

  it("names a junction by the points it lies between, as a crossing to continue through, not a stop", () => {
    const steps = buildSteps(
      { destination: "E", path: ["F", "J2", "E"], roadIds: ["J2-F", "E-J2"], legDistances: [1, 2] },
      { mode: "driving", destinationElevation: 55, hazardNodes: new Set() },
    );
    expect(steps.map((step) => step.instruction)).toEqual([
      "From F, take the road to the crossing between E and F (1 unit, about 1 h 0 min driving).",
      "Continue through the crossing between E and F to E (2 units, about 2 h 0 min driving). Arrive at E, safe point at 55 m elevation.",
    ]);
  });

  it("carries each road's distance and the running total", () => {
    const steps = buildSteps(
      { destination: "K", path: ["N", "L", "J4", "K"], roadIds: ["L-N", "J4-L", "K-J4"], legDistances: [3, 1, 2] },
      { mode: "walking", destinationElevation: 50, hazardNodes: new Set<GraphNodeId>(["N", "L"]) },
    );
    expect(steps.map((step) => step.distance)).toEqual([3, 1, 2]);
    expect(steps.map((step) => step.cumulativeDistance)).toEqual([3, 4, 6]);
    expect(steps.map((step) => step.roadId)).toEqual(["L-N", "J4-L", "K-J4"]);
  });

  it("tells the user not to stop at a point inside the hazard zone", () => {
    const steps = buildSteps(
      { destination: "L", path: ["P", "O", "L"], roadIds: ["O-P", "L-O"], legDistances: [2, 4] },
      { mode: "driving", destinationElevation: 25, hazardNodes: new Set<GraphNodeId>(["N", "O", "P"]) },
    );
    expect(steps[1]?.instruction).toBe(
      "Do not stop at O (inside the hazard zone). Continue to L (4 units, about 4 h 0 min driving). Arrive at L, safe point at 25 m elevation.",
    );
  });

  it("says to pass a low-lying point that is not the destination", () => {
    const steps = buildSteps(
      { destination: "L", path: ["P", "O", "L"], roadIds: ["O-P", "L-O"], legDistances: [2, 4] },
      { mode: "driving", destinationElevation: 25, hazardNodes: new Set() },
    );
    expect(steps[1]?.instruction).toContain("Pass O and continue to L");
  });

  it("returns no steps for a zero-length route (already at a safe point)", () => {
    expect(buildSteps({ destination: "H", path: ["H"], roadIds: [], legDistances: [] }, walkingToH)).toEqual([]);
  });
});
