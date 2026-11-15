/**
 * Vocabulary for the voice-command parser (`simulation/voiceCommands.ts`): point-letter aliases,
 * trigger and filler words, travel-mode words and scenario keywords. Kept as data so the
 * mishearings found while testing with VoiceOS can be added without touching parser logic.
 */
import type { TravelMode } from "../simulation/travelTime";
import type { NodeId } from "../simulation/types";

/** Each point letter plus common speech-to-text mishearings and its NATO word. */
export const LETTER_ALIASES: Record<NodeId, readonly string[]> = {
  A: ["a", "ay", "hey", "alpha"], B: ["b", "be", "bee", "bravo"],
  C: ["c", "see", "sea", "charlie"], D: ["d", "dee", "delta"],
  E: ["e", "ee", "echo"], F: ["f", "ef", "eff", "foxtrot"],
  G: ["g", "gee", "jee", "golf"], H: ["h", "aitch", "age", "hotel"],
  I: ["i", "eye", "aye", "india"], J: ["j", "jay", "juliet"],
  K: ["k", "kay", "kilo"], L: ["l", "el", "ell", "elle", "lima"],
  M: ["m", "em", "mike"], N: ["n", "en", "november"],
  O: ["o", "oh", "owe", "oscar"], P: ["p", "pee", "pea", "papa"],
};

/** Words that put the next letter in a point position ("start at G", "point M"). */
export const POINT_TRIGGERS = new Set<string | undefined>(["at", "from", "point", "start", "location"]);
/** Words skipped between a trigger and its letter ("my location is B", "start at the G"). */
export const POINT_GAP = new Set<string | undefined>(["at", "from", "point", "is", "the", "location"]);
/** How far past a trigger to look for a letter. Keeps a stray "at" from claiming a distant word. */
export const MAX_POINT_GAP = 3;

/** Words skipped between "close" and the first road end. */
export const ROAD_LEAD = new Set<string | undefined>(["road", "the", "street", "between", "from"]);
/** Words that join the two road ends ("F to H", "F2H" after normalization, "between F and H"). */
export const ROAD_JOIN = new Set<string | undefined>(["to", "too", "two", "and", "2"]);

/** Verbs that start a road command, and whether each one closes (true) or reopens (false) the road. */
export const ROAD_VERBS: ReadonlyMap<string | undefined, boolean> = new Map([["close", true], ["reopen", false]]);

/** Words that may lead a capacity report ("point L is full", "shelter L is full"). */
export const REFUGE_LEAD = new Set<string | undefined>(["point", "shelter", "refuge"]);
/** Words skipped between such a lead and its letter ("shelter at L is full"). */
export const REFUGE_GAP = new Set<string | undefined>(["at", "the"]);
/** Words linking the letter to its status ("L is full", "L has space", "L is now open"). */
export const REFUGE_LINK = new Set<string | undefined>(["is", "has", "now"]);
/** Status words of a capacity report: true means full, false means it has room again. */
export const REFUGE_STATUS: ReadonlyMap<string | undefined, boolean> = new Map([
  ["full", true], ["open", false], ["space", false], ["room", false],
]);
/** Words dropped after the status ("L is open again"). */
export const REFUGE_TAIL = new Set<string | undefined>(["again", "now"]);

/** Spoken words for each travel mode ("on" and "by" are fillers, so "on foot" and "by car" work too). */
export const MODE_WORDS: Record<string, TravelMode> = {
  walking: "walking", walk: "walking", foot: "walking",
  driving: "driving", drive: "driving", car: "driving",
};

/** Scenario keywords. Each key is also the word looked for in a scenario's name. */
export type ScenarioKey = "southern" | "western" | "eastern" | "normal" | "extended";
/** Every scenario keyword, in the order names are scanned for them. */
export const SCENARIO_KEYS: readonly ScenarioKey[] = ["southern", "western", "eastern", "normal", "extended"];
/** Spoken phrases and the keyword each one stands for ("all clear" means normal). */
export const SCENARIO_PHRASES: readonly [string[], ScenarioKey][] = [
  [["all", "clear"], "normal"], [["no", "tsunami"], "normal"], [["normal"], "normal"],
  [["southern"], "southern"], [["south"], "southern"], [["western"], "western"], [["west"], "western"],
  [["eastern"], "eastern"], [["east"], "eastern"], [["extended"], "extended"],
];
/** Words allowed inside a scenario phrase ("Southern Tsunami", "extended south inundation"). */
export const SCENARIO_GAP = new Set<string | undefined>(["tsunami", "inundation", "scenario", "flood", "flooding", "the"]);

/** Words dropped silently anywhere. They carry no command on their own. */
export const FILLERS = new Set([
  "the", "a", "an", "and", "please", "ok", "okay", "um", "uh", "so", "to", "switch", "change", "mode",
  "update", "tsunami", "inundation", "scenario", "i", "im", "am", "is", "my", "me", "go", "set", "on",
  "by", "now", "then", "use", "using", "with", "of",
]);
