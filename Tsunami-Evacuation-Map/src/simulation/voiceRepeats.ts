/**
 * Removes repeated voice commands. Kept apart from the matchers in voiceCommands.ts because it
 * works on parsed commands only and knows nothing about words or aliases.
 */
import type { VoiceCommand } from "./voiceCommands";

/** The settings a command overwrites. Repeating one of these with the same value changes nothing. */
const SETTERS: ReadonlySet<VoiceCommand["type"]> = new Set(["setStart", "setMode", "setScenario"]);

/**
 * Removes the repeats VoiceOS produces when it types a phrase twice ("P-Driving Start at P-Driving").
 * A setter is dropped when it equals the latest command of its type, because the state is already
 * there; any other command is dropped only when it directly repeats the one before it. So one
 * utterance steps the feed at most once per "next": saying it again is a new utterance. O(n).
 */
export function dropRepeats(commands: readonly VoiceCommand[]): VoiceCommand[] {
  const latestOfType = new Map<VoiceCommand["type"], string>();
  let previous = "";
  return commands.filter((command) => {
    const key = JSON.stringify(command);
    const repeated = SETTERS.has(command.type) ? latestOfType.get(command.type) === key : previous === key;
    latestOfType.set(command.type, key);
    previous = key;
    return !repeated;
  });
}
