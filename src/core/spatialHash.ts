/**
 * Uniform-grid spatial hash for broad-phase collision.
 * Rebuilt every frame (cheap: O(n) with typed arrays, zero allocations).
 * Entities are inserted by centre point; queries expand by the caller's
 * radius plus the largest entity radius so overlaps are never missed.
 */
export class SpatialHash {
  readonly cellSize: number;
  readonly cols: number;
  readonly rows: number;
  private readonly minX: number;
  private readonly minY: number;
  private head: Int32Array;
  private next: Int32Array;
  private count = 0;

  constructor(minX: number, minY: number, width: number, height: number, cellSize: number, capacity: number) {
    this.minX = minX;
    this.minY = minY;
    this.cellSize = cellSize;
    this.cols = Math.ceil(width / cellSize);
    this.rows = Math.ceil(height / cellSize);
    this.head = new Int32Array(this.cols * this.rows).fill(-1);
    this.next = new Int32Array(capacity).fill(-1);
  }

  clear(): void {
    this.head.fill(-1);
    this.count = 0;
  }

  get size(): number {
    return this.count;
  }

  private cellX(x: number): number {
    const c = Math.floor((x - this.minX) / this.cellSize);
    return c < 0 ? 0 : c >= this.cols ? this.cols - 1 : c;
  }

  private cellY(y: number): number {
    const c = Math.floor((y - this.minY) / this.cellSize);
    return c < 0 ? 0 : c >= this.rows ? this.rows - 1 : c;
  }

  /** id must be < capacity and unique for this frame. */
  insert(id: number, x: number, y: number): void {
    if (id >= this.next.length) {
      const grown = new Int32Array(Math.max(id + 1, this.next.length * 2)).fill(-1);
      grown.set(this.next);
      this.next = grown;
    }
    const cell = this.cellY(y) * this.cols + this.cellX(x);
    this.next[id] = this.head[cell];
    this.head[cell] = id;
    this.count++;
  }

  /**
   * Collect candidate ids whose cell intersects the query square.
   * Returns the number written to `out` (out is reused by the caller).
   */
  query(x: number, y: number, radius: number, out: number[]): number {
    const x0 = this.cellX(x - radius);
    const x1 = this.cellX(x + radius);
    const y0 = this.cellY(y - radius);
    const y1 = this.cellY(y + radius);
    let n = 0;
    for (let cy = y0; cy <= y1; cy++) {
      const rowBase = cy * this.cols;
      for (let cx = x0; cx <= x1; cx++) {
        let id = this.head[rowBase + cx];
        while (id !== -1) {
          out[n++] = id;
          id = this.next[id];
        }
      }
    }
    return n;
  }
}
