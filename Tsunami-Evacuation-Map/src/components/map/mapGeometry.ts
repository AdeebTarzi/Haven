/**
 * Screen geometry for the SVG overlay: the visible view, node positions, midpoints and chevron placement.
 * Positions are in the 886 x 1370 map space from GraphData; nothing here affects routing.
 */
import { edges, MAP_HEIGHT, MAP_WIDTH, nodes } from "../../data/GraphData";
import type { Edge, GraphNodeId, MapNode } from "../../simulation/types";

export interface Point {
  x: number;
  y: number;
}

/**
 * The image has a heavy black frame printed along its edges (up to 13 map units, thickest at the bottom). The visible view
 * is inset by this much on every side so the frame is cropped; coordinates are unchanged.
 */
const FRAME_INSET = 16;

/** The part of the map space that is shown: the SVG viewBox and the frame's aspect ratio. */
export const MAP_VIEW = {
  x: FRAME_INSET,
  y: FRAME_INSET,
  width: MAP_WIDTH - 2 * FRAME_INSET,
  height: MAP_HEIGHT - 2 * FRAME_INSET,
} as const;

const PERCENT = 100;

/** A map-space point as percentages of the visible view, for HTML positioned over the SVG. */
export function viewPercent(point: Point): { left: string; top: string } {
  return {
    left: `${((point.x - MAP_VIEW.x) / MAP_VIEW.width) * PERCENT}%`,
    top: `${((point.y - MAP_VIEW.y) / MAP_VIEW.height) * PERCENT}%`,
  };
}

/** True for points in the right half of the view, where a tooltip must open to the left to stay inside. */
export function isInRightHalf(point: Point): boolean {
  return point.x > MAP_VIEW.x + MAP_VIEW.width / 2;
}

/** A chevron placed along a route: position plus heading in degrees. */
export interface Chevron extends Point {
  angle: number;
}

/** Spacing between direction chevrons along the route, in map pixels. */
const CHEVRON_SPACING = 64;
/** Keep chevrons away from the end markers so they do not overlap the pins. */
const CHEVRON_END_MARGIN = 28;

const nodeById = new Map<GraphNodeId, MapNode>(nodes.map((n) => [n.id, n]));

/** Position of a graph node. Throws on an unknown id because that means the data is broken. */
export function nodePoint(id: GraphNodeId): Point {
  const node = nodeById.get(id);
  if (!node) throw new Error(`Unknown map node ${id}`);
  return { x: node.x, y: node.y };
}

/** Midpoint of a road, where the closed-road X is drawn. */
export function edgeMidpoint(edge: Edge): Point {
  const a = nodePoint(edge.from);
  const b = nodePoint(edge.to);
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** SVG `points` attribute for a path of graph nodes. */
export function pathPoints(path: readonly GraphNodeId[]): string {
  return path.map((id) => {
    const p = nodePoint(id);
    return `${p.x},${p.y}`;
  }).join(" ");
}

/**
 * Evenly spaced chevrons along each segment of a path, pointing in the direction of travel.
 * O(total path length / spacing).
 */
export function chevronsAlong(path: readonly GraphNodeId[]): Chevron[] {
  const chevrons: Chevron[] = [];
  path.slice(1).forEach((to, i) => {
    const from = path[i] ?? to;
    const a = nodePoint(from);
    const b = nodePoint(to);
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    for (let d = CHEVRON_END_MARGIN; d <= length - CHEVRON_END_MARGIN; d += CHEVRON_SPACING) {
      const t = d / length;
      chevrons.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle });
    }
  });
  return chevrons;
}

/** The road network, re-exported so map layers import geometry from one place. */
export { edges as roads, nodes as mapNodes };
