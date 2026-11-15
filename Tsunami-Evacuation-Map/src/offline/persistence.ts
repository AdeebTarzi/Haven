/**
 * Remembers the user's last start point, travel mode and scenario in localStorage, so reopening
 * the app (for example offline, from the service-worker cache) shows their route straight away
 * with no input: "minimal user input" plus "offline usability".
 *
 * Storage is untrusted: it can be full, disabled (private mode throws on access), or hold data
 * from an older version of the app. Every read is validated and every failure is swallowed,
 * because losing a remembered setting must never break the evacuation map.
 */
import { allScenarios } from "../data/demoScenarios";
import { nodes } from "../data/GraphData";
import { isPointId } from "../simulation/graph";
import type { TravelMode } from "../simulation/plan";
import type { GraphNodeId, NodeId } from "../simulation/types";

/**
 * Versioned key: a format change gets a new key instead of misreading old data.
 * The "saferoute" prefix predates the product name HAVEN; it is kept so saved sessions still load.
 */
export const SESSION_STORAGE_KEY = "saferoute.lastSession.v1";

const TRAVEL_MODES: readonly TravelMode[] = ["walking", "driving"];

export interface LastSession {
  start: NodeId | null;
  mode: TravelMode;
  scenarioId: string;
}

/** The subset of the Web Storage API we use, so tests can pass a plain object. */
export type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

/** window.localStorage, or null where merely touching it throws (blocked storage, no window). */
function defaultStorage(): KeyValueStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** True for A–P only; junctions are never start points, so a stored "J1" is rejected. */
function isStartPoint(value: unknown): value is NodeId {
  return typeof value === "string" && nodes.some((n) => n.id === value) && isPointId(value as GraphNodeId);
}

function isTravelMode(value: unknown): value is TravelMode {
  return TRAVEL_MODES.some((m) => m === value);
}

function isKnownScenario(value: unknown): value is string {
  return typeof value === "string" && allScenarios.some((s) => s.id === value);
}

/**
 * Checks that parsed JSON is a well-formed session. Returns null for anything else, so a corrupt
 * or outdated entry is ignored rather than partly applied.
 */
export function parseSession(value: unknown): LastSession | null {
  if (typeof value !== "object" || value === null) return null;
  const { start, mode, scenarioId } = value as Record<string, unknown>;
  if (!(start === null || isStartPoint(start))) return null;
  if (!isTravelMode(mode) || !isKnownScenario(scenarioId)) return null;
  return { start, mode, scenarioId };
}

/** Saves the session. Returns false (and changes nothing) if storage is unavailable or full. */
export function saveLastSession(session: LastSession, storage = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

/** Loads the last valid session, or null when there is none, it is malformed, or storage throws. */
export function loadLastSession(storage = defaultStorage()): LastSession | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SESSION_STORAGE_KEY);
    return raw === null ? null : parseSession(JSON.parse(raw));
  } catch {
    return null;
  }
}
