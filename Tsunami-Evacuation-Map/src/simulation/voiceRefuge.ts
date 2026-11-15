/**
 * Matcher for capacity reports: "L is full", "Point L is full", "shelter L is open again".
 *
 * Kept apart from `voiceCommands.ts` because it must run BEFORE the start-point matcher: "point" is
 * also a start trigger, so without this priority "Point L is full" would move the user to L instead
 * of marking L as full. Pure, O(1) per position (a report is at most a handful of words).
 */
import { FILLERS, REFUGE_GAP, REFUGE_LEAD, REFUGE_LINK, REFUGE_STATUS, REFUGE_TAIL } from "../data/voiceVocabulary";
import type { VoiceCommand } from "./voiceCommands";
import { pointFromWord } from "./voicePoints";

/**
 * Reads "[point|shelter|refuge] X [is|has] full|open|space|room [again]" starting at token `i`.
 * Returns null unless a letter is followed by a status word, so "Point G walking" still reaches the
 * start matcher. "a" and "i" are everyday words: they only count with a lead or a linking word
 * ("A is full" yes, "a full tank" no).
 */
export function matchRefugeStatus(tokens: readonly string[], i: number): { consumed: number; commands: VoiceCommand[] } | null {
  let letterAt = i;
  while (REFUGE_LEAD.has(tokens[letterAt]) || (letterAt > i && REFUGE_GAP.has(tokens[letterAt]))) letterAt++;
  const point = pointFromWord(tokens[letterAt]);
  if (!point) return null;

  let statusAt = letterAt + 1;
  while (REFUGE_LINK.has(tokens[statusAt])) statusAt++;
  const full = REFUGE_STATUS.get(tokens[statusAt]);
  if (full === undefined) return null;

  const explicit = letterAt > i || statusAt > letterAt + 1;
  if (FILLERS.has(tokens[letterAt] ?? "") && !explicit) return null;

  let end = statusAt + 1;
  while (REFUGE_TAIL.has(tokens[end])) end++;
  return { consumed: end - i, commands: [{ type: full ? "setRefugeFull" : "setRefugeOpen", point }] };
}
