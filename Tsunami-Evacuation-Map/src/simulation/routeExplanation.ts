/**
 * Plain-language notes that keep "low ground" and "flooded" apart in the route card.
 *
 * A point below 20 m is not a safe DESTINATION, but it is not flooded either: only points inside the
 * active hazard zone are. A route such as P-O-L in normal conditions crosses low ground while
 * avoiding every flooded point, and the wording here says exactly that so the two never read as a
 * contradiction. Pure functions of the plan; the UI only prints the strings.
 */
import { SAFE_ELEVATION_METRES } from "../data/ElevationData";
import { formatDistance } from "./directions";
import type { EvacuationPlan, Route } from "./plan";

/** How the recommended route relates to flooding and low ground. */
export interface RouteSafetyNote {
  /** False only when the route has to enter the active hazard zone. */
  avoidsFlooding: boolean;
  /** e.g. "No flooding reported on this route; passes low ground (O, 6 m), so keep moving." */
  text: string;
}

/** "O, 6 m": a point with its elevation, as shown in the notes. */
function withElevation(plan: EvacuationPlan, id: string): string {
  return `${id}, ${plan.safePoints.find((point) => point.id === id)?.elevation} m`;
}

/**
 * Lettered points strictly between the start and the destination that are below the safe elevation
 * and not flooded. Junctions have no elevation and are skipped; flooded points are reported as
 * hazard, never as low ground.
 */
function lowGroundOn(plan: EvacuationPlan, route: Route): string[] {
  const hazard = new Set<string>(plan.hazardNodes);
  return route.path
    .slice(1, -1)
    .filter((id) => !hazard.has(id))
    .filter((id) => plan.safePoints.some((point) => point.id === id && point.elevation < SAFE_ELEVATION_METRES));
}

/**
 * The top line of the route card when the user stands below 20 m but outside the flood zone:
 * "You are on low ground (3 m). Head to L, 25 m." Returns null when it does not apply (no route,
 * start high enough, or start flooded, where the more urgent "Leave now" warning is shown instead).
 */
export function lowGroundNotice(plan: EvacuationPlan): string | null {
  const route = plan.recommended;
  const here = plan.safePoints.find((point) => point.id === plan.start);
  if (plan.status !== "route-found" || !route || !here) return null;
  if (here.elevation >= SAFE_ELEVATION_METRES || plan.hazardNodes.includes(here.id)) return null;
  return `You are on low ground (${here.elevation} m). Head to ${withElevation(plan, route.destination)}.`;
}

/**
 * How a route that stays out of the hazard zone is described. When the start itself is flooded,
 * "avoids every flooded point" would be false (the person is standing in one), so it says the
 * route is clear once they leave.
 */
function avoidanceText(plan: EvacuationPlan): string {
  if (plan.hazardNodes.length === 0) return "No flooding reported on this route";
  const startFlooded = plan.start !== null && plan.hazardNodes.includes(plan.start);
  return startFlooded ? `Avoids flooded points after you leave ${plan.start}` : "Avoids every flooded point";
}

/**
 * One sentence on flooding and low ground along the recommended route, for "Why this route?".
 * Returns null when there is no route to explain. O(path length × points).
 */
export function routeSafetyNote(plan: EvacuationPlan): RouteSafetyNote | null {
  const route = plan.recommended;
  if (plan.status !== "route-found" || !route) return null;
  const flooded = route.path.slice(1).filter((id) => plan.hazardNodes.some((node) => node === id));
  const low = lowGroundOn(plan, route).map((id) => withElevation(plan, id));
  const lowGround = low.length > 0 ? `; passes low ground (${low.join("; ")}), so keep moving` : "";
  if (route.passesThroughHazard) {
    return { avoidsFlooding: false, text: `Passes through the flood zone (${flooded.join(", ")}): do not stop there${lowGround}.` };
  }
  return { avoidsFlooding: true, text: `${avoidanceText(plan)}${lowGround}.` };
}

/**
 * The calm message shown if part of the screen crashes: the last answer the plan gave, so the
 * person still knows where to go while they reload. Reads only plain plan fields, so it cannot
 * fail the way a crashed component did.
 */
export function crashFallbackMessage(plan: EvacuationPlan): string {
  const route = plan.status === "route-found" ? plan.recommended : null;
  if (!route) return "Something went wrong.";
  return `Something went wrong. Your last route: Go to ${route.destination}, ${formatDistance(route.distance)}.`;
}
