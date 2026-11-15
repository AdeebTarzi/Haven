/** Tests for user-facing place and road names: no junction id may reach the user. */
import { describe, expect, it } from "vitest";
import { scenarios } from "../data/Scenarios";
import { edges, nodes } from "../data/GraphData";
import { JUNCTION_BETWEEN } from "../data/junctionNames";
import { diffPlans } from "./changes";
import { computeEvacuationPlan, type EvacuationPlan, type PlanInput } from "./plan";
import { pathLabel, placeLabel, placeName, roadLabel, roadName, sentenceStart, viaName } from "./placeNames";
import type { NodeId } from "./types";
import { describeCommands, describeUnknownRoads } from "./voiceFeedback";

const JUNCTION_ID = /\bJ[1-4]\b/;
const normal = scenarios[0]!;

function planFor(start: NodeId, overrides: Partial<PlanInput> = {}): EvacuationPlan {
  return computeEvacuationPlan({ start, mode: "walking", scenario: normal, extraClosedRoads: [], extraFlooded: [], nowMs: 0, ...overrides });
}

describe("places", () => {
  it("shows a lettered point as it is", () => {
    expect([placeName("F"), placeLabel("F"), viaName("F")]).toEqual(["F", "F", "F"]);
  });

  it("describes each junction by the two points it lies between", () => {
    expect(placeName("J3")).toBe("the crossing between G and H");
    expect(placeLabel("J3")).toBe("G-H crossing");
    expect(viaName("J3")).toBe("the G-H crossing");
    expect(["J1", "J2", "J3", "J4"].map(placeLabel)).toEqual(["A-C crossing", "E-F crossing", "G-H crossing", "K-L crossing"]);
  });

  it("places every junction between two points it really has a road to", () => {
    for (const [junction, ends] of Object.entries(JUNCTION_BETWEEN)) {
      for (const end of ends) {
        expect(edges.some((edge) => [edge.from, edge.to].includes(junction as never) && [edge.from, edge.to].includes(end))).toBe(true);
      }
    }
  });

  it("writes a path with junctions by their neighbours", () => {
    expect(pathLabel(["F", "J2", "E"])).toBe("F → E-F crossing → E");
  });
});

describe("roads", () => {
  it("keeps the usual form when both ends are lettered", () => {
    expect(roadName("F-H")).toBe("road F-H");
    expect(roadLabel("F-H")).toBe("F–H");
  });

  it("spells out a road with one junction end, in either order", () => {
    expect(roadName("D-J2")).toBe("the road from D to the E-F crossing");
    expect(roadName("J1-B")).toBe("the road from the A-C crossing to B");
    expect(roadLabel("D-J2")).toBe("D – E-F crossing");
  });

  it("calls the junction-to-junction roads the middle road", () => {
    expect(roadName("J3-J4")).toBe("the middle road (G-H crossing to K-L crossing)");
    expect(roadName("J2-J3")).toBe("the middle road (E-F crossing to G-H crossing)");
    expect(roadLabel("J3-J4")).toBe("Middle road (G-H crossing – K-L crossing)");
  });

  it("still reads sensibly for an id that is not a real road", () => {
    expect(roadName("A-P")).toBe("road A-P");
    expect(roadName("nonsense")).toBe("road nonsense");
    expect(roadLabel("nonsense")).toBe("nonsense");
  });

  it("opens a sentence with a capital", () => {
    expect(sentenceStart(roadName("F-H"))).toBe("Road F-H");
    expect(sentenceStart(roadName("J3-J4"))).toBe("The middle road (G-H crossing to K-L crossing)");
  });

  it("gives every road on the map a distinct name and label without a junction id", () => {
    const names = edges.map((edge) => roadName(edge.id));
    const labels = edges.map((edge) => roadLabel(edge.id));
    expect(new Set(names).size).toBe(edges.length);
    expect(new Set(labels).size).toBe(edges.length);
    for (const text of [...names, ...labels]) expect(text).not.toMatch(JUNCTION_ID);
  });
});

describe("no junction id reaches the user", () => {
  const points = nodes.filter((node) => node.isRefuge).map((node) => node.id as NodeId);

  it("in directions, reasons and warnings, for every start in every provided scenario", () => {
    for (const scenario of scenarios) {
      for (const start of points) {
        const plan = planFor(start, { scenario });
        const texts = [
          ...[plan.nearest, plan.recommended, plan.alternative].flatMap((route) => route?.steps.map((step) => step.instruction) ?? []),
          plan.recommendationReason, ...plan.warnings,
        ];
        for (const text of texts) expect(text).not.toMatch(JUNCTION_ID);
      }
    }
  });

  it("in alerts, when any single road closes while standing at F", () => {
    const before = planFor("F");
    for (const edge of edges) {
      for (const notice of diffPlans(before, planFor("F", { extraClosedRoads: [edge.id] }))) {
        expect(`${notice.title} ${notice.message}`).not.toMatch(JUNCTION_ID);
      }
    }
  });

  it("names a closed junction road in the alert as asked", () => {
    const notices = diffPlans(planFor("F"), planFor("F", { extraClosedRoads: ["J3-J4"] }));
    expect(notices.map((notice) => notice.title)).toContain("The middle road (G-H crossing to K-L crossing) is closed");
  });

  it("in voice read-backs", () => {
    expect(describeCommands([{ type: "closeRoad", roadId: "J3-J4" }])).toBe("The middle road (G-H crossing to K-L crossing) closed.");
    expect(describeCommands([{ type: "reopenRoad", roadId: "J2-F" }])).toBe("The road from the E-F crossing to F reopened.");
    expect(describeCommands([{ type: "closeRoad", roadId: "F-H" }])).toBe("Road F-H closed.");
    expect(describeUnknownRoads(["A-J4"])).toBe("There's no road between A and the crossing between K and L.");
  });
});
