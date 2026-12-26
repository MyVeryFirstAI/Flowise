// Static collision: circles and thick segments in a spatial hash, plus terrain constraints (corridor rim, steep slopes,
// deep water, level bounds). Movement is sub-stepped (no tunnelling) and slides along obstacles without pushing back.

const BUCKET = 8;            // spatial hash cell size in metres
/** Sine and cosine of the turns tried when a step along rock is caught (35, 60 and 80 degrees to either side). */
const TURNS = [0.61, 1.05, 1.4].flatMap((a) => [Math.sin(a), Math.cos(a) * 0.9, -Math.sin(a), Math.cos(a) * 0.9]);
const MAX_SUBSTEPS = 24;
const DEFAULT_HEIGHT = 4;    // collider height used by ray tests when none is given

const warn = (msg) => console.warn(`[collision] ${msg}`);

/**
 * Static collider store + movement resolution against colliders and terrain.
 * Collider shapes: circle {x,z,r} or thick segment {x1,z1,x2,z2,thick} (thick = full width). Optional: id, h (height for
 * ray tests, default 4 m), sight:false (never blocks rays).
 */
export class CollisionWorld {
  /** @param {import('./terrain.js').Terrain} terrain */
  constructor(terrain) {
    this.terrain = terrain;
    this.cols = Math.max(1, Math.ceil(terrain.size[0] / BUCKET));
    this.rows = Math.max(1, Math.ceil(terrain.size[1] / BUCKET));
    this.buckets = new Array(this.cols * this.rows).fill(null);
    this.byId = new Map();
    this.count = 0;
    /** called with (minX, minZ, maxX, maxZ) whenever a collider is added or removed */
    this.onChange = null;
    this._stamp = 0;
    this._autoId = 0;
    this._gx = 0;
    this._gz = 0;
    this._hit = { t: 0, nx: 0, nz: 0, collider: null, _nx: 0, _nz: 0 };
  }

  /**
   * Add a static collider. Returns its id, or null when the definition is invalid (a warning is logged).
   * An existing collider with the same id is replaced.
   */
  add(def) {
    if (!def || typeof def !== 'object') { warn('ignoring empty collider'); return null; }
    let c;
    if (Number.isFinite(def.x1) && Number.isFinite(def.z1) && Number.isFinite(def.x2) && Number.isFinite(def.z2)) {
      const half = Math.max(0.05, (Number.isFinite(def.thick) ? def.thick : 0.6) * 0.5);
      const vx = def.x2 - def.x1, vz = def.z2 - def.z1, len = Math.hypot(vx, vz);
      c = { seg: true, x: (def.x1 + def.x2) * 0.5, z: (def.z1 + def.z2) * 0.5, r: half,
        x1: def.x1, z1: def.z1, vx, vz, len, inv: len > 0 ? 1 / (len * len) : 0 };
      c.minX = Math.min(def.x1, def.x2) - half; c.maxX = Math.max(def.x1, def.x2) + half;
      c.minZ = Math.min(def.z1, def.z2) - half; c.maxZ = Math.max(def.z1, def.z2) + half;
    } else if (Number.isFinite(def.x) && Number.isFinite(def.z) && Number.isFinite(def.r) && def.r > 0) {
      c = { seg: false, x: def.x, z: def.z, r: def.r, x1: 0, z1: 0, vx: 0, vz: 0, len: 0, inv: 0 };
      c.minX = def.x - def.r; c.maxX = def.x + def.r; c.minZ = def.z - def.r; c.maxZ = def.z + def.r;
    } else {
      warn(`ignoring invalid collider ${JSON.stringify(def)}`);
      return null;
    }
    c.id = def.id ?? `_c${++this._autoId}`;
    c.h = Number.isFinite(def.h) ? def.h : DEFAULT_HEIGHT;
    c.sight = def.sight !== false;
    c.y = this.terrain.heightAt(c.x, c.z);
    c.stamp = 0;
    if (this.byId.has(c.id)) this.remove(c.id);
    this.byId.set(c.id, c);
    this.count++;
    this._eachBucket(c.minX, c.minZ, c.maxX, c.maxZ, (i) => { (this.buckets[i] ??= []).push(c); });
    this.onChange?.(c.minX, c.minZ, c.maxX, c.maxZ);
    return c.id;
  }

  /** Remove a collider by id. Returns true when it existed. */
  remove(id) {
    const c = this.byId.get(id);
    if (!c) return false;
    this.byId.delete(id);
    this.count--;
    this._eachBucket(c.minX, c.minZ, c.maxX, c.maxZ, (i) => {
      const b = this.buckets[i];
      const k = b ? b.indexOf(c) : -1;
      if (k >= 0) { b[k] = b[b.length - 1]; b.pop(); }
    });
    this.onChange?.(c.minX, c.minZ, c.maxX, c.maxZ);
    return true;
  }

  /** True when a collider with this id exists. */
  has(id) { return this.byId.has(id); }

  _eachBucket(minX, minZ, maxX, maxZ, fn) {
    const c0 = Math.max(0, Math.floor(minX / BUCKET)), c1 = Math.min(this.cols - 1, Math.floor(maxX / BUCKET));
    const r0 = Math.max(0, Math.floor(minZ / BUCKET)), r1 = Math.min(this.rows - 1, Math.floor(maxZ / BUCKET));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) fn(r * this.cols + c);
  }

  /** Distance from (x,z) to the collider surface (negative inside). */
  static distance(c, x, z) {
    let cx = c.x, cz = c.z;
    if (c.seg) {
      let t = ((x - c.x1) * c.vx + (z - c.z1) * c.vz) * c.inv;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      cx = c.x1 + c.vx * t; cz = c.z1 + c.vz * t;
    }
    return Math.hypot(x - cx, z - cz) - c.r;
  }

  /** True when a circle at (x,z) with the given radius touches any collider. */
  overlaps(x, z, radius = 0) {
    const c0 = Math.max(0, Math.floor((x - radius) / BUCKET)), c1 = Math.min(this.cols - 1, Math.floor((x + radius) / BUCKET));
    const r0 = Math.max(0, Math.floor((z - radius) / BUCKET)), r1 = Math.min(this.rows - 1, Math.floor((z + radius) / BUCKET));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const b = this.buckets[r * this.cols + c];
        if (!b) continue;
        for (let k = 0; k < b.length; k++) if (CollisionWorld.distance(b[k], x, z) < radius) return true;
      }
    }
    return false;
  }

  /** Deepest penetration of a circle into any collider (<= 0 when it touches none). */
  penetration(x, z, radius) {
    const c0 = Math.max(0, Math.floor((x - radius) / BUCKET)), c1 = Math.min(this.cols - 1, Math.floor((x + radius) / BUCKET));
    const r0 = Math.max(0, Math.floor((z - radius) / BUCKET)), r1 = Math.min(this.rows - 1, Math.floor((z + radius) / BUCKET));
    let worst = 0;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const b = this.buckets[r * this.cols + c];
        if (!b) continue;
        for (let k = 0; k < b.length; k++) {
          const pen = radius - CollisionWorld.distance(b[k], x, z);
          if (pen > worst) worst = pen;
        }
      }
    }
    return worst;
  }

  /**
   * Call fn(collider) once for every collider whose bounds touch the rectangle.
   * @param {(c:object)=>void} fn
   */
  query(minX, minZ, maxX, maxZ, fn) {
    const stamp = ++this._stamp;
    const c0 = Math.max(0, Math.floor(minX / BUCKET)), c1 = Math.min(this.cols - 1, Math.floor(maxX / BUCKET));
    const r0 = Math.max(0, Math.floor(minZ / BUCKET)), r1 = Math.min(this.rows - 1, Math.floor(maxZ / BUCKET));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const b = this.buckets[r * this.cols + c];
        if (!b) continue;
        for (let k = 0; k < b.length; k++) {
          const col = b[k];
          if (col.stamp === stamp) continue;
          col.stamp = stamp;
          if (col.maxX >= minX && col.minX <= maxX && col.maxZ >= minZ && col.minZ <= maxZ) fn(col);
        }
      }
    }
  }

  /** Push the circle (pos, radius) out of every collider it penetrates. Returns true when it was moved. */
  _depenetrate(pos, radius, hintX, hintZ) {
    let moved = false;
    for (let iter = 0; iter < 4; iter++) {
      let any = false;
      const c0 = Math.max(0, Math.floor((pos.x - radius) / BUCKET)), c1 = Math.min(this.cols - 1, Math.floor((pos.x + radius) / BUCKET));
      const r0 = Math.max(0, Math.floor((pos.z - radius) / BUCKET)), r1 = Math.min(this.rows - 1, Math.floor((pos.z + radius) / BUCKET));
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const b = this.buckets[r * this.cols + c];
          if (!b) continue;
          for (let k = 0; k < b.length; k++) {
            const col = b[k];
            let cx = col.x, cz = col.z;
            if (col.seg) {
              let t = ((pos.x - col.x1) * col.vx + (pos.z - col.z1) * col.vz) * col.inv;
              t = t < 0 ? 0 : t > 1 ? 1 : t;
              cx = col.x1 + col.vx * t; cz = col.z1 + col.vz * t;
            }
            const rr = radius + col.r;
            let ex = pos.x - cx, ez = pos.z - cz;
            const d2 = ex * ex + ez * ez;
            if (d2 >= rr * rr) continue;
            let d = Math.sqrt(d2);
            if (d < 1e-5) {
              // centre exactly on the collider core: leave against the travel direction, or sideways for walls
              if (col.seg && col.len > 0) { ex = -col.vz / col.len; ez = col.vx / col.len; } else { ex = -hintX; ez = -hintZ; }
              const l = Math.hypot(ex, ez);
              if (l < 1e-5) { ex = 1; ez = 0; } else { ex /= l; ez /= l; }
              d = 0;
            } else { ex /= d; ez /= d; }
            pos.x += ex * (rr - d + 1e-4);
            pos.z += ez * (rr - d + 1e-4);
            any = moved = true;
          }
        }
      }
      if (!any) break;
    }
    return moved;
  }

  /**
   * Unit gradient of the terrain blocking field at (x,z) (points toward "more blocked"); false when flat.
   * With escape = true and a position beyond the corridor rim, the rim distance is used instead so the way out
   * always leads back into the playable area (cliff faces are local maxima of the blocking field).
   */
  _blockGradient(x, z, escape = false) {
    const T = this.terrain, e = T.cell * 0.5;
    let gx, gz;
    if (escape && T.edgeAt(x, z) > T.edgeLimit - 0.2) {
      gx = T.edgeAt(x + e, z) - T.edgeAt(x - e, z);
      gz = T.edgeAt(x, z + e) - T.edgeAt(x, z - e);
    } else {
      gx = T.blockAt(x + e, z) - T.blockAt(x - e, z);
      gz = T.blockAt(x, z + e) - T.blockAt(x, z - e);
    }
    const l = Math.hypot(gx, gz);
    if (l < 1e-6) return false;
    this._gx = gx / l; this._gz = gz / l;
    return true;
  }

  /**
   * Move a circle by (dx,dz): slides along colliders, the corridor rim, steep slopes, deep water and the level
   * bounds; pushes out of colliders it is stuck in; sets pos.y to the ground height.
   * @param {{x:number,y:number,z:number}} pos mutated
   */
  resolveMove(pos, radius, dx, dz) {
    const T = this.terrain;
    if (!Number.isFinite(pos.x) || !Number.isFinite(pos.z)) { pos.x = T.size[0] * 0.5; pos.z = T.size[1] * 0.5; }
    if (!Number.isFinite(dx) || !Number.isFinite(dz)) { dx = 0; dz = 0; }
    const r = radius > 0.05 ? radius : 0.05;
    const stepLen = Math.max(0.15, r * 0.6);
    let len = Math.hypot(dx, dz);
    if (len > stepLen * MAX_SUBSTEPS) { const k = stepLen * MAX_SUBSTEPS / len; dx *= k; dz *= k; len = stepLen * MAX_SUBSTEPS; }
    const steps = Math.max(1, Math.ceil(len / stepLen));
    const sxFull = dx / steps, szFull = dz / steps;

    for (let i = 0; i < steps; i++) {
      const x0 = pos.x, z0 = pos.z;
      let sx = sxFull, sz = szFull;
      const b0 = T.blockAt(x0, z0);
      if (b0 >= 0) {
        // Stuck in blocked terrain (bad spawn, knockback): drift downhill of the blocking field, never deeper in.
        if (this._blockGradient(x0, z0, true)) {
          const into = sx * this._gx + sz * this._gz;
          if (into > 0) { sx -= this._gx * into; sz -= this._gz * into; }
          sx -= this._gx * 0.12; sz -= this._gz * 0.12;
        }
      } else if (T.blockAt(x0 + sx, z0 + sz) >= 0) {
        // Slide: drop the component of the step that points into the blocked area.
        let ok = false;
        if (this._blockGradient(x0 + sx, z0 + sz)) {
          const into = sx * this._gx + sz * this._gz;
          if (into > 0) { sx -= this._gx * into; sz -= this._gz * into; }
          ok = T.blockAt(x0 + sx, z0 + sz) < 0;
        }
        if (!ok && this._blockGradient(x0, z0)) {
          sx = sxFull; sz = szFull;
          const into = sx * this._gx + sz * this._gz;
          if (into > 0) { sx -= this._gx * into; sz -= this._gz * into; }
          ok = T.blockAt(x0 + sx, z0 + sz) < 0;
        }
        // Rounded walls and single bumps leave no room along the tangent: look for the smallest turn that does.
        for (let k = 0; !ok && k < TURNS.length; k += 2) {
          sx = sxFull * TURNS[k + 1] - szFull * TURNS[k]; sz = sxFull * TURNS[k] + szFull * TURNS[k + 1];
          ok = T.blockAt(x0 + sx, z0 + sz) < -0.02;
        }
        if (!ok) { sx = 0; sz = 0; }
      }
      pos.x = x0 + sx; pos.z = z0 + sz;
      const tx = pos.x, tz = pos.z;
      if (this.count && this._depenetrate(pos, r, sxFull, szFull)
        && (this.penetration(pos.x, pos.z, r) > 0.004 || (b0 < 0 && T.blockAt(pos.x, pos.z) >= 0))) {
        // Wedged between colliders or pushed into blocked terrain: stay put. An actor that started inside a
        // collider (a gate closed on it) may still take any step that does not lead deeper in.
        const pen0 = this.penetration(x0, z0, r);
        if (pen0 > 0.004 && this.penetration(tx, tz, r) <= pen0 && (b0 >= 0 || T.blockAt(tx, tz) < 0)) { pos.x = tx; pos.z = tz; }
        else { pos.x = x0; pos.z = z0; }
      }
    }
    const [w, d] = T.size;
    pos.x = pos.x < 1 ? 1 : pos.x > w - 1 ? w - 1 : pos.x;
    pos.z = pos.z < 1 ? 1 : pos.z > d - 1 ? d - 1 : pos.z;
    pos.y = T.heightAt(pos.x, pos.z);
  }

  /**
   * Nearest collider hit of a ray in the XZ plane. The ray carries its height (oy + t * dy) so low props do not
   * block high rays. Returns a shared record {t, nx, nz, collider} or null.
   * @param {number} dx unit direction (3D) x component
   */
  raycast(ox, oy, oz, dx, dy, dz, maxDist) {
    const ex = ox + dx * maxDist, ez = oz + dz * maxDist;
    const minX = Math.min(ox, ex), maxX = Math.max(ox, ex), minZ = Math.min(oz, ez), maxZ = Math.max(oz, ez);
    const c0 = Math.max(0, Math.floor(minX / BUCKET)), c1 = Math.min(this.cols - 1, Math.floor(maxX / BUCKET));
    const r0 = Math.max(0, Math.floor(minZ / BUCKET)), r1 = Math.min(this.rows - 1, Math.floor(maxZ / BUCKET));
    const hit = this._hit, stamp = ++this._stamp;
    let best = maxDist, found = false;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const b = this.buckets[r * this.cols + c];
        if (!b) continue;
        for (let k = 0; k < b.length; k++) {
          const col = b[k];
          if (col.stamp === stamp) continue;
          col.stamp = stamp;
          if (!col.sight || col.maxX < minX || col.minX > maxX || col.maxZ < minZ || col.minZ > maxZ) continue;
          const t = col.seg ? rayCapsule(col, ox, oz, dx, dz, best, hit) : rayCircle(col.x, col.z, col.r, ox, oz, dx, dz, best, hit);
          if (t < 0 || t >= best) continue;
          const y = oy + dy * t;
          // a long wall follows the ground: measure its height where the ray meets it, not at its centre
          const base = col.seg && col.len > 4 ? this.terrain.heightAt(ox + dx * t, oz + dz * t) : col.y;
          if (y > base + col.h || y < base - 2) continue;
          best = t; found = true;
          hit.t = t; hit.nx = hit._nx; hit.nz = hit._nz; hit.collider = col;
        }
      }
    }
    return found ? hit : null;
  }
}

/** Ray vs circle in 2D. Returns entry distance (0 when starting inside) or -1; writes the normal to out._nx/_nz. */
function rayCircle(cx, cz, r, ox, oz, dx, dz, maxT, out) {
  const mx = ox - cx, mz = oz - cz;
  const a = dx * dx + dz * dz;
  const c = mx * mx + mz * mz - r * r;
  if (c <= 0) {
    const l = Math.hypot(mx, mz) || 1;
    out._nx = mx / l; out._nz = mz / l;
    return 0;
  }
  if (a < 1e-10) return -1;
  const b = mx * dx + mz * dz;
  if (b >= 0) return -1;
  const disc = b * b - a * c;
  if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / a;
  if (t < 0 || t > maxT) return -1;
  out._nx = (mx + dx * t) / r; out._nz = (mz + dz * t) / r;
  return t;
}

/** Ray vs thick segment (capsule) in 2D. */
function rayCapsule(c, ox, oz, dx, dz, maxT, out) {
  if (c.len < 1e-6) return rayCircle(c.x1, c.z1, c.r, ox, oz, dx, dz, maxT, out);
  const ux = c.vx / c.len, uz = c.vz / c.len;          // along the segment
  const px = (ox - c.x1) * ux + (oz - c.z1) * uz;       // origin in segment space
  const py = -(ox - c.x1) * uz + (oz - c.z1) * ux;
  const qx = dx * ux + dz * uz, qy = -dx * uz + dz * ux;
  let best = -1, nx = 0, nz = 0;
  if (px >= 0 && px <= c.len && Math.abs(py) <= c.r) {
    const s = py >= 0 ? 1 : -1;
    out._nx = -uz * s; out._nz = ux * s;
    return 0;
  }
  if (Math.abs(qy) > 1e-9) {
    const side = py > 0 ? 1 : -1;
    const t = (side * c.r - py) / qy;
    const at = px + qx * t;
    if (t >= 0 && t <= maxT && at >= 0 && at <= c.len && qy * side < 0) { best = t; nx = -uz * side; nz = ux * side; }
  }
  const t1 = rayCircle(c.x1, c.z1, c.r, ox, oz, dx, dz, maxT, out);
  if (t1 >= 0 && (best < 0 || t1 < best)) { best = t1; nx = out._nx; nz = out._nz; }
  const t2 = rayCircle(c.x1 + c.vx, c.z1 + c.vz, c.r, ox, oz, dx, dz, maxT, out);
  if (t2 >= 0 && (best < 0 || t2 < best)) { best = t2; nx = out._nx; nz = out._nz; }
  out._nx = nx; out._nz = nz;
  return best;
}
