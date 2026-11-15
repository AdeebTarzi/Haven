/**
 * Compact control bar for the simulated live feed: play/pause, a prominent "Next update" button
 * for the demo, reset, a countdown to the next event and how long ago the plan last changed.
 * The label is short ("Simulated alert feed"); the full explanation of what the feed stands in for
 * is the tooltip and the screen-reader text. All timing values come from the pure feed functions;
 * this component only formats them.
 */
import { DEMO_TIMELINE, FEED_SOURCE } from "../data/liveEvents";
import { isFeedRunning, nextFeedEvent, type FeedState } from "../simulation/updates";
import "./LiveUpdatesBar.css";

const MS_PER_SECOND = 1_000;

interface LiveUpdatesBarProps {
  feed: FeedState;
  clockMs: number;
  updatedAt: number;
  onPlay: () => void;
  onPause: () => void;
  onNext: () => void;
  onReset: () => void;
}

/** "Next update in 12 s", "Paused", or "All updates received". */
function feedStatus(feed: FeedState, clockMs: number): string {
  const next = nextFeedEvent(feed, DEMO_TIMELINE, clockMs);
  if (!next) return "All updates received";
  if (!isFeedRunning(feed)) return "Paused";
  return `Next update in ${Math.ceil(next.inMs / MS_PER_SECOND)} s`;
}

/** The live updates bar under the status banner. */
function LiveUpdatesBar({ feed, clockMs, updatedAt, onPlay, onPause, onNext, onReset }: LiveUpdatesBarProps) {
  const running = isFeedRunning(feed);
  const done = feed.delivered >= DEMO_TIMELINE.length;
  const agoSeconds = Math.max(0, Math.round((clockMs - updatedAt) / MS_PER_SECOND));

  return (
    <section className="live-bar" aria-label="Live updates">
      <p className="live-source" title={FEED_SOURCE}>
        <span aria-hidden="true" className="live-dot">◉ </span>
        <strong>Simulated alert feed</strong>
        <span className="visually-hidden">: {FEED_SOURCE}</span>
      </p>
      <p className="live-status num">
        {feedStatus(feed, clockMs)} · {feed.delivered} of {DEMO_TIMELINE.length} received · Last updated {agoSeconds} s ago
      </p>
      <div className="live-actions">
        <button type="button" className="btn-primary" onClick={onNext} disabled={done}>
          Next update <span aria-hidden="true">▸</span>
        </button>
        <button type="button" className="btn-secondary" onClick={running ? onPause : onPlay} disabled={done && !running}>
          {running ? "❚❚ Pause" : "▶ Play"}
        </button>
        <button type="button" className="btn-secondary" onClick={onReset}>
          <span aria-hidden="true">↺ </span>Reset
        </button>
      </div>
    </section>
  );
}

export default LiveUpdatesBar;
