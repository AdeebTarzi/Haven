/**
 * Congestion-aware recommendation: which safe point to actually head for.
 *
 * The NEAREST safe point by route distance is the hard requirement and is computed elsewhere,
 * unchanged. This module may recommend a different point when the nearest is crowded or the roads
 * into it are congested for the chosen mode, and always explains why in one sentence.
 *
 * Score of a candidate (distance-equivalent units, lower is better):
 *   congested route distance (each road x its mode multiplier) + crowding penalty (> 80% full).
 * Full refuges (100%) are excluded. Hazard-free routes always rank above routes through the hazard
 * zone, for the same safety reason as in routing.ts.
 */
import { DISTANCE_EPSILON } from "./constants";
import {
  congestedDistance,
  crowdingPenaltyUnits,
  isFull,
  occupancyPercent,
  type CongestionLevel,
} from "./congestion";
import { formatDistance } from "./directions";
import { findNearestSafeRoute, type FoundRoute, type RouteQuery } from "./routing";
import type { SafePointStatus } from "./safety";
import type { TravelMode } from "./travelTime";
import type { GraphNodeId, NodeId } from "./types";

/** A scored candidate destination. */
export interface ScoredRoute {
  route: FoundRoute;
  congestedDistance: number; // route distance stretched by road congestion
  score: number; // congestedDistance + crowding penalty
}

/** The recommendation with the sentence shown to the user. */
export interface Recommendation {
  route: FoundRoute;
  reason: string;
}

/** Congestion level of every point, for the road multipliers. Junctions are left out (= low). */
export function congestionLevels(
  safePoints: readonly SafePointStatus[],
): ReadonlyMap<GraphNodeId, CongestionLevel> {
  return new Map(safePoints.map((point) => [point.id, point.congestion]));
}

/** Scores one route for the given mode. */
export function scoreRoute(
  route: FoundRoute,
  mode: TravelMode,
  point: SafePointStatus,
  levels: ReadonlyMap<GraphNodeId, CongestionLevel>,
): ScoredRoute {
  const congested = congestedDistance(route.path, route.legDistances, mode, levels);
  return { route, congestedDistance: congested, score: congested + crowdingPenaltyUnits(point.occupancy, point.capacity) };
}

/** Hazard-free first, then lower score, then the usual destination tie-break. */
function compareScored(a: ScoredRoute, b: ScoredRoute, query: RouteQuery): number {
  const gap = a.score - b.score;
  return (
    Number(a.route.passesThroughHazard) - Number(b.route.passesThroughHazard) ||
    (Math.abs(gap) > DISTANCE_EPSILON ? gap : 0) ||
    query.compareDestinations(a.route.destination, b.route.destination)
  );
}

/**
 * One scored candidate per safe point that is not full, each reached by its own best route
 * (hazard-avoiding when possible). O(T (V + E) log V) for T safe points: 8 small searches here.
 */
function scoreCandidates(
  query: RouteQuery,
  mode: TravelMode,
  byId: ReadonlyMap<NodeId, SafePointStatus>,
): ScoredRoute[] {
  const levels = congestionLevels([...byId.values()]);
  const scored: ScoredRoute[] = [];
  for (const target of query.targets) {
    const point = byId.get(target);
    if (!point || isFull(point.occupancy, point.capacity)) continue;
    const route = findNearestSafeRoute({ ...query, targets: new Set([target]) });
    if (route) scored.push(scoreRoute(route, mode, point, levels));
  }
  return scored.sort((a, b) => compareScored(a, b, query));
}

/**
 * The targets a BACKUP route may end at: the safe points that are not full, so the alternative
 * never sends anyone to a refuge with no room. Full points stay on the graph, so a backup may
 * still pass through one. If every target is full, all are kept: a full refuge on high ground
 * beats having no backup at all (same rule as recommendRoute). O(T) for T safe points.
 */
export function backupTargets(
  targets: ReadonlySet<NodeId>,
  safePoints: readonly SafePointStatus[],
): ReadonlySet<NodeId> {
  const full = new Set(
    safePoints.filter((point) => isFull(point.occupancy, point.capacity)).map((point) => point.id),
  );
  const withRoom = new Set([...targets].filter((id) => !full.has(id)));
  return withRoom.size > 0 ? withRoom : targets;
}

/** Why the nearest point lost: full, crowded, or slow roads for this mode. */
function whyNotNearest(point: SafePointStatus, mode: TravelMode): string {
  const percent = occupancyPercent(point.occupancy, point.capacity);
  if (isFull(point.occupancy, point.capacity)) return `${point.id} is nearest but full (${percent}%)`;
  if (crowdingPenaltyUnits(point.occupancy, point.capacity) > 0) {
    return `${point.id} is nearest but ${percent}% full`;
  }
  return `${point.id} is nearest but the roads into it are congested for ${mode}`;
}

/** "1 extra unit" / "2.5 extra units" / "same distance". */
function extraDistance(nearest: FoundRoute, chosen: FoundRoute): string {
  const extra = chosen.distance - nearest.distance;
  if (extra <= DISTANCE_EPSILON) return "same distance";
  return `${extra} extra ${extra === 1 ? "unit" : "units"}`;
}

/**
 * Picks the congestion-aware destination. Returns `nearest` itself (same object) when it is also
 * the best choice, so callers can tell "no difference" with a reference check.
 * If every safe point is full, falls back to the nearest and says so: a full refuge on high ground
 * still beats staying in the flood zone.
 */
export function recommendRoute(
  query: RouteQuery,
  nearest: FoundRoute,
  mode: TravelMode,
  safePoints: readonly SafePointStatus[],
): Recommendation {
  const byId = new Map(safePoints.map((point) => [point.id, point]));
  const nearestReason = `${nearest.destination} is the nearest safe point by route distance (${formatDistance(nearest.distance)}).`;
  const best = scoreCandidates(query, mode, byId)[0];
  if (!best) {
    return { route: nearest, reason: `${nearestReason} Every reachable safe point is full; go there anyway.` };
  }
  if (best.route.destination === nearest.destination) return { route: nearest, reason: nearestReason };

  const nearestPoint = byId.get(nearest.destination);
  const why = nearestPoint ? whyNotNearest(nearestPoint, mode) : `${nearest.destination} is nearest`;
  return {
    route: best.route,
    reason: `${why}, so ${best.route.destination} is recommended (${extraDistance(nearest, best.route)}).`,
  };
}
