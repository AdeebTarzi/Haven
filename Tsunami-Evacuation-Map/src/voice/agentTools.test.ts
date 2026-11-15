/** Tests for the VoiceOS agent tools: argument handling, state changes and the spoken answer. */
import { describe, expect, it } from "vitest";
import { occupancyAtPercent } from "../simulation/congestion";
import { defaultSharedState, planForSharedState, runAgentTool, type AgentToolCall } from "./agentTools";
import type { SharedVoiceState } from "./sharedState";
import { speakPlan } from "./spokenSummary";

const NOW = 1_000;

/** Runs calls in order from a fresh map; returns the final state and each spoken answer. */
function run(calls: AgentToolCall[], from: SharedVoiceState = defaultSharedState()) {
  const spoken: string[] = [];
  let state = from;
  for (const call of calls) {
    const result = runAgentTool(state, call, NOW);
    state = result.state;
    spoken.push(result.spoken);
  }
  return { state, spoken, last: spoken.at(-1) ?? "" };
}

const atF: AgentToolCall = { tool: "evacuate_from", point: "F", mode: "walking" };

describe("points", () => {
  it("evacuate_from sets start and mode and reads the route (reference: F -> H, 2 units, 6 h 40 min walking)", () => {
    const { state, last } = run([atF]);
    expect(state).toMatchObject({ start: "F", mode: "walking" });
    expect(last).toBe(
      "Starting point set to F. Mode set to walking. From F, go to H: 2 units, about 6 hours 40 minutes walking. First take the road to H. Backup: E, 3 units.",
    );
  });

  it.each(["f", "Point F", "point f.", "foxtrot"])("accepts the point written as %s", (point) => {
    expect(run([{ tool: "set_starting_point", point }]).state.start).toBe("F");
  });

  it("keeps the current mode when evacuate_from gives none", () => {
    expect(run([{ tool: "set_transport_mode", mode: "driving" }, { tool: "evacuate_from", point: "F" }]).state.mode).toBe("driving");
  });

  it("rejects a junction as a start and changes nothing", () => {
    const before = run([atF]).state;
    const result = runAgentTool(before, { tool: "set_starting_point", point: "J1" }, NOW);
    expect(result).toMatchObject({ changed: false, state: before });
    expect(result.spoken).toBe("The crossing between A and C is a road crossing, not a place you can start from or shelter at. Pick a letter from A to P.");
  });

  it("rejects something that is not a point", () => {
    const result = runAgentTool(defaultSharedState(), { tool: "set_starting_point", point: "Victoria" }, NOW);
    expect(result.changed).toBe(false);
    expect(result.spoken).toBe('"Victoria" is not a point on the map. Points are the letters A to P.');
  });
});

describe("roads", () => {
  it("closes a road in either direction and reroutes (F -> E, 3 units)", () => {
    const { state, last } = run([atF, { tool: "close_road", from: "H", to: "F" }]);
    expect(state.userClosedRoads).toEqual(["F-H"]);
    expect(last).toMatch(/^Road F-H closed\. From F, go to E: 3 units/);
  });

  it("rejects a road that is not on the map with the exact sentence", () => {
    const before = run([atF]).state;
    const result = runAgentTool(before, { tool: "close_road", from: "A", to: "P" }, NOW);
    expect(result).toEqual({ state: before, changed: false, spoken: "There's no road between A and P." });
    expect(runAgentTool(before, { tool: "reopen_road", from: "X", to: "Y" }, NOW).spoken).toBe("There's no road between X and Y.");
  });

  it("accepts junction ends and names the road by its neighbours, never by the junction id", () => {
    const { state, last } = run([atF, { tool: "close_road", from: "J2", to: "F" }]);
    expect(state.userClosedRoads).toEqual(["J2-F"]);
    expect(last).toMatch(/^The road from the E-F crossing to F closed\./);
    expect(last).not.toMatch(/J[1-4]/);
  });

  it("reopens a road the user closed", () => {
    const { state, last } = run([atF, { tool: "close_road", from: "F", to: "H" }, { tool: "reopen_road", from: "H", to: "F" }]);
    expect(state.userClosedRoads).toEqual([]);
    expect(last).toMatch(/^Road F-H reopened\. From F, go to H/);
  });

  it("says so when a reopened road is still closed by the live feed", () => {
    const { last } = run([atF, { tool: "next_update" }, { tool: "reopen_road", from: "F", to: "H" }]);
    expect(last).toMatch(/^Road F-H is still closed by the scenario or the live feed\./);
  });
});

describe("refuges", () => {
  it("full means occupancy at 100% through occupancyOverrides, and the recommendation moves on", () => {
    const { state, last } = run([atF, { tool: "report_refuge_full", point: "H" }]);
    expect(state.occupancyOverrides).toEqual({ H: occupancyAtPercent("H", 100) });
    expect(last).toMatch(/^H marked as full\. From F, go to E: 3 units/);
    expect(last).toContain("H is nearest but full (100%), so E is recommended");
  });

  it("open removes the override again", () => {
    const { state, last } = run([atF, { tool: "report_refuge_full", point: "H" }, { tool: "report_refuge_open", point: "point H" }]);
    expect(state.occupancyOverrides).toEqual({});
    expect(last).toMatch(/^H marked as open\. From F, go to H/);
  });
});

describe("scenario, feed, reset and status", () => {
  it("accepts a scenario id or a spoken name", () => {
    expect(run([{ tool: "set_tsunami_scenario", scenario: "south" }]).state.scenarioId).toBe("south");
    expect(run([{ tool: "set_tsunami_scenario", scenario: "Southern tsunami" }]).state.scenarioId).toBe("south");
    expect(run([{ tool: "set_tsunami_scenario", scenario: "all clear" }], run([{ tool: "set_tsunami_scenario", scenario: "east" }]).state).state.scenarioId).toBe("normal");
  });

  it("rejects an unknown scenario and lists the options", () => {
    const result = runAgentTool(defaultSharedState(), { tool: "set_tsunami_scenario", scenario: "volcano" }, NOW);
    expect(result.changed).toBe(false);
    expect(result.spoken).toMatch(/^I don't know the scenario "volcano"\. The scenarios are: /);
  });

  it("next_update delivers one feed event and names it; at the end it says there are no more", () => {
    const first = run([atF, { tool: "next_update" }]);
    expect(first.state.feedDelivered).toBe(1);
    expect(first.last).toMatch(/^Live update: /);
    const many = run(Array.from({ length: 20 }, (): AgentToolCall => ({ tool: "next_update" })));
    expect(many.last).toMatch(/^There are no more live updates\./);
  });

  it("reset clears start, closures, capacity reports and the feed, and counts the reset", () => {
    const { state, last } = run([atF, { tool: "close_road", from: "F", to: "H" }, { tool: "report_refuge_full", point: "L" }, { tool: "next_update" }, { tool: "reset_evacuation_map" }]);
    expect(state).toMatchObject({ start: null, userClosedRoads: [], occupancyOverrides: {}, feedDelivered: 0, resets: 1 });
    expect(last).toBe("Everything reset. No starting point is set yet. Which point are you at, A to P?");
  });

  it("get_evacuation_status changes nothing and speaks exactly the plan the screen computes", () => {
    const before = run([atF, { tool: "set_tsunami_scenario", scenario: "south" }, { tool: "set_starting_point", point: "P" }]).state;
    const result = runAgentTool(before, { tool: "get_evacuation_status" }, NOW);
    expect(result).toMatchObject({ changed: false, state: before });
    expect(result.spoken).toBe(speakPlan(planForSharedState(before, NOW)));
    expect(result.spoken).toContain("Warning: You are inside the active hazard zone at P. Leave now.");
  });
});
