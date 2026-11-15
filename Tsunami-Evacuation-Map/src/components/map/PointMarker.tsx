/**
 * One selectable point (A–P). Each state has its own shape or icon, so meaning never depends on
 * colour alone: safe = check, destination = larger check with elevation, below 20 m = warning
 * triangle, in hazard zone = exclamation mark.
 */
import type { KeyboardEvent } from "react";
import type { SafePointStatus } from "../../simulation/plan";
import type { NodeId } from "../../simulation/types";
import type { Point } from "./mapGeometry";
import { pointAriaLabel, type PointKind } from "./pointStatus";

const MARKER_RADIUS = 15;
const DESTINATION_RADIUS = 22;
/** Large invisible hit area so the points are easy to click. */
const HIT_RADIUS = 26;

interface PointMarkerProps {
  at: Point;
  status: SafePointStatus;
  kind: PointKind;
  isStart: boolean;
  /** Nearest by distance but not recommended (congestion): labelled so it stays visible. */
  isNearestOnly?: boolean;
  onSelect: (id: NodeId) => void;
  onHover: (id: NodeId | null) => void;
}

/** The icon drawn inside the marker for each kind of point. */
function MarkerIcon({ kind }: { kind: PointKind }) {
  switch (kind) {
    case "destination":
      return (
        <>
          <circle r={DESTINATION_RADIUS + 6} className="safe-ring" />
          <circle r={DESTINATION_RADIUS} className="marker-safe" />
          <path d="M-10 0L-3 7L10 -7" className="marker-glyph" />
        </>
      );
    case "safe":
      return (
        <>
          <circle r={MARKER_RADIUS + 5} className="safe-ring" />
          <circle r={MARKER_RADIUS} className="marker-safe" />
          <path d="M-7 0L-2 5L7 -5" className="marker-glyph" />
        </>
      );
    case "low":
      return (
        <>
          <path d="M0 -19L18 13H-18Z" className="marker-low" />
          <text y="9" className="marker-mark" textAnchor="middle">!</text>
        </>
      );
    case "flooded":
      return (
        <>
          <circle r={MARKER_RADIUS} className="marker-flooded" />
          <text y="7" className="marker-mark" textAnchor="middle">!</text>
        </>
      );
  }
}

/** A keyboard- and mouse-selectable point marker with its letter label. */
function PointMarker({ at, status, kind, isStart, isNearestOnly = false, onSelect, onHover }: PointMarkerProps) {
  const handleKey = (event: KeyboardEvent<SVGGElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(status.id);
    }
  };
  const isDestination = kind === "destination";
  // The destination label ("H, 40 m") is wider, so it sits centred below the marker where it
  // cannot collide with neighbouring point labels (C and D are only 94 px apart).
  const labelPos = isDestination
    ? { x: 0, y: DESTINATION_RADIUS + 34, anchor: "middle" as const }
    : { x: MARKER_RADIUS + 7, y: -10, anchor: "start" as const };

  return (
    <g
      className="point"
      transform={`translate(${at.x} ${at.y})`}
      role="button"
      tabIndex={0}
      aria-label={pointAriaLabel(status, kind, isStart)}
      aria-pressed={isStart}
      onClick={() => onSelect(status.id)}
      onKeyDown={handleKey}
      onMouseEnter={() => onHover(status.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(status.id)}
      onBlur={() => onHover(null)}
    >
      <circle r={HIT_RADIUS} className="point-hit" />
      <MarkerIcon kind={kind} />
      <circle r={HIT_RADIUS} className="point-focus" />
      <text x={labelPos.x} y={labelPos.y} textAnchor={labelPos.anchor} className={`point-label halo ${isDestination ? "point-label-dest" : ""}`}>
        {isDestination ? `${status.id}, ${status.elevation} m` : isNearestOnly ? `${status.id} · nearest` : status.id}
      </text>
    </g>
  );
}

export default PointMarker;
