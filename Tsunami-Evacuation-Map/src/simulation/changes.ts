/**
 * Emergency notifications: what changed between two consecutive plans, in plain language.
 *
 * Pure diff of two `EvacuationPlan`s, so it works the same for timed feed events, the manual
 * "Next update" button, scenario switches and occupancy changes. Design decisions:
 * - The first plan produces nothing (there is no "before").
 * - Route notifications are skipped when the USER changed the start or travel mode: they made
 *   that change themselves, so telling them "your route changed" would be noise.
 * - Both the nearest point (hard requirement) and the recommended point are watched, because the
 *   UI shows both: a closure on either route is reported.
 * - Each notification has a stable id built from its content, so the list has no duplicates and
 *   the UI can drop one it has already shown.
 * - Severity follows danger, not novelty. Critical (red) is kept for immediate danger: the user's
 *   location or route is flooded, or no route is left. A reroute caused by a closed road or by
 *   crowding is a warning (the person is not in danger, the plan just changed); reopenings are info.
 */
import { occupancyPercent } from "./congestion";
import { formatDistance } from "./directions";
import { pathLabel, roadName, sentenceStart } from "./placeNames";
import type { EvacuationPlan, Route } from "./plan";

export type NotificationSeverity = "critical" | "warning" | "info";

/** One notification for the UI (toast, banner, or screen-reader announcement). */
export interface PlanNotification {
  id: string; // stable, e.g. "closed:F-H"
  severity: NotificationSeverity;
  title: string;
  message: string;
}

const SEVERITY_ORDER: Record<NotificationSeverity, number> = { critical: 0, warning: 1, info: 2 };

/** Items of `after` that are not in `before`. */
function added<T>(before: readonly T[], after: readonly T[]): T[] {
  const old = new Set(before);
  return after.filter((item) => !old.has(item));
}

/** "F → E-F crossing → E (3 units)". */
function describeRoute(route: Route): string {
  return `${pathLabel(route.path)} (${formatDistance(route.distance)})`;
}

/** A road at the start of a title or sentence: "Road F-H", "The road from D to the E-F crossing". */
function roadTitle(roadId: string): string {
  return sentenceStart(roadName(roadId));
}

/**
 * Newly closed roads, flagged as on-route when the user's nearest or recommended route used them.
 * "Follow the updated route" is only said when there still is one. Roads in `alreadyReported` were
 * named by the reroute notice ("Road F-H closed: route updated to E") and are not repeated.
 */
function closureNotices(previous: EvacuationPlan, next: EvacuationPlan, alreadyReported: readonly string[]): PlanNotification[] {
  const onRoute = new Set([...(previous.nearest?.roadIds ?? []), ...(previous.recommended?.roadIds ?? [])]);
  const advice = next.recommended ? "Follow the updated route." : "No other road out is open.";
  const newlyClosed = added(previous.closedRoads, next.closedRoads).filter((road) => !alreadyReported.includes(road));
  return newlyClosed.map((road) =>
    onRoute.has(road)
      ? { id: `closed:${road}`, severity: "warning", title: `${roadTitle(road)} is closed`, message: `${roadTitle(road)} on your route is closed. ${advice}` }
      : { id: `closed:${road}`, severity: "info", title: `${roadTitle(road)} is closed`, message: "It is not on your route." },
  );
}

/** Roads that were closed and are open again. */
function reopenedNotices(previous: EvacuationPlan, next: EvacuationPlan): PlanNotification[] {
  return added(next.closedRoads, previous.closedRoads).map((road) => ({
    id: `reopened:${road}`,
    severity: "info",
    title: `${roadTitle(road)} has reopened`,
    message: `${roadTitle(road)} is open again.`,
  }));
}

/** New hazard-zone points, critical if the user is standing in one. */
function hazardNotices(previous: EvacuationPlan, next: EvacuationPlan): PlanNotification[] {
  const flooded = added(previous.hazardNodes, next.hazardNodes);
  if (flooded.length === 0) return [];
  const list = flooded.join(", ");
  const userInside = next.start !== null && flooded.includes(next.start);
  return [
    {
      id: `hazard:${flooded.join(",")}`,
      severity: userInside ? "critical" : "warning",
      title: userInside ? "You are now inside the hazard zone" : "New hazard zone",
      message: userInside
        ? `The hazard zone now covers ${list}, including your location ${next.start}. Leave now.`
        : `The hazard zone now covers ${list}.`,
    },
  ];
}

/** Points that were safe and no longer are (e.g. "H is now inside the hazard zone"). */
function unsafeNotices(previous: EvacuationPlan, next: EvacuationPlan): PlanNotification[] {
  const wasSafe = new Set(previous.safePoints.filter((point) => point.safe).map((point) => point.id));
  const hazard = new Set(next.hazardNodes);
  return next.safePoints
    .filter((point) => wasSafe.has(point.id) && !point.safe)
    .map((point) => ({
      id: `unsafe:${point.id}`,
      severity: "warning",
      title: `${point.id} is no longer safe`,
      message: hazard.has(point.id) ? `${point.id} is now inside the hazard zone.` : `${point.id}: ${point.reason}.`,
    }));
}

/** Roads of the previous recommended route that have just closed. */
function closedOnRoute(previous: EvacuationPlan, next: EvacuationPlan): string[] {
  const used = new Set(previous.recommended?.roadIds ?? []);
  return added(previous.closedRoads, next.closedRoads).filter((road) => used.has(road));
}

/** True when new flooding reached the previous recommended route (any point on it, start included). */
function floodReachedRoute(previous: EvacuationPlan, next: EvacuationPlan): boolean {
  const flooded = new Set<string>(added(previous.hazardNodes, next.hazardNodes));
  return (previous.recommended?.path ?? []).some((node) => flooded.has(node));
}

/**
 * The "go somewhere else" notice, worded and coloured by its cause, most dangerous cause first:
 * flooding on the old route (critical), a closed road on it (warning), crowding at the nearest
 * point (warning), or anything else such as a reopened road making a closer point reachable (info).
 */
function destinationNotice(previous: EvacuationPlan, next: EvacuationPlan, before: Route, after: Route): PlanNotification {
  const id = `destination:${before.destination}->${after.destination}`;
  const message = `New route: ${describeRoute(after)}. ${next.recommendationReason}`;
  if (floodReachedRoute(previous, next)) {
    return { id, severity: "critical", title: `Your route changed: go to ${after.destination} instead of ${before.destination}`, message };
  }
  const closed = closedOnRoute(previous, next);
  if (closed.length > 0) {
    return { id, severity: "warning", title: `${sentenceStart(closed.map(roadName).join(", "))} closed: route updated to ${after.destination}`, message };
  }
  const nearest = next.safePoints.find((point) => point.id === next.nearest?.destination);
  if (nearest && nearest.id !== after.destination) {
    const full = occupancyPercent(nearest.occupancy, nearest.capacity);
    return { id, severity: "warning", title: `Capacity advisory: ${nearest.id} is ${full}% full, ${after.destination} recommended`, message };
  }
  return { id, severity: "info", title: `Route updated: go to ${after.destination} instead of ${before.destination}`, message };
}

/** Changes to the routes themselves: recommended, nearest, lost or restored. */
function routeNotices(previous: EvacuationPlan, next: EvacuationPlan): PlanNotification[] {
  const before = previous.recommended;
  const after = next.recommended;
  if (before && !after) {
    return [{ id: "no-route", severity: "critical", title: "No safe route", message: next.recommendationReason }];
  }
  if (!before && after) {
    return [{ id: `restored:${after.destination}`, severity: "info", title: "Route restored", message: `Go to ${after.destination}: ${describeRoute(after)}.` }];
  }
  if (!before || !after) return [];

  const notices: PlanNotification[] = [];
  const destinationChanged = before.destination !== after.destination;
  if (destinationChanged) {
    notices.push(destinationNotice(previous, next, before, after));
  } else if (before.path.join() !== after.path.join()) {
    notices.push({
      id: `path:${after.path.join("-")}`,
      severity: floodReachedRoute(previous, next) ? "critical" : "warning",
      title: `Your route to ${after.destination} changed`,
      message: `Still going to ${after.destination}, now via ${describeRoute(after)}.`,
    });
  }
  // A change of nearest point is reported unless the destination notice above already said it.
  const oldNearest = previous.nearest?.destination;
  const newNearest = next.nearest;
  const alreadySaid = destinationChanged && newNearest?.destination === after.destination;
  if (oldNearest && newNearest && oldNearest !== newNearest.destination && !alreadySaid) {
    notices.push({
      id: `nearest:${oldNearest}->${newNearest.destination}`,
      severity: "info",
      title: `Nearest safe point is now ${newNearest.destination}`,
      message: `Nearest by route distance: ${describeRoute(newNearest)}, instead of ${oldNearest}.`,
    });
  }
  return notices;
}

/**
 * Notifications for everything that changed from `previous` to `next`, most severe first, with
 * no duplicate ids. Returns [] for the first plan (`previous` null). O(V + E) per call.
 */
export function diffPlans(previous: EvacuationPlan | null, next: EvacuationPlan): PlanNotification[] {
  if (previous === null) return [];
  const userChangedRoute = previous.start !== next.start || previous.mode !== next.mode;
  const route = userChangedRoute ? [] : routeNotices(previous, next);
  // The reroute notice names the closed road itself, unless flooding is the (more urgent) cause.
  const rerouted = route.some((notice) => notice.id.startsWith("destination:") && notice.severity === "warning");
  const all = [
    ...hazardNotices(previous, next),
    ...route,
    ...closureNotices(previous, next, rerouted ? closedOnRoute(previous, next) : []),
    ...unsafeNotices(previous, next),
    ...reopenedNotices(previous, next),
  ];
  const unique = [...new Map(all.map((notice) => [notice.id, notice])).values()];
  return unique.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}
