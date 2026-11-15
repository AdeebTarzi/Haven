/** Tests for diffPlans, driven through the real demo feed (the demo timeline in data/liveEvents.ts). */
import { describe, expect, it } from "vitest";
import { DEMO_TIMELINE } from "../data/liveEvents";
import { scenarios } from "../data/Scenarios";
import { diffPlans, type PlanNotification } from "./changes";
import { occupancyAtPercent } from "./congestion";
import { computeEvacuationPlan, type EvacuationPlan, type PlanInput } from "./plan";
import { stepTimeline, toPlanInputOverrides } from "./updates";

const normal = scenarios[0]!;

/** Plan from F after the first `delivered` demo events. */
function planAt(delivered: number, overrides: Partial<PlanInput> = {}): EvacuationPlan {
  return computeEvacuationPlan({
    start: "F",
    mode: "walking",
    scenario: normal,
    nowMs: delivered,
    ...toPlanInputOverrides(stepTimeline(DEMO_TIMELINE, delivered)),
    ...overrides,
  });
}

const hAt95 = { occupancyOverrides: { H: occupancyAtPercent("H", 95) } };
const titles = (notices: readonly PlanNotification[]) => notices.map((notice) => notice.title);

describe("diffPlans", () => {
  it("does not say 'follow the updated route' when the closure leaves no route at all", () => {
    const at = (extraClosedRoads: string[]) =>
      computeEvacuationPlan({ start: "P", mode: "walking", scenario: normal, nowMs: 0, extraFlooded: [], extraClosedRoads });
    const notices = diffPlans(at(["N-P"]), at(["N-P", "P-O"]));
    expect(titles(notices)).toEqual(["No safe route", "Road O-P is closed"]);
    expect(notices[1]?.message).toBe("Road O-P on your route is closed. No other road out is open.");
  });

  it("says nothing on the first plan, or when nothing changed", () => {
    expect(diffPlans(null, planAt(0))).toEqual([]);
    expect(diffPlans(planAt(0), planAt(0))).toEqual([]);
  });

  it("step 2: F-H closes and the route changes from H to E", () => {
    const notices = diffPlans(planAt(0), planAt(1));
    expect(titles(notices)).toEqual(["Road F-H closed: route updated to E"]);
    expect(notices[0]?.severity).toBe("warning");
    expect(notices[0]?.message).toContain("F → E-F crossing → E (3 units)");
  });

  it("a reroute is critical only when flooding reached the old route", () => {
    const notices = diffPlans(planAt(0), planAt(0, { extraFlooded: ["H"] }));
    expect(notices[0]).toMatchObject({ severity: "critical", title: "Your route changed: go to E instead of H" });
    expect(notices.filter((notice) => notice.severity === "critical")).toHaveLength(1);
  });

  it("a reroute back to a closer point after a road reopens is info", () => {
    const notices = diffPlans(planAt(0, { extraClosedRoads: ["F-H"] }), planAt(0));
    expect(notices.map((notice) => [notice.severity, notice.title])).toEqual([
      ["info", "Route updated: go to H instead of E"],
      ["info", "Road F-H has reopened"],
    ]);
  });

  it("announces a congestion-driven change when the slider pushes H to 95%", () => {
    const notices = diffPlans(planAt(0), planAt(0, hAt95));
    expect(titles(notices)).toEqual(["Capacity advisory: H is 95% full, E recommended"]);
    expect(notices[0]?.severity).toBe("warning");
    expect(notices[0]?.message).toContain("H is nearest but 95% full, so E is recommended (1 extra unit).");
  });

  it("with H at 95% (already heading to E), F-H closing reports the nearest point change", () => {
    expect(titles(diffPlans(planAt(0, hAt95), planAt(1, hAt95)))).toEqual(["Road F-H is closed", "Nearest safe point is now E"]);
  });

  it("step 3: eastern inundation reaches H and the user's own location F", () => {
    const notices = diffPlans(planAt(1), planAt(2));
    expect(titles(notices)).toEqual(["You are now inside the hazard zone", "H is no longer safe"]);
    expect(notices[0]?.message).toBe("The hazard zone now covers B, F, H, M, including your location F. Leave now.");
    expect(notices[1]?.message).toBe("H is now inside the hazard zone.");
  });

  it("step 4: F-H reopens, but H is still flooded so the route stays on E", () => {
    expect(titles(diffPlans(planAt(2), planAt(3)))).toEqual(["Road F-H has reopened"]);
  });

  it("does not announce route changes the user made (switching to driving, or a new start)", () => {
    expect(diffPlans(planAt(2), planAt(2, { mode: "driving" }))).toEqual([]);
    expect(diffPlans(planAt(0), planAt(0, { start: "I" }))).toEqual([]);
  });

  it("reports a closure off the user's route as info only", () => {
    const notices = diffPlans(planAt(0), planAt(0, { extraClosedRoads: ["N-L"] }));
    expect(notices).toEqual([
      { id: "closed:L-N", severity: "info", title: "Road L-N is closed", message: "It is not on your route." },
    ]);
  });

  it("reports a lost route and a restored route", () => {
    const cutOff = planAt(0, { extraClosedRoads: ["F-H", "F-J2"] });
    expect(titles(diffPlans(planAt(0), cutOff))[0]).toBe("No safe route");
    expect(titles(diffPlans(cutOff, planAt(0)))).toContain("Route restored");
  });

  it("reports the same path change once, with no duplicate ids", () => {
    const start = { start: "N" as const };
    const notices = diffPlans(planAt(0, start), planAt(0, { ...start, extraClosedRoads: ["N-L"] }));
    expect(titles(notices)).toEqual(["Your route to L changed", "Road L-N is closed"]);
    expect(new Set(notices.map((notice) => notice.id)).size).toBe(notices.length);
  });
});
