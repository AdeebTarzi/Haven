/**
 * The route card: answers "where do I go?" first, then how (mode, directions), the backup
 * route, and the supporting details as collapsed rows. Two groups ("the answer" and "how to get there") so a wide
 * panel can place them side by side. Renders the plan only; no routing or safety logic here.
 */
import type { EvacuationPlan, TravelMode } from "../simulation/plan";
import type { NodeId } from "../simulation/types";
import "./MapData.css";
// Loaded here, directly after the card styles, so the cascade order of the panel is fixed in one place.
import "./panel/PanelControls.css";
import { AlternativeRoute, Directions } from "./panel/Directions";
import ModeToggle from "./panel/ModeToggle";
import PrintDirections from "./PrintDirections";
import PlanDetails from "./panel/PlanDetails";
import RouteSummary from "./panel/RouteSummary";
import WhyThisRoute from "./panel/WhyThisRoute";

interface MapDataProps {
  plan: EvacuationPlan;
  start: NodeId | null;
  mode: TravelMode;
  computeMs: number;
  onModeChange: (mode: TravelMode) => void;
}

/** Urgent messages from the plan (most urgent first), each with an icon as well as colour. */
function Warnings({ warnings }: { warnings: readonly string[] }) {
  if (warnings.length === 0) return null;
  return (
    <ul className="warnings" aria-label="Warnings">
      {warnings.map((w) => (
        <li key={w}>
          <span aria-hidden="true" className="warning-icon">⚠</span>
          {w}
        </li>
      ))}
    </ul>
  );
}

/** The full route card. */
function MapData({ plan, start, mode, computeMs, onModeChange }: MapDataProps) {
  const hasRoute = plan.status === "route-found";
  return (
    <div id="data">
      <div className="route-answer">
        <Warnings warnings={plan.warnings} />
        <RouteSummary plan={plan} mode={mode} />
        <ModeToggle mode={mode} onChange={onModeChange} />
        <WhyThisRoute plan={plan} />
      </div>
      <div className="route-how">
        <Directions route={hasRoute ? plan.recommended : null} />
        <AlternativeRoute plan={plan} />
        <PrintDirections hasRoute={hasRoute} />
        <PlanDetails plan={plan} start={start} mode={mode} computeMs={computeMs} />
      </div>
    </div>
  );
}

export default MapData;
