/**
 * One brief pulse on roads that just closed and points that just became unsafe, so the eye
 * finds what changed. Keyed by generation so it replays on every change. Under
 * prefers-reduced-motion the ring is shown still instead of animating.
 */
import type { ChangeHighlight } from "../../hooks/useNotifications";
import { edgeMidpoint, nodePoint, roads } from "./mapGeometry";

/** Pulse ring radius in map pixels. */
const PULSE_RADIUS = 34;

/** Renders the pulse rings for the latest change. */
function PulseLayer({ highlight }: { highlight: ChangeHighlight }) {
  const roadPoints = roads.filter((e) => highlight.roads.includes(e.id)).map(edgeMidpoint);
  const points = [...highlight.points.map(nodePoint), ...roadPoints];
  if (points.length === 0) return null;
  return (
    <g key={highlight.generation} aria-hidden="true">
      {points.map((p) => (
        <circle key={`${p.x},${p.y}`} cx={p.x} cy={p.y} r={PULSE_RADIUS} className="change-pulse" />
      ))}
    </g>
  );
}

export default PulseLayer;
