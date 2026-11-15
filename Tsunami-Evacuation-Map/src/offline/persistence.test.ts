/** Last-session persistence: round trip, validation of stored data, and storage that throws. */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  loadLastSession,
  parseSession,
  saveLastSession,
  SESSION_STORAGE_KEY,
  type KeyValueStorage,
  type LastSession,
} from "./persistence";

/** In-memory stand-in for localStorage. */
function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

/** Storage whose every call throws, like Safari private mode or a full quota. */
const throwingStorage: KeyValueStorage = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
};

const SESSION: LastSession = { start: "G", mode: "driving", scenarioId: "south" };

describe("saveLastSession / loadLastSession", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("round-trips a session", () => {
    const storage = memoryStorage();
    expect(saveLastSession(SESSION, storage)).toBe(true);
    expect(loadLastSession(storage)).toEqual(SESSION);
  });

  it("round-trips a session with no start chosen", () => {
    const storage = memoryStorage();
    saveLastSession({ ...SESSION, start: null }, storage);
    expect(loadLastSession(storage)?.start).toBeNull();
  });

  it("returns null when nothing is stored", () => {
    expect(loadLastSession(memoryStorage())).toBeNull();
  });

  it("returns null for invalid JSON", () => {
    expect(loadLastSession(memoryStorage({ [SESSION_STORAGE_KEY]: "{not json" }))).toBeNull();
  });

  it("never throws when storage throws", () => {
    expect(saveLastSession(SESSION, throwingStorage)).toBe(false);
    expect(loadLastSession(throwingStorage)).toBeNull();
  });

  it("returns false / null when storage is unavailable", () => {
    expect(saveLastSession(SESSION, null)).toBe(false);
    expect(loadLastSession(null)).toBeNull();
  });

  it("uses the global localStorage by default", () => {
    const storage = memoryStorage();
    vi.stubGlobal("localStorage", storage);
    saveLastSession(SESSION);
    expect(JSON.parse(storage.data[SESSION_STORAGE_KEY] ?? "null")).toEqual(SESSION);
    expect(loadLastSession()).toEqual(SESSION);
  });
});

describe("parseSession", () => {
  it.each([
    ["null", null],
    ["a string", "G"],
    ["a junction start", { ...SESSION, start: "J1" }],
    ["an unknown start", { ...SESSION, start: "Z" }],
    ["a numeric start", { ...SESSION, start: 7 }],
    ["an unknown mode", { ...SESSION, mode: "flying" }],
    ["a missing mode", { start: "G", scenarioId: "south" }],
    ["an unknown scenario", { ...SESSION, scenarioId: "mars" }],
  ])("rejects %s", (_label, value) => {
    expect(parseSession(value)).toBeNull();
  });

  it("drops unexpected extra fields", () => {
    expect(parseSession({ ...SESSION, extra: "x" })).toEqual(SESSION);
  });
});
