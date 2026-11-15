/**
 * Explains a tie: why one safe point was chosen over another at the same route distance.
 *
 * The rule itself lives in `createDestinationComparator` (routing.ts): higher elevation first (more
 * margin above the water), then the less crowded point, then alphabetical. This module only puts
 * that rule into words, so a user who asks "why C and not A, they are the same distance?" gets the
 * actual reason. It never changes which route is chosen: it reads the query and the routes the
 * plan already picked. Pure.
 */
import { DISTANCE_EPSILON } from "./constants";
import { isFull, occupancyPercent, occupancyRatio } from "./congestion";
import { formatDistance } from "./directions";
import { congestionLevels, scoreRoute } from "./recommend";
import { findNearestSafeRoute, type FoundRoute, type RouteQuery } from "./routing";
import type { SafePointStatus } from "./safety";
import type { TravelMode } from "./travelTime";

/** Which level of the rule separated two points. */
export type TieBreakLevel = "elevation" | "occupancy" | "alphabetical";

/** The first level of the rule on which two points differ, in the comparator's own order. */
export function tieBreakLevel(a: SafePointStatus, b: SafePointStatus): TieBreakLevel {
  if (a.elevation !== b.elevation) return "elevation";
  if (occupancyRatio(a.occupancy, a.capacity) !== occupancyRatio(b.occupancy, b.capacity)) return "occupancy";
  return "alphabetical";
}

/**
 * The sentence for `winner` beating `rival` at the same `distance`, e.g.
 * "C and A are both 1.5 units away; C is higher (60 m vs A's 45 m), so C is recommended."
 * Each lower level first states that the levels above it were equal, so the sentence is complete.
 */
export function describeTieBreak(winner: SafePointStatus, rival: SafePointStatus, distance: number): string {
  const both = `${winner.id} and ${rival.id} are both ${formatDistance(distance)} away`;
  const percent = (point: SafePointStatus) => occupancyPercent(point.occupancy, point.capacity);
  const outcome = `so ${winner.id} is recommended.`;
  switch (tieBreakLevel(winner, rival)) {
    case "elevation":
      return `${both}; ${winner.id} is higher (${winner.elevation} m vs ${rival.id}'s ${rival.elevation} m), ${outcome}`;
    case "occupancy":
      return `${both} and equally high (${winner.elevation} m); ${winner.id} is less crowded (${percent(winner)}% vs ${rival.id}'s ${percent(rival)}% full), ${outcome}`;
    case "alphabetical":
      return `${both}, equally high (${winner.elevation} m) and equally crowded (${percent(winner)}% full); ${winner.id} comes first alphabetically, ${outcome}`;
  }
}

/**
 * The tie-break sentence for the chosen destination, or null when no other safe point tied with it.
 * `chosen` is the recommended route and `nearest` the nearest-safe-point route (the same object
 * when they agree, as `recommendRoute` returns it).
 *
 * A rival counts only when the rule, and nothing else, separated it from the chosen point: same
 * distance and same hazard class, and then
 * - if the chosen point is the nearest one: always, because the nearest point is picked among
 *   equally distant points by the rule alone;
 * - if congestion moved the recommendation: only when the rival has room and the same score,
 *   because a recommendation is picked by score first.
 * With several tied rivals the runner-up under the rule is named.
 * O(T (V + E) log V): one small search per safe point.
 */
export function explainTieBreak(
  query: RouteQuery,
  chosen: FoundRoute,
  nearest: FoundRoute,
  mode: TravelMode,
  safePoints: readonly SafePointStatus[],
): string | null {
  const byId = new Map(safePoints.map((point) => [point.id, point]));
  const winner = byId.get(chosen.destination);
  if (!winner || chosen.distance <= DISTANCE_EPSILON) return null; // already there: nothing to compare

  const levels = congestionLevels(safePoints);
  const score = (route: FoundRoute, point: SafePointStatus) => scoreRoute(route, mode, point, levels).score;
  const chosenScore = score(chosen, winner);
  const lostOnTheRule = (rival: SafePointStatus, route: FoundRoute): boolean => {
    if (route.passesThroughHazard !== chosen.passesThroughHazard) return false;
    if (Math.abs(route.distance - chosen.distance) > DISTANCE_EPSILON) return false;
    if (chosen === nearest) return true;
    return !isFull(rival.occupancy, rival.capacity) && Math.abs(score(route, rival) - chosenScore) <= DISTANCE_EPSILON;
  };

  const rivals: SafePointStatus[] = [];
  for (const target of query.targets) {
    const rival = byId.get(target);
    if (!rival || target === chosen.destination) continue;
    const route = findNearestSafeRoute({ ...query, targets: new Set([target]) });
    if (route && lostOnTheRule(rival, route)) rivals.push(rival);
  }
  const [runnerUp] = rivals.sort((a, b) => query.compareDestinations(a.id, b.id));
  return runnerUp ? describeTieBreak(winner, runnerUp, chosen.distance) : null;
}
