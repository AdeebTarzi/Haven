/** Tests for the congestion classification, including the threshold boundaries. */
import { describe, expect, it } from "vitest";
import {
  congestedDistance,
  congestionLevel,
  crowdingPenaltyUnits,
  isFull,
  occupancyAtPercent,
  occupancyRatio,
} from "./congestion";

describe("occupancyRatio", () => {
  it("is occupancy divided by capacity", () => {
    expect(occupancyRatio(120, 400)).toBe(0.3);
  });

  it("treats a point with no capacity as infinitely full", () => {
    expect(occupancyRatio(0, 0)).toBe(Number.POSITIVE_INFINITY);
  });

  it("never goes below zero", () => {
    expect(occupancyRatio(-5, 100)).toBe(0);
  });
});

describe("congestionLevel", () => {
  it("is low below 50% of capacity", () => {
    expect(congestionLevel(0, 100)).toBe("low");
    expect(congestionLevel(49, 100)).toBe("low");
  });

  it("is medium from 50% up to 80%", () => {
    expect(congestionLevel(50, 100)).toBe("medium");
    expect(congestionLevel(79, 100)).toBe("medium");
  });

  it("is high from 80% and when over capacity", () => {
    expect(congestionLevel(80, 100)).toBe("high");
    expect(congestionLevel(150, 100)).toBe("high");
    expect(congestionLevel(0, 0)).toBe("high");
  });
});

describe("congestion scoring helpers", () => {
  const levels = new Map([["H", "high"], ["F", "low"]] as const);

  it("stretches roads into a high-congestion refuge more for cars than for walkers", () => {
    expect(congestedDistance(["F", "H"], [2], "walking", levels)).toBeCloseTo(2.2);
    expect(congestedDistance(["F", "H"], [2], "driving", levels)).toBeCloseTo(3);
  });

  it("treats junctions as uncongested", () => {
    expect(congestedDistance(["F", "J2"], [1], "driving", levels)).toBe(1);
  });

  it("adds the crowding penalty only above 80% and marks 100% as full", () => {
    expect(crowdingPenaltyUnits(239, 300)).toBe(0);
    expect(crowdingPenaltyUnits(240, 300)).toBe(2); // exactly 80%: "high" and penalised on the same line
    expect(crowdingPenaltyUnits(255, 300)).toBe(2);
    expect(isFull(299, 300)).toBe(false);
    expect(isFull(300, 300)).toBe(true);
  });

  it("converts a slider percentage to people", () => {
    expect(occupancyAtPercent("H", 95)).toBe(285);
  });
});
