/**
 * Step-by-step directions as a numbered list (they are a sequence, so they get numbers),
 * followed by the backup route as one compact line.
 */
import { summarizeAlternative } from "../../simulation/alternativeSummary";
import { viaName } from "../../simulation/placeNames";
import type { EvacuationPlan, Route } from "../../simulation/plan";
import { formatDistance } from "./format";

/** Numbered instructions for the recommended route. Hidden when there is nowhere to go. */
export function Directions({ route }: { route: Route | null }) {
  if (!route || route.steps.length === 0) return null;
  return (
    <section id="directions" className="card-section" aria-labelledby="directions-title">
      <h3 id="directions-title">Directions</h3>
      <ol className="directions-list">
        {route.steps.map((step) => (
          <li key={`${step.from}-${step.to}`}>{step.instruction}</li>
        ))}
      </ol>
    </section>
  );
}

/** " via the E-F crossing, D": the places passed on the way, or nothing for a direct road. */
function viaText(route: Route): string {
  const between = route.path.slice(1, -1);
  return between.length > 0 ? ` via ${between.map(viaName).join(", ")}` : "";
}

/**
 * The backup (alternative) route, used if the recommended one becomes unavailable, as one line:
 * "Backup: A via the A-C crossing, 1.5 units (same distance)". It is chosen by distance alone, so it can be a
 * crowded point the recommendation skipped: that is said on a second line only when it is true
 * (the full occupancy is always in Details). The hazard warning appears only when it applies.
 */
export function AlternativeRoute({ plan }: { plan: EvacuationPlan }) {
  if (plan.status !== "route-found") return null;
  const { alternative } = plan;
  const summary = summarizeAlternative(plan);
  const crowded = plan.safePoints.find((point) => point.id === alternative?.destination)?.congestion !== "low";
  return (
    <section id="alternative-route" className="backup" aria-label="Backup (alternative) route">
      <p className="backup-line">
        <svg width="28" height="10" aria-hidden="true" className="alt-swatch">
          <line x1="1" y1="5" x2="27" y2="5" />
        </svg>
        <strong>Backup:</strong>{" "}
        {alternative ? (
          <span className="num">
            <strong>{alternative.destination}</strong>
            {viaText(alternative)}, {formatDistance(alternative.distance)}
            {summary && <span id="alternative-comparison"> ({summary.comparison})</span>}
          </span>
        ) : (
          "no other route is available right now."
        )}
      </p>
      {alternative && crowded && <p className="backup-note">{alternative.congestionNote}</p>}
      {summary?.hazardWarning && (
        <p className="route-note" role="note">
          <span aria-hidden="true">⚠ </span>
          {summary.hazardWarning}
        </p>
      )}
    </section>
  );
}
