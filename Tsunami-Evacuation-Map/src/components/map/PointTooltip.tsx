/**
 * Hover/focus tooltip for a point: name, elevation, and safe/unsafe with the plan's reason.
 * It opens beside the point (towards the middle of the map, so it always fits) rather than above
 * it, where it used to cover the neighbouring points and roads.
 */
import type { SafePointStatus } from "../../simulation/plan";
import { isInRightHalf, viewPercent, type Point } from "./mapGeometry";

/** Renders the tooltip next to the point. Hidden from screen readers: the point's label says the same. */
function PointTooltip({ status, at }: { status: SafePointStatus; at: Point }) {
  return (
    <div className={`point-tooltip ${isInRightHalf(at) ? "point-tooltip-left" : ""}`} style={viewPercent(at)} aria-hidden="true">
      <strong>
        Point {status.id} · <span className="num">{status.elevation} m</span>
      </strong>
      <span className={status.safe ? "tip-safe" : "tip-unsafe"}>
        <span aria-hidden="true">{status.safe ? "✓ " : "⚠ "}</span>
        {status.reason}
      </span>
    </div>
  );
}

export default PointTooltip;
