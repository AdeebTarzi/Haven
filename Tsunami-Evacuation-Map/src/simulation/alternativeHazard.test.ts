/**
 * The alternative route and the hazard zone, through the plan contract: the backup follows the
 * same two-pass rule as the main route (avoid flooded points; cross them only when nothing else
 * exists) and is always flagged and warned about when it does cross.
 */
import { describe, expect, it } from "vitest";
import { allScenarios } from "../data/demoScenarios";
import { computeEvacuationPlan, type EvacuationPlan, type PlanInput, type Route } from "./plan";
import type { NodeId, Scenario } from "./types";

const ALL_POINTS = "ABCDEFGHIJKLMNOP".split("") as NodeId[];

/** Looks up a provided or demo scenario by id. */
function scenario(id: string): Scenario {
  const found = allScenarios.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`missing scenario ${id}`);
  return found;
}

/** Computes a walking plan with no live updates unless overridden. */
function planFor(start: NodeId, overrides: Partial<PlanInput> = {}): EvacuationPlan {
  return computeEvacuationPlan({
    start, mode: "walking", scenario: scenario("normal"), extraClosedRoads: [], extraFlooded: [], nowMs: 0, ...overrides,
  });
}

/** A route written as "destination distance path", e.g. "K 9 I-J-K". */
function summary(route: Route | null): string {
  return route ? `${route.destination} ${route.distance} ${route.path.join("-")}` : "none";
}

describe("alternative route and the hazard zone", () => {
  it("west, start I: the only backup crosses flooded J, so it is flagged and warned about", () => {
    const plan = planFor("I", { scenario: scenario("west") });
    expect(summary(plan.recommended)).toBe("G 3 I-G");
    expect(summary(plan.alternative)).toBe("K 9 I-J-K");
    expect(plan.alternative?.passesThroughHazard).toBe(true);
    expect(plan.warnings).toContain(
      "The alternative route passes through the hazard zone (J). Use it only if the recommended route is blocked.",
    );
  });

  it("warns about the alternative even when the main route also crosses the hazard zone", () => {
    const plan = planFor("P", { scenario: scenario("south") });
    expect(summary(plan.alternative)).toBe("L 7 P-N-L");
    expect(plan.alternative?.passesThroughHazard).toBe(true);
    expect(plan.warnings).toContain(
      "The alternative route passes through the hazard zone (N). Use it only if the recommended route is blocked.",
    );
  });

  const everyCase = allScenarios.flatMap((current) => ALL_POINTS.map((start) => [current.id, start, current] as const));

  it.each(everyCase)("%s, start %s: an alternative through the hazard zone is flagged and warned about", (_id, start, current) => {
    const plan = planFor(start, { scenario: current });
    const alternative = plan.alternative;
    if (!alternative) return;
    const hazard = new Set<string>(plan.hazardNodes);
    const entered = alternative.path.slice(1).filter((node) => hazard.has(node));
    expect(alternative.passesThroughHazard).toBe(entered.length > 0);
    const warning = plan.warnings.find((text) => text.startsWith("The alternative route passes through the hazard zone"));
    if (entered.length === 0) {
      expect(warning).toBeUndefined();
      return;
    }
    expect(warning).toContain(`(${entered.join(", ")})`);
    // Two-pass rule: the backup may cross the zone only when no hazard-free backup exists, so
    // closing any one road of the main route must never leave a hazard-free route.
    for (const roadId of plan.recommended?.roadIds ?? []) {
      const rerouted = planFor(start, { scenario: current, extraClosedRoads: [roadId] });
      expect(rerouted.nearest === null || rerouted.nearest.passesThroughHazard).toBe(true);
    }
  });
});
