/** Tests for roads that do not exist: they are reported back and never applied. */
import { describe, expect, it } from "vitest";
import { parseVoiceCommands } from "./voiceCommands";
import { describeCommands, describeUnknownRoads, describeUnrecognized } from "./voiceFeedback";

const parse = (text: string) => parseVoiceCommands(text, []);

describe("closing a road that is not on the map", () => {
  it("'close road A to P' applies nothing and reports the road", () => {
    const result = parse("close road A to P");
    expect(result).toEqual({ commands: [], unrecognized: [], unknownRoads: ["A-P"] });
    expect(describeUnknownRoads(result.unknownRoads)).toBe("There's no road between A and P.");
    expect(describeCommands(result.commands)).toBe("");
    expect(describeUnrecognized(result.unrecognized)).toBe("");
  });

  it("a real road still closes, in either direction", () => {
    expect(parse("close road F to H").commands).toEqual([{ type: "closeRoad", roadId: "F-H" }]);
    expect(parse("close road H to F")).toEqual({ commands: [{ type: "closeRoad", roadId: "H-F" }], unrecognized: [], unknownRoads: [] });
  });

  it("a road through a junction is checked the same way", () => {
    expect(parse("close road F to J2").unknownRoads).toEqual([]);
    expect(parse("close road A to J4").unknownRoads).toEqual(["A-J4"]);
  });

  it("the other commands in the same utterance still apply", () => {
    const result = parse("start at F close road A to P driving");
    expect(result.commands).toEqual([{ type: "setStart", point: "F" }, { type: "setMode", mode: "driving" }]);
    expect(result.unknownRoads).toEqual(["A-P"]);
  });

  it("a road named twice is reported once, and several roads get one sentence each", () => {
    expect(parse("close road A to P close road A to P").unknownRoads).toEqual(["A-P"]);
    expect(describeUnknownRoads(["A-P", "B-K"])).toBe("There's no road between A and P. There's no road between B and K.");
    expect(describeUnknownRoads([])).toBe("");
  });
});
