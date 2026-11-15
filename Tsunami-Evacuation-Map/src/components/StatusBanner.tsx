/**
 * Full-width status banner. The level is derived from what the plan reports (flooded points
 * mean a tsunami warning; closures alone mean a road advisory), so live updates raise it too.
 */
import { DEMO_LABEL } from "../data/demoScenarios";
import type { EvacuationPlan } from "../simulation/plan";
import type { Scenario } from "../simulation/types";
import "./StatusBanner.css";

export type StatusLevel = "normal" | "watch" | "warning";

interface BannerContent {
  level: StatusLevel;
  keyword: string;
  message: string;
  icon: string;
}

/** Picks the banner level and copy. Plain, active, sentence case. */
function bannerContent(scenario: Scenario, plan: EvacuationPlan): BannerContent {
  if (plan.hazardNodes.length > 0) {
    // Demo names carry a "Demo (illustrative): " prefix for the selector; the banner reads naturally without it.
    const name = scenario.name.replace(`${DEMO_LABEL}: `, "").toLowerCase();
    const where = scenario.floodedLocations.length > 0 ? name : "new flooding reported";
    return { level: "warning", icon: "⚠", keyword: "Tsunami warning:", message: `${where}. Move to high ground now.` };
  }
  if (plan.closedRoads.length > 0) {
    const count = plan.closedRoads.length;
    return {
      level: "watch",
      icon: "✕",
      keyword: "Road advisory:",
      message: `${count} road${count === 1 ? " is" : "s are"} closed. Routes avoid closed roads.`,
    };
  }
  return { level: "normal", icon: "✓", keyword: "No active tsunami.", message: "Routes show the nearest high ground." };
}

interface StatusBannerProps {
  scenario: Scenario;
  plan: EvacuationPlan;
}

/** Renders the banner as a live status region so level changes are announced. */
function StatusBanner({ scenario, plan }: StatusBannerProps) {
  const { level, keyword, message, icon } = bannerContent(scenario, plan);
  return (
    <div id="status-banner" className={`status-${level}`} role="status">
      <span className="status-icon" aria-hidden="true">{icon}</span>
      <p>
        <strong>{keyword}</strong> {message}
      </p>
    </div>
  );
}

export default StatusBanner;
