/**
 * User-facing names for places and roads. THE one place where an internal id becomes words.
 *
 * Points A–P are printed on the map, so they are shown as they are. Junctions J1–J4 are not, so
 * they are described by the two points they lie between: "the crossing between G and H", or
 * "G-H crossing" where space is short. A road keeps its "F-H" form when both ends are lettered; a
 * road with a junction end is spelled out, and the two roads joining junctions are "the middle
 * road". Alerts, directions, the road list and voice replies all call these functions, so a
 * junction is named the same way everywhere. Wording only: ids and logic are untouched. Pure, O(1).
 */
import { JUNCTION_BETWEEN } from "../data/junctionNames";
import type { GraphNodeId, NodeId } from "./types";

/** The points a junction lies between, or null for anything else (a point, or an unknown id). */
function junctionEnds(id: string): readonly [NodeId, NodeId] | null {
  return Object.hasOwn(JUNCTION_BETWEEN, id) ? JUNCTION_BETWEEN[id as keyof typeof JUNCTION_BETWEEN] : null;
}

/** A place inside a sentence: "F", or "the crossing between G and H" for a junction. */
export function placeName(id: string): string {
  const ends = junctionEnds(id);
  return ends ? `the crossing between ${ends[0]} and ${ends[1]}` : id;
}

/** A place where space is short (lists, paths): "F", or "G-H crossing" for a junction. */
export function placeLabel(id: string): string {
  const ends = junctionEnds(id);
  return ends ? `${ends[0]}-${ends[1]} crossing` : id;
}

/** A place after "via": "F", or "the G-H crossing" for a junction. */
export function viaName(id: string): string {
  return junctionEnds(id) ? `the ${placeLabel(id)}` : id;
}

/** A path as the user would trace it on the map: "F → E-F crossing → E". */
export function pathLabel(path: readonly GraphNodeId[]): string {
  return path.map(placeLabel).join(" → ");
}

/** The two ends of a road id; an id that is not "X-Y" is returned whole as the first end. */
function roadEnds(roadId: string): [string, string | undefined] {
  const [from = roadId, to] = roadId.split("-");
  return [from, to];
}

/**
 * A road as a noun phrase, lowercase so it fits mid-sentence (use `sentenceStart` to open one):
 * "road F-H", "the road from D to the E-F crossing",
 * "the middle road (G-H crossing to K-L crossing)". An id that names no real road is still
 * readable ("road A-P"), so an error message can quote it.
 */
export function roadName(roadId: string): string {
  const [from, to] = roadEnds(roadId);
  if (to === undefined) return `road ${roadId}`;
  const junctions = [from, to].filter((end) => junctionEnds(end)).length;
  if (junctions === 0) return `road ${roadId}`;
  if (junctions === 2) return `the middle road (${placeLabel(from)} to ${placeLabel(to)})`;
  return `the road from ${viaName(from)} to ${viaName(to)}`;
}

/**
 * A road in a list or a dropdown: "F–H" (en dash, the usual way to write a road between two
 * places), "D – E-F crossing", "Middle road (G-H crossing – K-L crossing)".
 */
export function roadLabel(roadId: string): string {
  const [from, to] = roadEnds(roadId);
  if (to === undefined) return roadId;
  const junctions = [from, to].filter((end) => junctionEnds(end)).length;
  if (junctions === 0) return `${from}–${to}`;
  const ends = `${placeLabel(from)} – ${placeLabel(to)}`;
  return junctions === 2 ? `Middle road (${ends})` : ends;
}

/** Capitalises the first letter, for a name that opens a sentence or a title. */
export function sentenceStart(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
