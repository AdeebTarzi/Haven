/**
 * Word-to-map-point lookups shared by the dictation parser (`voiceCommands.ts`), the capacity
 * matcher (`voiceRefuge.ts`) and the VoiceOS agent tools (`voice/agentTools.ts`). One place, so a
 * mishearing added to `LETTER_ALIASES` is understood on every voice path at once.
 */
import { LETTER_ALIASES } from "../data/voiceVocabulary";
import type { GraphNodeId, NodeId } from "./types";

const ALIAS_TO_POINT = new Map<string, NodeId>(
  (Object.entries(LETTER_ALIASES) as [NodeId, readonly string[]][]).flatMap(([point, aliases]) =>
    aliases.map((alias): [string, NodeId] => [alias, point]),
  ),
);

/** The point A–P a lowercase word stands for ("l", "el", "lima" give L), or null. O(1). */
export function pointFromWord(word: string | undefined): NodeId | null {
  return word === undefined ? null : (ALIAS_TO_POINT.get(word) ?? null);
}

/** A valid road end: a point letter (alias allowed) or a junction J1–J4, or null. O(1). */
export function roadEndFromWord(word: string | undefined): GraphNodeId | null {
  if (word === undefined) return null;
  if (/^j[1-4]$/.test(word)) return word.toUpperCase() as GraphNodeId;
  return pointFromWord(word);
}
