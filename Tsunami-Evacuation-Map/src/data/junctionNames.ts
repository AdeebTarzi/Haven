/**
 * Where each unlabelled junction sits, for describing it to people.
 *
 * The junction dots have no letters on the map, so "J3" means nothing to a user. The handout's
 * Junctions table places each one between two lettered points; that pair is what we show instead
 * ("the crossing between G and H"). J1–J4 stay the ids everywhere in the code and the data.
 */
import type { JunctionId, NodeId } from "../simulation/types";

/** The two lettered points each junction lies between (handout, "Junctions" table). */
export const JUNCTION_BETWEEN: Record<JunctionId, readonly [NodeId, NodeId]> = {
  J1: ["A", "C"], // A to C, where the road to B leaves
  J2: ["E", "F"], // E to F, where the road from D crosses
  J3: ["G", "H"], // G to H, where the road from D crosses
  J4: ["K", "L"], // K to L, where the road from D ends
};
