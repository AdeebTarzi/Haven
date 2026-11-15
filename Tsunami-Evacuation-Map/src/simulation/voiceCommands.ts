/**
 * Voice-command parser for the VoiceOS bonus. VoiceOS dictates speech as plain text, so this module
 * turns messy transcripts ("I'm at be walking", "close Road F2H") into typed commands.
 *
 * Design: normalize the text, then scan the tokens once from left to right. At each position the
 * matchers run in priority order. Each one either takes some tokens and produces commands or passes.
 * Point letters are only read in a "point position" (after a trigger word such as "at" or "point",
 * or as a road end). That keeps most everyday words ("a", "see", "okay") from becoming map points.
 * Known limit: a sound-alike right after a trigger still counts ("at the sea" is read as point C).
 * Pure and synchronous: O(n) in the number of words.
 */
import { isKnownRoad } from "./graph";
import type { TravelMode } from "./travelTime";
import type { NodeId } from "./types";
import { pointFromWord, roadEndFromWord } from "./voicePoints";
import { matchRefugeStatus } from "./voiceRefuge";
import { dropRepeats } from "./voiceRepeats";
import {
  FILLERS, MAX_POINT_GAP, MODE_WORDS, POINT_GAP, POINT_TRIGGERS, ROAD_JOIN, ROAD_LEAD, ROAD_VERBS,
  SCENARIO_GAP, SCENARIO_KEYS, SCENARIO_PHRASES, type ScenarioKey,
} from "../data/voiceVocabulary";

/** One action the UI should perform, in the order it was spoken. */
export type VoiceCommand =
  | { type: "setStart"; point: NodeId }
  | { type: "setMode"; mode: TravelMode }
  | { type: "setScenario"; scenarioId: string }
  | { type: "closeRoad"; roadId: string }
  | { type: "reopenRoad"; roadId: string }
  | { type: "setRefugeFull"; point: NodeId }
  | { type: "setRefugeOpen"; point: NodeId }
  | { type: "nextUpdate" }
  | { type: "reset" }
  | { type: "help" };

/** A scenario the user can pick by voice; matched by keywords in `name`. */
export interface ScenarioName {
  id: string;
  name: string;
}

/** Parser output: commands in spoken order plus what it could not use. */
export interface VoiceParseResult {
  commands: VoiceCommand[];
  /** Phrases it could not understand. */
  unrecognized: string[];
  /** Roads that were heard clearly but are not on the map ("A-P"); never applied. */
  unknownRoads: string[];
}

/** Example phrases for the UI hint. Each one is covered by a test. */
export const VOICE_EXAMPLES: string[] = ["Start at F, walking", "I'm at G, driving", "Southern tsunami", "Close road F to H", "Next update"];

/** Single-word commands. "start over" is handled as a phrase so it wins over the "start" trigger. */
const SIMPLE_WORDS: Record<string, VoiceCommand> = {
  next: { type: "nextUpdate" }, advance: { type: "nextUpdate" },
  reset: { type: "reset" }, clear: { type: "reset" }, help: { type: "help" },
};
const SIMPLE_PHRASES: readonly [string[], VoiceCommand][] = [
  [["what", "can", "i", "say"], { type: "help" }],
  [["start", "over"], { type: "reset" }],
];

const ROAD_END = "([a-p]|j[1-4])";
const DASH_ROAD = new RegExp(`\\b${ROAD_END}\\s*[-–]\\s*${ROAD_END}\\b`, "g");
const TWO_ROAD = new RegExp(`\\b${ROAD_END}2${ROAD_END}\\b`, "g");

/** Lowercases, expands "f-h"/"f2h" to "f to h", removes apostrophes and punctuation, then splits. */
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(DASH_ROAD, " $1 to $2 ")
    .replace(TWO_ROAD, " $1 to $2 ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 0);
}

/** True when `phrase` appears in `tokens` starting at index `i`. */
function startsWith(tokens: readonly string[], i: number, phrase: readonly string[]): boolean {
  return phrase.every((word, k) => tokens[i + k] === word);
}

/** Result of one matcher: how many tokens it used, and what it produced. */
interface Match {
  consumed: number;
  commands: VoiceCommand[];
  unrecognized?: string;
  unknownRoad?: string;
}

/**
 * Tries to read "close [road] X to Y" or "reopen [road] X to Y". Two valid ends with no road between them (a misheard
 * letter, e.g. "A to P") are reported as an unknown road and NOT applied: confirming a closure the
 * plan then ignores would tell the user something false. Anything else goes to unrecognized.
 */
function matchRoadCommand(tokens: readonly string[], i: number): Match | null {
  const closes = ROAD_VERBS.get(tokens[i]);
  if (closes === undefined) return null;
  let j = i + 1;
  while (j < tokens.length && ROAD_LEAD.has(tokens[j])) j++;
  const from = roadEndFromWord(tokens[j]);
  const to = ROAD_JOIN.has(tokens[j + 1]) ? roadEndFromWord(tokens[j + 2]) : null;
  if (from && to && from !== to) {
    const roadId = `${from}-${to}`;
    const consumed = j + 3 - i;
    const type = closes ? "closeRoad" : "reopenRoad";
    return isKnownRoad(roadId) ? { consumed, commands: [{ type, roadId }] } : { consumed, commands: [], unknownRoad: roadId };
  }
  const end = Math.min(tokens.length, j + 3);
  return { consumed: end - i, commands: [], unrecognized: tokens.slice(i, end).join(" ") };
}

/** True for a word the parser acts on or skips: after it, a preceding "a" or "i" is safe to read as a point. */
function isVocabulary(token: string | undefined): boolean {
  if (token === undefined) return true; // end of the utterance: "start at A"
  return ROAD_VERBS.has(token) || token in MODE_WORDS || token in SIMPLE_WORDS || POINT_TRIGGERS.has(token) ||
    FILLERS.has(token) || SCENARIO_PHRASES.some(([phrase]) => phrase[0] === token);
}

/**
 * Reads a trigger word followed by a point letter. A trigger with no letter after it is treated as
 * filler. "a" and "i" are also everyday words, so they only count as points when the next word is
 * one we know: "start at A, walking" sets A, but "I'm at a safe spot" does not.
 */
function matchStart(tokens: readonly string[], i: number): Match | null {
  if (!POINT_TRIGGERS.has(tokens[i])) return null;
  for (let j = i + 1; j < tokens.length && j <= i + MAX_POINT_GAP; j++) {
    const point = pointFromWord(tokens[j]);
    const ambiguous = FILLERS.has(tokens[j] ?? "") && !isVocabulary(tokens[j + 1]);
    if (point && !ambiguous) return { consumed: j + 1 - i, commands: [{ type: "setStart", point }] };
    if (!POINT_GAP.has(tokens[j])) break;
  }
  return { consumed: 1, commands: [] };
}

/**
 * Reads a bare point letter directly followed by a mode word ("P-Driving", "G walking"). Only tried
 * on the first word of an utterance, where VoiceOS often drops the "start at". Letters that are also
 * everyday words ("I drive", "a walk") are left alone, so only an unambiguous letter becomes a point.
 */
function matchLeadingPoint(tokens: readonly string[], i: number): Match | null {
  const [first = "", second = ""] = tokens;
  const point = pointFromWord(first);
  const mode = MODE_WORDS[second];
  if (i !== 0 || !point || !mode || FILLERS.has(first)) return null;
  return { consumed: 2, commands: [{ type: "setStart", point }, { type: "setMode", mode }] };
}

/** Reads a run of scenario keywords and resolves it to one scenario id; ambiguous or unknown -> unrecognized. */
function matchScenario(tokens: readonly string[], i: number, scenarios: readonly ScenarioName[]): Match | null {
  const keys = new Set<ScenarioKey>();
  let j = i;
  for (;;) {
    const hit = SCENARIO_PHRASES.find(([phrase]) => startsWith(tokens, j, phrase));
    if (hit) { keys.add(hit[1]); j += hit[0].length; }
    else if (keys.size > 0 && SCENARIO_GAP.has(tokens[j])) j++;
    else break;
  }
  if (keys.size === 0) return null;
  const scenarioId = resolveScenario(keys, scenarios);
  return scenarioId
    ? { consumed: j - i, commands: [{ type: "setScenario", scenarioId }] }
    : { consumed: j - i, commands: [], unrecognized: tokens.slice(i, j).join(" ") };
}

/**
 * Scores each scenario name against the spoken keywords. More keyword hits is better. Ties go to the
 * name with fewer unspoken keywords ("southern" prefers "Southern Inundation" over "Extended
 * southern ..."), then to the shorter name. A full tie returns null, because we never guess.
 */
function resolveScenario(spoken: ReadonlySet<ScenarioKey>, scenarios: readonly ScenarioName[]): string | null {
  const ranked = scenarios
    .map((scenario) => {
      const name = scenario.name.toLowerCase();
      const inName = SCENARIO_KEYS.filter((key) => name.includes(key));
      const hits = inName.filter((key) => spoken.has(key)).length;
      return { id: scenario.id, hits, extras: inName.length - hits, length: name.length };
    })
    .filter((entry) => entry.hits > 0)
    .sort((x, y) => y.hits - x.hits || x.extras - y.extras || x.length - y.length);
  const [best, second] = ranked;
  if (!best) return null;
  const tied = second && second.hits === best.hits && second.extras === best.extras && second.length === best.length;
  return tied ? null : best.id;
}

/** Single words: modes, next/reset/help, fillers. */
function matchSimple(tokens: readonly string[], i: number): Match | null {
  const token = tokens[i] ?? "";
  const mode = MODE_WORDS[token];
  if (mode) return { consumed: 1, commands: [{ type: "setMode", mode }] };
  const simple = SIMPLE_WORDS[token];
  if (simple) return { consumed: 1, commands: [simple] };
  return FILLERS.has(token) ? { consumed: 1, commands: [] } : null;
}

/** Drops a stray letter from the missed phrases when that point was set anyway ("p ... start at P"). */
function dropUsedLetters(unrecognized: readonly string[], commands: readonly VoiceCommand[]): string[] {
  const used = new Set(commands.flatMap((command) => (command.type === "setStart" ? [command.point] : [])));
  return unrecognized.filter((phrase) => {
    const point = pointFromWord(phrase);
    return point === null || !used.has(point);
  });
}

/**
 * Parses one dictated utterance into every command it contains, in spoken order.
 * Road closures are matched before scenarios, so "close road F to H" can never select a scenario
 * such as "Road F-H closed", and capacity reports before start triggers, so "Point L is full" marks
 * L as full instead of moving the user there. Words that are not understood are grouped into phrases and returned in
 * `unrecognized`, so the UI can say "I didn't catch ...". Repeated commands are removed, so what is
 * applied and what is read back always agree. O(n · k) for n words and k scenarios.
 */
export function parseVoiceCommands(text: string, scenarioNames: readonly ScenarioName[]): VoiceParseResult {
  const tokens = tokenize(text);
  const commands: VoiceCommand[] = [];
  const unrecognized: string[] = [];
  const unknownRoads: string[] = [];
  let pending: string[] = [];
  const flush = (): void => {
    if (pending.length > 0) unrecognized.push(pending.join(" "));
    pending = [];
  };
  for (let i = 0; i < tokens.length; ) {
    const match: Match | null = matchRoadCommand(tokens, i) ?? matchRefugeStatus(tokens, i) ?? matchLeadingPoint(tokens, i) ?? matchOther(tokens, i, scenarioNames);
    if (!match) { pending.push(tokens[i] ?? ""); i++; continue; }
    if (match.commands.length > 0 || match.unrecognized || match.unknownRoad) flush();
    commands.push(...match.commands);
    if (match.unrecognized) unrecognized.push(match.unrecognized);
    if (match.unknownRoad) unknownRoads.push(match.unknownRoad);
    i += match.consumed;
  }
  flush();
  const applied = dropRepeats(commands);
  return { commands: applied, unrecognized: dropUsedLetters(unrecognized, applied), unknownRoads: [...new Set(unknownRoads)] };
}

/** Matcher order after roads: fixed phrases ("start over") before start triggers, scenarios before "clear". */
function matchOther(tokens: readonly string[], i: number, scenarios: readonly ScenarioName[]): Match | null {
  const phrase = SIMPLE_PHRASES.find(([words]) => startsWith(tokens, i, words));
  if (phrase) return { consumed: phrase[0].length, commands: [phrase[1]] };
  return matchStart(tokens, i) ?? matchScenario(tokens, i, scenarios) ?? matchSimple(tokens, i);
}
