/**
 * Travel time for a route and how it is shown to the user.
 *
 * Handout rule: travel time = distance / speed, with the speeds in `data/Assumptions.tsx`
 * (walking 0.3 units per hour, driving 1 unit per hour). Distances are unitless map numbers.
 */
import { DRIVING_SPEED_UNITS_PER_HOUR, WALKING_SPEED_UNITS_PER_HOUR } from "../data/Assumptions";
import { MINUTES_PER_HOUR } from "./constants";

export type TravelMode = "walking" | "driving";

/** Speed for each mode. A lookup table so adding a mode (e.g. cycling) is a one-line change. */
const SPEED_UNITS_PER_HOUR: Record<TravelMode, number> = {
  walking: WALKING_SPEED_UNITS_PER_HOUR,
  driving: DRIVING_SPEED_UNITS_PER_HOUR,
};

/**
 * Hours needed to cover `distance` map units in the given mode.
 * Throws a RangeError for a negative or non-finite distance: that can only come from a bug
 * upstream, and a wrong evacuation time is worse than a visible failure.
 */
export function travelTimeHours(distance: number, mode: TravelMode): number {
  if (!Number.isFinite(distance) || distance < 0) {
    throw new RangeError(`Distance must be a non-negative number, got ${distance}`);
  }
  return distance / SPEED_UNITS_PER_HOUR[mode];
}

/**
 * Formats a duration as hours and minutes, e.g. 6.667 -> "6 h 40 min".
 * Rounds to whole minutes BEFORE splitting into hours and minutes, so floating-point noise
 * (1.5 / 0.3 = 5.000000000000001) cannot produce "4 h 60 min" or lose a minute.
 */
export function formatDuration(hours: number): string {
  const totalMinutes = Math.round(Math.max(0, hours) * MINUTES_PER_HOUR);
  const wholeHours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  return `${wholeHours} h ${totalMinutes % MINUTES_PER_HOUR} min`;
}
