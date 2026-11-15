/**
 * Road network as an adjacency list, plus the single place where road ids are normalized.
 *
 * The provided data stores each road once ("L-N"), but roads are bidirectional and a closure may
 * arrive written either way ("N-L"). Every comparison of road ids in the app goes through
 * `normalizeRoadId`, so a reversed id can never silently fail to close a road.
 */
import { edges, nodes } from "../data/GraphData";
import type { Edge, GraphNodeId, NodeId } from "./types";

/** One outgoing road from a node. */
export interface Neighbour {
  to: GraphNodeId;
  roadId: string; // canonical id, exactly as stored in GraphData
  distance: number;
}

/** Adjacency list: every node maps to the roads leaving it. Nodes with no open road map to []. */
export type Graph = ReadonlyMap<GraphNodeId, readonly Neighbour[]>;

const ROAD_ID_SEPARATOR = "-";

/** Direction-independent key for a road id: endpoints upper-cased, trimmed and sorted. */
function endpointKey(roadId: string): string {
  return roadId
    .split(ROAD_ID_SEPARATOR)
    .map((endpoint) => endpoint.trim().toUpperCase())
    .sort()
    .join(ROAD_ID_SEPARATOR);
}

/** Built once at module load: direction-independent key -> the id used in GraphData. */
const CANONICAL_ROAD_IDS: ReadonlyMap<string, string> = new Map(
  edges.map((edge) => [endpointKey(edge.id), edge.id]),
);

/**
 * Returns the canonical id of a road, whichever direction (or letter case) it was written in.
 * "N-L", "l-n" and "L-N" all give "L-N", the id stored in GraphData, so the UI can match it
 * against `edge.id` directly. Unknown roads give a sorted key, so two spellings still compare equal.
 * O(1): the id has two short endpoints.
 */
export function normalizeRoadId(roadId: string): string {
  const key = endpointKey(roadId);
  return CANONICAL_ROAD_IDS.get(key) ?? key;
}

/** True if the id (in either direction) names a road that exists on the map. */
export function isKnownRoad(roadId: string): boolean {
  return CANONICAL_ROAD_IDS.has(endpointKey(roadId));
}

/**
 * Builds an adjacency list from a list of bidirectional roads. Each road is added in both
 * directions. Every id in `nodeIds` gets an entry, so isolated nodes are still valid starts.
 * O(V + E).
 */
export function buildAdjacency(nodeIds: readonly GraphNodeId[], roads: readonly Edge[]): Graph {
  const adjacency = new Map<GraphNodeId, Neighbour[]>();
  for (const id of nodeIds) adjacency.set(id, []);
  for (const road of roads) {
    adjacency.get(road.from)?.push({ to: road.to, roadId: road.id, distance: road.weight });
    adjacency.get(road.to)?.push({ to: road.from, roadId: road.id, distance: road.weight });
  }
  return adjacency;
}

/** The full network with every road open. Built once; never mutated. */
const FULL_GRAPH: Graph = buildAdjacency(
  nodes.map((node) => node.id),
  edges,
);

/** Ids of the selectable points A–P (the nodes flagged `isRefuge`); junctions are excluded. */
const POINT_IDS: ReadonlySet<GraphNodeId> = new Set(
  nodes.filter((node) => node.isRefuge).map((node) => node.id),
);

/** Type guard: true for points A–P, false for junctions J1–J4. Junctions are never destinations. */
export function isPointId(id: GraphNodeId): id is NodeId {
  return POINT_IDS.has(id);
}

/**
 * Returns a copy of `graph` without the given roads. Ids are normalized first, so "E-C" removes
 * the road stored as "C-E". The input graph is not modified. O(V + E).
 */
export function removeRoads(graph: Graph, roadIds: readonly string[]): Graph {
  if (roadIds.length === 0) return graph;
  const closed = new Set(roadIds.map(normalizeRoadId));
  const open = new Map<GraphNodeId, readonly Neighbour[]>();
  for (const [id, neighbours] of graph) {
    open.set(
      id,
      neighbours.filter((neighbour) => !closed.has(neighbour.roadId)),
    );
  }
  return open;
}

/**
 * The road network with the given roads closed (in either direction). The full adjacency list is
 * built once at module load, so each call only filters it. O(V + E).
 */
export function buildGraph(closedRoads: readonly string[]): Graph {
  return removeRoads(FULL_GRAPH, closedRoads);
}
