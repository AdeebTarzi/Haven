/** Smoke test proving the vitest toolchain runs against the provided data files. */
import { describe, expect, it } from "vitest";
import { edges, nodes } from "../data/GraphData";

describe("provided graph data", () => {
  it("has 16 points, 4 junctions and 30 roads", () => {
    expect(nodes.filter((n) => n.isRefuge)).toHaveLength(16);
    expect(nodes.filter((n) => !n.isRefuge)).toHaveLength(4);
    expect(edges).toHaveLength(30);
  });
});
