/**
 * Tests for travel time and its formatting. Expected strings come from the reference answers
 * computed independently before coding (encoded in reference.test.ts).
 */
import { describe, expect, it } from "vitest";
import { formatDuration, travelTimeHours, type TravelMode } from "./travelTime";

/** Formatted travel time for a distance and mode. */
const shown = (distance: number, mode: TravelMode) => formatDuration(travelTimeHours(distance, mode));

describe("travelTimeHours", () => {
  it("divides distance by 0.3 when walking and by 1 when driving", () => {
    expect(travelTimeHours(3, "walking")).toBeCloseTo(10);
    expect(travelTimeHours(3, "driving")).toBe(3);
  });

  it("is zero for a zero-length route", () => {
    expect(travelTimeHours(0, "walking")).toBe(0);
  });

  it("rejects negative and non-finite distances", () => {
    expect(() => travelTimeHours(-1, "walking")).toThrow(RangeError);
    expect(() => travelTimeHours(Number.NaN, "driving")).toThrow(RangeError);
    expect(() => travelTimeHours(Number.POSITIVE_INFINITY, "driving")).toThrow(RangeError);
  });
});

describe("formatDuration", () => {
  it.each([
    [1.5, "5 h 0 min", "1 h 30 min"],
    [2, "6 h 40 min", "2 h 0 min"],
    [3, "10 h 0 min", "3 h 0 min"],
    [4, "13 h 20 min", "4 h 0 min"],
    [6, "20 h 0 min", "6 h 0 min"],
  ])("distance %s: walking %s, driving %s", (distance, walking, driving) => {
    expect(shown(distance, "walking")).toBe(walking);
    expect(shown(distance, "driving")).toBe(driving);
  });

  it("rounds to the nearest minute without ever showing 60 minutes", () => {
    expect(formatDuration(1.9999)).toBe("2 h 0 min");
    expect(formatDuration(0.5)).toBe("0 h 30 min");
  });

  it("shows zero for no travel", () => {
    expect(formatDuration(0)).toBe("0 h 0 min");
  });
});
