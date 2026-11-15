/**
 * The quiet details row under the route: start, mode, hazard zone, closures, backup route,
 * congestion and when the plan was last computed. Collapsed by default; the summary line carries
 * the two facts that change during an emergency (closed roads, flooded points). Ids match the
 * original skeleton placeholders.
 */
import { DRIVING_SPEED_UNITS_PER_HOUR, WALKING_SPEED_UNITS_PER_HOUR } from "../../data/Assumptions";
import type { EvacuationPlan, TravelMode } from "../../simulation/plan";
import type { NodeId } from "../../simulation/types";
import { formatPath, formatRoadId, listOr, routeSummary } from "./format";

interface PlanDetailsProps {
  plan: EvacuationPlan;
  start: NodeId | null;
  mode: TravelMode;
  computeMs: number;
}

/** Congestion line for the recommended destination, from the plan's sample occupancy data. */
function congestionText(plan: EvacuationPlan): string {
  const dest = plan.recommended?.destination;
  const status = dest ? plan.safePoints.find((p) => p.id === dest) : undefined;
  if (plan.status === "no-route") return "No destination: no safe point can be reached.";
  if (!status) return "Choose a location to see congestion at your destination.";
  return `${status.id}: ${status.occupancy} of ${status.capacity} people (${status.congestion} congestion).`;
}

/** "1 road closed, 4 flooded points" / "no road closures, no flooded points": the collapsed summary. */
function summaryText(plan: EvacuationPlan): string {
  const count = (n: number, one: string, many: string, none: string) => (n === 0 ? none : `${n} ${n === 1 ? one : many}`);
  const roads = count(plan.closedRoads.length, "road closed", "roads closed", "no road closures");
  const flooded = count(plan.hazardNodes.length, "flooded point", "flooded points", "no flooded points");
  return `${roads}, ${flooded}`;
}

/** "A via B → A-C crossing → A (1.5 units · 5 h 0 min walking). A is at 20% of capacity (low congestion)." */
function backupText(plan: EvacuationPlan, mode: TravelMode): string {
  const backup = plan.alternative;
  if (!backup) return "None available.";
  return `${backup.destination} via ${formatPath(backup.path)} (${routeSummary(backup, mode)}). ${backup.congestionNote ?? ""}`;
}

/** Collapsible definition list of the supporting facts behind the route. */
function PlanDetails({ plan, start, mode, computeMs }: PlanDetailsProps) {
  const updated = new Date(plan.computedAt).toLocaleTimeString();
  return (
    <details className="panel-fold no-print">
      <summary>
        <strong>Details:</strong> <span className="num">{summaryText(plan)}</span>
      </summary>
      <dl className="details">
        <div id="start-location">
          <dt>Starting location</dt>
          <dd>{start ? `Point ${start}` : "Not chosen yet"}</dd>
        </div>
        <div id="transport-method">
          <dt>Travel mode</dt>
          <dd>
            {mode === "walking"
              ? `Walking (${WALKING_SPEED_UNITS_PER_HOUR} units/h)`
              : `Driving (${DRIVING_SPEED_UNITS_PER_HOUR} unit/h)`}
          </dd>
        </div>
        <div id="hazard-zone">
          <dt>Active hazard zone</dt>
          <dd>
            {plan.hazardNodes.length > 0 && <span aria-hidden="true" className="detail-icon-hazard">▨ </span>}
            {listOr(plan.hazardNodes.map((n) => `Point ${n}`), "None. No points are flooded.")}
          </dd>
        </div>
        <div id="road-closures">
          <dt>Road closures</dt>
          <dd>
            {plan.closedRoads.length > 0 && <span aria-hidden="true" className="detail-icon-hazard">✕ </span>}
            {listOr(plan.closedRoads.map(formatRoadId), "None")}
          </dd>
        </div>
        <div id="backup-route">
          <dt>Backup route</dt>
          <dd className="num">{backupText(plan, mode)}</dd>
        </div>
        <div id="congestion">
          <dt>Congestion</dt>
          <dd>
            {congestionText(plan)}
            <span className="detail-note"> Illustrative sample data, not live counts.</span>
          </dd>
        </div>
        <div id="last-updated">
          <dt>Last updated</dt>
          <dd className="num">
            {updated} · Route computed in {computeMs.toFixed(2)} ms
          </dd>
        </div>
      </dl>
    </details>
  );
}

export default PlanDetails;
