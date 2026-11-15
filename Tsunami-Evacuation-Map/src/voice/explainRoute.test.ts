/** Tests for "why this destination?": every plan state, the tie-break, crowding, hazards and the backup. */
import { describe, expect, it } from "vitest";
import { occupancyAtPercent } from "../simulation/congestion";
import { NO_ROUTE_MESSAGE } from "../simulation/plan";
import { defaultSharedState, planForSharedState, runAgentTool } from "./agentTools";
import { explainRoute } from "./explainRoute";
import type { SharedVoiceState } from "./sharedState";
import { NO_START_PROMPT, speakPlan } from "./spokenSummary";

const stateWith = (overrides: Partial<SharedVoiceState>): SharedVoiceState => ({ ...defaultSharedState(), ...overrides });
const explain = (overrides: Partial<SharedVoiceState>) => explainRoute(planForSharedState(stateWith(overrides), 0));

const TIE = "C and A are both 1.5 units away; C is higher (60 m vs A's 45 m), so C is recommended.";

describe("explainRoute", () => {
  it("answers 'why C and not A?' from B with the tie-break", () => {
    expect(explain({ start: "B" })).toBe(
      `C is a safe point at 60 m, 1.5 units away and 25% full. C is the nearest safe point by route distance (1.5 units). ${TIE} ` +
        "No flooding reported on this route. If that route is blocked, the backup is A, 1.5 units (same distance).",
    );
  });

  it("explains nearest versus recommended when crowding moved the recommendation", () => {
    const text = explain({ start: "F", occupancyOverrides: { H: occupancyAtPercent("H", 100) } });
    expect(text).toContain("E is a safe point at 55 m, 3 units away");
    expect(text).toContain("H is nearest but full (100%), so E is recommended (1 extra unit).");
    expect(text).toContain("the backup is D, 4 units (+1 unit, 1.3x longer).");
  });

  it("says when the route has to cross the flood zone, for the route and for the backup", () => {
    const text = explain({ start: "P", scenarioId: "south" });
    expect(text).toContain("Passes through the flood zone (O): do not stop there.");
    expect(text).toContain("the backup is L by another road, 7 units");
    expect(text).toContain("This route passes through the hazard zone (N)");
  });

  it("says when the route avoids every flooded point", () => {
    expect(explain({ start: "F", scenarioId: "south" })).toContain("Avoids every flooded point.");
  });

  it("covers the states without a route to explain", () => {
    expect(explain({})).toBe(NO_START_PROMPT);
    expect(explain({ start: "G" })).toBe(
      "You are at a safe point (G, 70 m). Stay here. If it fills up or floods, the nearest other safe point is H, 3 units away.",
    );
    expect(explain({ start: "F", userClosedRoads: ["J2-F", "F-H"] })).toBe(
      `No open road leads from F to a safe point, so there is no destination to explain. ${NO_ROUTE_MESSAGE}`,
    );
  });

  it("says so when there is no backup", () => {
    expect(explain({ start: "I", userClosedRoads: ["I-G", "G-J"] })).toContain("There is no backup route.");
  });
});

describe("the tie-break in the voice tools", () => {
  const atB = stateWith({ start: "B" });

  it("explain_route changes nothing and returns the explanation", () => {
    const result = runAgentTool(atB, { tool: "explain_route" }, 0);
    expect(result).toMatchObject({ changed: false, state: atB });
    expect(result.spoken).toBe(explainRoute(planForSharedState(atB, 0)));
  });

  it("get_evacuation_status includes the tie-break sentence", () => {
    expect(runAgentTool(atB, { tool: "get_evacuation_status" }, 0).spoken).toBe(
      `From B, go to C: 1.5 units, about 5 hours walking. First take the road to C. Backup: A, 1.5 units. ${TIE}`,
    );
  });

  it("says the tie-break once, even beside a warning", () => {
    const plan = planForSharedState(stateWith({ start: "B", scenarioId: "east" }), 0);
    const spoken = speakPlan(plan);
    expect(plan.tieBreak).toBe(TIE);
    expect(spoken.split(TIE)).toHaveLength(2);
    expect(spoken).toContain("Warning: You are inside the active hazard zone at B. Leave now.");
  });
});
