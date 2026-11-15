/**
 * "Why this route?": the facts behind the recommendation, all read from the plan. Collapsed to
 * one row whose summary is the flooding / low-ground sentence from `routeSafetyNote` (the part a
 * person needs at a glance); the numbers behind it open on click, with the tie-break sentence when
 * another safe point was just as near. Low ground (below 20 m) is
 * never worded as if it were flooded.
 */
import type { EvacuationPlan } from "../../simulation/plan";
import { occupancyPercent } from "../../simulation/congestion";
import { routeSafetyNote } from "../../simulation/routeExplanation";
import { formatDistance } from "./format";

/** One-row justification for the recommended destination; hidden when there is no route. */
function WhyThisRoute({ plan }: { plan: EvacuationPlan }) {
  const route = plan.recommended;
  const dest = route ? plan.safePoints.find((p) => p.id === route.destination) : undefined;
  const note = routeSafetyNote(plan);
  if (!route || !dest || !note) return null;
  return (
    <details className="panel-fold why-route">
      <summary>
        <strong>Why this route?</strong>{" "}
        <span className={note.avoidsFlooding ? "yes" : "no"}>
          <span aria-hidden="true">{note.avoidsFlooding ? "✓ " : "⚠ "}</span>
          {note.text}
        </span>
      </summary>
      <p>
        {dest.id} is {dest.elevation} m high, {formatDistance(route.distance)} away,{" "}
        {occupancyPercent(dest.occupancy, dest.capacity)}% full ({dest.congestion} congestion).
      </p>
      {plan.tieBreak && <p>{plan.tieBreak}</p>}
    </details>
  );
}

export default WhyThisRoute;
