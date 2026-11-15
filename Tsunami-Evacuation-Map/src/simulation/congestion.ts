/**
 * Congestion model: how full a point is, how much that slows the roads into it, and how much a
 * crowded refuge counts against it in the congestion-aware recommendation.
 *
 * All numbers are our own illustrative sample data (see `data/congestion.ts` and its ASSUMPTIONS).
 * Scores are in "distance-equivalent units" so they compare directly with route distance:
 * dividing by the mode's speed turns them into hours.
 */
import {
  CROWDED_RATIO,
  CROWDING_PENALTY_UNITS,
  FULL_RATIO,
  HIGH_CONGESTION_RATIO,
  MEDIUM_CONGESTION_RATIO,
  ROAD_TIME_MULTIPLIER,
  SAMPLE_CAPACITY,
} from "../data/congestion";
import type { TravelMode } from "./travelTime";
import type { GraphNodeId, NodeId } from "./types";

export type CongestionLevel = "low" | "medium" | "high";

const LEVEL_RANK: Record<CongestionLevel, number> = { low: 0, medium: 1, high: 2 };
const PERCENT = 100;

/**
 * Share of capacity in use (0 = empty, 1 = full, above 1 = over capacity). A point with no
 * capacity cannot take anyone, so it counts as infinitely full rather than dividing by zero.
 */
export function occupancyRatio(occupancy: number, capacity: number): number {
  if (capacity <= 0) return Number.POSITIVE_INFINITY;
  return Math.max(0, occupancy) / capacity;
}

/** Classifies a point as low, medium or high congestion from its occupancy ratio. */
export function congestionLevel(occupancy: number, capacity: number): CongestionLevel {
  const ratio = occupancyRatio(occupancy, capacity);
  if (ratio >= HIGH_CONGESTION_RATIO) return "high";
  if (ratio >= MEDIUM_CONGESTION_RATIO) return "medium";
  return "low";
}

/** Occupancy as a whole percentage, for messages ("95%"). */
export function occupancyPercent(occupancy: number, capacity: number): number {
  return Math.round(occupancyRatio(occupancy, capacity) * PERCENT);
}

/**
 * People at `id` when it is `percent` full, using the sample capacity. Lets the UI drive an
 * occupancy slider in percent while the plan keeps working in people. Clamped to 0..100+.
 */
export function occupancyAtPercent(id: NodeId, percent: number): number {
  return Math.round((SAMPLE_CAPACITY[id] * Math.max(0, percent)) / PERCENT);
}

/** True once a refuge is at or over capacity: it is never recommended. */
export function isFull(occupancy: number, capacity: number): boolean {
  return occupancyRatio(occupancy, capacity) >= FULL_RATIO;
}

/** Extra distance-equivalent units for a refuge at or over the crowded line, i.e. "high" congestion (0 otherwise). */
export function crowdingPenaltyUnits(occupancy: number, capacity: number): number {
  return occupancyRatio(occupancy, capacity) >= CROWDED_RATIO ? CROWDING_PENALTY_UNITS : 0;
}

/** A road's congestion: that of the busier end. Junctions (no entry in `levels`) count as low. */
function roadLevel(
  from: GraphNodeId,
  to: GraphNodeId,
  levels: ReadonlyMap<GraphNodeId, CongestionLevel>,
): CongestionLevel {
  const a = levels.get(from) ?? "low";
  const b = levels.get(to) ?? "low";
  return LEVEL_RANK[a] >= LEVEL_RANK[b] ? a : b;
}

/**
 * Route distance with every road stretched by its congestion multiplier for this mode, e.g. F-H
 * (2 units, H high) counts as 3 when driving and 2.2 when walking. Divide by speed for hours.
 * `path` and `legDistances` come from the route search (legDistances[i] joins path[i], path[i+1]).
 * O(length of the path).
 */
export function congestedDistance(
  path: readonly GraphNodeId[],
  legDistances: readonly number[],
  mode: TravelMode,
  levels: ReadonlyMap<GraphNodeId, CongestionLevel>,
): number {
  return legDistances.reduce((total, leg, index) => {
    const from = path[index];
    const to = path[index + 1];
    if (from === undefined || to === undefined) return total;
    return total + leg * ROAD_TIME_MULTIPLIER[mode][roadLevel(from, to, levels)];
  }, 0);
}
