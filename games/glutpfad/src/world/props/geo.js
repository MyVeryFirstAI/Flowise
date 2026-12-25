// Procedural geometry builder for props: accumulates coloured, textured primitives under a transform stack and
// returns plain typed-array geometry data that can be merged per cell or turned into a BufferGeometry.
import * as THREE from '../../three.js';
import { TAU, noise2, makeRng } from '../../core/util.js';

const _color = new THREE.Color();
const _q = new THREE.Quaternion();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const _mat = new THREE.Matrix4();
const _euler = new THREE.Euler();
const _pos = new THREE.Vector3(), _scl = new THREE.Vector3();

/**
 * Linear [r,g,b] of an sRGB hex colour (arrays are passed through).
 * @param {number|number[]} c
 * @returns {number[]}
 */
export function lin(c) {
  if (Array.isArray(c)) return c;
  _color.setHex(c);
  return [_color.r, _color.g, _color.b];
}

/** Mix two colours (hex or linear arrays) in linear space. */
export function mixColor(a, b, t) {
  const A = lin(a), B = lin(b);
  return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
}

/** Cheap 3D-ish value noise in [0,1] built from two 2D slices. */
export function noise3(x, y, z, seed = 0) {
  return (noise2(x + z * 0.71, y - z * 0.53, seed) + noise2(z - x * 0.37, y * 0.83 + x * 0.61, seed + 19)) * 0.5;
}

const ICO_CACHE = new Map();

/** Unit icosphere {pos: number[], idx: number[]} for a subdivision level (cached). */
function icosphere(detail) {
  let ico = ICO_CACHE.get(detail);
  if (ico) return ico;
  const t = (1 + Math.sqrt(5)) / 2;
  const pos = [-1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, 0, 0, -1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, t, 0, -1, t, 0, 1, -t, 0, -1, -t, 0, 1];
  let idx = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8,
    3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  const normalize = (i) => {
    const l = Math.hypot(pos[i], pos[i + 1], pos[i + 2]);
    pos[i] /= l; pos[i + 1] /= l; pos[i + 2] /= l;
  };
  for (let i = 0; i < pos.length; i += 3) normalize(i);
  for (let d = 0; d < detail; d++) {
    const mid = new Map(), next = [];
    const midpoint = (a, b) => {
      const key = a < b ? a * 65536 + b : b * 65536 + a;
      let m = mid.get(key);
      if (m === undefined) {
        m = pos.length / 3;
        pos.push((pos[a * 3] + pos[b * 3]) / 2, (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2, (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2);
        normalize(m * 3);
        mid.set(key, m);
      }
      return m;
    };
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2];
      const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
      next.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
    }
    idx = next;
  }
  ico = { pos, idx };
  ICO_CACHE.set(detail, ico);
  return ico;
}

/**
 * Geometry accumulator. All primitives are emitted in the current transform (see at()/end()) with the current
 * colour (bottom → top gradient), wind weight and glow value.
 */
export class Geo {
  /** @param {number} [seed] seed of the builder's own random generator (per-primitive brightness variation) */
  constructor(seed = 1) {
    this.p = []; this.n = []; this.t = []; this.c = []; this.w = []; this.e = []; this.i = [];
    this.count = 0;
    this.rng = makeRng(seed);
    this.m = new THREE.Matrix4();
    this._nm = new THREE.Matrix3();
    this._stack = [];
    this._colA = [1, 1, 1]; this._colB = this._colA;
    this._k = 1;
    /** brightness variation applied per primitive (0 = none) */
    this.varyAmt = 0;
    /** texture repeats per metre */
    this.uvS = 0.5;
    /** wind weight at the bottom / top of following primitives */
    this.wind0 = 0; this.wind1 = 0;
    /** emissive share (0..1) of following primitives */
    this.glow = 0;
    /** low-detail mode: round primitives use fewer segments (same shapes and colours, for distant LODs) */
    this.low = false;
    this._hasWind = false; this._hasGlow = false;
  }

  // ------------------------------------------------------------------ state

  /** Set the colour of following primitives; `top` makes a vertical gradient. Hex sRGB or linear arrays. */
  color(bottom, top = null) {
    this._colA = lin(bottom);
    this._colB = top === null ? this._colA : lin(top);
    return this;
  }

  /** Per-primitive random brightness variation (± amount). */
  vary(amount) { this.varyAmt = amount; return this; }

  /** Wind weight for following primitives (bottom → top). */
  wind(bottom, top = bottom) { this.wind0 = bottom; this.wind1 = top; return this; }

  /** Push a transform: translation, yaw (ry), pitch (rx), roll (rz), uniform or [x,y,z] scale. */
  at(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    this._stack.push(this.m.clone());
    _euler.set(rx, ry, rz, 'YXZ');
    _q.setFromEuler(_euler);
    if (Array.isArray(s)) _scl.set(s[0], s[1], s[2]); else _scl.set(s, s, s);
    _mat.compose(_pos.set(x, y, z), _q, _scl);
    this.m.multiply(_mat);
    this._nm.getNormalMatrix(this.m);
    return this;
  }

  /** Push an arbitrary matrix. */
  push(matrix) {
    this._stack.push(this.m.clone());
    this.m.multiply(matrix);
    this._nm.getNormalMatrix(this.m);
    return this;
  }

  /** Pop the last transform. */
  end() {
    const m = this._stack.pop();
    if (m) { this.m.copy(m); this._nm.getNormalMatrix(this.m); }
    return this;
  }

  _begin() { this._k = this.varyAmt ? 1 + (this.rng() - 0.5) * 2 * this.varyAmt : 1; }

  _vert(x, y, z, nx, ny, nz, u, v, t = 0) {
    const e = this.m.elements, ne = this._nm.elements;
    this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    const ax = ne[0] * nx + ne[3] * ny + ne[6] * nz, ay = ne[1] * nx + ne[4] * ny + ne[7] * nz, az = ne[2] * nx + ne[5] * ny + ne[8] * nz;
    const inv = 1 / (Math.hypot(ax, ay, az) || 1);
    this.n.push(ax * inv, ay * inv, az * inv);
    this.t.push(u, v);
    const A = this._colA, B = this._colB, k = this._k;
    this.c.push((A[0] + (B[0] - A[0]) * t) * k, (A[1] + (B[1] - A[1]) * t) * k, (A[2] + (B[2] - A[2]) * t) * k);
    const w = this.wind0 + (this.wind1 - this.wind0) * t;
    if (w > 0) this._hasWind = true;
    if (this.glow > 0) this._hasGlow = true;
    this.w.push(w);
    this.e.push(this.glow);
    return this.count++;
  }

  // ------------------------------------------------------------------ primitives

  /**
   * Flat quad a,b,c,d (counter-clockwise seen from the front; a,b = bottom edge, c,d = top edge).
   * @param {number[]} ts gradient position per corner
   */
  quad(a, b, c, d, ts = QUAD_T, begin = true) {
    if (begin) this._begin();
    let nx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]);
    let ny = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]);
    let nz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
    if (nx === 0 && ny === 0 && nz === 0) {      // a and d coincide (triangle-like quad): use the other diagonal
      nx = (c[1] - b[1]) * (d[2] - b[2]) - (c[2] - b[2]) * (d[1] - b[1]);
      ny = (c[2] - b[2]) * (d[0] - b[0]) - (c[0] - b[0]) * (d[2] - b[2]);
      nz = (c[0] - b[0]) * (d[1] - b[1]) - (c[1] - b[1]) * (d[0] - b[0]);
    }
    const s = this.uvS;
    const lu = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * s, lv = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) * s;
    const u0 = a[0] * s * 0.37 + a[2] * s * 0.41;        // offset by position so neighbours do not repeat
    const v0 = a[1] * s;
    const i0 = this._vert(a[0], a[1], a[2], nx, ny, nz, u0, v0, ts[0]);
    this._vert(b[0], b[1], b[2], nx, ny, nz, u0 + lu, v0, ts[1]);
    this._vert(c[0], c[1], c[2], nx, ny, nz, u0 + lu, v0 + lv, ts[2]);
    this._vert(d[0], d[1], d[2], nx, ny, nz, u0, v0 + lv, ts[3]);
    this.i.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
    return this;
  }

  /** Flat triangle a,b,c (counter-clockwise). */
  tri(a, b, c, ts = TRI_T) {
    this._begin();
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const s = this.uvS, horiz = Math.abs(ny) > Math.abs(nx) + Math.abs(nz);
    const uv = (p) => (horiz ? [p[0] * s, p[2] * s] : [(p[0] + p[2]) * s, p[1] * s]);
    const i0 = this.count;
    for (const [k, p] of [a, b, c].entries()) { const q = uv(p); this._vert(p[0], p[1], p[2], nx, ny, nz, q[0], q[1], ts[k]); }
    this.i.push(i0, i0 + 1, i0 + 2);
    return this;
  }

  /**
   * Box-like solid whose top rectangle may differ from the bottom one. Centred on (x,z), bottom at y.
   * @param {{bottom?:boolean, top?:boolean, ox?:number, oz?:number}} [o] ox/oz shift the top rectangle
   */
  prismoid(w0, d0, w1, d1, h, x = 0, y = 0, z = 0, o = NONE) {
    this._begin();
    const ox = o.ox ?? 0, oz = o.oz ?? 0;
    const a0 = [x - w0 / 2, y, z - d0 / 2], b0 = [x + w0 / 2, y, z - d0 / 2], c0 = [x + w0 / 2, y, z + d0 / 2], e0 = [x - w0 / 2, y, z + d0 / 2];
    const y1 = y + h, tx = x + ox, tz = z + oz;
    const a1 = [tx - w1 / 2, y1, tz - d1 / 2], b1 = [tx + w1 / 2, y1, tz - d1 / 2], c1 = [tx + w1 / 2, y1, tz + d1 / 2], e1 = [tx - w1 / 2, y1, tz + d1 / 2];
    this.quad(e0, c0, c1, e1, QUAD_T, false);      // +Z
    this.quad(c0, b0, b1, c1, QUAD_T, false);      // +X
    this.quad(b0, a0, a1, b1, QUAD_T, false);      // -Z
    this.quad(a0, e0, e1, a1, QUAD_T, false);      // -X
    if (o.top !== false && w1 > 0 && d1 > 0) this.quad(e1, c1, b1, a1, TOP_T, false);
    if (o.bottom) this.quad(a0, b0, c0, e0, BOT_T, false);
    return this;
  }

  /** Axis-aligned box centred on (x,z) with its bottom at y. */
  box(w, h, d, x = 0, y = 0, z = 0, o = NONE) { return this.prismoid(w, d, w, d, h, x, y, z, o); }

  /**
   * Beam with rectangular cross-section from point a to point b.
   * @param {number[]} a @param {number[]} b
   */
  beam(a, b, w, d = w) {
    _a.set(a[0], a[1], a[2]); _b.set(b[0], b[1], b[2]).sub(_a);
    const len = _b.length();
    if (!(len > 1e-5)) return this;
    _q.setFromUnitVectors(_up, _b.multiplyScalar(1 / len));
    this.push(_mat.compose(_a, _q, _scl.set(1, 1, 1)));
    this.box(w, len, d, 0, 0, 0, BOTH);
    return this.end();
  }

  /**
   * Cylinder / cone frustum around the Y axis: radius r0 at the bottom (y), r1 at the top (y + h).
   * @param {{cap?:boolean, base?:boolean, x?:number, y?:number, z?:number, jag?:number, drop?:number}} [o]
   *   jag: random radius variation of the bottom ring, drop: random lowering of the bottom ring
   */
  cyl(r0, r1, h, seg = 8, o = NONE) {
    this._begin();
    if (this.low) seg = Math.max(4, Math.ceil(seg * 0.6));
    const x = o.x ?? 0, y = o.y ?? 0, z = o.z ?? 0, jag = o.jag ?? 0, drop = o.drop ?? 0;
    const jrng = jag || drop ? makeRng(Math.floor(this.rng() * 1e9) + 1) : null;      // own stream: detail must not shift colours
    const slope = (r0 - r1) / (h || 1);
    const rep = Math.max(1, Math.round(TAU * Math.max(r0, r1) * this.uvS));
    const base = this.count;
    let j0 = 1, d0 = 0;
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * TAU, cs = Math.cos(a), sn = Math.sin(a);
      let jr = 1, dr = 0;
      if (jag || drop) {
        if (s === seg) { jr = j0; dr = d0; } else { jr = 1 + (jrng() - 0.5) * 2 * jag; dr = jrng() * drop; if (s === 0) { j0 = jr; d0 = dr; } }
      }
      const u = (s / seg) * rep;
      this._vert(x + cs * r0 * jr, y - dr, z + sn * r0 * jr, cs, slope, sn, u, y * this.uvS, 0);
      this._vert(x + cs * r1, y + h, z + sn * r1, cs, slope, sn, u, (y + h) * this.uvS, 1);
    }
    for (let s = 0; s < seg; s++) {
      const i = base + s * 2;
      this.i.push(i, i + 1, i + 3, i, i + 3, i + 2);
    }
    if (o.cap !== false && r1 > 0.001) this._fan(x, y + h, z, r1, seg, 1, 1);
    if (o.base && r0 > 0.001) this._fan(x, y, z, r0, seg, -1, 0);
    return this;
  }

  _fan(x, y, z, r, seg, dir, t) {
    const s = this.uvS;
    const centre = this._vert(x, y, z, 0, dir, 0, x * s, z * s, t);
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * TAU, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      this._vert(px, y, pz, 0, dir, 0, px * s, pz * s, t);
    }
    for (let k = 0; k < seg; k++) {
      if (dir > 0) this.i.push(centre, centre + 2 + k, centre + 1 + k); else this.i.push(centre, centre + 1 + k, centre + 2 + k);
    }
  }

  /** Flat disc facing up (dir 1) or down (dir -1). */
  disc(r, seg = 10, x = 0, y = 0, z = 0, dir = 1) { this._begin(); this._fan(x, y, z, r, seg, dir, 1); return this; }

  /**
   * Surface of revolution around the Y axis.
   * @param {number[][]} profile [[radius, y], …] from bottom to top
   */
  lathe(profile, seg = 10, x = 0, y = 0, z = 0) {
    this._begin();
    const n = profile.length;
    let yMin = Infinity, yMax = -Infinity, rMax = 0;
    for (const q of profile) { yMin = Math.min(yMin, q[1]); yMax = Math.max(yMax, q[1]); rMax = Math.max(rMax, q[0]); }
    const rep = Math.max(1, Math.round(TAU * rMax * this.uvS));
    const base = this.count;
    let len = 0;
    for (let k = 0; k < n; k++) {
      const prev = profile[Math.max(0, k - 1)], next = profile[Math.min(n - 1, k + 1)];
      let tr = next[0] - prev[0], ty = next[1] - prev[1];
      const tl = Math.hypot(tr, ty) || 1;
      tr /= tl; ty /= tl;
      if (k > 0) len += Math.hypot(profile[k][0] - profile[k - 1][0], profile[k][1] - profile[k - 1][1]);
      const t = yMax > yMin ? (profile[k][1] - yMin) / (yMax - yMin) : 0;
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * TAU, cs = Math.cos(a), sn = Math.sin(a);
        this._vert(x + cs * profile[k][0], y + profile[k][1], z + sn * profile[k][0], cs * ty, -tr, sn * ty, (s / seg) * rep, len * this.uvS, t);
      }
    }
    const row = seg + 1;
    for (let k = 0; k < n - 1; k++) {
      for (let s = 0; s < seg; s++) {
        const i = base + k * row + s;
        this.i.push(i, i + row, i + row + 1, i, i + row + 1, i + 1);
      }
    }
    return this;
  }

  /**
   * Tube swept along a polyline, e.g. trunks, branches, ropes.
   * @param {number[][]} pts [[x, y, z, radius], …]
   * @param {{cap?:boolean, uRep?:number, vScale?:number}} [o]
   */
  tube(pts, seg = 6, o = NONE) {
    this._begin();
    if (this.low) seg = Math.max(3, Math.ceil(seg * 0.6));
    const n = pts.length;
    if (n < 2) return this;
    const base = this.count, uRep = o.uRep ?? 1, vS = o.vScale ?? this.uvS;
    let nx = 1, ny = 0, nz = 0, len = 0;
    for (let k = 0; k < n; k++) {
      const p = pts[k], prev = pts[Math.max(0, k - 1)], next = pts[Math.min(n - 1, k + 1)];
      let tx = next[0] - prev[0], ty = next[1] - prev[1], tz = next[2] - prev[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      if (k === 0 && Math.abs(tx) > 0.9) { nx = 0; nz = 1; }
      const d = nx * tx + ny * ty + nz * tz;       // parallel transport of the frame
      nx -= tx * d; ny -= ty * d; nz -= tz * d;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;      // n × t: ring runs like cyl()
      if (k > 0) len += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
      const t = k / (n - 1);
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * TAU, cs = Math.cos(a), sn = Math.sin(a);
        const ox = nx * cs + bx * sn, oy = ny * cs + by * sn, oz = nz * cs + bz * sn;
        this._vert(p[0] + ox * p[3], p[1] + oy * p[3], p[2] + oz * p[3], ox, oy, oz, (s / seg) * uRep, len * vS, t);
      }
    }
    const row = seg + 1;
    for (let k = 0; k < n - 1; k++) {
      for (let s = 0; s < seg; s++) {
        const i = base + k * row + s;
        this.i.push(i, i + row, i + row + 1, i, i + row + 1, i + 1);
      }
    }
    const last = pts[n - 1];
    if (o.cap !== false && last[3] > 0.03) {
      const prev = pts[n - 2];
      const tx = last[0] - prev[0], ty = last[1] - prev[1], tz = last[2] - prev[2];
      const centre = this._vert(last[0], last[1], last[2], tx, ty, tz, 0.5, len * vS, 1);
      const ring = base + (n - 1) * row;
      for (let s = 0; s < seg; s++) this.i.push(centre, ring + s + 1, ring + s);
    }
    return this;
  }

  /**
   * Deformed ellipsoid (rocks, crowns, drifts).
   * @param {{x?:number, y?:number, z?:number, amp?:number, freq?:number, seed?:number, flat?:boolean, floor?:number}} [o]
   *   amp/freq: noise displacement, flat: faceted shading, floor: clamp vertices below this local height (flat underside)
   */
  blob(rx, ry, rz, detail = 1, o = NONE) {
    this._begin();
    const ico = icosphere(this.low ? Math.max(0, detail - 1) : detail);
    const x = o.x ?? 0, y = o.y ?? 0, z = o.z ?? 0, amp = o.amp ?? 0.18, freq = o.freq ?? 1.3, seed = o.seed ?? 0;
    const floor = o.floor ?? -Infinity;
    const n = ico.pos.length / 3;
    const P = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      const ux = ico.pos[k * 3], uy = ico.pos[k * 3 + 1], uz = ico.pos[k * 3 + 2];
      const d = 1 + amp * (noise3(ux * freq + 7.3, uy * freq + 3.1, uz * freq + 5.7, seed) - 0.5) * 2;
      P[k * 3] = ux * rx * d; P[k * 3 + 1] = Math.max(floor, uy * ry * d); P[k * 3 + 2] = uz * rz * d;
    }
    const idx = ico.idx, s = this.uvS;
    if (o.flat) {
      for (let f = 0; f < idx.length; f += 3) {
        const a = idx[f] * 3, b = idx[f + 1] * 3, c = idx[f + 2] * 3;
        const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
        const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
        const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
        const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
        const i0 = this.count;
        for (const q of [a, b, c]) {
          const px = P[q], py = P[q + 1], pz = P[q + 2];
          const u = ay >= ax && ay >= az ? px : ax >= az ? pz : px, v = ay >= ax && ay >= az ? pz : py;
          this._vert(x + px, y + py, z + pz, nx, ny, nz, (u + seed) * s, v * s, ico.pos[q + 1] * 0.5 + 0.5);
        }
        this.i.push(i0, i0 + 1, i0 + 2);
      }
      return this;
    }
    const N = new Float32Array(n * 3);
    for (let f = 0; f < idx.length; f += 3) {
      const a = idx[f] * 3, b = idx[f + 1] * 3, c = idx[f + 2] * 3;
      const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
      const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
      const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      for (const q of [a, b, c]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
    }
    const base = this.count;
    for (let k = 0; k < n; k++) {
      const px = P[k * 3], py = P[k * 3 + 1], pz = P[k * 3 + 2];
      this._vert(x + px, y + py, z + pz, N[k * 3], N[k * 3 + 1], N[k * 3 + 2],
        (px * 0.8 + pz * 0.6 + seed) * s, (py * 0.85 - pz * 0.35 + px * 0.3) * s, ico.pos[k * 3 + 1] * 0.5 + 0.5);
    }
    for (let f = 0; f < idx.length; f++) this.i.push(base + idx[f]);
    return this;
  }

  /**
   * Upright strip in the local XY plane (blades, leaves, cloth): base centred on the origin, bending toward +Z.
   * @param {{segs?:number, bend?:number, taper?:number, x?:number, y?:number, z?:number, lean?:number}} [o]
   *   taper: width factor at the tip (0 = pointed), bend: forward offset of the tip, lean: sideways offset of the tip
   */
  strip(w, h, o = NONE) {
    this._begin();
    const segs = o.segs ?? 1, bend = o.bend ?? 0, taper = o.taper ?? 1, lean = o.lean ?? 0;
    const x = o.x ?? 0, y = o.y ?? 0, z = o.z ?? 0, s = this.uvS;
    const base = this.count;
    for (let k = 0; k <= segs; k++) {
      const t = k / segs, hw = (w / 2) * (1 + (taper - 1) * t);
      const pz = z + bend * t * t, py = y + h * t, cx = x + lean * t * t;
      const ny = -2 * bend * t / (h || 1);
      this._vert(cx - hw, py, pz, 0, ny, 1, (cx - hw) * s, py * s, t);
      this._vert(cx + hw, py, pz, 0, ny, 1, (cx + hw) * s, py * s, t);
    }
    for (let k = 0; k < segs; k++) {
      const i = base + k * 2;
      this.i.push(i, i + 1, i + 3, i, i + 3, i + 2);
    }
    return this;
  }

  // ------------------------------------------------------------------ post-processing

  /**
   * Visit vertices from index `from`: fn receives a shared record {x,y,z,nx,ny,nz,r,g,b,w,e} whose colour, wind and
   * glow may be modified.
   */
  each(from, fn) {
    const v = VERT;
    for (let k = from; k < this.count; k++) {
      v.x = this.p[k * 3]; v.y = this.p[k * 3 + 1]; v.z = this.p[k * 3 + 2];
      v.nx = this.n[k * 3]; v.ny = this.n[k * 3 + 1]; v.nz = this.n[k * 3 + 2];
      v.r = this.c[k * 3]; v.g = this.c[k * 3 + 1]; v.b = this.c[k * 3 + 2];
      v.w = this.w[k]; v.e = this.e[k];
      fn(v);
      this.c[k * 3] = v.r; this.c[k * 3 + 1] = v.g; this.c[k * 3 + 2] = v.b;
      this.w[k] = v.w; this.e[k] = v.e;
      if (v.w > 0) this._hasWind = true;
      if (v.e > 0) this._hasGlow = true;
    }
    return this;
  }

  /** Darken vertices near the ground (fake ambient occlusion): full effect at y0, none at y1. */
  groundShade(from = 0, y0 = 0, y1 = 1.2, strength = 0.45) {
    return this.each(from, (v) => {
      const k = 1 - strength * Math.max(0, Math.min(1, 1 - (v.y - y0) / (y1 - y0)));
      v.r *= k; v.g *= k; v.b *= k;
    });
  }

  /** Blend a colour onto upward-facing surfaces (moss, snow, lichen). */
  cap(from, color, { min = 0.35, max = 0.8, strength = 1, noise = 0.6, seed = 0 } = {}) {
    const C = lin(color);
    return this.each(from, (v) => {
      let k = (v.ny - min) / (max - min);
      if (noise) k += (noise3(v.x * 1.7, v.y * 1.7, v.z * 1.7, seed) - 0.5) * 2 * noise;
      k = Math.max(0, Math.min(1, k)) * strength;
      v.r += (C[0] - v.r) * k; v.g += (C[1] - v.g) * k; v.b += (C[2] - v.b) * k;
    });
  }

  /** Finished geometry as typed arrays. */
  data() {
    const n = this.count;
    const color = new Uint8Array(n * 3);
    for (let k = 0; k < n * 3; k++) color[k] = Math.max(0, Math.min(255, Math.round(this.c[k] * 255)));
    return {
      count: n,
      position: new Float32Array(this.p), normal: new Float32Array(this.n), uv: new Float32Array(this.t), color,
      wind: this._hasWind ? new Float32Array(this.w) : null,
      glow: this._hasGlow ? new Float32Array(this.e) : null,
      index: n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i),
    };
  }
}

const NONE = Object.freeze({});
const BOTH = Object.freeze({ bottom: true });
const QUAD_T = [0, 0, 1, 1], TOP_T = [1, 1, 1, 1], BOT_T = [0, 0, 0, 0], TRI_T = [0, 0, 1];
const VERT = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, r: 0, g: 0, b: 0, w: 0, e: 0 };

/**
 * @typedef {{count:number, position:Float32Array, normal:Float32Array, uv:Float32Array, color:Uint8Array,
 *            wind:Float32Array|null, glow:Float32Array|null, index:Uint16Array|Uint32Array}} GeoData
 */

/**
 * BufferGeometry from geometry data (attributes: position, normal, uv, color, optional aWind / aGlow).
 * @param {GeoData} d
 * @returns {THREE.BufferGeometry}
 */
export function toGeometry(d) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(d.color, 3, true));
  if (d.wind) g.setAttribute('aWind', new THREE.BufferAttribute(d.wind, 1));
  if (d.glow) g.setAttribute('aGlow', new THREE.BufferAttribute(d.glow, 1));
  g.setIndex(new THREE.BufferAttribute(d.index, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

/**
 * Merge transformed geometry data chunks into one BufferGeometry.
 * @param {{data:GeoData, matrix:THREE.Matrix4|null}[]} chunks
 * @returns {THREE.BufferGeometry}
 */
export function mergeChunks(chunks) {
  let verts = 0, inds = 0, hasWind = false, hasGlow = false;
  for (const ch of chunks) {
    verts += ch.data.count; inds += ch.data.index.length;
    if (ch.data.wind) hasWind = true;
    if (ch.data.glow) hasGlow = true;
  }
  const out = {
    count: verts,
    position: new Float32Array(verts * 3), normal: new Float32Array(verts * 3), uv: new Float32Array(verts * 2),
    color: new Uint8Array(verts * 3), wind: hasWind ? new Float32Array(verts) : null, glow: hasGlow ? new Float32Array(verts) : null,
    index: verts > 65535 ? new Uint32Array(inds) : new Uint16Array(inds),
  };
  const nm = new THREE.Matrix3();
  let vo = 0, io = 0;
  for (const ch of chunks) {
    const d = ch.data, n = d.count;
    if (ch.matrix) {
      const e = ch.matrix.elements, ne = nm.getNormalMatrix(ch.matrix).elements;
      const P = d.position, N = d.normal, OP = out.position, ON = out.normal;
      for (let k = 0; k < n; k++) {
        const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2], o = (vo + k) * 3;
        OP[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
        OP[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        OP[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        const nx = N[k * 3], ny = N[k * 3 + 1], nz = N[k * 3 + 2];
        const ax = ne[0] * nx + ne[3] * ny + ne[6] * nz, ay = ne[1] * nx + ne[4] * ny + ne[7] * nz, az = ne[2] * nx + ne[5] * ny + ne[8] * nz;
        const inv = 1 / (Math.hypot(ax, ay, az) || 1);
        ON[o] = ax * inv; ON[o + 1] = ay * inv; ON[o + 2] = az * inv;
      }
    } else {
      out.position.set(d.position, vo * 3);
      out.normal.set(d.normal, vo * 3);
    }
    out.uv.set(d.uv, vo * 2);
    out.color.set(d.color, vo * 3);
    if (d.wind) out.wind.set(d.wind, vo);
    if (d.glow) out.glow.set(d.glow, vo);
    const I = d.index, OI = out.index;
    for (let k = 0; k < I.length; k++) OI[io + k] = I[k] + vo;
    vo += n; io += I.length;
  }
  return toGeometry(out);
}
