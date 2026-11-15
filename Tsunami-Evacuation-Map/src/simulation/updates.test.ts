/** Tests for the simulated feed: arrival over time, manual stepping, pause/resume/reset, overrides. */
import { describe, expect, it } from "vitest";
import { DEMO_TIMELINE, FEED_INTERVAL_MS } from "../data/liveEvents";
import {
  activeFeedEvents,
  getActiveEvents,
  initialFeedState,
  isFeedRunning,
  nextFeedEvent,
  pauseFeed,
  playFeed,
  stepFeed,
  stepTimeline,
  tickFeed,
  toPlanInputOverrides,
  type FeedEvent,
} from "./updates";

const T0 = 1_000_000;
const ids = (events: readonly FeedEvent[]) => events.map((event) => event.id);

describe("getActiveEvents / stepTimeline", () => {
  it("delivers events as their time arrives", () => {
    expect(ids(getActiveEvents(DEMO_TIMELINE, T0, T0))).toEqual([]);
    expect(ids(getActiveEvents(DEMO_TIMELINE, T0, T0 + FEED_INTERVAL_MS - 1))).toEqual([]);
    expect(ids(getActiveEvents(DEMO_TIMELINE, T0, T0 + FEED_INTERVAL_MS))).toEqual(["close-F-H"]);
    expect(ids(getActiveEvents(DEMO_TIMELINE, T0, T0 + 2 * FEED_INTERVAL_MS))).toEqual(["close-F-H", "flood-east-H"]);
  });

  it("steps manually and clamps out-of-range counts", () => {
    expect(ids(stepTimeline(DEMO_TIMELINE, 1))).toEqual(["close-F-H"]);
    expect(stepTimeline(DEMO_TIMELINE, -1)).toEqual([]);
    expect(stepTimeline(DEMO_TIMELINE, 99)).toHaveLength(DEMO_TIMELINE.length);
  });
});

describe("toPlanInputOverrides", () => {
  it("turns the demo events into closures and flooding", () => {
    expect(toPlanInputOverrides(stepTimeline(DEMO_TIMELINE, 2))).toEqual({
      extraClosedRoads: ["F-H"],
      extraFlooded: ["B", "F", "H", "M"],
    });
  });

  it("lets a reopening cancel a closure written the other way round", () => {
    const events: FeedEvent[] = [
      { id: "a", offsetMs: 0, kind: "road-closed", roadId: "N-L", headline: "" },
      { id: "b", offsetMs: 1, kind: "road-reopened", roadId: "L-N", headline: "" },
    ];
    expect(toPlanInputOverrides(events).extraClosedRoads).toEqual([]);
    expect(toPlanInputOverrides(events.slice(0, 1)).extraClosedRoads).toEqual(["L-N"]);
  });
});

describe("feed controller", () => {
  it("starts paused and never advances on its own while paused", () => {
    const state = initialFeedState();
    expect(isFeedRunning(state)).toBe(false);
    expect(tickFeed(state, DEMO_TIMELINE, T0 + 10 * FEED_INTERVAL_MS)).toBe(state);
    expect(activeFeedEvents(state, DEMO_TIMELINE)).toEqual([]);
  });

  it("auto-advances while playing and returns the same object when nothing arrived", () => {
    const playing = playFeed(initialFeedState(), T0);
    expect(tickFeed(playing, DEMO_TIMELINE, T0 + 1000)).toBe(playing);
    const later = tickFeed(playing, DEMO_TIMELINE, T0 + FEED_INTERVAL_MS);
    expect(ids(activeFeedEvents(later, DEMO_TIMELINE))).toEqual(["close-F-H"]);
  });

  it("does not count paused time", () => {
    let state = playFeed(initialFeedState(), T0);
    state = pauseFeed(state, T0 + 20_000);
    state = playFeed(state, T0 + 500_000); // a long pause mid-demo
    expect(tickFeed(state, DEMO_TIMELINE, T0 + 504_999).delivered).toBe(0);
    expect(tickFeed(state, DEMO_TIMELINE, T0 + 505_000).delivered).toBe(1);
  });

  it("steps manually while paused, and auto-advance continues one interval after the step", () => {
    let state = stepFeed(initialFeedState(), DEMO_TIMELINE, T0);
    expect(state.delivered).toBe(1);
    expect(isFeedRunning(state)).toBe(false);
    state = playFeed(state, T0 + 1000);
    expect(nextFeedEvent(state, DEMO_TIMELINE, T0 + 1000)?.inMs).toBe(FEED_INTERVAL_MS);
    expect(tickFeed(state, DEMO_TIMELINE, T0 + 1000 + FEED_INTERVAL_MS).delivered).toBe(2);
  });

  it("stops at the end of the timeline", () => {
    let state = initialFeedState();
    for (let i = 0; i < DEMO_TIMELINE.length; i += 1) state = stepFeed(state, DEMO_TIMELINE, T0);
    expect(stepFeed(state, DEMO_TIMELINE, T0)).toBe(state);
    expect(nextFeedEvent(state, DEMO_TIMELINE, T0)).toBeNull();
  });

  it("resets to the start, paused", () => {
    expect(initialFeedState()).toEqual({ delivered: 0, elapsedMs: 0, runningSinceMs: null });
  });
});
