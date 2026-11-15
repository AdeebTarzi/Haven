/** Tests for capacity reports by voice: "L is full" must mark L as full, never move the user to L. */
import { describe, expect, it } from "vitest";
import { allScenarios } from "../data/demoScenarios";
import { parseVoiceCommands, type VoiceCommand } from "./voiceCommands";
import { describeCommands } from "./voiceFeedback";

const parse = (text: string) => parseVoiceCommands(text, allScenarios);
const full = (point: "L" | "A" | "H"): VoiceCommand => ({ type: "setRefugeFull", point });
const open = (point: "L" | "A" | "H"): VoiceCommand => ({ type: "setRefugeOpen", point });

describe("capacity reports", () => {
  it.each<[string, VoiceCommand[]]>([
    ["L is full", [full("L")]],
    ["L is open", [open("L")]],
    ["Point L is full", [full("L")]],
    ["shelter L is full", [full("L")]],
    ["Point L is open", [open("L")]],
    ["shelter L is open", [open("L")]],
    ["El is full.", [full("L")]],
    ["The shelter at L is full", [full("L")]],
    ["L is open again", [open("L")]],
    ["H has space", [open("H")]],
    ["A is full", [full("A")]],
  ])("%s", (text, expected) => {
    expect(parse(text)).toEqual({ commands: expected, unrecognized: [], unknownRoads: [] });
  });

  it("takes priority over the start trigger: 'Point L is full' does not set the start", () => {
    expect(parse("Point L is full").commands.some((command) => command.type === "setStart")).toBe(false);
  });

  it("still reads a start when no status word follows", () => {
    expect(parse("Point L walking").commands).toEqual([{ type: "setStart", point: "L" }, { type: "setMode", mode: "walking" }]);
    expect(parse("Start at L").commands).toEqual([{ type: "setStart", point: "L" }]);
  });

  it("combines with other commands in one sentence", () => {
    expect(parse("I'm at N, driving. L is full").commands).toEqual([
      { type: "setStart", point: "N" }, { type: "setMode", mode: "driving" }, full("L"),
    ]);
  });

  it("does not read the everyday word 'a' as point A without a linking word", () => {
    expect(parse("a full tank").commands).toEqual([]);
  });

  it("reads the report back", () => {
    expect(describeCommands([full("L"), open("H")])).toBe("L marked as full. H marked as open.");
  });
});

describe("reopen road", () => {
  it("parses 'reopen road F to H' in either direction", () => {
    expect(parse("reopen road F to H").commands).toEqual([{ type: "reopenRoad", roadId: "F-H" }]);
    expect(parse("Reopen H-F").commands).toEqual([{ type: "reopenRoad", roadId: "H-F" }]);
  });

  it("reports a road that is not on the map instead of reopening it", () => {
    expect(parse("reopen road A to P")).toEqual({ commands: [], unrecognized: [], unknownRoads: ["A-P"] });
  });
});
