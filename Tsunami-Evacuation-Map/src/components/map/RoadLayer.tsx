/**
 * Roads. `RoadLayer` draws every road (the distances are already printed on the base map) and
 * closed roads in the hazard colour with an X marker. `RoadHitLayer` adds wide invisible lines
 * on top so a road can be clicked to close or reopen it.
 *
 * Road clicks are mouse-only on purpose: 30 extra tab stops would bury the points. Keyboard users
 * close roads with the "Close a road" control in the panel (panel/RoadCloser.tsx), and voice users
 * through the command box ("close road F to H").
 */
import { edgeMidpoint, nodePoint, roads } from "./mapGeometry";
import { roadName, sentenceStart } from "../../simulation/placeNames";

/** Half-size of the X drawn on closed roads. */
const X_SIZE = 9;

/** Renders the road network; `closedRoads` are normalized edge ids from the plan. */
function RoadLayer({ closedRoads }: { closedRoads: readonly string[] }) {
  const closed = new Set(closedRoads);
  return (
    <g aria-hidden="true">
      {roads.map((edge) => {
        const a = nodePoint(edge.from);
        const b = nodePoint(edge.to);
        return <line key={edge.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={closed.has(edge.id) ? "road road-closed" : "road"} />;
      })}
      {roads.filter((edge) => closed.has(edge.id)).map((edge) => {
        const mid = edgeMidpoint(edge);
        return (
          <g key={`x-${edge.id}`} transform={`translate(${mid.x} ${mid.y})`}>
            <circle r={X_SIZE + 6} className="closure-badge" />
            <path d={`M${-X_SIZE} ${-X_SIZE}L${X_SIZE} ${X_SIZE}M${X_SIZE} ${-X_SIZE}L${-X_SIZE} ${X_SIZE}`} className="closure-x" />
          </g>
        );
      })}
    </g>
  );
}

interface RoadHitLayerProps {
  closedRoads: readonly string[];
  userClosedRoads: readonly string[];
  onToggleRoad: (roadId: string) => void;
}

/** Hover hint for a road, matching what a click will do. */
function roadHint(id: string, closed: boolean, userClosed: boolean): string {
  const name = sentenceStart(roadName(id));
  if (userClosed) return `${name} (closed by you). Click to reopen it.`;
  if (closed) return `${name} is closed by the current alert.`;
  return `${name}. Click to close this road.`;
}

/** Invisible, wide click targets for every road. Closed-by-alert roads are not clickable. */
export function RoadHitLayer({ closedRoads, userClosedRoads, onToggleRoad }: RoadHitLayerProps) {
  const closed = new Set(closedRoads);
  const userClosed = new Set(userClosedRoads);
  return (
    <g aria-hidden="true">
      {roads.map((edge) => {
        const a = nodePoint(edge.from);
        const b = nodePoint(edge.to);
        const byUser = userClosed.has(edge.id);
        const clickable = byUser || !closed.has(edge.id);
        return (
          <line
            key={edge.id}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            className={clickable ? "road-hit" : "road-hit road-hit-locked"}
            onClick={clickable ? () => onToggleRoad(edge.id) : undefined}
          >
            <title>{roadHint(edge.id, closed.has(edge.id), byUser)}</title>
          </line>
        );
      })}
    </g>
  );
}

export default RoadLayer;
