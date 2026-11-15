/**
 * Tracks whether the browser has a network connection, so the UI can say it is showing the last
 * known conditions. Routing itself never needs the network (it runs on this device).
 */
import { useSyncExternalStore } from "react";

/** Subscribes to the browser's online/offline events. */
function subscribe(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/**
 * True while online. useSyncExternalStore avoids a stale first render: the value is read from
 * navigator.onLine immediately, then kept in sync by the events.
 */
export function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}
