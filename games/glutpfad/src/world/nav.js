// Navigation: walkability grid built from terrain blocking and static colliders, A* with a binary heap,
// string-pulled paths, connected components for instant "unreachable" answers and fast walkable line checks.
import { CollisionWorld } from './collision.js';

const SQRT2 = Math.SQRT2;
const TERRAIN_MARGIN = -0.25;      // terrain blocking value below which a cell counts as walkable

/**
 * Walkability grid + pathfinder for one level.
 */
export class NavGrid {
  /**
   * @param {import('./terrain.js').Terrain} terrain
   * @param {CollisionWorld} collision
   * @param {{agentRadius?:number, maxExpansions?:number}} [opts]
   */
  constructor(terrain, collision, opts = {}) {
    this.terrain = terrain;
    this.collision = collision;
    const [w, d] = terrain.size;
    this.cell = Math.min(2, Math.max(1, Math.sqrt((w * d) / 260000)));
    this.cols = Math.max(2, Math.ceil(w / this.cell));
    this.rows = Math.max(2, Math.ceil(d / this.cell));
    this.agentRadius = opts.agentRadius ?? 0.45;
    this.maxExpansions = opts.maxExpansions ?? 24000;
    const n = this.cols * this.rows;
    this.base = new Uint8Array(n);        // walkable by terrain alone
    this.walk = new Uint8Array(n);        // walkable including colliders
    this.comp = new Int32Array(n);        // connected component id (0 = blocked)
    this._compDirty = true;
    this._g = new Float32Array(n);
    this._f = new Float32Array(n);
    this._parent = new Int32Array(n);
    this._mark = new Uint32Array(n);      // search id when opened, search id + 1 when closed
    this._search = 1;
    this._heap = new Int32Array(1024);
    this._heapSize = 0;
    this._queue = new Int32Array(n);
    this._snap = { x: 0, z: 0, index: -1 };
    this.built = false;
  }

  /** Build the whole grid from the terrain and every collider currently registered. */
  build() {
    const { cols, rows, cell, terrain: T, base } = this;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) base[r * cols + c] = this._open(T, (c + 0.5) * cell, (r + 0.5) * cell) ? 1 : 0;
    }
    this.walk.set(base);
    const [w, d] = T.size;
    this.collision.query(0, 0, w, d, (col) => this._stampCollider(col));
    this._compDirty = true;
    this.built = true;
  }

  /**
   * Whether the terrain of a cell can be walked: its centre with some margin, and no blocked spot anywhere on its rim
   * (a single steep bump between two cell centres would otherwise catch everybody who follows a path across it).
   */
  _open(T, x, z) {
    if (!(T.blockAt(x, z) < TERRAIN_MARGIN)) return false;
    const h = this.cell * 0.5;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((i || j) && T.blockAt(x + i * h, z + j * h) >= 0) return false;
    const vx = Math.round(x / T.cell) * T.cell, vz = Math.round(z / T.cell) * T.cell;       // peaks sit on the terrain's own grid
    return Math.abs(vx - x) > h || Math.abs(vz - z) > h || T.blockAt(vx, vz) < 0;
  }

  _stampCollider(col) {
    const { cols, rows, cell, walk } = this;
    const pad = this.agentRadius + cell * 0.25;
    const c0 = Math.max(0, Math.floor((col.minX - pad) / cell)), c1 = Math.min(cols - 1, Math.floor((col.maxX + pad) / cell));
    const r0 = Math.max(0, Math.floor((col.minZ - pad) / cell)), r1 = Math.min(rows - 1, Math.floor((col.maxZ + pad) / cell));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (CollisionWorld.distance(col, (c + 0.5) * cell, (r + 0.5) * cell) < pad) walk[r * cols + c] = 0;
      }
    }
  }

  /** Re-evaluate the cells inside a rectangle after colliders changed there. */
  updateRegion(minX, minZ, maxX, maxZ) {
    if (!this.built) return;
    const { cols, rows, cell, walk, base } = this;
    const pad = this.agentRadius + cell;
    const c0 = Math.max(0, Math.floor((minX - pad) / cell)), c1 = Math.min(cols - 1, Math.floor((maxX + pad) / cell));
    const r0 = Math.max(0, Math.floor((minZ - pad) / cell)), r1 = Math.min(rows - 1, Math.floor((maxZ + pad) / cell));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) walk[r * cols + c] = base[r * cols + c];
    this.collision.query(minX - pad * 2, minZ - pad * 2, maxX + pad * 2, maxZ + pad * 2, (col) => this._stampCollider(col));
    this._compDirty = true;
  }

  _index(x, z) {
    const c = Math.floor(x / this.cell), r = Math.floor(z / this.cell);
    return c < 0 || r < 0 || c >= this.cols || r >= this.rows ? -1 : r * this.cols + c;
  }

  /** True when the nav cell under (x,z) can be walked by a default-sized agent. */
  isWalkable(x, z) {
    const i = this._index(x, z);
    return i >= 0 && this.walk[i] === 1;
  }

  _components() {
    if (!this._compDirty) return;
    const { cols, rows, walk, comp, _queue: q } = this;
    comp.fill(0);
    let id = 0;
    for (let start = 0; start < walk.length; start++) {
      if (!walk[start] || comp[start]) continue;
      id++;
      let head = 0, tail = 0;
      q[tail++] = start; comp[start] = id;
      while (head < tail) {
        const i = q[head++], c = i % cols, r = (i / cols) | 0;
        if (c > 0 && walk[i - 1] && !comp[i - 1]) { comp[i - 1] = id; q[tail++] = i - 1; }
        if (c < cols - 1 && walk[i + 1] && !comp[i + 1]) { comp[i + 1] = id; q[tail++] = i + 1; }
        if (r > 0 && walk[i - cols] && !comp[i - cols]) { comp[i - cols] = id; q[tail++] = i - cols; }
        if (r < rows - 1 && walk[i + cols] && !comp[i + cols]) { comp[i + cols] = id; q[tail++] = i + cols; }
      }
    }
    this._compDirty = false;
  }

  /** Connected-area id of the nav cell under (x,z); 0 when it is blocked. */
  componentAt(x, z) {
    this._components();
    const i = this._index(x, z);
    return i < 0 ? 0 : this.comp[i];
  }

  /**
   * Nearest walkable cell centre around (x,z) within maxDist metres. Returns a shared {x,z,index} or null.
   */
  nearestWalkable(x, z, maxDist = 6) {
    const { cols, rows, cell, walk, _snap: out } = this;
    const c0 = Math.min(cols - 1, Math.max(0, Math.floor(x / cell))), r0 = Math.min(rows - 1, Math.max(0, Math.floor(z / cell)));
    const i0 = r0 * cols + c0;
    if (walk[i0]) { out.x = x; out.z = z; out.index = i0; return out; }
    const rings = Math.ceil(maxDist / cell);
    let best = -1, bestD = Infinity;
    for (let ring = 1; ring <= rings; ring++) {
      for (let dr = -ring; dr <= ring; dr++) {
        const r = r0 + dr;
        if (r < 0 || r >= rows) continue;
        const edgeRow = dr === -ring || dr === ring;
        for (let dc = -ring; dc <= ring; dc += edgeRow ? 1 : 2 * ring) {
          const c = c0 + dc;
          if (c < 0 || c >= cols || !walk[r * cols + c]) continue;
          const d = Math.hypot((c + 0.5) * cell - x, (r + 0.5) * cell - z);
          if (d < bestD) { bestD = d; best = r * cols + c; }
        }
      }
      if (best >= 0 && bestD <= (ring + 0.5) * cell) break;
    }
    if (best < 0 || bestD > maxDist + cell) return null;
    out.x = ((best % cols) + 0.5) * cell; out.z = (((best / cols) | 0) + 0.5) * cell; out.index = best;
    return out;
  }

  /** True when the straight line a→b crosses only walkable nav cells. */
  walkableLine(ax, az, bx, bz) {
    const { cols, rows, cell, walk } = this;
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(len / (cell * 0.5)));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const c = Math.floor((ax + dx * t) / cell), r = Math.floor((az + dz * t) / cell);
      if (c < 0 || r < 0 || c >= cols || r >= rows || !walk[r * cols + c]) return false;
    }
    return true;
  }

  _push(i) {
    let heap = this._heap;
    if (this._heapSize >= heap.length) {
      heap = new Int32Array(heap.length * 2);
      heap.set(this._heap);
      this._heap = heap;
    }
    const f = this._f;
    let k = this._heapSize++;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (f[heap[p]] <= f[i]) break;
      heap[k] = heap[p]; k = p;
    }
    heap[k] = i;
  }

  _pop() {
    const heap = this._heap, f = this._f;
    const top = heap[0];
    const last = heap[--this._heapSize];
    const n = this._heapSize;
    let k = 0;
    for (;;) {
      let child = k * 2 + 1;
      if (child >= n) break;
      if (child + 1 < n && f[heap[child + 1]] < f[heap[child]]) child++;
      if (f[heap[child]] >= f[last]) break;
      heap[k] = heap[child]; k = child;
    }
    heap[k] = last;
    return top;
  }

  /**
   * Shortest walkable route. Start and goal are snapped to the nearest walkable cell (within 6 m).
   * @param {{x:number,z:number}} from
   * @param {{x:number,z:number}} to
   * @returns {{x:number,z:number}[]|null} smoothed waypoints including start and goal, or null when unreachable
   */
  findPath(from, to) {
    if (!this.built || !from || !to) return null;
    const { cols, rows, cell, walk } = this;
    const sSnap = this.nearestWalkable(from.x, from.z);
    if (!sSnap) return null;
    const start = sSnap.index, sx = sSnap.x, sz = sSnap.z;
    const gSnap = this.nearestWalkable(to.x, to.z);
    if (!gSnap) return null;
    const goal = gSnap.index, gx = gSnap.x, gz = gSnap.z;
    this._components();
    if (this.comp[start] !== this.comp[goal]) return null;
    if (start === goal || this.walkableLine(sx, sz, gx, gz)) return [{ x: sx, z: sz }, { x: gx, z: gz }];

    const g = this._g, f = this._f, parent = this._parent, mark = this._mark;
    if (this._search > 0xfffffff0) { mark.fill(0); this._search = 1; }
    const open = (this._search += 2), closed = open + 1;
    const gc = goal % cols, gr = (goal / cols) | 0;
    this._heapSize = 0;
    g[start] = 0; f[start] = 0; parent[start] = -1; mark[start] = open;
    this._push(start);
    let expansions = 0, found = false;
    while (this._heapSize > 0) {
      const cur = this._pop();
      if (mark[cur] === closed) continue;
      mark[cur] = closed;
      if (cur === goal) { found = true; break; }
      if (++expansions > this.maxExpansions) break;
      const c = cur % cols, r = (cur / cols) | 0, gCur = g[cur];
      for (let dr = -1; dr <= 1; dr++) {
        const nr = r + dr;
        if (nr < 0 || nr >= rows) continue;
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nc = c + dc;
          if (nc < 0 || nc >= cols) continue;
          const ni = nr * cols + nc;
          if (!walk[ni] || mark[ni] === closed) continue;
          if (dr && dc && (!walk[cur + dc] || !walk[cur + dr * cols])) continue;   // no corner cutting
          const ng = gCur + (dr && dc ? SQRT2 : 1);
          if (mark[ni] === open && ng >= g[ni]) continue;
          const ax = Math.abs(nc - gc), az = Math.abs(nr - gr);
          g[ni] = ng;
          f[ni] = ng + (ax > az ? ax + az * (SQRT2 - 1) : az + ax * (SQRT2 - 1)) * 1.001;
          parent[ni] = cur; mark[ni] = open;
          this._push(ni);
        }
      }
    }
    if (!found) return null;

    const cells = [];
    for (let i = goal; i >= 0; i = parent[i]) cells.push(i);
    cells.reverse();
    const pts = cells.map((i) => ({ x: ((i % cols) + 0.5) * cell, z: (((i / cols) | 0) + 0.5) * cell }));
    pts[0].x = sx; pts[0].z = sz;
    pts[pts.length - 1].x = gx; pts[pts.length - 1].z = gz;

    // String pulling: keep only the corners that are needed to stay on walkable ground.
    const out = [pts[0]];
    let anchor = 0;
    while (anchor < pts.length - 1) {
      let next = anchor + 1;
      for (let probe = Math.min(pts.length - 1, anchor + 80); probe > next; probe--) {
        if (this.walkableLine(pts[anchor].x, pts[anchor].z, pts[probe].x, pts[probe].z)) { next = probe; break; }
      }
      out.push(pts[next]);
      anchor = next;
    }
    return out;
  }
}
