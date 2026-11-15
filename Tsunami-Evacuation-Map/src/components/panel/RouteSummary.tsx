/**
 * The top of the route card: answers "where do I go?" in its first line, for every plan status.
 * The destination is the largest text on the page; distance and travel time follow as two separate
 * figures (they are scored separately and must both read from the back of a room).
 */
import { DRIVING_SPEED_UNITS_PER_HOUR, WALKING_SPEED_UNITS_PER_HOUR } from "../../data/Assumptions";
import type { EvacuationPlan, TravelMode } from "../../simulation/plan";
import { lowGroundNotice } from "../../simulation/routeExplanation";
import { formatDistance, formatDuration, routeSummary } from "./format";
import NearestComparison from "./NearestComparison";

interface RouteSummaryProps {
  plan: EvacuationPlan;
  mode: TravelMode;
}

const SPEED_UNITS_PER_HOUR: Record<TravelMode, number> = {
  walking: WALKING_SPEED_UNITS_PER_HOUR,
  driving: DRIVING_SPEED_UNITS_PER_HOUR,
};

/*
 * The no-route card says the same thing as NO_ROUTE_MESSAGE (the alert, the spoken summary and the
 * screen-reader announcement), split into a short headline and one action per line: as a single
 * headline-sized sentence it filled the card and the instruction was lost in it.
 */
const NO_ROUTE_HEADLINE = "No safe route";
const NO_ROUTE_ACTIONS: readonly string[] = [
  "Go to the upper floor of the tallest sturdy building nearby.",
  "Call 911.",
];

/** Elevation of a point from the plan's safety table (the plan is the only source of truth). */
function elevationOf(plan: EvacuationPlan, id: string | null): number | undefined {
  return plan.safePoints.find((p) => p.id === id)?.elevation;
}

/**
 * "at 0.3 units/h (organizers' speeds; schematic map)". Ten hours on foot looks like a bug unless
 * the speed that produced it is on screen, so it is stated right under the time.
 */
function speedNote(mode: TravelMode): string {
  const speed = SPEED_UNITS_PER_HOUR[mode];
  return `at ${speed} ${speed === 1 ? "unit" : "units"}/h (organizers' speeds; schematic map)`;
}

/** Headline, distance and time; or the empty / already-safe / no-route message. */
function RouteSummary({ plan, mode }: RouteSummaryProps) {
  const route = plan.recommended;

  if (plan.status === "no-start") {
    return <p className="route-empty">Click your location on the map to get your evacuation route.</p>;
  }
  if (plan.status === "no-route") {
    return (
      <div>
        <p className="route-headline route-none">
          <span aria-hidden="true">⚠ </span>{NO_ROUTE_HEADLINE}
        </p>
        {NO_ROUTE_ACTIONS.map((action) => (
          <p key={action} className="route-none-action">{action}</p>
        ))}
      </div>
    );
  }
  if (plan.status === "already-safe" || !route) {
    const here = route ? elevationOf(plan, route.destination) : undefined;
    return (
      <div>
        <p className="route-headline route-safe">
          <span aria-hidden="true">✓ </span>You're at a safe point{here !== undefined ? ` (${here} m)` : ""}. Stay here.
        </p>
        {plan.alternative && (
          <p className="route-sub">
            If you must move: nearest other safe point is {plan.alternative.destination} (
            <span className="num">{routeSummary(plan.alternative, mode)}</span>).
          </p>
        )}
      </div>
    );
  }

  const congested = formatDuration(route.congestedTravelTimeHours);
  const differs = plan.nearest !== null && plan.nearest.destination !== route.destination;
  return (
    <div>
      {lowGroundNotice(plan) !== null && (
        <p className="route-low-ground">
          <span aria-hidden="true">▲ </span>You're on low ground (<span className="num">{elevationOf(plan, plan.start)} m</span>)
        </p>
      )}
      <h2 id="destination" className="route-headline">
        Go to {route.destination}
        {differs && <span className="route-headline-tag"> less crowded</span>}
      </h2>
      <div className="route-figures">
        <p id="route-distance" className="route-figure num">{formatDistance(route.distance)}</p>
        <p id="travel-time" className="route-figure num">
          {formatDuration(route.travelTimeHours)} <span className="route-figure-mode">{mode}</span>
        </p>
      </div>
      <p className="route-speed num">{speedNote(mode)}</p>
      <p id="destination-elevation" className="route-elevation">
        <span aria-hidden="true">✓ </span>Safe point · <span className="num">{elevationOf(plan, route.destination)} m</span>
      </p>
      {congested !== formatDuration(route.travelTimeHours) && (
        <p className="route-congested">
          About <span className="num">{congested}</span> with congestion on the roads into {route.destination} (sample data)
        </p>
      )}
      {differs && <NearestComparison plan={plan} />}
    </div>
  );
}

export default RouteSummary;
