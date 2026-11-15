/** Tests for the voice-command parser: real VoiceOS transcripts, mishearings and false-positive guards. */
import { describe, expect, it } from "vitest";
import { allScenarios } from "../data/demoScenarios";
import type { NodeId } from "./types";
import { parseVoiceCommands, VOICE_EXAMPLES, type VoiceCommand } from "./voiceCommands";
import { describeCommands, describeUnrecognized } from "./voiceFeedback";

/** The real scenario list (provided + demo), so name matching is tested against what the UI passes in. */
const SCENARIOS = allScenarios.map(({ id, name }) => ({ id, name }));

/** Parses with the real scenario list. */
function parse(text: string) {
  return parseVoiceCommands(text, SCENARIOS);
}

const start = (point: NodeId): VoiceCommand => ({ type: "setStart", point });
const walking: VoiceCommand = { type: "setMode", mode: "walking" };
const driving: VoiceCommand = { type: "setMode", mode: "driving" };

describe("real VoiceOS transcripts", () => {
  it.each<[string, VoiceCommand[]]>([
    ["Start at G, driving.", [start("G"), driving]],
    ["I'm at be walking", [start("B"), walking]],
    ["Point M switch to walking", [start("M"), walking]],
    ["Southern Tsunami", [{ type: "setScenario", scenarioId: "south" }]],
    ["close Road F2H", [{ type: "closeRoad", roadId: "F-H" }]],
    ["next Update", [{ type: "nextUpdate" }]],
  ])("%s", (text, expected) => {
    expect(parse(text)).toEqual({ commands: expected, unrecognized: [], unknownRoads: [] });
  });

  it("parses the whole run-on line in spoken order, without repeating the mode it is already in", () => {
    const text =
      "Start at G, driving. I'm at be walking. Point M switch to walking. Southern Tsunami close Road F2H next Update";
    expect(parse(text)).toEqual({
      commands: [
        start("G"), driving, start("B"), walking, start("M"),
        { type: "setScenario", scenarioId: "south" },
        { type: "closeRoad", roadId: "F-H" },
        { type: "nextUpdate" },
      ],
      unrecognized: [], unknownRoads: []
    });
  });
});

describe("VoiceOS repeating itself (found in a live rehearsal)", () => {
  const READ_BACK = "Starting point set to P. Mode set to driving.";

  it.each([
    "P-Driving Start at P-Driving",
    "P-Driving",
    "Start at P-Driving",
    "P Start at P driving driving",
    "Start at P, driving. Start at P, driving.",
  ])("%s -> start P + driving, said once, nothing missed", (text) => {
    const result = parse(text);
    expect(result).toEqual({ commands: [start("P"), driving], unrecognized: [], unknownRoads: [] });
    expect(describeCommands(result.commands)).toBe(READ_BACK);
    expect(describeUnrecognized(result.unrecognized)).toBe("");
  });

  it.each<[string, VoiceCommand[]]>([
    ["G walking", [start("G"), walking]],
    ["F-Walking", [start("F"), walking]],
    ["bravo driving", [start("B"), driving]],
  ])("leading letter + mode: %s", (text, expected) => {
    expect(parse(text)).toEqual({ commands: expected, unrecognized: [], unknownRoads: [] });
  });

  it("does not turn everyday words into points: 'I drive', 'a walk'", () => {
    expect(parse("I drive")).toEqual({ commands: [driving], unrecognized: [], unknownRoads: [] });
    expect(parse("a walk")).toEqual({ commands: [walking], unrecognized: [], unknownRoads: [] });
  });

  it("'a' and 'i' after a trigger are points only when a known word (or nothing) follows", () => {
    expect(parse("I'm at a safe spot")).toEqual({ commands: [], unrecognized: ["safe spot"], unknownRoads: [] });
    expect(parse("start at A").commands).toEqual([start("A")]);
    expect(parse("Start at A, walking").commands).toEqual([start("A"), walking]);
    expect(parse("point I next update").commands).toEqual([start("I"), { type: "nextUpdate" }]);
    expect(parse("start at A southern tsunami").commands).toEqual([start("A"), { type: "setScenario", scenarioId: "south" }]);
    expect(parse("at A close road F to H").commands).toEqual([start("A"), { type: "closeRoad", roadId: "F-H" }]);
  });

  it("only reads a bare letter + mode at the start of the utterance", () => {
    expect(parse("banana G walking")).toEqual({ commands: [walking], unrecognized: ["banana g"], unknownRoads: [] });
  });

  it("keeps a real change back to an earlier value", () => {
    expect(parse("start at G start at B start at G").commands).toEqual([start("G"), start("B"), start("G")]);
    expect(parse("walking driving walking").commands).toEqual([walking, driving, walking]);
  });

  it("drops a directly repeated action but keeps separated ones", () => {
    expect(parse("next update next update").commands).toEqual([{ type: "nextUpdate" }]);
    expect(parse("close road F to H close road F to H").commands).toEqual([{ type: "closeRoad", roadId: "F-H" }]);
    expect(parse("next driving next").commands).toEqual([{ type: "nextUpdate" }, driving, { type: "nextUpdate" }]);
  });

  it("still reports a stray letter that was never used", () => {
    expect(parse("q start at P").unrecognized).toEqual(["q"]);
    expect(parse("g start at P").unrecognized).toEqual(["g"]);
  });
});

describe("point letters", () => {
  const NATO: [string, NodeId][] = [
    ["alpha", "A"], ["bravo", "B"], ["charlie", "C"], ["delta", "D"], ["echo", "E"], ["foxtrot", "F"],
    ["golf", "G"], ["hotel", "H"], ["india", "I"], ["juliet", "J"], ["kilo", "K"], ["lima", "L"],
    ["mike", "M"], ["november", "N"], ["oscar", "O"], ["papa", "P"],
  ];
  it.each(NATO)("NATO %s -> %s", (word, point) => {
    expect(parse(`start at ${word}`).commands).toEqual([start(point)]);
  });

  it.each<[string, NodeId]>([
    ["i'm at bee", "B"], ["point see", "C"], ["I am at jee", "G"], ["my location is elle", "L"],
    ["from pea", "P"], ["start at the aitch", "H"], ["Point A", "A"], ["at eye", "I"],
  ])("mishearing in context: %s -> %s", (text, point) => {
    expect(parse(text)).toEqual({ commands: [start(point)], unrecognized: [], unknownRoads: [] });
  });

  it("does not read letters outside a point position", () => {
    expect(parse("the road is closed").commands).toEqual([]);
    expect(parse("okay drive")).toEqual({ commands: [driving], unrecognized: [], unknownRoads: [] });
    expect(parse("see and be").commands).toEqual([]);
  });
});

describe("roads", () => {
  it("close road F to H yields only a closeRoad, never a scenario like 'Road F-H closed'", () => {
    expect(parse("close road F to H")).toEqual({
      commands: [{ type: "closeRoad", roadId: "F-H" }],
      unrecognized: [], unknownRoads: []
    });
  });

  it.each([
    ["close road C too E", "C-E"], ["close road C two E", "C-E"], ["close C-E", "C-E"],
    ["close the road between N and L", "N-L"], ["close road J1 to C", "J1-C"],
    ["close road foxtrot to hotel", "F-H"], ["Close road E2C.", "E-C"],
  ])("%s -> %s", (text, roadId) => {
    expect(parse(text)).toEqual({ commands: [{ type: "closeRoad", roadId }], unrecognized: [], unknownRoads: [] });
  });

  it.each(["close road F to Z", "close road J7 to G", "close road", "close road F to F"])(
    "rejects invalid road: %s",
    (text) => {
      const result = parse(text);
      expect(result.commands).toEqual([]);
      expect(result.unrecognized).toHaveLength(1);
    },
  );
});

describe("modes and simple commands", () => {
  it.each<[string, VoiceCommand[]]>([
    ["walk", [walking]], ["on foot", [walking]], ["change to walking", [walking]],
    ["drive", [driving]], ["by car", [driving]], ["switch to driving", [driving]],
    ["next", [{ type: "nextUpdate" }]], ["advance", [{ type: "nextUpdate" }]],
    ["reset", [{ type: "reset" }]], ["start over", [{ type: "reset" }]], ["clear", [{ type: "reset" }]],
    ["help", [{ type: "help" }]], ["What can I say?", [{ type: "help" }]],
  ])("%s", (text, expected) => {
    expect(parse(text)).toEqual({ commands: expected, unrecognized: [], unknownRoads: [] });
  });
});

describe("scenarios", () => {
  it.each([
    ["south", "south"], ["western tsunami", "west"], ["eastern", "east"], ["normal", "normal"],
    ["all clear", "normal"], ["no tsunami", "normal"], ["extended southern inundation", "demo-south-extended"],
  ])("%s -> %s", (text, scenarioId) => {
    expect(parse(text)).toEqual({ commands: [{ type: "setScenario", scenarioId }], unrecognized: [], unknownRoads: [] });
  });

  it("never guesses between two equally good names", () => {
    const tied = [{ id: "x", name: "Southern One" }, { id: "y", name: "Southern Two" }];
    expect(parseVoiceCommands("southern", tied)).toEqual({ commands: [], unrecognized: ["southern"], unknownRoads: [] });
  });

  it("reports a scenario keyword with no matching name", () => {
    expect(parseVoiceCommands("western", [{ id: "n", name: "Normal" }]).unrecognized).toEqual(["western"]);
  });
});

describe("edge cases", () => {
  it("returns nothing for an empty or blank string", () => {
    expect(parse("")).toEqual({ commands: [], unrecognized: [], unknownRoads: [] });
    expect(parse("  ...  ")).toEqual({ commands: [], unrecognized: [], unknownRoads: [] });
  });

  it("puts pure nonsense in unrecognized", () => {
    expect(parse("purple monkey dishwasher")).toEqual({ commands: [], unrecognized: ["purple monkey dishwasher"], unknownRoads: [] });
  });

  it("keeps the commands it understood around nonsense", () => {
    expect(parse("banana start at F blorp walking")).toEqual({
      commands: [start("F"), walking],
      unrecognized: ["banana", "blorp"], unknownRoads: []
    });
  });

  it("every UI example parses with nothing left over", () => {
    expect(VOICE_EXAMPLES).toHaveLength(5);
    for (const example of VOICE_EXAMPLES) {
      const result = parse(example);
      expect(result.commands.length).toBeGreaterThan(0);
      expect(result.unrecognized).toEqual([]);
    }
  });
});

describe("describeCommands", () => {
  it("confirms each command in order", () => {
    const commands: VoiceCommand[] = [start("G"), driving, { type: "closeRoad", roadId: "F-H" }];
    expect(describeCommands(commands)).toBe("Starting point set to G. Mode set to driving. Road F-H closed.");
  });

  it("names the scenario when the list is given, and falls back to the id", () => {
    const command: VoiceCommand = { type: "setScenario", scenarioId: "south" };
    expect(describeCommands([command], SCENARIOS)).toBe("Scenario set to Southern Inundation.");
    expect(describeCommands([command])).toBe("Scenario set to south.");
  });

  it("covers the remaining commands", () => {
    expect(describeCommands([{ type: "nextUpdate" }, { type: "reset" }])).toBe("Showing the next live update. Everything reset.");
    expect(describeCommands([{ type: "help" }])).toContain(VOICE_EXAMPLES[0]);
  });

  it("returns an empty string for no commands", () => {
    expect(describeCommands([])).toBe("");
  });

  it("describes a full spoken line end to end", () => {
    expect(describeCommands(parse("start at G driving").commands)).toBe("Starting point set to G. Mode set to driving.");
  });
});

describe("describeUnrecognized", () => {
  it("quotes each missed phrase and suggests an example", () => {
    expect(describeUnrecognized(["xyz"])).toBe("I didn't catch 'xyz'. Try: Start at F, walking.");
    expect(describeUnrecognized(["foo", "bar"])).toBe("I didn't catch 'foo', 'bar'. Try: Start at F, walking.");
  });

  it("is empty when everything was understood", () => {
    expect(describeUnrecognized([])).toBe("");
  });
});
