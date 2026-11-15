/**
 * Display formatting for the panel. Distances and durations reuse the simulation's formatters
 * so the map, panel and directions always agree; this file only adds UI-specific wording.
 */
import { formatDistance } from "../../simulation/directions";
import { pathLabel, roadLabel } from "../../simulation/placeNames";
import type { Route, TravelMode } from "../../simulation/plan";
import { formatDuration } from "../../simulation/travelTime";
import type { GraphNodeId } from "../../simulation/types";

export { formatDistance, formatDuration };

/** "F → E-F crossing → E": the path as the user would read it on the map (junctions by their neighbours). */
export function formatPath(path: readonly GraphNodeId[]): string {
  return pathLabel(path);
}

/** "C-E" becomes "C–E"; a road with a junction end is spelled out ("D – E-F crossing"). */
export function formatRoadId(roadId: string): string {
  return roadLabel(roadId);
}

/** "3 units · 10 h 0 min walking" — one-line summary of a route. */
export function routeSummary(route: Route, mode: TravelMode): string {
  return `${formatDistance(route.distance)} · ${formatDuration(route.travelTimeHours)} ${mode}`;
}

/** Comma-separated list, or the given fallback when empty. */
export function listOr(items: readonly string[], fallback: string): string {
  return items.length > 0 ? items.join(", ") : fallback;
}
