/**
 * Shades the active hazard zone: a hatched, translucent circle around each flooded point.
 */
import type { NodeId } from "../../simulation/types";
import { HAZARD_HATCH_ID } from "./MapDefs";
import { nodePoint, type Point } from "./mapGeometry";

/** Radius of the shaded area around a flooded point, in map pixels. */
const ZONE_RADIUS = 62;
/** The label sits just above the shaded circle. */
const LABEL_GAP = 8;
/** Labels closer than this would overlap; neighbouring zones share one label instead. */
const MIN_LABEL_SPACING = 260;

interface HazardLayerProps {
  hazardNodes: readonly NodeId[];
}

/**
 * Chooses which zones get a "Hazard zone" label: greedily, top to bottom, skipping any zone
 * near one already labelled, so a cluster (e.g. N, O, P) is labelled once. O(n²), n ≤ 16.
 */
function labelledZones(points: readonly Point[]): Point[] {
  const chosen: Point[] = [];
  [...points].sort((a, b) => a.y - b.y).forEach((p) => {
    if (chosen.every((c) => Math.hypot(c.x - p.x, c.y - p.y) >= MIN_LABEL_SPACING)) chosen.push(p);
  });
  return chosen;
}

/** Renders one hatched zone per flooded point, and a "Hazard zone" label per cluster. */
function HazardLayer({ hazardNodes }: HazardLayerProps) {
  const points = hazardNodes.map(nodePoint);
  return (
    <g aria-hidden="true">
      {points.map((p, i) => (
        <circle key={hazardNodes[i]} cx={p.x} cy={p.y} r={ZONE_RADIUS} className="hazard-zone" fill={`url(#${HAZARD_HATCH_ID})`} />
      ))}
      {labelledZones(points).map((p) => (
        <text key={`${p.x},${p.y}`} x={p.x} y={p.y - ZONE_RADIUS - LABEL_GAP} className="hazard-label halo" textAnchor="middle">
          Hazard zone
        </text>
      ))}
    </g>
  );
}

export default HazardLayer;
