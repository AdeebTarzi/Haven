/** Tests for the low-ground / flooding wording: low ground must never be described as flooded. */
import { describe, expect, it } from "vitest";
import { scenarios } from "../data/Scenarios";
import { computeEvacuationPlan, type EvacuationPlan, type PlanInput } from "./plan";
import { crashFallbackMessage, lowGroundNotice, routeSafetyNote } from "./routeExplanation";
import type { NodeId } from "./types";

/** Plan for a start under a provided scenario, with optional live overrides. */
function planFor(start: NodeId | null, scenarioId = "normal", overrides: Partial<PlanInput> = {}): EvacuationPlan {
  const scenario = scenarios.find((candidate) => candidate.id === scenarioId);
  if (!scenario) throw new Error(`missing scenario ${scenarioId}`);
  return computeEvacuationPlan({ start, mode: "walking", scenario, extraClosedRoads: [], extraFlooded: [], nowMs: 0, ...overrides });
}

describe("lowGroundNotice", () => {
  it("start P (3 m), normal: names the elevation and the destination with its elevation", () => {
    expect(lowGroundNotice(planFor("P"))).toBe("You are on low ground (3 m). Head to L, 25 m.");
  });

  it("uses the recommended destination", () => {
    expect(lowGroundNotice(planFor("F"))).toBe("You are on low ground (18 m). Head to H, 40 m.");
  });

  it("is absent when the start is flooded (the 'Leave now' warning takes over)", () => {
    expect(lowGroundNotice(planFor("P", "south"))).toBeNull();
  });

  it("is absent with no start, at a safe start and when no route exists", () => {
    expect(lowGroundNotice(planFor(null))).toBeNull();
    expect(lowGroundNotice(planFor("G"))).toBeNull();
    expect(lowGroundNotice(planFor("P", "normal", { extraClosedRoads: ["P-O", "P-N"] }))).toBeNull();
  });
});

describe("routeSafetyNote", () => {
  it("P-O-L with no flooding: no flooding reported, and the low point is named, not called flooded", () => {
    expect(routeSafetyNote(planFor("P"))).toEqual({
      avoidsFlooding: true,
      text: "No flooding reported on this route; passes low ground (O, 6 m), so keep moving.",
    });
  });

  it("a direct route with no flooding has nothing to add", () => {
    expect(routeSafetyNote(planFor("F"))?.text).toBe("No flooding reported on this route.");
  });

  it("flooding elsewhere: says the route avoids it", () => {
    expect(routeSafetyNote(planFor("F", "west"))?.text).toBe("Avoids every flooded point.");
  });

  it("flooded start: the route is clear only after leaving it, so it does not claim to avoid every flooded point", () => {
    const plan = planFor("F", "normal", { extraFlooded: ["F"] });
    expect(plan.recommended?.passesThroughHazard).toBe(false);
    expect(routeSafetyNote(plan)?.text).toBe("Avoids flooded points after you leave F.");
  });

  it("P in the southern scenario: must cross flooded O, which is hazard and not 'low ground'", () => {
    expect(routeSafetyNote(planFor("P", "south"))).toEqual({
      avoidsFlooding: false,
      text: "Passes through the flood zone (O): do not stop there.",
    });
  });

  it("junctions on the route are never reported as low ground", () => {
    const plan = planFor("F", "normal", { extraClosedRoads: ["F-H"] });
    expect(plan.recommended?.path).toEqual(["F", "J2", "E"]);
    expect(routeSafetyNote(plan)?.text).toBe("No flooding reported on this route.");
  });

  it("is null when there is no route to explain", () => {
    expect(routeSafetyNote(planFor(null))).toBeNull();
    expect(routeSafetyNote(planFor("G"))).toBeNull();
  });
});

describe("crashFallbackMessage", () => {
  it("names the last route's destination and distance", () => {
    expect(crashFallbackMessage(planFor("F"))).toBe("Something went wrong. Your last route: Go to H, 2 units.");
  });

  it("has no route to quote before a start is chosen or when already safe", () => {
    expect(crashFallbackMessage(planFor(null))).toBe("Something went wrong.");
    expect(crashFallbackMessage(planFor("H"))).toBe("Something went wrong.");
  });
});
