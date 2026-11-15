/**
 * Interactive evacuation map. The provided map image and every overlay live in ONE SVG with the
 * GraphData coordinate space (viewBox 0 0 886 1370, same aspect ratio as the image), so markers
 * line up with the printed orange dots at any window size. The view is inset slightly to leave out
 * the heavy frame printed on the image, so the map sits directly on its card.
 */
import { useState, type CSSProperties, type ReactNode } from "react";
import evacuationMap from "../assets/evacuation-map.webp";
import { MAP_HEIGHT, MAP_WIDTH } from "../data/GraphData";
import type { EvacuationPlan, Route } from "../simulation/plan";
import type { ChangeHighlight } from "../hooks/useNotifications";
import type { NodeId } from "../simulation/types";
import "./EvacuationMap.css";
import "./map/MapInteraction.css";
import "./map/RouteLines.css";
import HazardLayer from "./map/HazardLayer";
import MapDefs, { DIM_FILTER_ID } from "./map/MapDefs";
import { MAP_VIEW, mapNodes, nodePoint } from "./map/mapGeometry";
import PointMarker from "./map/PointMarker";
import PointTooltip from "./map/PointTooltip";
import { pointKind, statusById } from "./map/pointStatus";
import PulseLayer from "./map/PulseLayer";
import RoadLayer, { RoadHitLayer } from "./map/RoadLayer";
import RouteLayer from "./map/RouteLayer";
import StartPin from "./map/StartPin";

interface EvacuationMapProps {
  plan: EvacuationPlan;
  start: NodeId | null;
  routeKey: string;
  userClosedRoads: readonly string[];
  highlight: ChangeHighlight;
  onSelectStart: (id: NodeId) => void;
  onToggleRoad: (roadId: string) => void;
  /** Rendered at the map's left edge (the legend). */
  children?: ReactNode;
}

const VIEW_BOX = `${MAP_VIEW.x} ${MAP_VIEW.y} ${MAP_VIEW.width} ${MAP_VIEW.height}`;
/** The frame takes the view's aspect ratio from the same constants, so the two cannot drift apart. */
const FRAME_STYLE: CSSProperties = { aspectRatio: `${MAP_VIEW.width} / ${MAP_VIEW.height}` };

/**
 * The two secondary routes, each in its own style. The alternative is hidden when it is the
 * recommended path itself. The nearest route is shown only when congestion moved the
 * recommendation away from it, and when it is also the alternative it is drawn once, as the
 * alternative (the point keeps its "nearest" label).
 */
function secondaryRoutes(plan: EvacuationPlan): { alternative: Route | null; nearest: Route | null } {
  const key = (route: Route | null) => route?.path.join("-");
  const recommended = key(plan.recommended);
  const alternative = key(plan.alternative) === recommended ? null : plan.alternative;
  const nearestIsDrawn = [recommended, key(alternative)].includes(key(plan.nearest));
  return { alternative, nearest: nearestIsDrawn ? null : plan.nearest };
}

/** Renders the base map, hazard zones, roads, routes and the selectable points. */
function EvacuationMap(props: EvacuationMapProps) {
  const { plan, start, routeKey, userClosedRoads, highlight, onSelectStart, onToggleRoad, children } = props;
  const [hovered, setHovered] = useState<NodeId | null>(null);
  const statuses = statusById(plan);
  const secondary = secondaryRoutes(plan);
  // The tooltip helps someone choose a start. Once one is chosen it would sit on top of the routes,
  // and the same facts are in each point's accessible label, so it is no longer shown.
  const hoveredStatus = hovered && start === null ? statuses.get(hovered) : undefined;
  const junctions = mapNodes.filter((n) => !n.isRefuge);
  // When congestion moves the recommendation, the nearest point is still labelled (hard requirement).
  const nearestOnly =
    plan.nearest && plan.recommended && plan.nearest.destination !== plan.recommended.destination
      ? plan.nearest.destination
      : null;

  return (
    <div id="map">
      {children}
      <div className="map-frame" style={FRAME_STYLE}>
        <svg
          viewBox={VIEW_BOX}
          role="group"
          aria-label="Evacuation map of Victoria and Oak Bay. Select a point to set your location."
        >
          <MapDefs />
          <image href={evacuationMap} width={MAP_WIDTH} height={MAP_HEIGHT} filter={`url(#${DIM_FILTER_ID})`} className="base-map" />
          <HazardLayer hazardNodes={plan.hazardNodes} />
          <RoadLayer closedRoads={plan.closedRoads} />
          <RouteLayer recommended={plan.recommended} alternative={secondary.alternative} nearest={secondary.nearest} routeKey={routeKey} />
          <RoadHitLayer closedRoads={plan.closedRoads} userClosedRoads={userClosedRoads} onToggleRoad={onToggleRoad} />
          <PulseLayer highlight={highlight} />
          <g aria-hidden="true">
            {junctions.map((j) => (
              <circle key={j.id} cx={j.x} cy={j.y} r={5} className="junction" />
            ))}
          </g>
          {plan.safePoints.map((status) => (
            <PointMarker
              key={status.id}
              at={nodePoint(status.id)}
              status={status}
              kind={pointKind(status, plan)}
              isStart={status.id === start}
              isNearestOnly={status.id === nearestOnly}
              onSelect={onSelectStart}
              onHover={setHovered}
            />
          ))}
          {start && <StartPin at={nodePoint(start)} />}
        </svg>
        {hoveredStatus && <PointTooltip status={hoveredStatus} at={nodePoint(hoveredStatus.id)} />}
      </div>
    </div>
  );
}

export default EvacuationMap;
