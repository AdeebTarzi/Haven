/**
 * The routes on the map, bottom to top:
 * - nearest: the nearest safe point by distance, drawn (quiet grey dashes) only when congestion
 *   made the recommendation go somewhere else;
 * - alternative: the backup route, violet dashes on a white casing so it is clearly visible;
 * - recommended: the signed route, blue with a white casing and white direction chevrons.
 *
 * The recommended line is keyed by `routeKey`, so React remounts it when the route changes and the
 * CSS draw-on animation (the app's one motion moment) replays.
 */
import type { Route } from "../../simulation/plan";
import { chevronsAlong, pathPoints } from "./mapGeometry";

interface RouteLayerProps {
  recommended: Route | null;
  alternative: Route | null;
  /** Only passed when it differs from both other routes. */
  nearest: Route | null;
  routeKey: string;
}

/** True when the route actually moves somewhere (zero-length when the start is already safe). */
const isDrawable = (route: Route | null): route is Route => route !== null && route.path.length > 1;

/** Renders the three route styles, the recommended route on top. */
function RouteLayer({ recommended, alternative, nearest, routeKey }: RouteLayerProps) {
  return (
    <g aria-hidden="true">
      {isDrawable(nearest) && <polyline points={pathPoints(nearest.path)} className="route-nearest-line" />}
      {isDrawable(alternative) && (
        <>
          <polyline points={pathPoints(alternative.path)} className="route-alt-casing" />
          <polyline points={pathPoints(alternative.path)} className="route-alt" />
        </>
      )}
      {isDrawable(recommended) && (
        <g key={routeKey}>
          <polyline points={pathPoints(recommended.path)} className="route-casing" pathLength={1} />
          <polyline points={pathPoints(recommended.path)} className="route-line" pathLength={1} />
          <g className="route-chevrons">
            {chevronsAlong(recommended.path).map((c, i) => (
              <path key={i} d="M-3 -5L2 0L-3 5" transform={`translate(${c.x} ${c.y}) rotate(${c.angle})`} className="chevron" />
            ))}
          </g>
        </g>
      )}
    </g>
  );
}

export default RouteLayer;
