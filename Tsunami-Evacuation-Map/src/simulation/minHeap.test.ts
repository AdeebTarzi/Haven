/** Tests for the binary min-heap behind Dijkstra's priority queue. */
import { describe, expect, it } from "vitest";
import { MinHeap } from "./minHeap";

const ascending = (a: number, b: number) => a - b;

/** Pops everything, returning the items in the order the heap released them. */
function drain<T>(heap: MinHeap<T>): T[] {
  const out: T[] = [];
  for (let item = heap.pop(); item !== undefined; item = heap.pop()) out.push(item);
  return out;
}

describe("MinHeap", () => {
  it("returns undefined when empty", () => {
    const heap = new MinHeap<number>(ascending);
    expect(heap.size).toBe(0);
    expect(heap.pop()).toBeUndefined();
  });

  it("pops items in ascending order whatever the insertion order", () => {
    const heap = new MinHeap<number>(ascending);
    const values = [5, 3, 8, 1, 9, 2, 7, 3, 6, 0.5, 4];
    for (const value of values) heap.push(value);
    expect(heap.size).toBe(values.length);
    expect(drain(heap)).toEqual([...values].sort(ascending));
  });

  it("stays ordered when pushes and pops are interleaved", () => {
    const heap = new MinHeap<number>(ascending);
    heap.push(4);
    heap.push(2);
    expect(heap.pop()).toBe(2);
    heap.push(1);
    heap.push(3);
    expect(drain(heap)).toEqual([1, 3, 4]);
  });

  it("orders objects with a two-level comparator", () => {
    const heap = new MinHeap<{ distance: number; roads: number }>(
      (a, b) => a.distance - b.distance || a.roads - b.roads,
    );
    heap.push({ distance: 7, roads: 3 });
    heap.push({ distance: 6, roads: 2 });
    heap.push({ distance: 7, roads: 2 });
    expect(drain(heap)).toEqual([
      { distance: 6, roads: 2 },
      { distance: 7, roads: 2 },
      { distance: 7, roads: 3 },
    ]);
  });

  it("matches a full sort on a larger pseudo-random input", () => {
    const heap = new MinHeap<number>(ascending);
    // Fixed linear congruential sequence: the test is deterministic, no Math.random.
    const values = Array.from({ length: 200 }, (_, i) => (i * 7919 + 13) % 1009);
    for (const value of values) heap.push(value);
    expect(drain(heap)).toEqual([...values].sort(ascending));
  });
});
