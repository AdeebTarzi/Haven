/**
 * "Why this destination, and why not that one?" answered from the plan, for the VoiceOS
 * `explain_route` tool. Four facts, in the order people ask about them: what the destination is,
 * why it beat the others (nearest versus recommended, crowding, and the tie-break between equally
 * distant points), how the route relates to flooding, and what the backup is.
 *
 * Nothing is decided here: every sentence is read from the `EvacuationPlan` or from the same
 * helpers the panel uses (`routeSafetyNote`, `summarizeAlternative`), so the explanation cannot
 * drift from the route on screen. Pure string building.
 */
import { summarizeAlternative } from "../simulation/alternativeSummary";
import { occupancyPercent } from "../simulation/congestion";
import { formatDistance } from "../simulation/directions";
import { NO_ROUTE_MESSAGE, type EvacuationPlan, type Route } from "../simulation/plan";
import { routeSafetyNote } from "../simulation/routeExplanation";
import { NO_START_PROMPT } from "./spokenSummary";

/** "H is a safe point at 40 m, 2 units away and 60% full." */
function destinationFacts(plan: EvacuationPlan, route: Route): string {
  const point = plan.safePoints.find((candidate) => candidate.id === route.destination);
  if (!point) return "";
  const percent = occupancyPercent(point.occupancy, point.capacity);
  return `${point.id} is a safe point at ${point.elevation} m, ${formatDistance(route.distance)} away and ${percent}% full.`;
}

/** The backup with how it compares to the main route, and its hazard warning if it has one. */
function backupFacts(plan: EvacuationPlan): string {
  const backup = plan.alternative;
  const summary = summarizeAlternative(plan);
  if (!backup || !summary) return "There is no backup route.";
  const sameDestination = backup.destination === plan.recommended?.destination;
  const where = sameDestination ? `${backup.destination} by another road` : backup.destination;
  const line = `If that route is blocked, the backup is ${where}, ${formatDistance(backup.distance)} (${summary.comparison}).`;
  return [line, summary.hazardWarning].filter(Boolean).join(" ");
}

/**
 * The explanation for the current plan. `recommendationReason` already carries nearest versus
 * recommended, the crowding reason and the tie-break, in that order, so it is used as is.
 */
export function explainRoute(plan: EvacuationPlan): string {
  const route = plan.recommended;
  if (plan.status === "no-start") return NO_START_PROMPT;
  if (plan.status === "no-route" || !route) {
    return `No open road leads from ${plan.start} to a safe point, so there is no destination to explain. ${NO_ROUTE_MESSAGE}`;
  }
  if (plan.status === "already-safe") {
    const other = plan.alternative;
    const backup = other ? `If it fills up or floods, the nearest other safe point is ${other.destination}, ${formatDistance(other.distance)} away.` : "";
    return [plan.recommendationReason, backup].filter(Boolean).join(" ");
  }
  return [destinationFacts(plan, route), plan.recommendationReason, routeSafetyNote(plan)?.text, backupFacts(plan)]
    .filter(Boolean)
    .join(" ");
}
