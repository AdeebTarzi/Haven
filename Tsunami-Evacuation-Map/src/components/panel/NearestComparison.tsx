/**
 * Shown only when congestion moved the recommendation away from the nearest safe point. The
 * nearest point by route distance is a hard requirement, so it stays on screen as its own labelled
 * row next to the recommended one, each with a slim capacity bar: the reason for the difference
 * (one is nearly full) is visible before any sentence is read. Bars carry "% full" as text, so
 * the comparison never depends on colour.
 */
import { occupancyPercent } from "../../simulation/congestion";
import type { EvacuationPlan, Route, SafePointStatus } from "../../simulation/plan";
import { formatDistance } from "./format";

const FULL_PERCENT = 100;

interface ComparisonRowProps {
  label: string;
  route: Route;
  point: SafePointStatus;
}

/** One row: "Nearest: H · 2 units", a capacity bar and "95% full". */
function ComparisonRow({ label, route, point }: ComparisonRowProps) {
  const percent = occupancyPercent(point.occupancy, point.capacity);
  return (
    <li className="compare-row">
      <span>
        {label}: <strong>{point.id}</strong> · <span className="num">{formatDistance(route.distance)}</span>
      </span>
      <span className="shelter-bar" aria-hidden="true">
        <span className={`shelter-fill level-${point.congestion}`} style={{ width: `${Math.min(percent, FULL_PERCENT)}%` }} />
      </span>
      <span className="num">{percent}% full</span>
    </li>
  );
}

/** The nearest and recommended points side by side, plus the plan's one-sentence reason. */
function NearestComparison({ plan }: { plan: EvacuationPlan }) {
  const { nearest, recommended } = plan;
  const statusOf = (route: Route | null) => plan.safePoints.find((point) => point.id === route?.destination);
  const nearestPoint = statusOf(nearest);
  const recommendedPoint = statusOf(recommended);
  if (!nearest || !recommended || !nearestPoint || !recommendedPoint) return null;
  return (
    <div className="route-compare" role="note">
      <ul className="compare-list">
        <ComparisonRow label="Nearest" route={nearest} point={nearestPoint} />
        <ComparisonRow label="Recommended" route={recommended} point={recommendedPoint} />
      </ul>
      <p className="route-reason">{plan.recommendationReason}</p>
    </div>
  );
}

export default NearestComparison;
