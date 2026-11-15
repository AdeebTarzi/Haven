/**
 * Keyboard and screen-reader way to close or reopen a road. Roads on the map are mouse targets
 * only (30 extra tab stops would bury the points), so this select + button offers the same action
 * through the same `toggleRoad` callback: both inputs can never disagree. Collapsed to one row,
 * like the other secondary panel sections; the summary says which roads the user has closed.
 */
import { useState } from "react";
import { edges } from "../../data/GraphData";
import { formatRoadId } from "./format";

interface RoadCloserProps {
  closedRoads: readonly string[]; // every closed road in the plan (alerts + user), normalized ids
  userClosedRoads: readonly string[]; // the subset the user closed, which can be reopened
  onToggleRoad: (roadId: string) => void;
}

/** Option text: the road, its distance and, when closed, who closed it (text, not colour). */
function optionLabel(id: string, weight: number, closed: boolean, byUser: boolean): string {
  const state = byUser ? " (closed by you)" : closed ? " (closed by alert)" : "";
  return `${formatRoadId(id)}, ${weight} units${state}`;
}

/** The "Close a road" control. Roads closed by a live alert are listed but cannot be reopened here. */
function RoadCloser({ closedRoads, userClosedRoads, onToggleRoad }: RoadCloserProps) {
  const [roadId, setRoadId] = useState(edges[0]?.id ?? "");
  const byUser = userClosedRoads.includes(roadId);
  const locked = closedRoads.includes(roadId) && !byUser;
  return (
    <details className="card-section panel-fold road-closer no-print">
      <summary>
        <strong>Close a road:</strong>{" "}
        {userClosedRoads.length > 0 ? `${userClosedRoads.map(formatRoadId).join(", ")} closed by you` : "report a blocked road"}
      </summary>
      <p id="road-closer-hint" className="shelter-hint">Choose a road here or click it on the map. The route updates instantly.</p>
      <div className="road-closer-row">
        <label htmlFor="road-select" className="visually-hidden">Road</label>
        <select id="road-select" value={roadId} aria-describedby="road-closer-hint" onChange={(e) => setRoadId(e.target.value)}>
          {edges.map((edge) => (
            <option key={edge.id} value={edge.id}>
              {optionLabel(edge.id, edge.weight, closedRoads.includes(edge.id), userClosedRoads.includes(edge.id))}
            </option>
          ))}
        </select>
        <button type="button" className="road-closer-button" disabled={locked} onClick={() => onToggleRoad(roadId)}>
          <span aria-hidden="true">{byUser ? "↺ " : "✕ "}</span>
          {byUser ? "Reopen road" : "Close road"}
        </button>
      </div>
      {locked && <p className="detail-note">This road is closed by the current alert and cannot be reopened here.</p>}
    </details>
  );
}

export default RoadCloser;
