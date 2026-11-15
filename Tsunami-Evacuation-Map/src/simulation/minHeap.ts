/**
 * Binary min-heap used as Dijkstra's priority queue.
 *
 * Why not a sorted array: re-sorting on every insert costs O(n log n) per operation. A heap stored
 * in a flat array gives O(log n) push and pop, which is what makes Dijkstra O((V + E) log V).
 * Written by hand (about 60 lines) so the project has no runtime dependency beyond React.
 */

/** Returns a negative number if `a` should leave the heap before `b`, positive if after, 0 if equal. */
export type Comparator<T> = (a: T, b: T) => number;

export class MinHeap<T> {
  // Implicit binary tree: the children of index i are at 2i + 1 and 2i + 2, its parent at (i - 1) / 2.
  private readonly items: T[] = [];
  private readonly compare: Comparator<T>;

  constructor(compare: Comparator<T>) {
    this.compare = compare;
  }

  /** Number of items currently in the heap. O(1). */
  get size(): number {
    return this.items.length;
  }

  /** Adds an item. O(log n): the item rises until its parent is no larger. */
  push(item: T): void {
    this.items.push(item);
    this.siftUp(this.items.length - 1);
  }

  /** Removes and returns the smallest item, or undefined if the heap is empty. O(log n). */
  pop(): T | undefined {
    if (this.items.length === 0) return undefined;
    const smallest = this.at(0);
    const last = this.items.pop() as T;
    if (this.items.length > 0) {
      this.items[0] = last;
      this.siftDown(0);
    }
    return smallest;
  }

  /** Item at an index the caller has already checked is in range. */
  private at(index: number): T {
    return this.items[index] as T;
  }

  private swap(i: number, j: number): void {
    const held = this.at(i);
    this.items[i] = this.at(j);
    this.items[j] = held;
  }

  private siftUp(start: number): void {
    let child = start;
    while (child > 0) {
      const parent = (child - 1) >> 1;
      if (this.compare(this.at(child), this.at(parent)) >= 0) return;
      this.swap(child, parent);
      child = parent;
    }
  }

  private siftDown(start: number): void {
    const size = this.items.length;
    let parent = start;
    for (;;) {
      const left = 2 * parent + 1;
      const right = left + 1;
      let smallest = parent;
      if (left < size && this.compare(this.at(left), this.at(smallest)) < 0) smallest = left;
      if (right < size && this.compare(this.at(right), this.at(smallest)) < 0) smallest = right;
      if (smallest === parent) return;
      this.swap(parent, smallest);
      parent = smallest;
    }
  }
}
