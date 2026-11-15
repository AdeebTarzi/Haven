/**
 * Keeps the app's inputs in sync with the VoiceOS agent through the dev-server bridge.
 *
 *   agent tool -> bridge -> SSE "state" -> applyShared -> our reducer -> re-plan
 *   click / dictation -> our reducer -> POST /api/voice/state -> bridge (so the agent sees it)
 *
 * Design decisions:
 * - No feedback loop: `synced` is the canonical JSON of the last state both sides agreed on, and it
 *   is React state, not a ref. An incoming state sets `synced` and is applied in the same batch, so
 *   every render sees a matching pair and the change it causes is never posted back. (A ref would
 *   run ahead of the render during a burst of tool calls and post a stale state over a newer one.)
 * - A page never gets its own post back: it names itself with a client id and the bridge skips it.
 * - The browser wins on (re)connect: after a page load or a Vite restart the bridge is told what
 *   is on screen, so reloading the page still gives a clean slate exactly as it did before.
 *   The exception is a page that joins while another page is open: it adopts the shared state,
 *   so opening a second tab can never wipe the closures and live updates shown on the first.
 * - The bridge exists only under `npm run dev`. In a production or offline build nothing is
 *   opened or fetched at all, so there are no failed requests and the UI stays in dictation mode.
 */
import { useEffect, useState } from "react";
import type { EvacuationState } from "../hooks/evacuationState";
import { sanitizeSharedState, serializeSharedState, toSharedState, type SharedVoiceState } from "./sharedState";

/** Names this page to the bridge. Unique per page load; needs no cryptographic strength. */
const CLIENT_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
const EVENTS_URL = `${import.meta.env.BASE_URL}api/voice/events?client=${CLIENT_ID}`;
const STATE_URL = `${import.meta.env.BASE_URL}api/voice/state`;
const POST_HEADERS = { "Content-Type": "application/json", "x-voice-client": CLIENT_ID };

/** First message on every (re)connection: the bridge's state and whether an agent has called. */
interface HelloMessage {
  state?: unknown;
  agentConnected?: boolean;
  otherPages?: number; // pages already connected, not counting this one
}

/** Parses an SSE payload; a malformed one is ignored instead of breaking the stream. */
function parseEvent(event: MessageEvent<string>): unknown {
  try {
    return JSON.parse(event.data);
  } catch {
    return null;
  }
}

/**
 * Syncs `state` with the bridge and returns true once the VoiceOS agent has connected.
 * `applyShared` must apply a shared state through the app's reducer and be stable across renders.
 */
export function useVoiceBridge(state: EvacuationState, applyShared: (shared: SharedVoiceState) => void): boolean {
  const [agentConnected, setAgentConnected] = useState(false);
  const [connections, setConnections] = useState(0); // bumped by every "hello": 0 means no bridge
  const [synced, setSynced] = useState("");

  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    const events = new EventSource(EVENTS_URL);
    events.addEventListener("hello", (event) => {
      const hello = (parseEvent(event) ?? {}) as HelloMessage;
      const bridgeState = sanitizeSharedState(hello.state);
      setSynced(bridgeState ? serializeSharedState(bridgeState) : "");
      if (bridgeState && (hello.otherPages ?? 0) > 0) applyShared(bridgeState);
      setAgentConnected(hello.agentConnected === true);
      setConnections((count) => count + 1);
    });
    events.addEventListener("state", (event) => {
      const shared = sanitizeSharedState(parseEvent(event));
      if (!shared) return;
      setSynced(serializeSharedState(shared));
      applyShared(shared);
    });
    events.addEventListener("agent", () => setAgentConnected(true));
    events.onerror = () => setAgentConnected(false); // EventSource reconnects by itself; "hello" restores the flag
    return () => events.close();
  }, [applyShared]);

  const local = serializeSharedState(toSharedState(state));
  useEffect(() => {
    if (connections === 0 || local === synced) return;
    setSynced(local);
    // A failed post is not retried here: the next "hello" compares again and posts if needed.
    fetch(STATE_URL, { method: "POST", headers: POST_HEADERS, body: local }).catch(() => undefined);
  }, [local, synced, connections]);

  return agentConnected;
}
