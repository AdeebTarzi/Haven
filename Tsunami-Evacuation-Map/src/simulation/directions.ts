/**
 * Turns a route into step-by-step instructions a person can follow.
 *
 * One step per road, so the UI can highlight a step together with its road. Junctions have no
 * letter on the map, so they are named by the points they lie between ("the crossing between E and
 * F", see placeNames.ts) and described as crossings to continue through, never as places to stop. The arrival sentence is appended to the last step rather than added as a separate step,
 * which keeps "one step = one road" true for every step.
 */
import { isPointId } from "./graph";
import { placeName } from "./placeNames";
import type { FoundRoute } from "./routing";
import { formatDuration, travelTimeHours, type TravelMode } from "./travelTime";
import type { GraphNodeId } from "./types";

/** One leg of a route, from one graph node to the next, with a human-readable instruction. */
export interface RouteStep {
  from: GraphNodeId;
  to: GraphNodeId;
  roadId: string;
  distance: number; // length of this road
  cumulativeDistance: number; // distance travelled from the start once this step is done
  instruction: string;
}

/** What the wording depends on besides the route itself. */
export interface DirectionsContext {
  mode: TravelMode;
  destinationElevation: number;
  hazardNodes: ReadonlySet<GraphNodeId>;
}

/** Formats a map distance with the right plural, e.g. "1 unit", "1.5 units". */
export function formatDistance(distance: number): string {
  return `${distance} ${distance === 1 ? "unit" : "units"}`;
}

/** How a step begins, depending on where it starts from. */
function departure(from: GraphNodeId, isFirstStep: boolean, hazardNodes: ReadonlySet<GraphNodeId>): string {
  if (isFirstStep) return `From ${from}, take the road`;
  if (!isPointId(from)) return `Continue through ${placeName(from)}`;
  // A lettered point in the middle of a route is not the destination: it is low ground, flooded,
  // or a full refuge the recommendation is routing past. Say so, so nobody stops there.
  if (hazardNodes.has(from)) return `Do not stop at ${from} (inside the hazard zone). Continue`;
  return `Pass ${from} and continue`;
}

/** Where a step leads: a lettered point, or a crossing named by the points it lies between. */
function heading(to: GraphNodeId): string {
  return `to ${placeName(to)}`;
}

/**
 * Builds the steps for a route: one per road, each with its own distance, the running total and
 * an instruction that includes the travel time for the chosen mode. A zero-length route (the
 * start is already safe) has no steps. O(L) for a route of L roads.
 */
export function buildSteps(
  route: Pick<FoundRoute, "destination" | "path" | "roadIds" | "legDistances">,
  context: DirectionsContext,
): RouteStep[] {
  const steps: RouteStep[] = [];
  let cumulativeDistance = 0;
  route.roadIds.forEach((roadId, index) => {
    const from = route.path[index];
    const to = route.path[index + 1];
    const distance = route.legDistances[index];
    if (from === undefined || to === undefined || distance === undefined) return;

    cumulativeDistance += distance;
    const time = formatDuration(travelTimeHours(distance, context.mode));
    const leg = `${departure(from, index === 0, context.hazardNodes)} ${heading(to)}`;
    const isLastStep = index === route.roadIds.length - 1;
    const arrival = isLastStep
      ? ` Arrive at ${route.destination}, safe point at ${context.destinationElevation} m elevation.`
      : "";
    steps.push({
      from,
      to,
      roadId,
      distance,
      cumulativeDistance,
      instruction: `${leg} (${formatDistance(distance)}, about ${time} ${context.mode}).${arrival}`,
    });
  });
  return steps;
}
