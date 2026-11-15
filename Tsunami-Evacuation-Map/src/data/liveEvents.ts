/**
 * OUR SIMULATED EMERGENCY FEED for the demo (not real data).
 *
 * In a real deployment these events would come from official sources (provincial emergency
 * alerts, road-condition services). Here a fixed, timed script stands in for that feed so the
 * demo is repeatable. It follows the demo timeline worked out before coding, starting at F:
 *   0 s   normal: F walking -> H
 *   +25 s road F-H closes             -> reroute to E via J2
 *   +50 s eastern inundation reaches H -> H marked unsafe
 *   +75 s road F-H reopens            -> shown, but H is still flooded so E stays
 */
import type { FeedEvent } from "../simulation/updates";

/** Shown with every event, so nobody mistakes the demo feed for a real alert. */
export const FEED_SOURCE = "SIMULATED feed (stands in for provincial emergency alerts)";

/** Gap between scripted events. Long enough to talk over each change in the demo. */
export const FEED_INTERVAL_MS = 25_000;

/** The scripted events, in order. Offsets are measured from the moment the feed starts playing. */
export const DEMO_TIMELINE: readonly FeedEvent[] = [
  {
    id: "close-F-H",
    offsetMs: FEED_INTERVAL_MS,
    kind: "road-closed",
    roadId: "F-H",
    headline: "Road F-H closed by debris",
  },
  {
    id: "flood-east-H",
    offsetMs: 2 * FEED_INTERVAL_MS,
    kind: "area-flooded",
    nodes: ["B", "F", "M", "H"],
    headline: "Eastern inundation now reaches H",
  },
  {
    id: "reopen-F-H",
    offsetMs: 3 * FEED_INTERVAL_MS,
    kind: "road-reopened",
    roadId: "F-H",
    headline: "Road F-H cleared and reopened",
  },
];
