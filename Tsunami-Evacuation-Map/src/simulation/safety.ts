/**
 * Decides which points are safe, with a plain-language reason for each.
 *
 * Rule from the handout: a point is safe only if it is a designated point (A–P), is at least
 * 20 m above sea level, AND is not inside an active hazard zone. Junctions are road crossings,
 * not places to shelter, so they never appear in the result.
 */
import { SAMPLE_BASELINE_OCCUPANCY, SAMPLE_CAPACITY } from "../data/congestion";
import { elevations, SAFE_ELEVATION_METRES } from "../data/ElevationData";
import { nodes } from "../data/GraphData";
import { congestionLevel, type CongestionLevel } from "./congestion";
import { isPointId } from "./graph";
import type { NodeId, Refuge } from "./types";

/** Safety verdict for one point A–P, with the reason shown to the user. */
export interface SafePointStatus {
  id: NodeId;
  elevation: number;
  safe: boolean;
  reason: string;
  occupancy: number;
  capacity: number;
  congestion: CongestionLevel;
}

/**
 * Builds the refuge table for A–P from the provided elevations and our sample congestion data.
 * `occupancyOverrides` (a scenario's `refugeOccupancy`) replaces the baseline for the points it
 * lists. Only nodes flagged `isRefuge` are included, which is what keeps junctions out. O(V).
 */
export function buildRefugeData(occupancyOverrides: Partial<Record<NodeId, number>> = {}): Refuge[] {
  return nodes
    .filter((node) => node.isRefuge)
    .map((node) => node.id)
    .filter(isPointId)
    .map((id) => ({
      id,
      elevation: elevations[id],
      capacity: SAMPLE_CAPACITY[id],
      occupancy: occupancyOverrides[id] ?? SAMPLE_BASELINE_OCCUPANCY[id],
    }));
}

/**
 * Explains the verdict for one point. The hazard zone is reported first because it is the more
 * urgent fact: a flooded point is unsafe whatever its elevation.
 */
function safetyReason(elevation: number, inHazardZone: boolean): string {
  if (inHazardZone) return "Unsafe: inside the active hazard zone";
  if (elevation < SAFE_ELEVATION_METRES) {
    return `Unsafe: ${elevation} m is below the ${SAFE_ELEVATION_METRES} m minimum`;
  }
  return `Safe: ${elevation} m, outside hazard zone`;
}

/**
 * Evaluates every refuge against the elevation rule and the active hazard zone.
 * `hazardNodes` is the scenario's flooded points plus any added by live updates.
 * Returns one status per refuge, in the order given. O(V).
 */
export function evaluateSafePoints(
  hazardNodes: readonly NodeId[],
  refugeData: readonly Refuge[],
): SafePointStatus[] {
  const hazard = new Set<NodeId>(hazardNodes);
  return refugeData.map((refuge) => {
    const inHazardZone = hazard.has(refuge.id);
    return {
      id: refuge.id,
      elevation: refuge.elevation,
      safe: refuge.elevation >= SAFE_ELEVATION_METRES && !inHazardZone,
      reason: safetyReason(refuge.elevation, inHazardZone),
      occupancy: refuge.occupancy,
      capacity: refuge.capacity,
      congestion: congestionLevel(refuge.occupancy, refuge.capacity),
    };
  });
}
