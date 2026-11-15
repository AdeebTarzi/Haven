/**
 * Route finding: nearest safe point, hazard avoidance, and an alternative route.
 *
 * NEAREST SAFE POINT IN ONE SEARCH. The naive approach runs Dijkstra once per safe point and keeps
 * the smallest result (8 searches). Instead we run Dijkstra ONCE from the start and stop at the
 * first safe point that leaves the priority queue. Dijkstra settles nodes in increasing order of
 * distance, so the first safe point settled is the nearest one. This is the "super-sink" trick:
 * it is the same as adding one imaginary node joined to every safe point by a zero-length road and
 * asking for the shortest path to that node.
 *
 * Complexity: O((V + E) log V) with the binary heap. For this map V = 20 and E = 30.
 */
import { DISTANCE_EPSILON } from "./constants";
import { occupancyRatio } from "./congestion";
import { isPointId, removeRoads, type Graph } from "./graph";
import { MinHeap } from "./minHeap";
import type { SafePointStatus } from "./safety";
import type { GraphNodeId, NodeId } from "./types";

/** A route as the search finds it, before travel time and instructions are added. */
export interface FoundRoute {
  destination: NodeId;
  path: GraphNodeId[]; // start first, destination last
  roadIds: string[]; // canonical id of each road, in travel order
  legDistances: number[]; // distance of each road, in travel order
  distance: number;
  passesThroughHazard: boolean; // true if any node after the start is inside the hazard zone
}

/** Everything a search needs. The graph already has closed roads removed. */
export interface RouteQuery {
  graph: Graph;
  start: NodeId;
  targets: ReadonlySet<NodeId>; // the safe points
  hazardNodes: ReadonlySet<GraphNodeId>;
  /** Orders equally distant destinations: negative if `a` is the better choice. */
  compareDestinations: (a: NodeId, b: NodeId) => number;
}

/** Best known way to reach a node so far. `via` is null for the start. */
interface Label {
  distance: number;
  roads: number;
  via: { from: GraphNodeId; roadId: string; distance: number } | null;
}

interface QueueEntry {
  node: GraphNodeId;
  distance: number;
  roads: number;
}

/**
 * Tie-break for destinations at the same route distance: higher elevation first (more margin
 * above the water), then the less crowded point, then alphabetical so the answer never depends
 * on data order. Example: from B, C and A are both 1.5 away; C (60 m) beats A (45 m).
 */
export function createDestinationComparator(
  points: readonly SafePointStatus[],
): (a: NodeId, b: NodeId) => number {
  const byId = new Map(points.map((point) => [point.id, point]));
  const elevation = (id: NodeId) => byId.get(id)?.elevation ?? 0;
  const crowding = (id: NodeId) => {
    const point = byId.get(id);
    return point ? occupancyRatio(point.occupancy, point.capacity) : Number.POSITIVE_INFINITY;
  };
  return (a, b) => elevation(b) - elevation(a) || crowding(a) - crowding(b) || a.localeCompare(b);
}

/** Queue order: shortest distance first; among equal distances, the path with fewer roads. */
function compareEntries(a: QueueEntry, b: QueueEntry): number {
  return a.distance - b.distance || a.roads - b.roads;
}

/** True if reaching a node with this distance and road count beats its current label. */
function improves(distance: number, roads: number, current: Label | undefined): boolean {
  if (current === undefined) return true;
  if (distance < current.distance - DISTANCE_EPSILON) return true;
  return Math.abs(distance - current.distance) <= DISTANCE_EPSILON && roads < current.roads;
}

/** Rebuilds the route to `destination` by walking the `via` links back to the start. */
function tracePath(
  destination: NodeId,
  labels: ReadonlyMap<GraphNodeId, Label>,
  hazardNodes: ReadonlySet<GraphNodeId>,
): FoundRoute {
  const path: GraphNodeId[] = [destination];
  const roadIds: string[] = [];
  const legDistances: number[] = [];
  for (let via = labels.get(destination)?.via; via; via = labels.get(via.from)?.via) {
    path.push(via.from);
    roadIds.push(via.roadId);
    legDistances.push(via.distance);
  }
  path.reverse();
  roadIds.reverse();
  legDistances.reverse();
  return {
    destination,
    path,
    roadIds,
    legDistances,
    distance: labels.get(destination)?.distance ?? 0,
    passesThroughHazard: path.slice(1).some((node) => hazardNodes.has(node)),
  };
}

/**
 * One multi-target Dijkstra pass. Returns the best route to the nearest target, or null if no
 * target is reachable. With `allowHazard` false, roads into hazard-zone nodes are not taken (the
 * start is exempt because we never "enter" it).
 *
 * Details that matter:
 * - Labels are ordered by (distance, number of roads), so among equally short paths to a node the
 *   one with fewer roads wins, which gives the simplest directions.
 * - After the first target is settled the loop keeps going only while the queue holds nodes at
 *   that same distance, so every tied target is collected and the tie-break can choose.
 * - A settled target is not expanded: in the nearest search nobody walks past a safe point to
 *   reach another. (The congestion recommendation searches for ONE target at a time, so its route
 *   may pass a safe point that is full, e.g. I-G-J3-H when G is full.)
 * - Stale queue entries (a node already settled by a better path) are skipped instead of being
 *   updated in place; this "lazy deletion" keeps the heap simple.
 */
function searchNearest(query: RouteQuery, allowHazard: boolean): FoundRoute | null {
  const { graph, start, targets, hazardNodes } = query;
  const labels = new Map<GraphNodeId, Label>([[start, { distance: 0, roads: 0, via: null }]]);
  const settled = new Set<GraphNodeId>();
  const queue = new MinHeap<QueueEntry>(compareEntries);
  queue.push({ node: start, distance: 0, roads: 0 });

  const nearestTargets: NodeId[] = [];
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (let entry = queue.pop(); entry !== undefined; entry = queue.pop()) {
    if (settled.has(entry.node)) continue;
    if (entry.distance > nearestDistance + DISTANCE_EPSILON) break;
    settled.add(entry.node);

    if (isPointId(entry.node) && targets.has(entry.node)) {
      nearestTargets.push(entry.node);
      nearestDistance = Math.min(nearestDistance, entry.distance);
      continue;
    }
    for (const neighbour of graph.get(entry.node) ?? []) {
      if (settled.has(neighbour.to)) continue;
      if (!allowHazard && hazardNodes.has(neighbour.to)) continue;
      const distance = entry.distance + neighbour.distance;
      const roads = entry.roads + 1;
      if (!improves(distance, roads, labels.get(neighbour.to))) continue;
      labels.set(neighbour.to, {
        distance,
        roads,
        via: { from: entry.node, roadId: neighbour.roadId, distance: neighbour.distance },
      });
      queue.push({ node: neighbour.to, distance, roads });
    }
  }

  const destination = [...nearestTargets].sort(query.compareDestinations)[0];
  return destination === undefined ? null : tracePath(destination, labels, hazardNodes);
}

/**
 * Finds the route to the nearest safe point by route distance.
 *
 * Design decision: first look for a route that never enters the hazard zone, even if it is longer.
 * Only if none exists (for example starting at P when N and O are flooded) fall back to the plain
 * shortest route, flagged with `passesThroughHazard` so the UI can warn. A start that is itself a
 * target gives a zero-length route to itself. At most two passes: O((V + E) log V).
 */
export function findNearestSafeRoute(query: RouteQuery): FoundRoute | null {
  return searchNearest(query, false) ?? searchNearest(query, true);
}

/** Orders two routes: hazard-free first, then shorter, then better destination, then simpler path. */
function compareRoutes(a: FoundRoute, b: FoundRoute, query: RouteQuery): number {
  const distanceGap = a.distance - b.distance;
  return (
    Number(a.passesThroughHazard) - Number(b.passesThroughHazard) ||
    (Math.abs(distanceGap) > DISTANCE_EPSILON ? distanceGap : 0) ||
    query.compareDestinations(a.destination, b.destination) ||
    a.roadIds.length - b.roadIds.length ||
    a.path.join().localeCompare(b.path.join())
  );
}

/**
 * Finds the best route that differs from `primary`: the backup to use if the primary is blocked.
 * It may lead to a different safe point.
 *
 * Method: close each road of the primary in turn, rerun the nearest-safe-point search, and keep
 * the best result. This is exact, not a heuristic: any route other than the primary must leave out
 * at least one of the primary's roads, so it is found by the rerun with that road closed. It gives
 * the same answer as Yen's algorithm for k = 2 with the same number of searches, in less code.
 * Each rerun applies the same hazard rule as the primary (avoid first, fall back only if needed),
 * and a hazard-free backup always ranks above one that crosses the hazard zone.
 *
 * Complexity: O(L (V + E) log V) where L is the number of roads on the primary (at most V - 1).
 */
export function findAlternativeRoute(query: RouteQuery, primary: FoundRoute): FoundRoute | null {
  let best: FoundRoute | null = null;
  for (const roadId of primary.roadIds) {
    const candidate = findNearestSafeRoute({ ...query, graph: removeRoads(query.graph, [roadId]) });
    if (candidate && (best === null || compareRoutes(candidate, best, query) < 0)) best = candidate;
  }
  return best;
}
