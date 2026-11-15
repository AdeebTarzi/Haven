/** Tests for the state shared with the VoiceOS agent: mapping both ways, sanitizing, and loop safety. */
import { describe, expect, it } from "vitest";
import { DEMO_TIMELINE } from "../data/liveEvents";
import { applyVoiceCommand, initialState, resetState } from "../hooks/evacuationState";
import type { VoiceCommand } from "../simulation/voiceCommands";
import { applySharedState, sanitizeSharedState, serializeSharedState, toSharedState, type SharedVoiceState } from "./sharedState";

const NOW = 5_000;
const fresh = () => initialState(null, "normal", 0);
const after = (commands: VoiceCommand[]) => commands.reduce((s, c) => applyVoiceCommand(s, c, NOW), fresh());
const shared = (overrides: Partial<SharedVoiceState> = {}): SharedVoiceState => ({ ...toSharedState(fresh()), ...overrides });

describe("toSharedState", () => {
  it("maps every shared input of our state", () => {
    const state = after([
      { type: "setStart", point: "F" }, { type: "setMode", mode: "driving" }, { type: "setScenario", scenarioId: "south" },
      { type: "closeRoad", roadId: "H-F" }, { type: "setRefugeFull", point: "L" }, { type: "nextUpdate" },
    ]);
    expect(toSharedState(state)).toEqual({
      start: "F", mode: "driving", scenarioId: "south", userClosedRoads: ["F-H"],
      occupancyOverrides: { L: state.occupancyOverrides.L }, feedDelivered: 1, resets: 0,
    });
  });

  it("counts resets so both sides discard old alerts", () => {
    expect(toSharedState(resetState(fresh(), NOW)).resets).toBe(1);
  });
});

describe("serializeSharedState", () => {
  it("is the same string whatever order the overrides were added in", () => {
    const a = shared({ occupancyOverrides: { L: 5, H: 3 } });
    const b = shared({ occupancyOverrides: { H: 3, L: 5 } });
    expect(serializeSharedState(a)).toBe(serializeSharedState(b));
  });
});

describe("applySharedState", () => {
  it("round-trips: applying a shared state and reading it back gives the same state (no echo)", () => {
    const incoming = shared({ start: "N", mode: "driving", scenarioId: "south", userClosedRoads: ["L-N"], occupancyOverrides: { L: 900 }, feedDelivered: 2, resets: 3 });
    const applied = applySharedState(fresh(), incoming, NOW);
    expect(serializeSharedState(toSharedState(applied))).toBe(serializeSharedState(incoming));
    expect(applied.updatedAt).toBe(NOW);
  });

  it("returns the very same object when nothing differs, so nothing is re-planned or posted back", () => {
    const state = after([{ type: "setStart", point: "F" }]);
    expect(applySharedState(state, toSharedState(state), NOW + 1)).toBe(state);
  });

  it("steps the feed forward, and a reset to zero gives a fresh paused feed", () => {
    const stepped = applySharedState(fresh(), shared({ feedDelivered: 2 }), NOW);
    expect(stepped.feed.delivered).toBe(2);
    const cleared = applySharedState(stepped, shared({ feedDelivered: 0 }), NOW);
    expect(cleared.feed).toEqual(fresh().feed);
  });

  it("going back pauses the feed so auto-advance cannot re-deliver at once", () => {
    const running = { ...applySharedState(fresh(), shared({ feedDelivered: 2 }), NOW) };
    running.feed = { ...running.feed, runningSinceMs: NOW };
    expect(applySharedState(running, shared({ feedDelivered: 1 }), NOW).feed.runningSinceMs).toBeNull();
  });
});

describe("sanitizeSharedState", () => {
  it("rejects anything that is not an object", () => {
    expect(sanitizeSharedState(null)).toBeNull();
    expect(sanitizeSharedState("F")).toBeNull();
    expect(sanitizeSharedState([])).toBeNull();
  });

  it("drops junction starts, unknown scenarios, unknown roads and bad overrides", () => {
    expect(sanitizeSharedState({
      start: "J1", mode: "flying", scenarioId: "nope", userClosedRoads: ["A-P", "H-F", "F-H", 7],
      occupancyOverrides: { L: 10, J2: 5, H: -1, G: "many" }, feedDelivered: 999, resets: -2,
    })).toEqual({
      start: null, mode: "walking", scenarioId: "normal", userClosedRoads: ["F-H"],
      occupancyOverrides: { L: 10 }, feedDelivered: DEMO_TIMELINE.length, resets: 0,
    });
  });

  it("keeps a valid state unchanged", () => {
    const valid = shared({ start: "F", mode: "driving", scenarioId: "south", userClosedRoads: ["F-H"] });
    expect(sanitizeSharedState(JSON.parse(serializeSharedState(valid)))).toEqual(valid);
  });
});
