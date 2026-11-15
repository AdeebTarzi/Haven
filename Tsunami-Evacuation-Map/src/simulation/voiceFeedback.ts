/**
 * Read-back wording for voice commands: the confirmation of what was applied and the hint for words
 * that were not understood. Split from the parser (`voiceCommands.ts`) so each file has one job:
 * that one decides WHAT was said, this one decides how to say it back. Pure string building.
 */
import { placeName, roadName, sentenceStart } from "./placeNames";
import { VOICE_EXAMPLES, type ScenarioName, type VoiceCommand } from "./voiceCommands";

/** One confirmation sentence per command. The switch is exhaustive, so a new command type fails to compile until it has a sentence. */
function describeOne(command: VoiceCommand, scenarios: readonly ScenarioName[]): string {
  switch (command.type) {
    case "setStart": return `Starting point set to ${command.point}.`;
    case "setMode": return `Mode set to ${command.mode}.`;
    case "setScenario": return `Scenario set to ${scenarios.find((s) => s.id === command.scenarioId)?.name ?? command.scenarioId}.`;
    case "closeRoad": return `${sentenceStart(roadName(command.roadId))} closed.`;
    case "reopenRoad": return `${sentenceStart(roadName(command.roadId))} reopened.`;
    case "setRefugeFull": return `${command.point} marked as full.`;
    case "setRefugeOpen": return `${command.point} marked as open.`;
    case "nextUpdate": return "Showing the next live update.";
    case "reset": return "Everything reset.";
    case "help": return `Try saying: ${VOICE_EXAMPLES.join("; ")}.`;
  }
}

/**
 * The confirmation read back after a voice command, e.g. "Starting point set to G. Mode set to driving."
 * Pass `scenarios` to say a scenario's name instead of its id. Returns "" for no commands.
 */
export function describeCommands(commands: readonly VoiceCommand[], scenarios: readonly ScenarioName[] = []): string {
  return commands.map((command) => describeOne(command, scenarios)).join(" ");
}

/** "There's no road between A and P.": one sentence per road that was heard but is not on the map. */
export function describeUnknownRoads(unknownRoads: readonly string[]): string {
  return unknownRoads.map((roadId) => `There's no road between ${roadId.split("-").map(placeName).join(" and ")}.`).join(" ");
}

/** The hint shown for words the parser could not use, e.g. "I didn't catch 'xyz'. Try: Start at F, walking." */
export function describeUnrecognized(unrecognized: readonly string[]): string {
  if (unrecognized.length === 0) return "";
  return `I didn't catch ${unrecognized.map((phrase) => `'${phrase}'`).join(", ")}. Try: ${VOICE_EXAMPLES[0]}.`;
}
