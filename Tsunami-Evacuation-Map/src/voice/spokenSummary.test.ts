/** Tests for the spoken plan summary: every plan state, and wording made for the ear. */
import { describe, expect, it } from "vitest";
import { NO_ROUTE_MESSAGE } from "../simulation/plan";
import { defaultSharedState, planForSharedState } from "./agentTools";
import type { SharedVoiceState } from "./sharedState";
import { NO_START_PROMPT, speakPlan, spokenDuration } from "./spokenSummary";

const speak = (overrides: Partial<SharedVoiceState>) => speakPlan(planForSharedState({ ...defaultSharedState(), ...overrides }, 0));

describe("spokenDuration", () => {
  it.each<[number, string]>([
    [2, "2 hours"], [1, "1 hour"], [0.5, "30 minutes"], [0, "0 minutes"],
    [1 / 60, "1 minute"], [2 / 0.3, "6 hours 40 minutes"], [1.5 / 0.3, "5 hours"],
  ])("%d h -> %s", (hours, expected) => {
    expect(spokenDuration(hours)).toBe(expected);
  });
});

describe("speakPlan", () => {
  it("asks for the start when none is set", () => {
    expect(speak({})).toBe(NO_START_PROMPT);
  });

  it("reads destination, distance, time, the first direction and the backup", () => {
    expect(speak({ start: "F", mode: "driving" })).toBe(
      "From F, go to H: 2 units, about 2 hours driving. First take the road to H. Backup: E, 3 units.",
    );
  });

  it("names junctions by their neighbours and reads only the first two directions", () => {
    const text = speak({ start: "N", mode: "driving", scenarioId: "south", occupancyOverrides: { L: 1e9 } });
    expect(text).toContain("First take the road to L, then continue to the crossing between K and L. The rest is on the screen.");
    expect(text).not.toMatch(/J[1-4]/);
  });

  it("tells a user at a safe point to stay and names the nearest other safe point", () => {
    expect(speak({ start: "G" })).toBe("You are at G, a safe point. Stay here. The nearest other safe point is H, 3 units away.");
  });

  it("ends with the most urgent warning when starting inside the hazard zone", () => {
    expect(speak({ start: "P", scenarioId: "south" })).toMatch(/Warning: You are inside the active hazard zone at P\. Leave now\.$/);
  });

  it("gives the no-route advice when every road out is closed", () => {
    expect(speak({ start: "F", userClosedRoads: ["J2-F", "F-H"] })).toContain(NO_ROUTE_MESSAGE);
  });

  it("stays short enough to listen to", () => {
    const text = speak({ start: "P", mode: "walking", scenarioId: "south" });
    expect(text.split(/(?<=[.?])\s+/).length).toBeLessThanOrEqual(6);
  });
});
