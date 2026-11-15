/**
 * OUR OWN ILLUSTRATIVE DEMO SCENARIOS (not from the organizers).
 *
 * The provided scenarios barely change any route: their hazard zones only cover points already
 * below 20 m, and the C-E closure is on no shortest route. These scenarios are chosen so that
 * closures, alternative routes and newly unsafe points are visible in the demo. Expected results
 * were worked out independently before coding and are checked in demoScenarios.test.ts.
 */
import type { Scenario } from "../simulation/types";
import { scenarios } from "./Scenarios";

/** Prefix shown on every scenario we invented, so it is never mistaken for official data. */
export const DEMO_LABEL = "Demo (illustrative)";

/** Builds a demo scenario with the label and no occupancy changes unless given. */
function demo(scenario: Omit<Scenario, "refugeOccupancy" | "name"> & { title: string }): Scenario {
  const { title, ...rest } = scenario;
  return { ...rest, name: `${DEMO_LABEL}: ${title}`, refugeOccupancy: {} };
}

/** Our own scenarios, each chosen to visibly change a route (expected results in demoScenarios.test.ts). */
export const DEMO_SCENARIOS: readonly Scenario[] = [
  demo({
    id: "demo-close-fh",
    title: "Road F-H closed",
    description: "Debris blocks F-H. From F the route switches from H (2) to E via J2 (3).",
    floodedLocations: [],
    closedRoads: ["F-H"],
  }),
  demo({
    id: "demo-close-ig",
    title: "Road I-G closed",
    description: "Landslide on I-G. From I the route switches from G (3) to K via J (9).",
    floodedLocations: [],
    closedRoads: ["I-G"],
  }),
  demo({
    id: "demo-close-ln",
    title: "Road N-L closed",
    // Written "N-L" on purpose: the map stores "L-N", and the closure must still apply.
    description: "Bridge out on N-L. From N the route to L detours via O (6 instead of 3).",
    floodedLocations: [],
    closedRoads: ["N-L"],
  }),
  demo({
    id: "demo-south-extended",
    title: "Extended southern inundation",
    description: "Flooding reaches L and M. L becomes unsafe; from N or M the only way out to K crosses L.",
    floodedLocations: ["N", "O", "P", "L", "M"],
    closedRoads: [],
  }),
  demo({
    id: "demo-east-h",
    title: "Eastern inundation + H",
    description: "Eastern flooding also covers H. H becomes unsafe; from F the route goes to E via J2.",
    floodedLocations: ["B", "F", "M", "H"],
    closedRoads: [],
  }),
];

/** Every scenario for the selector: the organizers' first, then ours. */
export const allScenarios: readonly Scenario[] = [...scenarios, ...DEMO_SCENARIOS];

/** True for scenarios we invented (so the UI can badge them). */
export function isDemoScenario(id: string): boolean {
  return DEMO_SCENARIOS.some((scenario) => scenario.id === id);
}
