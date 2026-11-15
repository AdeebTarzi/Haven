/**
 * Visually hidden live region that tells screen-reader users when the route changes.
 * Its text is derived from the plan, so it updates exactly when the answer changes.
 */
import { NO_ROUTE_MESSAGE, type EvacuationPlan, type TravelMode } from "../simulation/plan";
import { routeSummary } from "./panel/format";

/** One sentence describing the current plan. */
function announcement(plan: EvacuationPlan, mode: TravelMode): string {
  switch (plan.status) {
    case "no-start":
      return "";
    case "already-safe":
      return "You are at a safe point. Stay here.";
    case "no-route":
      return NO_ROUTE_MESSAGE;
    case "route-found":
      return plan.recommended
        ? `Route updated: go to ${plan.recommended.destination}, ${routeSummary(plan.recommended, mode)}.`
        : "";
  }
}

/** Renders the polite live region. */
function RouteAnnouncer({ plan, mode }: { plan: EvacuationPlan; mode: TravelMode }) {
  return (
    <p className="visually-hidden" aria-live="polite" aria-atomic="true">
      {announcement(plan, mode)}
    </p>
  );
}

export default RouteAnnouncer;
