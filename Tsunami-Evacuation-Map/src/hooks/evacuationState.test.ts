import { describe, expect, it } from "vitest";
import { scenarios } from "../data/Scenarios";
import { computeEvacuationPlan } from "../simulation/plan";
import type { Scenario } from "../simulation/types";
import type { VoiceCommand } from "../simulation/voiceCommands";
import { applyVoiceCommand, buildPlanInput, initialState, resetState, toggleUserRoad } from "./evacuationState";

const NOW = 1_000;
const normal = scenarios[0] as Scenario;
const fresh = () => initialState(null, "normal", 0);
const run = (commands: VoiceCommand[]) => commands.reduce((s, c) => applyVoiceCommand(s, c, NOW), fresh());

describe("applyVoiceCommand", () => {
  it("folds one utterance into a single state", () => {
    const s = run([{ type: "setStart", point: "F" }, { type: "setMode", mode: "driving" }]);
    expect(s.start).toBe("F");
    expect(s.mode).toBe("driving");
    expect(s.updatedAt).toBe(NOW);
  });

  it("normalizes closures and never duplicates them, in either direction", () => {
    const s = run([{ type: "closeRoad", roadId: "H-F" }, { type: "closeRoad", roadId: "F-H" }]);
    expect(s.userClosedRoads).toEqual(["F-H"]);
  });

  it("nextUpdate delivers one feed event", () => {
    expect(run([{ type: "nextUpdate" }]).feed.delivered).toBe(1);
  });

  it("help changes nothing", () => {
    const before = fresh();
    expect(applyVoiceCommand(before, { type: "help" }, NOW)).toBe(before);
  });
});

describe("user closures stay separate from the feed", () => {
  it("keeps a user closure after a feed update and merges both into the plan input", () => {
    const s = run([{ type: "closeRoad", roadId: "I-G" }, { type: "nextUpdate" }]);
    const input = buildPlanInput(s, normal);
    expect(input.extraClosedRoads).toEqual(expect.arrayContaining(["F-H", "I-G"]));
  });

  it("clicking a closed road again reopens it (either direction)", () => {
    const closed = toggleUserRoad(fresh(), "F-H", NOW);
    expect(toggleUserRoad(closed, "H-F", NOW).userClosedRoads).toEqual([]);
  });

  it("the user's closure reroutes F from H to E", () => {
    const s = toggleUserRoad({ ...fresh(), start: "F" }, "F-H", NOW);
    expect(computeEvacuationPlan(buildPlanInput(s, normal)).recommended?.destination).toBe("E");
  });
});

describe("resetState", () => {
  it("clears feed, user closures, sliders and the start, but keeps mode and scenario", () => {
    const busy = { ...run([{ type: "setStart", point: "F" }, { type: "closeRoad", roadId: "F-H" }, { type: "nextUpdate" }]), occupancyOverrides: { H: 400 } };
    const s = resetState(busy, NOW);
    expect([s.start, s.userClosedRoads, s.occupancyOverrides, s.feed.delivered]).toEqual([null, [], {}, 0]);
    expect(s.scenarioId).toBe(busy.scenarioId);
  });

  it("counts resets, so alerts raised before a reset can be discarded", () => {
    expect(fresh().resets).toBe(0);
    expect(resetState(resetState(fresh(), NOW), NOW).resets).toBe(2);
  });
});

describe("initialState", () => {
  it("restores the saved session", () => {
    const s = initialState({ start: "G", mode: "driving", scenarioId: "south" }, "normal", 0);
    expect([s.start, s.mode, s.scenarioId]).toEqual(["G", "driving", "south"]);
  });
});
