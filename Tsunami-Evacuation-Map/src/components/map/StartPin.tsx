/**
 * "You are here" pin: a solid signal-blue teardrop with a white ring, its tip on the start point.
 */
import type { Point } from "./mapGeometry";

/** Teardrop path with the tip at (0, 0) and the head centred 34 px above it. */
const PIN_PATH = "M0 0C-5 -12 -15 -20 -15 -34A15 15 0 1 1 15 -34C15 -20 5 -12 0 0Z";

/** Renders the pin and its label. Purely visual; the point underneath stays clickable. */
function StartPin({ at }: { at: Point }) {
  return (
    <g transform={`translate(${at.x} ${at.y})`} className="start-pin" aria-hidden="true">
      <path d={PIN_PATH} className="pin-body" />
      <circle cy={-34} r={5.5} className="pin-dot" />
      <text x={-22} y={-38} className="pin-label halo" textAnchor="end">You are here</text>
    </g>
  );
}

export default StartPin;
