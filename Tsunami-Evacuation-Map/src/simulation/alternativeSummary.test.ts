/** Tests for the alternative card's comparison line and hazard warning. */
import { describe, expect, it } from "vitest";
import { scenarios } from "../data/Scenarios";
import { summarizeAlternative, type AlternativeSummary } from "./alternativeSummary";
import { occupancyAtPercent } from "./congestion";
import { computeEvacuationPlan, type PlanInput } from "./plan";
import type { NodeId } from "./types";

/** Summary for a start in one of the provided scenarios, walking unless overridden. */
function summaryFor(
  start: NodeId | null,
  scenarioId = "normal",
  overrides: Partial<PlanInput> = {},
): AlternativeSummary | null {
  const scenario = scenarios.find((candidate) => candidate.id === scenarioId);
  if (!scenario) throw new Error(`missing scenario ${scenarioId}`);
  return summarizeAlternative(
    computeEvacuationPlan({ start, mode: "walking", scenario, extraClosedRoads: [], extraFlooded: [], nowMs: 0, ...overrides }),
  );
}

describe("summarizeAlternative", () => {
  it("I: K via J is 9 against 3, so +6 units and 3x longer", () => {
    expect(summaryFor("I")).toEqual({ comparison: "+6 units, 3x longer", hazardWarning: null });
  });

  it("rounds the ratio to one decimal and uses the singular unit", () => {
    expect(summaryFor("O")?.comparison).toBe("+1 unit, 1.3x longer"); // 5 against 4
    expect(summaryFor("M")?.comparison).toBe("+3 units, 1.8x longer"); // 7 against 4
    expect(summaryFor("F")?.comparison).toBe("+1 unit, 1.5x longer"); // 3 against 2
  });

  it("B: the tie A is the same distance as C", () => {
    expect(summaryFor("B")?.comparison).toBe("same distance");
  });

  it("says shorter when congestion moved the recommendation past the nearest point", () => {
    const hAt95 = { occupancyOverrides: { H: occupancyAtPercent("H", 95) } };
    expect(summaryFor("F", "normal", hAt95)?.comparison).toBe("1 unit shorter"); // H 2 against E 3
  });

  it("west, start I: the warning names flooded J", () => {
    expect(summaryFor("I", "west")?.hazardWarning).toBe(
      "This route passes through the hazard zone (J): keep moving and do not stop there.",
    );
  });

  it("south, start P: warns on the alternative although the main route crosses the zone too", () => {
    expect(summaryFor("P", "south")?.hazardWarning).toContain("(N)");
  });

  it("has nothing to compare when already safe, with no start, or with no alternative", () => {
    expect(summaryFor("H")).toBeNull();
    expect(summaryFor(null)).toBeNull();
    expect(summaryFor("I", "normal", { extraClosedRoads: ["I-J"] })).toBeNull();
  });
});
