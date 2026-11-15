/**
 * OUR OWN ILLUSTRATIVE SAMPLE DATA. The organizers provide no congestion data, so these numbers
 * are invented for the demo and are not measurements.
 *
 * Assumptions:
 * - `capacity` is how many people a point can shelter. Larger, higher sites are given more room.
 * - `occupancy` is how many people are already there before the evacuation starts. A scenario can
 *   override it per point through `Scenario.refugeOccupancy`.
 * - Congestion is the ratio occupancy / capacity, split into three levels by the thresholds below.
 */
import type { CongestionLevel } from "../simulation/congestion";
import type { TravelMode } from "../simulation/travelTime";
import type { NodeId } from "../simulation/types";

/** Sample shelter capacity (people) for each point. */
export const SAMPLE_CAPACITY: Record<NodeId, number> = {
  A: 400,
  B: 150,
  C: 600,
  D: 300,
  E: 500,
  F: 150,
  G: 800,
  H: 300,
  I: 100,
  J: 100,
  K: 500,
  L: 400,
  M: 150,
  N: 100,
  O: 100,
  P: 100,
};

/** Sample number of people already at each point when no scenario overrides it. */
export const SAMPLE_BASELINE_OCCUPANCY: Record<NodeId, number> = {
  A: 80,
  B: 30,
  C: 150,
  D: 60,
  E: 100,
  F: 45,
  G: 200,
  H: 180, // 60%: by default every start goes to its nearest point; the demo slider pushes it higher
  I: 10,
  J: 20,
  K: 275,
  L: 120,
  M: 30,
  N: 20,
  O: 25,
  P: 15,
};

/** At or above this share of capacity a point counts as "medium" congestion. */
export const MEDIUM_CONGESTION_RATIO = 0.5;

/** At or above this share of capacity a point counts as "high" congestion. */
export const HIGH_CONGESTION_RATIO = 0.8;

/**
 * At or above this share of capacity a refuge is "crowded": arriving people may queue or be redirected,
 * so the recommendation adds `CROWDING_PENALTY_UNITS` to its score. Same line as "high" congestion.
 */
export const CROWDED_RATIO = HIGH_CONGESTION_RATIO;

/** At or above this share a refuge is full and is never recommended (it can still be the nearest). */
export const FULL_RATIO = 1;

/**
 * Extra distance-equivalent units charged for a crowded refuge. Assumption: being turned away from
 * a crowded refuge costs about as much as two extra map units of travel. 2 is an illustrative value.
 */
export const CROWDING_PENALTY_UNITS = 2;

/**
 * Travel-time multiplier for a road, by travel mode and by the congestion of the busiest refuge at
 * either end of it. Assumption: traffic queues build on roads leading into busy refuges. Cars are
 * slowed much more than pedestrians, who can pass a queue of stopped cars on foot.
 */
export const ROAD_TIME_MULTIPLIER: Record<TravelMode, Record<CongestionLevel, number>> = {
  walking: { low: 1, medium: 1.05, high: 1.1 },
  driving: { low: 1, medium: 1.2, high: 1.5 },
};

/** The congestion assumptions in plain language, for the UI and README. */
export const ASSUMPTIONS: readonly string[] = [
  "Congestion data is our own SAMPLE data. The organizers provided none, so the numbers are illustrative only.",
  "Each point has a sample capacity and current occupancy; congestion is occupancy / capacity (low < 50%, medium < 80%, high ≥ 80%).",
  "Roads leading into a busy refuge are slower: driving ×1.2 (medium) or ×1.5 (high), walking ×1.05 or ×1.1.",
  `A refuge 80% full or more costs ${CROWDING_PENALTY_UNITS} extra distance units in the recommendation (queues, being redirected).`,
  "A refuge at 100% is never recommended. The nearest safe point by route distance is always shown regardless.",
];
