/**
 * What the alternative-route card says beyond the route itself: how much longer the backup is than
 * the main route, and a warning when it has to cross the hazard zone.
 *
 * Kept out of the React component so the wording is unit-tested, and out of `plan.ts` so the plan
 * contract does not grow: everything here is derived from an existing `EvacuationPlan`.
 */
import { DISTANCE_EPSILON } from "./constants";
import { formatDistance } from "./directions";
import type { EvacuationPlan, Route } from "./plan";

/** The two extra lines of the alternative card. */
export interface AlternativeSummary {
  comparison: string; // "+6 units, 3x longer" / "same distance" / "1 unit shorter"
  hazardWarning: string | null; // null when the alternative stays out of the hazard zone
}

const RATIO_DECIMALS = 1;
/** Map distances have at most one decimal; rounding hides floating-point noise such as 1.4999. */
const DISTANCE_DECIMALS = 2;

/** Rounds to a fixed number of decimals and drops trailing zeros (3 stays 3, 1.75 becomes 1.8). */
function round(value: number, decimals: number): number {
  return Number(value.toFixed(decimals));
}

/**
 * Compares the backup with the main route by distance. The backup is usually longer; it is shorter
 * only when congestion moved the recommendation past the nearest point, which then becomes the backup.
 */
function compareDistances(main: Route, alternative: Route): string {
  const extra = round(alternative.distance - main.distance, DISTANCE_DECIMALS);
  if (Math.abs(extra) <= DISTANCE_EPSILON) return "same distance";
  if (extra < 0) return `${formatDistance(-extra)} shorter`;
  return `+${formatDistance(extra)}, ${round(alternative.distance / main.distance, RATIO_DECIMALS)}x longer`;
}

/** Warning naming the hazard-zone points the alternative enters after the start, or null if none. */
function hazardWarning(alternative: Route, hazardNodes: readonly string[]): string | null {
  if (!alternative.passesThroughHazard) return null;
  const hazard = new Set(hazardNodes);
  const entered = alternative.path.slice(1).filter((node) => hazard.has(node));
  return `This route passes through the hazard zone (${entered.join(", ")}): keep moving and do not stop there.`;
}

/**
 * The comparison line and optional hazard warning for the alternative route. Returns null when
 * there is no main route to compare with (no start, no route, already safe) or no alternative.
 * O(length of the alternative path).
 */
export function summarizeAlternative(plan: EvacuationPlan): AlternativeSummary | null {
  const { recommended: main, alternative } = plan;
  if (plan.status !== "route-found" || !main || !alternative) return null;
  return {
    comparison: compareDistances(main, alternative),
    hazardWarning: hazardWarning(alternative, plan.hazardNodes),
  };
}
