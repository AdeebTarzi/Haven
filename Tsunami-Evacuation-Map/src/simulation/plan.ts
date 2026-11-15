/**
 * The contract between the routing logic and the UI.
 *
 * `computeEvacuationPlan` is the single entry point for routing: the UI never calls the search or
 * the safety check itself. It is a pure function of its input
 * (no clock, no DOM, no hidden state), so the same input always gives the same plan and every
 * case can be unit-tested. The types below are the shared contract; the lower-level modules own
 * `TravelMode`, `RouteStep` and `SafePointStatus`, re-exported here so the UI has one import.
 */
import { elevations } from "../data/ElevationData";
import { congestedDistance, occupancyPercent, type CongestionLevel } from "./congestion";
import { buildSteps, type RouteStep } from "./directions";
import { buildGraph, isKnownRoad, normalizeRoadId } from "./graph";
import {
  createDestinationComparator,
  findAlternativeRoute,
  findNearestSafeRoute,
  type FoundRoute,
  type RouteQuery,
} from "./routing";
import { backupTargets, congestionLevels, recommendRoute } from "./recommend";
import { buildRefugeData, evaluateSafePoints, type SafePointStatus } from "./safety";
import { explainTieBreak } from "./tieBreak";
import { travelTimeHours, type TravelMode } from "./travelTime";
import type { GraphNodeId, NodeId, Scenario } from "./types";

export type { RouteStep } from "./directions";
export type { SafePointStatus } from "./safety";
export type { TravelMode } from "./travelTime";

/** Everything the plan depends on. The UI owns this state; the plan is a pure function of it. */
export interface PlanInput {
  start: NodeId | null;
  mode: TravelMode;
  scenario: Scenario;
  extraClosedRoads: string[]; // from live updates / user toggles; either direction ("N-L" or "L-N")
  extraFlooded: NodeId[]; // from live updates
  nowMs: number; // current time, passed in so this module never reads the clock
  /** People at each refuge, over the scenario's values (e.g. a demo slider). See occupancyAtPercent. */
  occupancyOverrides?: Partial<Record<NodeId, number>>;
}

/** A complete route from the start to a safe destination. */
export interface Route {
  destination: NodeId;
  path: GraphNodeId[];
  roadIds: string[];
  distance: number;
  travelTimeHours: number;
  congestedTravelTimeHours: number; // travel time with our sample road-congestion multipliers
  steps: RouteStep[];
  passesThroughHazard: boolean;
  congestionNote?: string;
}

/** The full answer the UI renders. */
export interface EvacuationPlan {
  start: NodeId | null; // echoed from the input so diffPlans can tell user changes from live updates
  mode: TravelMode;
  status: "no-start" | "already-safe" | "route-found" | "no-route";
  nearest: Route | null; // nearest safe point by route distance; zero-length when already safe
  recommended: Route | null; // congestion-aware choice; the same object as `nearest` when they agree
  recommendationReason: string; // ends with `tieBreak` when there is one
  /** Why the destination beat another safe point at the same distance (see tieBreak.ts); absent when nothing tied. */
  tieBreak?: string;
  alternative: Route | null; // backup if `recommended` is blocked; when already safe, the nearest OTHER safe point
  safePoints: SafePointStatus[];
  hazardNodes: NodeId[];
  closedRoads: string[]; // normalized ids, matching `edge.id` in GraphData
  warnings: string[]; // most urgent first
  computedAt: number;
}

/**
 * What to do when no open road reaches a safe point. One constant, so the route card, the
 * screen-reader announcement and the alert can never give different instructions. With no road to
 * high ground the advice is vertical evacuation: the upper floors of a sturdy building.
 */
export const NO_ROUTE_MESSAGE =
  "No safe route from here. Go to the upper floor of the tallest sturdy building nearby, and call 911.";

/** Splits the scenario's and live closures into known roads (normalized, no duplicates) and typos. */
function resolveClosedRoads(input: PlanInput): { closedRoads: string[]; unknownRoads: string[] } {
  const requested = [...input.scenario.closedRoads, ...input.extraClosedRoads];
  const unique = (ids: string[]) => [...new Set(ids)].sort();
  return {
    closedRoads: unique(requested.filter(isKnownRoad).map(normalizeRoadId)),
    unknownRoads: unique(requested.filter((id) => !isKnownRoad(id))),
  };
}

/** Hazard zone = the scenario's flooded points plus those reported by live updates, no duplicates. */
function resolveHazardNodes(input: PlanInput): NodeId[] {
  return [...new Set([...input.scenario.floodedLocations, ...input.extraFlooded])].sort();
}

/** The hazard-zone nodes a route enters after leaving the start, as "N, O". */
function hazardNodesOn(route: FoundRoute, hazard: ReadonlySet<GraphNodeId>): string {
  return route.path.slice(1).filter((node) => hazard.has(node)).join(", ");
}

/** One sentence on how full the destination is, from our sample congestion data. */
function congestionNote(destination: SafePointStatus | undefined): string {
  if (!destination) return "";
  const percent = occupancyPercent(destination.occupancy, destination.capacity);
  return `${destination.id} is at ${percent}% of capacity (${destination.congestion} congestion).`;
}

/** Adds travel time, instructions and the congestion note to a route found by the search. */
function toRoute(
  found: FoundRoute,
  mode: TravelMode,
  safePoints: readonly SafePointStatus[],
  hazard: ReadonlySet<GraphNodeId>,
  levels: ReadonlyMap<GraphNodeId, CongestionLevel>,
): Route {
  return {
    destination: found.destination,
    path: found.path,
    roadIds: found.roadIds,
    distance: found.distance,
    travelTimeHours: travelTimeHours(found.distance, mode),
    congestedTravelTimeHours: travelTimeHours(congestedDistance(found.path, found.legDistances, mode, levels), mode),
    steps: buildSteps(found, {
      mode,
      destinationElevation: elevations[found.destination],
      hazardNodes: hazard,
    }),
    passesThroughHazard: found.passesThroughHazard,
    congestionNote: congestionNote(safePoints.find((point) => point.id === found.destination)),
  };
}

/** Warnings for a found route, most urgent first. */
function routeWarnings(
  start: NodeId,
  chosen: FoundRoute,
  backup: FoundRoute | null,
  hazard: ReadonlySet<GraphNodeId>,
): string[] {
  const warnings: string[] = [];
  if (hazard.has(start)) warnings.push(`You are inside the active hazard zone at ${start}. Leave now.`);
  if (chosen.passesThroughHazard) {
    warnings.push(
      `No route from ${start} avoids the hazard zone. The shortest route passes through ` +
        `${hazardNodesOn(chosen, hazard)}: keep moving and do not stop there.`,
    );
  }
  // Not an `else`: when both routes cross the zone, the backup may enter different flooded points.
  if (backup?.passesThroughHazard) {
    warnings.push(
      `The alternative route passes through the hazard zone (${hazardNodesOn(backup, hazard)}). ` +
        "Use it only if the recommended route is blocked.",
    );
  }
  return warnings;
}

/** The parts of a plan that do not depend on the chosen start. */
type SharedPlanFields = Pick<
  EvacuationPlan,
  "start" | "mode" | "safePoints" | "hazardNodes" | "closedRoads" | "computedAt"
>;

/** A plan with no route to show: either no start is selected yet, or no safe point is reachable. */
function withoutRoute(
  shared: SharedPlanFields,
  status: "no-start" | "no-route",
  recommendationReason: string,
  warnings: string[],
): EvacuationPlan {
  return { ...shared, status, nearest: null, recommended: null, recommendationReason, alternative: null, warnings };
}

/**
 * Computes the full evacuation plan: safe points, the route to the nearest safe point, a backup
 * route, and warnings.
 *
 * Cases:
 * - no start selected: only the safety table, hazard zone and closures are filled in.
 * - start is already safe: `nearest` is a zero-length route ("stay here") and `alternative` is
 *   the nearest other safe point, in case this one fills up or floods.
 * - route found: `nearest` avoids the hazard zone when it can; otherwise it is the shortest route
 *   through it, with a warning. `recommended` may differ when the nearest point is crowded or its
 *   roads are congested (see recommend.ts); `alternative` is the best route other than `recommended`.
 * - no route: every way out is closed; the user is told to evacuate vertically (NO_ROUTE_MESSAGE).
 *
 * Complexity: O((L + T)(V + E) log V): one search per road of the recommended route (alternative)
 * and one per safe point T (recommendation). For this map, well under a millisecond.
 */
export function computeEvacuationPlan(input: PlanInput): EvacuationPlan {
  const { closedRoads, unknownRoads } = resolveClosedRoads(input);
  const hazardNodes = resolveHazardNodes(input);
  const safePoints = evaluateSafePoints(hazardNodes, buildRefugeData({ ...input.scenario.refugeOccupancy, ...input.occupancyOverrides }));
  const shared: SharedPlanFields = {
    start: input.start, mode: input.mode, safePoints, hazardNodes, closedRoads, computedAt: input.nowMs,
  };
  const dataWarnings = unknownRoads.map((id) => `Road "${id}" is not on the map, so its closure was ignored.`);
  const { start, mode } = input;

  if (start === null) {
    return withoutRoute(shared, "no-start", "Select your current location on the map.", dataWarnings);
  }

  const hazard = new Set<GraphNodeId>(hazardNodes);
  const query: RouteQuery = {
    graph: buildGraph(closedRoads),
    start,
    targets: new Set(safePoints.filter((point) => point.safe).map((point) => point.id)),
    hazardNodes: hazard,
    compareDestinations: createDestinationComparator(safePoints),
  };
  const primary = findNearestSafeRoute(query);

  if (primary === null) {
    const urgent = hazard.has(start) ? [`You are inside the active hazard zone at ${start}.`] : [];
    return withoutRoute(shared, "no-route", NO_ROUTE_MESSAGE, [...urgent, ...dataWarnings]);
  }

  const alreadySafe = primary.destination === start;
  const otherSafePoints = new Set([...query.targets].filter((id) => id !== start));
  // Already safe: staying put beats any congestion score, so no recommendation search.
  const choice = alreadySafe
    ? { route: primary, reason: `You are at a safe point (${start}, ${elevations[start]} m). Stay here.` }
    : recommendRoute(query, primary, mode, safePoints);
  // A backup must not end at a full refuge (it may still pass through one).
  const backup = alreadySafe
    ? findNearestSafeRoute({ ...query, targets: backupTargets(otherSafePoints, safePoints) })
    : findAlternativeRoute({ ...query, targets: backupTargets(query.targets, safePoints) }, choice.route);
  const levels = congestionLevels(safePoints);
  const nearest = toRoute(primary, mode, safePoints, hazard, levels);
  const tieBreak = alreadySafe ? null : explainTieBreak(query, choice.route, primary, mode, safePoints);

  return {
    ...shared,
    status: alreadySafe ? "already-safe" : "route-found",
    nearest,
    recommended: choice.route === primary ? nearest : toRoute(choice.route, mode, safePoints, hazard, levels),
    recommendationReason: tieBreak ? `${choice.reason} ${tieBreak}` : choice.reason,
    ...(tieBreak ? { tieBreak } : {}),
    alternative: backup && toRoute(backup, mode, safePoints, hazard, levels),
    warnings: [...routeWarnings(start, choice.route, backup, hazard), ...dataWarnings],
  };
}
