/** Our demo scenarios must give the results worked out independently before coding (the expected values below). */
import { describe, expect, it } from "vitest";
import { computeEvacuationPlan, type Route } from "../simulation/plan";
import type { NodeId } from "../simulation/types";
import { allScenarios, DEMO_LABEL, DEMO_SCENARIOS, isDemoScenario } from "./demoScenarios";
import { scenarios } from "./Scenarios";

/** "E 3 F-J2-E". */
function summary(route: Route | null): string {
  return route ? `${route.destination} ${route.distance} ${route.path.join("-")}` : "none";
}

/** Nearest route from `start` in scenario `id`, walking. */
function nearest(id: string, start: NodeId) {
  const scenario = allScenarios.find((candidate) => candidate.id === id);
  if (!scenario) throw new Error(`missing scenario ${id}`);
  return computeEvacuationPlan({
    start, mode: "walking", scenario, extraClosedRoads: [], extraFlooded: [], nowMs: 0,
  });
}

describe("demo scenarios", () => {
  it.each([
    ["demo-close-fh", "F", "E 3 F-J2-E"],
    ["demo-close-ig", "I", "K 9 I-J-K"],
    ["demo-close-ln", "N", "L 6 N-O-L"],
    ["demo-south-extended", "N", "K 6 N-L-J4-K"],
    ["demo-south-extended", "M", "K 7 M-L-J4-K"],
    ["demo-east-h", "F", "E 3 F-J2-E"],
  ] as const)("%s from %s: nearest is %s", (id, start, expected) => {
    expect(summary(nearest(id, start).nearest)).toBe(expected);
  });

  it("closes L-N even though the scenario writes it N-L", () => {
    expect(nearest("demo-close-ln", "N").closedRoads).toEqual(["L-N"]);
  });

  it("warns when the extended southern route has to cross the hazard zone", () => {
    const plan = nearest("demo-south-extended", "N");
    expect(plan.nearest?.passesThroughHazard).toBe(true);
    expect(plan.warnings[0]).toContain("Leave now");
    expect(plan.safePoints.find((point) => point.id === "L")?.safe).toBe(false);
  });

  it("marks H unsafe in the eastern + H scenario", () => {
    expect(nearest("demo-east-h", "F").safePoints.find((point) => point.id === "H")?.reason).toBe(
      "Unsafe: inside the active hazard zone",
    );
  });

  it("lists the provided scenarios first, labels ours, and keeps ids unique", () => {
    expect(allScenarios.slice(0, scenarios.length)).toEqual(scenarios);
    expect(DEMO_SCENARIOS.every((scenario) => scenario.name.startsWith(DEMO_LABEL))).toBe(true);
    expect(new Set(allScenarios.map((scenario) => scenario.id)).size).toBe(allScenarios.length);
    expect(isDemoScenario("demo-close-fh")).toBe(true);
    expect(isDemoScenario("south")).toBe(false);
  });
});
