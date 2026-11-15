/**
 * Maps the plan's safety verdicts to how each point is drawn. Pure presentation: the verdict
 * itself (safe or not, and why) always comes from the plan.
 */
import type { EvacuationPlan, SafePointStatus } from "../../simulation/plan";
import type { NodeId } from "../../simulation/types";

/** destination: where the route ends; flooded: inside the hazard zone; low: below safe elevation. */
export type PointKind = "destination" | "safe" | "flooded" | "low";

/** Decides the marker style for one point from the plan. */
export function pointKind(status: SafePointStatus, plan: EvacuationPlan): PointKind {
  if (plan.recommended?.destination === status.id && plan.recommended.path.length > 1) return "destination";
  if (status.safe) return "safe";
  return plan.hazardNodes.includes(status.id) ? "flooded" : "low";
}

/** Spoken verdict per marker kind. Low ground and flooded are kept apart, as in the legend. */
const SPOKEN_VERDICT: Record<PointKind, string> = {
  destination: "safe point, your destination",
  safe: "safe point",
  low: "low ground, not a safe point",
  flooded: "flooded, inside the hazard zone",
};

/** Screen-reader label for a point, e.g. "Point F, 18 metres, low ground, not a safe point, your location". */
export function pointAriaLabel(status: SafePointStatus, kind: PointKind, isStart: boolean): string {
  const where = isStart ? ", your location" : "";
  return `Point ${status.id}, ${status.elevation} metres, ${SPOKEN_VERDICT[kind]}${where}`;
}

/** Index of the plan's safety table by point id. */
export function statusById(plan: EvacuationPlan): Map<NodeId, SafePointStatus> {
  return new Map(plan.safePoints.map((s) => [s.id, s]));
}
