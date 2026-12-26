// Procedural character rigs: a geometry sculptor with skin weights, a bone/socket/secondary-motion runtime and the
// parametric humanoid builder (body, face, hair, outfit). One SkinnedMesh (= one draw call) per character.
import * as THREE from '../three.js';
import { uSight, SIGHT_PARS, sightBody } from '../render/sight.js';
import { getNoiseTexture } from '../render/materials.js';
import { clamp, clamp01, lerp, smoothstep, TAU } from '../core/util.js';

// ---------------------------------------------------------------------------------------------------------------------
// Surface presets: [roughness, metalness, emissive strength] stored per vertex (attribute `surf`).
// Metalness is kept moderate on purpose: the game renders without an environment map, so pure metals would go black.
// Negative emission marks a kind of surface for the shader (see RIG_SURFACE): SKIN and HAIR; everything else is cloth-like.
// ---------------------------------------------------------------------------------------------------------------------
const SHADOW_MIN = 0.2;     // parts smaller than this (metres, diagonal) cast no shadow
const SKIN = -1, HAIR = -2;
export const SURF = {
  cloth: [0.94, 0, 0], wool: [1, 0, 0], skin: [0.62, 0, SKIN], leather: [0.62, 0, 0], hair: [0.6, 0, HAIR], fur: [1, 0, HAIR],
  metal: [0.42, 0.38, 0], steel: [0.3, 0.5, 0], gold: [0.36, 0.45, 0], mail: [0.55, 0.28, 0], wood: [0.82, 0, 0],
  bone: [0.6, 0, 0], eye: [0.22, 0, 0], glow: [0.5, 0, 1.15], eyeglow: [0.3, 0, 1.7], glass: [0.12, 0, 1.5], gem: [0.18, 0.2, 0.7],
  stone: [0.9, 0, 0], ice: [0.2, 0.1, 0.25],
};

const AXES = {
  xz: [[1, 0, 0], [0, 0, 1]], xy: [[1, 0, 0], [0, 1, 0]], zy: [[0, 0, 1], [0, 1, 0]], zx: [[0, 0, 1], [1, 0, 0]],
  yz: [[0, 1, 0], [0, 0, 1]], yx: [[0, 1, 0], [1, 0, 0]], x: [[1, 0, 0], null], y: [[0, 1, 0], null], z: [[0, 0, 1], null],
};

/** Directions sampled around a vertex normal by Sculpt._occlude (corners and faces of a cube, normalised). */
const OCCLUDE_DIRS = [[1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1], [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1]].map((d) => d.map((v) => v / Math.sqrt(3)))
  .concat([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]);

const _col = new THREE.Color();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _m3 = new THREE.Matrix3();
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _qi = new THREE.Quaternion();
const _e = new THREE.Euler();
const IDENTITY = new THREE.Matrix4();

/** Convert a hex colour (sRGB) or [r,g,b] linear triple into a linear [r,g,b] array. */
export function rgb(c) {
  if (Array.isArray(c)) return c;
  _col.set(c);
  return [_col.r, _col.g, _col.b];
}
/** Multiply a colour's brightness (hex in, linear rgb array out). */
export function shade(c, f) { const a = rgb(c); return [a[0] * f, a[1] * f, a[2] * f]; }
/** Mix two colours (linear), returns rgb array. */
export function mixColor(a, b, t) {
  const x = rgb(a), y = rgb(b);
  return [lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)];
}
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const sgnPow = (v, e) => (v < 0 ? -Math.pow(-v, e) : Math.pow(v, e));

// ---------------------------------------------------------------------------------------------------------------------
// Sculpt: accumulates skinned, vertex-coloured geometry from simple primitives.
// ---------------------------------------------------------------------------------------------------------------------
export class Sculpt {
  constructor() {
    this.p = []; this.n = []; this.c = []; this.s = []; this.bi = []; this.bw = []; this.idx = [];
    this.parts = [];                 // where each part begins in idx
    this.boneNames = [];
    this._boneIdx = new Map();
    this._bone = 'root';
    this._m = null;
    this._map = null;
    this._wcache = new Map();
  }

  get count() { return this.p.length / 3; }

  /** Index of a bone name in the skin palette (registers it on first use). */
  boneIndex(name) {
    const real = this._map?.[name] ?? name;
    let i = this._boneIdx.get(real);
    if (i === undefined) { i = this.boneNames.length; this.boneNames.push(real); this._boneIdx.set(real, i); }
    return i;
  }

  /** Set the default bone for following parts. */
  bone(name) { this._bone = name; return this; }

  /**
   * Run fn with a local transform (Matrix4) and optionally another default bone / bone-name map.
   * Used to embed attachments (weapons) that are authored in their own local space.
   */
  frame(matrix, opts, fn) {
    const pm = this._m, pb = this._bone, pmap = this._map;
    this._m = pm ? pm.clone().multiply(matrix) : matrix.clone();
    if (opts?.bone) this._bone = opts.bone;
    if (opts?.map) this._map = opts.map;
    fn(this);
    this._m = pm; this._bone = pb; this._map = pmap;
    return this;
  }

  _weights(spec) {
    if (spec == null) spec = this._bone;
    if (typeof spec === 'string') {
      const key = (this._map?.[spec] ?? spec);
      let w = this._wcache.get(key);
      if (!w) { w = [this.boneIndex(spec), 1, 0, 0, 0, 0, 0, 0]; this._wcache.set(key, w); }
      return w;
    }
    const out = [0, 0, 0, 0, 0, 0, 0, 0];
    const pairs = [];
    for (const name in spec) if (spec[name] > 0.001) pairs.push([this.boneIndex(name), spec[name]]);
    pairs.sort((a, b) => b[1] - a[1]);
    let sum = 0;
    for (let i = 0; i < Math.min(4, pairs.length); i++) sum += pairs[i][1];
    for (let i = 0; i < Math.min(4, pairs.length); i++) { out[i * 2] = pairs[i][0]; out[i * 2 + 1] = pairs[i][1] / sum; }
    return out;
  }

  _vert(x, y, z, col, surf, wspec, noise) {
    if (this._m) { _v.set(x, y, z).applyMatrix4(this._m); x = _v.x; y = _v.y; z = _v.z; }
    const w = this._weights(typeof wspec === 'function' ? wspec(x, y, z) : wspec);
    const k = noise ? 1 + (hash3(Math.round(x * 400), Math.round(y * 400), Math.round(z * 400)) - 0.5) * 2 * noise : 1;
    this.p.push(x, y, z);
    this.n.push(0, 0, 0);
    this.c.push(col[0] * k, col[1] * k, col[2] * k);
    this.s.push(surf[0], surf[1], surf[2]);
    this.bi.push(w[0], w[2], w[4], w[6]);
    this.bw.push(w[1], w[3], w[5], w[7]);
    return this.p.length / 3 - 1;
  }

  /** Smooth normals for the vertex range [v0, count) from the triangles in idx range [i0, idx.length). */
  _normals(v0, i0) {
    const p = this.p, n = this.n, idx = this.idx;
    for (let i = i0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const wx = p[c] - p[a], wy = p[c + 1] - p[a + 1], wz = p[c + 2] - p[a + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      n[a] += nx; n[a + 1] += ny; n[a + 2] += nz;
      n[b] += nx; n[b + 1] += ny; n[b + 2] += nz;
      n[c] += nx; n[c + 1] += ny; n[c + 2] += nz;
    }
    for (let i = v0 * 3; i < n.length; i += 3) {
      const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
      n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
    }
  }

  /**
   * Generalised tube / lathe / shell.
   * o.rings: [{p:[x,y,z], r | rx,rz, c?, m?, w?, a?:[a0,a1], tw?}]  ring centres along a path with elliptical radii
   *          (c colour, m surface preset, w weights, a per-ring sweep, tw twist).
   * o.seg radial segments · o.sq superellipse exponent (2 round … 8 boxy) · o.axes reference axes ('xz' default)
   * o.cap [start,end] of 'round'|'flat'|'none' · o.arc [a0,a1] open sweep (angle 0 = +right axis, PI/2 = +forward axis)
   * o.inner colour of an inner shell (for open sweeps) · o.thick shell thickness · o.grad [mulStart, mulEnd]
   * o.ripple(theta, t01) radial modulation · o.color / o.mat / o.w defaults · o.noise colour jitter
   * o.paint(x, y, z, rgb) -> rgb  per-vertex colour override (soft painted shading)
   * o.level: rings stay parallel to the reference axes instead of tilting with the path (feet, sagging hems)
   * o.lift(theta, t01) -> metres added to the height of a vertex (slanted or frayed hems)
   * @returns {[number, number]} [firstVertex, vertexCount]
   */
  tube(o) {
    const src = o.rings;
    const seg = o.seg ?? 8;
    const arcAll = o.arc ?? null;
    const open = !!arcAll || src.some((r) => r.a);
    const cols = open ? seg + 1 : seg;
    const axes = typeof o.axes === 'string' ? AXES[o.axes] : (o.axes ?? AXES.xz);
    const axr = axes[0], axf = axes[1];
    const e = 2 / (o.sq ?? 2);
    const baseCol = rgb(o.color ?? 0x888888);
    const surf = typeof o.mat === 'string' ? (SURF[o.mat] ?? SURF.cloth) : (o.mat ?? SURF.cloth);
    const noise = o.noise ?? 0.05;
    const caps = open ? ['none', 'none'] : (o.cap ?? ['round', 'round']);
    const grad = o.grad ?? null;

    // Expand with rounded cap rings.
    const rings = [];
    const dir = (a, b) => {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const l = Math.hypot(d[0], d[1], d[2]) || 1;
      return [d[0] / l, d[1] / l, d[2] / l];
    };
    const capRing = (ring, t, sign) => {
      const rx = ring.rx ?? ring.r, rz = ring.rz ?? ring.r;
      const L = (o.capLen ?? 0.6) * Math.min(rx, rz) * sign;
      return [{ ...ring, p: [ring.p[0] + t[0] * L * 0.62, ring.p[1] + t[1] * L * 0.62, ring.p[2] + t[2] * L * 0.62], rx: rx * 0.7, rz: rz * 0.7, r: undefined },
        [ring.p[0] + t[0] * L, ring.p[1] + t[1] * L, ring.p[2] + t[2] * L]];
    };
    let poleA = null, poleB = null;
    const tA = src.length > 1 ? dir(src[0].p, src[1].p) : [0, 1, 0];
    const tB = src.length > 1 ? dir(src[src.length - 2].p, src[src.length - 1].p) : [0, 1, 0];
    if (caps[0] === 'round') { const [r, pole] = capRing(src[0], tA, -1); rings.push(r); poleA = pole; }
    else if (caps[0] === 'flat') poleA = src[0].p;
    for (const r of src) rings.push(r);
    if (caps[1] === 'round') { const [r, pole] = capRing(src[src.length - 1], tB, 1); rings.push(r); poleB = pole; }
    else if (caps[1] === 'flat') poleB = src[src.length - 1].p;

    const n = rings.length;
    const v0 = this.count, i0 = this.idx.length;
    this.parts.push(i0);
    let hand = 1;
    for (let i = 0; i < n; i++) {
      const ring = rings[i];
      const a = rings[Math.max(i - 1, 0)].p, b = rings[Math.min(i + 1, n - 1)].p;
      const t = o.level ? [0, Math.sign(b[1] - a[1]) || 1, 0] : n > 1 ? dir(a, b) : [0, 1, 0];
      // right axis ⟂ tangent
      let d = axr[0] * t[0] + axr[1] * t[1] + axr[2] * t[2];
      let r = [axr[0] - d * t[0], axr[1] - d * t[1], axr[2] - d * t[2]];
      let l = Math.hypot(r[0], r[1], r[2]) || 1;
      r = [r[0] / l, r[1] / l, r[2] / l];
      let f = null;
      if (axf) {
        d = axf[0] * t[0] + axf[1] * t[1] + axf[2] * t[2];
        const d2 = axf[0] * r[0] + axf[1] * r[1] + axf[2] * r[2];
        f = [axf[0] - d * t[0] - d2 * r[0], axf[1] - d * t[1] - d2 * r[1], axf[2] - d * t[2] - d2 * r[2]];
        l = Math.hypot(f[0], f[1], f[2]);
        if (l < 1e-4) f = null; else f = [f[0] / l, f[1] / l, f[2] / l];
      }
      if (!f) f = [t[1] * r[2] - t[2] * r[1], t[2] * r[0] - t[0] * r[2], t[0] * r[1] - t[1] * r[0]];
      if (i === 0) {
        const cx = r[1] * f[2] - r[2] * f[1], cy = r[2] * f[0] - r[0] * f[2], cz = r[0] * f[1] - r[1] * f[0];
        hand = cx * t[0] + cy * t[1] + cz * t[2] >= 0 ? 1 : -1;
      }
      const rx = ring.rx ?? ring.r, rz = ring.rz ?? ring.r;
      const arc = ring.a ?? arcAll;
      const a0 = arc ? arc[0] : 0, a1 = arc ? arc[1] : TAU;
      let col = ring.c != null ? rgb(ring.c) : baseCol;
      if (grad) { const g = lerp(grad[0], grad[1], n > 1 ? i / (n - 1) : 0); col = [col[0] * g, col[1] * g, col[2] * g]; }
      const w = ring.w ?? o.w;
      const rsurf = ring.m ? (SURF[ring.m] ?? surf) : surf;
      const tt = n > 1 ? i / (n - 1) : 0;
      for (let j = 0; j < cols; j++) {
        const th = a0 + (a1 - a0) * (j / seg) + (ring.tw ?? 0);
        const k = o.ripple ? 1 + o.ripple(th, tt) : 1;
        const sx = sgnPow(Math.cos(th), e) * rx * k, sz = sgnPow(Math.sin(th), e) * rz * k;
        const x = ring.p[0] + r[0] * sx + f[0] * sz, z = ring.p[2] + r[2] * sx + f[2] * sz;
        const y = ring.p[1] + r[1] * sx + f[1] * sz + (o.lift ? o.lift(th, tt) : 0);
        this._vert(x, y, z, o.paint ? o.paint(x, y, z, col) : col, rsurf, typeof w === 'function' ? w(th, x, y, z, tt) : w, noise);
      }
    }
    const flip = (hand < 0) !== !!o.flip;
    const tri = (a, b, c) => { if (flip) this.idx.push(a, c, b); else this.idx.push(a, b, c); };
    const wrap = open ? cols - 1 : cols;
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < wrap; j++) {
        const j1 = open ? j + 1 : (j + 1) % cols;
        const A = v0 + i * cols + j, B = v0 + i * cols + j1, C = v0 + (i + 1) * cols + j, D = v0 + (i + 1) * cols + j1;
        tri(A, B, C); tri(B, D, C);
      }
    }
    const pole = (p, ringIdx, w, col, start) => {
      const pv = this._vert(p[0], p[1], p[2], col, rings[ringIdx].m ? (SURF[rings[ringIdx].m] ?? surf) : surf, typeof w === 'function' ? w(0, p[0], p[1], p[2], start ? 0 : 1) : w, noise);
      for (let j = 0; j < cols; j++) {
        const A = v0 + ringIdx * cols + j, B = v0 + ringIdx * cols + (j + 1) % cols;
        if (start) tri(A, pv, B); else tri(A, B, pv);
      }
    };
    const gcol = (ring, g) => { const c = ring.c != null ? rgb(ring.c) : baseCol; return grad ? [c[0] * g, c[1] * g, c[2] * g] : c; };
    if (poleA) pole(poleA, 0, rings[0].w ?? o.w, gcol(rings[0], grad ? grad[0] : 1), true);
    if (poleB) pole(poleB, n - 1, rings[n - 1].w ?? o.w, gcol(rings[n - 1], grad ? grad[1] : 1), false);
    this._normals(v0, i0);

    if (o.inner != null && open) {
      const innerCol = rgb(o.inner), thick = o.thick ?? 0.012;
      const cnt = n * cols, i1 = this.idx.length;
      for (let v = 0; v < cnt; v++) {
        const s = (v0 + v) * 3;
        this.p.push(this.p[s] - this.n[s] * thick, this.p[s + 1] - this.n[s + 1] * thick, this.p[s + 2] - this.n[s + 2] * thick);
        this.n.push(-this.n[s], -this.n[s + 1], -this.n[s + 2]);
        const g = grad ? lerp(grad[0], grad[1], Math.floor(v / cols) / Math.max(1, n - 1)) : 1;
        this.c.push(innerCol[0] * g, innerCol[1] * g, innerCol[2] * g);
        this.s.push(this.s[s], this.s[s + 1], this.s[s + 2]);
        const b = (v0 + v) * 4;
        this.bi.push(this.bi[b], this.bi[b + 1], this.bi[b + 2], this.bi[b + 3]);
        this.bw.push(this.bw[b], this.bw[b + 1], this.bw[b + 2], this.bw[b + 3]);
      }
      for (let i = i0; i < i1; i += 3) this.idx.push(this.idx[i] + cnt, this.idx[i + 2] + cnt, this.idx[i + 1] + cnt);
    }
    return [v0, this.count - v0];
  }

  /** Move the vertices from `v0` on along (x, z) by fn(x, y, z) × (rx, rz) and rebuild their normals (soft relief on a tube). */
  press(v0, fn, rx, rz) {
    const { p, n, idx } = this;
    for (let v = v0 * 3; v < p.length; v += 3) {
      const o = fn(p[v], p[v + 1], p[v + 2]), l = Math.hypot(n[v], n[v + 2]) || 1;
      p[v] += (n[v] / l) * o * rx; p[v + 2] += (n[v + 2] / l) * o * rz;
      n[v] = n[v + 1] = n[v + 2] = 0;
    }
    let i0 = idx.length;
    while (i0 > 0 && idx[i0 - 1] >= v0) i0 -= 3;
    this._normals(v0, i0);
  }

  /** Append any BufferGeometry (keeps its own normals). o: {m:Matrix4, color, mat, w, noise}. Disposes g. */
  geo(g, o = {}) {
    const pa = g.attributes.position, na = g.attributes.normal, ia = g.index;
    this.parts.push(this.idx.length);
    const col = rgb(o.color ?? 0x888888);
    const surf = typeof o.mat === 'string' ? (SURF[o.mat] ?? SURF.cloth) : (o.mat ?? SURF.cloth);
    const noise = o.noise ?? 0.04;
    const local = o.m ?? IDENTITY;
    _m4.copy(this._m ?? IDENTITY).multiply(local);
    _m3.getNormalMatrix(_m4);
    const v0 = this.count;
    const saved = this._m;
    this._m = null;
    for (let i = 0; i < pa.count; i++) {
      _v2.fromBufferAttribute(pa, i).applyMatrix4(_m4);
      const x = _v2.x, y = _v2.y, z = _v2.z;
      this._vert(x, y, z, o.colorFn ? rgb(o.colorFn(x, y, z)) : col, surf, o.w, noise);
      _v2.fromBufferAttribute(na, i).applyMatrix3(_m3).normalize();
      const s = (v0 + i) * 3;
      this.n[s] = _v2.x; this.n[s + 1] = _v2.y; this.n[s + 2] = _v2.z;
    }
    this._m = saved;
    const flip = _m4.determinant() < 0;
    const push = (a, b, c) => { if (flip) this.idx.push(v0 + a, v0 + c, v0 + b); else this.idx.push(v0 + a, v0 + b, v0 + c); };
    if (ia) for (let i = 0; i < ia.count; i += 3) push(ia.getX(i), ia.getX(i + 1), ia.getX(i + 2));
    else for (let i = 0; i < pa.count; i += 3) push(i, i + 1, i + 2);
    g.dispose();
    return [v0, pa.count];
  }

  /** Ellipsoid. r: number | [rx,ry,rz]; o.rot [x,y,z] euler; o.seg/o.rows tessellation. */
  ball(p, r, o = {}) {
    const rr = typeof r === 'number' ? [r, r, r] : r;
    _e.set(o.rot?.[0] ?? 0, o.rot?.[1] ?? 0, o.rot?.[2] ?? 0, 'YXZ');
    const m = new THREE.Matrix4().compose(_v.set(p[0], p[1], p[2]), _q.setFromEuler(_e), _v2.set(rr[0], rr[1], rr[2]));
    return this.geo(new THREE.SphereGeometry(1, o.seg ?? 8, o.rows ?? 6), { ...o, m });
  }

  /** Hard-edged box (crisp plates, blades). size [x,y,z]; o.rot euler. */
  box(p, size, o = {}) {
    _e.set(o.rot?.[0] ?? 0, o.rot?.[1] ?? 0, o.rot?.[2] ?? 0, 'YXZ');
    const m = new THREE.Matrix4().compose(_v.set(p[0], p[1], p[2]), _q.setFromEuler(_e), _v2.set(1, 1, 1));
    return this.geo(new THREE.BoxGeometry(size[0], size[1], size[2]), { ...o, m });
  }

  /** Tapered rod between two points (round caps by default). */
  rod(p0, p1, r0, r1 = r0, o = {}) {
    const d = [Math.abs(p1[0] - p0[0]), Math.abs(p1[1] - p0[1]), Math.abs(p1[2] - p0[2])];
    const axes = o.axes ?? (d[1] >= d[0] && d[1] >= d[2] ? 'xz' : d[2] >= d[0] ? 'xy' : 'zy');
    return this.tube({ seg: 6, ...o, axes, rings: [{ p: p0, r: r0 }, { p: p1, r: r1 }] });
  }

  /** Bevelled slab (rounded box) between two points; rx/rz half extents; sq controls boxiness. */
  slab(p0, p1, rx, rz, o = {}) {
    const d = [Math.abs(p1[0] - p0[0]), Math.abs(p1[1] - p0[1]), Math.abs(p1[2] - p0[2])];
    const axes = o.axes ?? (d[1] >= d[0] && d[1] >= d[2] ? 'xz' : d[2] >= d[0] ? 'xy' : 'zy');
    return this.tube({ seg: 8, sq: 5, capLen: 0.35, ...o, axes, rings: [{ p: p0, rx, rz }, { p: p1, rx: rx * (o.taper ?? 1), rz: rz * (o.taper ?? 1) }] });
  }

  /**
   * Darken what lies in the lee of other parts (under chin, hair, hood, mantle, belt, arms, coat hem): every vertex looks
   * into a coarse grid of the whole figure along its normal. Runs once per blueprint and costs nothing at draw time.
   */
  _occlude() {
    const { p, n, c, s, idx } = this, cell = 0.042, grid = new Set();
    const key = (x, y, z) => (Math.floor(x / cell) + 512) * 1048576 + (Math.floor(y / cell) + 512) * 1024 + Math.floor(z / cell) + 512;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, d = idx[i + 2] * 3;
      if (s[a + 2] > 0) continue;                                     // lights cast no shade
      grid.add(key((p[a] + p[b] + p[d]) / 3, (p[a + 1] + p[b + 1] + p[d + 1]) / 3, (p[a + 2] + p[b + 2] + p[d + 2]) / 3));
      grid.add(key(p[a], p[a + 1], p[a + 2])); grid.add(key(p[b], p[b + 1], p[b + 2])); grid.add(key(p[d], p[d + 1], p[d + 2]));
    }
    for (let v = 0; v < p.length; v += 3) {
      if (s[v + 2] > 0) continue;
      let hit = 0;
      for (let k = 0; k < OCCLUDE_DIRS.length; k++) {
        const d = OCCLUDE_DIRS[k];
        const nx = n[v] * 1.15 + d[0], ny = n[v + 1] * 1.15 + d[1] + 0.12, nz = n[v + 2] * 1.15 + d[2], l = Math.hypot(nx, ny, nz) || 1;
        for (let r = 0; r < 3; r++) {
          const t = (0.075 + r * 0.05) / l;
          if (grid.has(key(p[v] + nx * t, p[v + 1] + ny * t, p[v + 2] + nz * t))) { hit += 1 - r * 0.25; break; }
        }
      }
      const k = 1 - 0.62 * smoothstep(0.1, 0.95, hit / OCCLUDE_DIRS.length);
      c[v] *= k; c[v + 1] *= k * 0.985; c[v + 2] *= k * 0.985;
    }
  }

  /** Build the final BufferGeometry (position, normal, color, surf, skinIndex, skinWeight). */
  /**
   * Order the parts so that small ones (eyes, fingers, curls, buttons) come last; the shadow pass leaves them out.
   * @returns {number} count of indices that belong to the large parts
   */
  _sortParts() {
    const { p, idx, parts } = this, large = [], small = [];
    for (let k = 0; k < parts.length; k++) {
      const from = parts[k], to = parts[k + 1] ?? idx.length, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let i = from; i < to; i++) for (let q = 0; q < 3; q++) { const v = p[idx[i] * 3 + q]; if (v < lo[q]) lo[q] = v; if (v > hi[q]) hi[q] = v; }
      const list = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) < SHADOW_MIN ? small : large;
      for (let i = from; i < to; i++) list.push(idx[i]);
    }
    if (large.length + small.length !== idx.length) return idx.length;       // geometry added past the part list
    this.idx = large.concat(small);
    return large.length;
  }

  build() {
    this._occlude();
    const solid = this._sortParts();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('surf', new THREE.Float32BufferAttribute(this.s, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.bi, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.bw, 4));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    g.userData.solid = solid;
    return g;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Material: one MeshStandardMaterial per rig instance (same shader program for all) with per-vertex
// roughness/metalness/emissive, a glow multiplier and an additive flash colour.
// ---------------------------------------------------------------------------------------------------------------------
/** Cool rim light (linear rgb) that lifts silhouettes off dark ground. */
const RIM = [0.17, 0.2, 0.27];
/** Share of the surface colour that stays visible without any light, so nobody turns into a black hole in caves (heroes: more). */
const FILL = 0.07;
export const HERO_FILL = 0.16;

/** Fading (corpses, foes that melt into shadow) thins the pixels out: blending would need a second shader in the middle of a fight. */
const FADE_BODY = 'if (uFade < 1.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uFade) discard;\n';

/**
 * Create the vertex-colour material used by rigs and weapons: per-vertex surface, a cool rim light and a trace of fill.
 * Returns the material with .userData.uniforms {uGlow, uFlash, uRim, uFill, uAura, uVeil (0 = never dithered, see
 * render/sight.js), uFade (see setOpacity)}. With `dusk` it also gets {uDusk, uTime, uSpan}: cloth and
 * skin below the head dissolve from the ground upwards into night with cold stars in it (uDusk 0 … 1, uSpan = rest heights).
 */
export function createRigMaterial(dusk = false) {
  const uniforms = { uGlow: { value: 1 }, uFlash: { value: new THREE.Color(0, 0, 0) }, uRim: { value: new THREE.Color(...RIM) }, uFill: { value: FILL }, uAura: { value: new THREE.Color(0, 0, 0) }, uVeil: { value: 1 }, uFade: { value: 1 }, uSight, uGrain: { value: getNoiseTexture() } };
  if (dusk) Object.assign(uniforms, { uDusk: { value: 0 }, uTime: { value: 0 }, uSpan: { value: new THREE.Vector2(0, 2) } });
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 surf;\nvarying vec3 vSurf;\nvarying vec3 vRest;\nvarying vec3 vRestN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;\nvRest = position;\nvRestN = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSurf;\nvarying vec3 vRest;\nvarying vec3 vRestN;\nuniform sampler2D uGrain;\nuniform float uGlow;\nuniform vec3 uFlash;\nuniform vec3 uRim;\nuniform vec3 uAura;\nuniform float uFill;\nuniform float uVeil;\nuniform float uFade;\n${SIGHT_PARS}${dusk ? DUSK_HEAD : ''}`)
      .replace('#include <clipping_planes_fragment>', `${FADE_BODY}${sightBody('0.3, 1.2', 0.3, 'uVeil > 0.0')}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${RIG_SURFACE}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * vSurf.x - gRelief * 0.12 * (1.0 - gSkin), 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * vSurf.y;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${RIG_RELIEF}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float rimUp = 0.55 + 0.45 * (vec4(normal, 0.0) * viewMatrix).y;
        float graze = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        float rim = pow(graze, 2.6) * rimUp;
        ${dusk ? DUSK_BODY : ''}
        float gEmit = max(vSurf.z, 0.0);
        totalEmissiveRadiance += vColor.rgb * (gEmit * uGlow + uFill) + uAura * (0.05 + graze * graze) + uFlash;
        ${RIG_LIGHT}`)
      .replace('#include <opaque_fragment>', `${RIG_SHOULDER}\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => (dusk ? 'glut-rig-dusk-7' : 'glut-rig-7');
  return mat;
}

/**
 * Surface of cloth, skin and hair, read from the shared noise in rest space (so it travels with the body): folds and wear in
 * cloth, strands in hair, warmer and cooler blotches in skin. Two texture reads. `gRelief` (−0.5 … 0.5) also feeds the normal.
 */
const RIG_SURFACE = /* glsl */`
float gSkin = clamp(1.0 - abs(vSurf.z + 1.0), 0.0, 1.0), gHair = clamp(-1.0 - vSurf.z, 0.0, 1.0);
float gPlain = step(0.0, vSurf.z) * step(vSurf.z, 0.01), gSoft = gPlain * smoothstep(0.55, 0.9, vSurf.x) * (1.0 - vSurf.y);
vec3 gN = abs(vRestN);
bool gSide = gN.x > gN.z;
vec2 gUv = vec2(gSide ? vRest.z : vRest.x, vRest.y + (gSide ? vRest.x : vRest.z) * 0.35);
vec3 gDx = dFdx(vRest), gDy = dFdy(vRest);
vec2 gUx = vec2(gSide ? gDx.z : gDx.x, gDx.y), gUy = vec2(gSide ? gDy.z : gDy.x, gDy.y);
vec2 gK1 = mix(vec2(2.1, 0.55), vec2(9.0, 0.9), gHair), gK2 = mix(vec2(7.0, 5.0), vec2(19.0, 1.7), gHair);
vec3 gA = textureGrad(uGrain, gUv * gK1, gUx * gK1, gUy * gK1).rgb, gB = textureGrad(uGrain, gUv * gK2 + 0.37, gUx * gK2, gUy * gK2).rgb;
float gRelief = mix(gA.r * 0.72 + gB.g * 0.28, gA.g * 0.55 + gB.g * 0.45, gHair) - 0.5;
diffuseColor.rgb *= 1.0 + gRelief * (0.5 * gSoft + 0.3 * gPlain * (1.0 - gSoft) + 1.1 * gHair);
diffuseColor.rgb *= mix(vec3(1.0), vec3(1.05, 0.95, 0.92), gSkin * clamp(gRelief * 2.6, -1.0, 1.0));
`;

/** Bends the normal along the relief above (screen-space derivatives, no further texture read). */
const RIG_RELIEF = /* glsl */`
{
  float gAmt = (0.008 * gSoft + 0.005 * gHair) * (1.0 - smoothstep(5.0, 11.0, length(vViewPosition))) * smoothstep(0.02, 0.1, abs(gN.x - gN.z));   // not along the seam of the projection
  if (gAmt > 0.0) {
    vec3 gSx = dFdx(vViewPosition), gSy = dFdy(vViewPosition);
    vec3 gR1 = cross(gSy, normal), gR2 = cross(normal, gSx);
    float gDet = dot(gSx, gR1);
    vec3 gGrad = sign(gDet) * (clamp(dFdx(gRelief), -0.15, 0.15) * gR1 + clamp(dFdy(gRelief), -0.15, 0.15) * gR2) * gAmt;
    normal = normalize(abs(gDet) * normal - gGrad);
  }
}`;

/**
 * Character light on top of the scene lights: a rim that is strongest on the side of sun or moon and takes on its colour, the
 * warm edge light leaves in skin where it runs into shadow, and a band of shine across the hair.
 */
const RIG_LIGHT = /* glsl */`
vec3 gKey = vec3(0.0), gKeyDir = vec3(0.0, 1.0, 0.0);
#if NUM_DIR_LIGHTS > 0
gKey = directionalLights[0].color * 0.3183; gKeyDir = directionalLights[0].direction;
#endif
float gNL = dot(normal, gKeyDir);
float gSun = min(max(gKey.r, max(gKey.g, gKey.b)), 1.6);
vec3 gRimCol = uRim + gKey * 0.18 * smoothstep(-0.25, 0.7, gNL);
totalEmissiveRadiance += gRimCol * rim * (0.35 + vColor.rgb) * (0.75 + 0.65 * smoothstep(-0.4, 0.5, gNL));
totalEmissiveRadiance += gSkin * vColor.rgb * vec3(0.2, 0.055, 0.03) * gSun * smoothstep(-0.45, 0.05, gNL) * smoothstep(0.5, 0.05, gNL);
if (gHair > 0.0) {
  vec3 gUp = viewMatrix[1].xyz, gV = normalize(vViewPosition);
  vec3 gT = normalize(gUp - normal * dot(gUp, normal) + 1e-4);
  float gTH = dot(gT, normalize(gV + gUp * 0.9)) + gRelief * 0.25;
  float gBand = pow(max(1.0 - gTH * gTH, 0.0), 14.0);
  vec3 gAir = vec3(0.12);
  #if NUM_HEMI_LIGHTS > 0
  gAir = hemisphereLights[0].skyColor * 0.3183;
  #endif
  totalEmissiveRadiance += gHair * gBand * (0.45 + 0.55 * vColor.rgb / (max(vColor.r, max(vColor.g, vColor.b)) + 0.05)) * (gAir * 0.14 + gKey * 0.05) * smoothstep(1.0, 0.7, graze);
}
`;

/** Highlights of characters roll off early, so faces and pale cloth keep their form in full sun and beside the lantern. */
const RIG_SHOULDER = /* glsl */`
{
  float gTop = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
  if (gTop > 0.5 && gEmit < 0.01) {
    float gOver = gTop - 0.5, gTo = 0.5 + gOver / (1.0 + gOver * 0.9);
    outgoingLight = mix(outgoingLight * (gTo / gTop), vec3(gTo), 0.2 * smoothstep(0.5, 1.5, gTop));
  }
}`;

const DUSK_HEAD = `
uniform float uDusk; uniform float uTime; uniform vec2 uSpan;
float duskHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float duskNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(duskHash(i), duskHash(i + vec3(1, 0, 0)), f.x), mix(duskHash(i + vec3(0, 1, 0)), duskHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(duskHash(i + vec3(0, 0, 1)), duskHash(i + vec3(1, 0, 1)), f.x), mix(duskHash(i + vec3(0, 1, 1)), duskHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`;
const DUSK_BODY = `if (vSurf.z < 0.01 && vSurf.y < 0.2 && uDusk > 0.0) {
          float h01 = (vRest.y - uSpan.x) / (uSpan.y - uSpan.x);
          float edge = uDusk * 1.3 - h01 + (duskNoise(vRest * 7.0 + vec3(0.0, -uTime * 0.5, 0.0)) - 0.5) * 0.45;
          if (edge > 0.55) discard;
          float night = smoothstep(-0.12, 0.12, edge);
          vec3 cell = floor(vRest * 26.0);
          vec3 at = fract(vRest * 26.0) - 0.5;
          float seed = duskHash(cell);
          float star = step(0.93, seed) * smoothstep(0.42, 0.05, length(at)) * (0.55 + 0.45 * sin(uTime * 2.0 + seed * 90.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.013, 0.035), night);
          totalEmissiveRadiance += night * star * vec3(0.8, 0.9, 1.3) * uGlow + night * rim * vec3(0.16, 0.14, 0.34);
        }`;

// ---------------------------------------------------------------------------------------------------------------------
// Rig runtime
// ---------------------------------------------------------------------------------------------------------------------
const DEFAULT_CHAIN = { stiff: 70, damp: 9, drag: 0.11, sway: 0.03, swayFreq: 1.7, gravity: 1, upright: true, minX: -0.03, maxX: 1.7, maxZ: 0.6, restX: 0, share: null };

/**
 * A blueprint is the shareable, immutable description of a rig: geometry + bone/socket/chain/weapon definitions.
 * @typedef {{geometry:THREE.BufferGeometry, bones:Array, boneNames:string[], joints:string[], sockets:Array, chains:Array,
 *   weapons:Array, dims:object, height:number, radius:number, refs:number, tris:number}} RigBlueprint
 */

/** Small parts do not show in the shadow map: draw only the large ones there. */
const shadowFrom = (renderer, object, camera, shadowCamera, geometry) => geometry.setDrawRange(0, geometry.userData.solid || Infinity);
const shadowDone = (renderer, object, camera, shadowCamera, geometry) => geometry.setDrawRange(0, Infinity);

/** Rig instance: bones, sockets, secondary motion, weapon bones and material effects for one character. */
export class Rig {
  /** @param {RigBlueprint} bp */
  constructor(bp, opts = {}) {
    this.blueprint = bp;
    bp.refs++;
    this.dims = bp.dims;
    this.height = bp.height;
    this.radius = bp.radius;
    this.group = new THREE.Group();
    this.group.name = 'rig';
    this.bones = {};
    this.sockets = {};
    this.weapons = {};
    this.time = (opts.seed ?? Math.random()) * 20;
    this.windScale = 1;
    this._flashT = 0; this._flashDur = 0;
    this._flashCol = new THREE.Color();
    this._aura = null;

    const all = {};
    for (const d of bp.bones) {
      const b = new THREE.Bone();
      b.name = d.name;
      b.rotation.order = 'YXZ';
      const pp = d.parent ? bp.boneMap[d.parent].pos : [0, 0, 0];
      b.position.set(d.pos[0] - pp[0], d.pos[1] - pp[1], d.pos[2] - pp[2]);
      all[d.name] = b;
      if (d.parent) all[d.parent].add(b);
    }
    this.bones = all;
    this.root = all.root;
    // Skin palette order follows the sculpt's bone order.
    const palette = [], inverses = [];
    for (const name of bp.boneNames) {
      const d = bp.boneMap[name];
      palette.push(all[name]);
      inverses.push(new THREE.Matrix4().makeTranslation(-d.pos[0], -d.pos[1], -d.pos[2]));
    }
    this.material = createRigMaterial(!!opts.dusk);
    if (opts.fill != null) this.material.userData.uniforms.uFill.value = opts.fill;
    if (opts.fill === HERO_FILL) this.material.userData.uniforms.uVeil.value = 0;     // hero and Milo never open up
    this.mesh = new THREE.SkinnedMesh(bp.geometry, this.material);
    this.mesh.name = 'rigMesh';
    this._solid = true; this._shadow = true;       // see setOpacity() and setShadow()
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = false;
    this.mesh.onBeforeShadow = shadowFrom; this.mesh.onAfterShadow = shadowDone;
    this.skeleton = new THREE.Skeleton(palette, inverses);
    this.mesh.add(this.root);
    this.mesh.bind(this.skeleton, IDENTITY);
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, bp.height * 0.5, 0), bp.height * 1.25 + 0.8);
    this.group.add(this.mesh);

    this.joints = bp.joints.map((n) => all[n]);
    /** Rest position of the first animated joint (the animator adds its root offset to it). */
    this.restRoot = this.joints.length ? this.joints[0].position.clone() : new THREE.Vector3();

    for (const s of bp.sockets) {
      const o = new THREE.Object3D();
      o.name = 'socket:' + s.name;
      const bp0 = bp.boneMap[s.bone].pos;
      o.position.set(s.pos[0] - bp0[0], s.pos[1] - bp0[1], s.pos[2] - bp0[2]);
      if (s.rot) o.rotation.set(s.rot[0], s.rot[1], s.rot[2], 'YXZ');
      all[s.bone].add(o);
      this.sockets[s.name] = o;
    }

    this.chains = bp.chains.map((c) => ({
      def: { ...DEFAULT_CHAIN, ...c },
      objs: c.bones.map((n) => all[n]),
      ax: new Float32Array(c.bones.length), vx: new Float32Array(c.bones.length),
      az: new Float32Array(c.bones.length), vz: new Float32Array(c.bones.length),
      px: 0, py: 0, pz: 0, init: false, phase: Math.random() * TAU,
    }));

    for (const w of bp.weapons) {
      this.weapons[w.name] = { def: w, bone: all[w.bone], visible: true, stowed: false };
      if (w.hidden) this.setWeaponVisible(w.name, false);
    }
  }

  /**
   * Advance secondary motion (cloaks, braids, tails, hanging lantern) and material effects.
   * Uses last frame's world matrices, so it never forces a matrix update.
   */
  update(dt) {
    if (dt <= 0) return;
    this.time += dt;
    const t = this.time;
    if (this._flashT > 0) {
      this._flashT = Math.max(0, this._flashT - dt);
      const k = this._flashDur > 0 ? this._flashT / this._flashDur : 0;
      this.material.userData.uniforms.uFlash.value.copy(this._flashCol).multiplyScalar(k * k);
    }
    if (this._aura) this.material.userData.uniforms.uAura.value.copy(this._aura).multiplyScalar(0.95 + 0.3 * Math.sin(t * 3.2));
    for (let ci = 0; ci < this.chains.length; ci++) {
      const c = this.chains[ci], d = c.def, root = c.objs[0], parent = root.parent;
      if (!parent) continue;
      _m4.extractRotation(parent.matrixWorld);
      _q.setFromRotationMatrix(_m4);
      _qi.copy(_q).invert();
      const e = root.matrixWorld.elements;
      if (!c.init) { c.px = e[12]; c.py = e[13]; c.pz = e[14]; c.init = true; }
      let vx = (e[12] - c.px) / dt, vy = (e[13] - c.py) / dt, vz = (e[14] - c.pz) / dt;
      c.px = e[12]; c.py = e[13]; c.pz = e[14];
      const sp = Math.hypot(vx, vy, vz);
      if (sp > 12) { const k = 12 / sp; vx *= k; vy *= k; vz *= k; }
      _v.set(vx, vy, vz).applyQuaternion(_qi);
      _v2.set(0, -1, 0).applyQuaternion(_qi);
      const gw = d.gravity * (d.upright ? smoothstep(0.15, 0.7, -_v2.y) : 1);
      let tx = d.restX + gw * Math.atan2(-_v2.z, -_v2.y) + _v.z * d.drag - _v.y * d.drag * 0.6;
      let tz = gw * Math.asin(clamp(_v2.x, -1, 1)) - _v.x * d.drag;
      let low = d.minX, fall = 0;
      if (d.back) {        // a cloak hangs straight down from bent shoulders as long as the hips are not in its way
        const h = this.bones.hips.matrixWorld.elements;
        _v3.set(h[12] - h[8] * d.back - e[12], h[13] - h[9] * d.back - e[13], h[14] - h[10] * d.back - e[14]).applyQuaternion(_qi);
        if (_v3.y < 0) low = Math.min(low, Math.max(Math.atan2(-_v2.z, -_v2.y), Math.atan2(-_v3.z, -_v3.y)));
        if (c.objs.length > 2) fall = clamp(tx - low, -0.6, 0);         // below the hips it falls straight again
      }
      tx = clamp(tx, low, d.maxX);
      tz = clamp(tz, -d.maxZ, d.maxZ);
      const n = c.objs.length;
      const gust = 1 + Math.min(sp, 6) * 0.25;
      for (let i = 0; i < n; i++) {
        const share = d.share ? d.share[i] : (i === 0 ? (n === 1 ? 1 : 0.55) : 0.45 / (n - 1));
        const sw = d.sway * this.windScale * gust * (0.4 + i * 0.5);
        const gx = tx * share + (i === c.objs.length - 1 ? fall : 0) + Math.sin(t * d.swayFreq - i * 0.9 + c.phase) * sw;
        const gz = tz * share + Math.sin(t * d.swayFreq * 0.73 - i * 0.7 + c.phase * 1.7) * sw * 0.6;
        const k = d.stiff * (1 - 0.18 * i);
        c.vx[i] += (k * (gx - c.ax[i]) - d.damp * c.vx[i]) * dt;
        c.vz[i] += (k * (gz - c.az[i]) - d.damp * c.vz[i]) * dt;
        c.ax[i] += c.vx[i] * dt;
        c.az[i] += c.vz[i] * dt;
        if (i === 0) {
          if (c.ax[i] < low) { c.ax[i] = low; if (c.vx[i] < 0) c.vx[i] = 0; }
          if (c.ax[i] > d.maxX) { c.ax[i] = d.maxX; if (c.vx[i] > 0) c.vx[i] = 0; }
        }
        c.objs[i].rotation.set(c.ax[i], 0, c.az[i]);
      }
    }
  }

  /** Emissive strength multiplier for glowing parts (eyes, runes, lantern glass). */
  setGlow(v) { this.material.userData.uniforms.uGlow.value = v; }
  get glow() { return this.material.userData.uniforms.uGlow.value; }

  /** Additive colour flash (hit feedback). */
  flash(color = 0xffffff, strength = 0.6, dur = 0.14) {
    this._flashCol.set(color).multiplyScalar(strength);
    this._flashT = this._flashDur = dur;
    this.material.userData.uniforms.uFlash.value.copy(this._flashCol);
  }

  /** Elite look: a broad pulsing rim in the given colour around the whole silhouette (null switches it off). */
  setAura(color) {
    this._aura = color == null ? null : new THREE.Color(color);
    if (!this._aura) this.material.userData.uniforms.uAura.value.setRGB(0, 0, 0);
  }

  /** Whether the character may cast a shadow (the game grants it to the nearest ones only). */
  setShadow(on) {
    if (on === this._shadow) return;
    this._shadow = on;
    this.mesh.castShadow = on && this._solid;
  }

  /** Fade the whole character (1 = opaque). Never switches the shader. */
  setOpacity(a) {
    this.material.userData.uniforms.uFade.value = a > 0.999 ? 1 : a;
    this._solid = a > 0.5;
    this.mesh.castShadow = this._solid && this._shadow;
  }

  /** Show/hide an embedded weapon (name) or all of them (name omitted / null). */
  setWeaponVisible(name, visible) {
    if (typeof name === 'boolean') { visible = name; name = null; }
    for (const key in this.weapons) {
      if (name && key !== name) continue;
      const w = this.weapons[key];
      w.visible = !!visible;
      w.bone.scale.setScalar(visible ? 1 : 0);
    }
  }

  /** Move an embedded weapon to its stow slot (back/hip) or back to its hand. */
  stowWeapon(name, stowed = true) {
    const w = this.weapons[name];
    if (!w || !w.def.stow || w.stowed === stowed) return;
    w.stowed = stowed;
    const bp = this.blueprint;
    const slot = stowed ? w.def.stow : w.def.home;
    const parent = this.bones[slot.bone];
    const pp = bp.boneMap[slot.bone].pos;
    parent.add(w.bone);
    w.bone.position.set(slot.pos[0] - pp[0], slot.pos[1] - pp[1], slot.pos[2] - pp[2]);
    if (stowed) w.bone.quaternion.copy(slot.quat); else w.bone.quaternion.identity();
  }

  /** Reset secondary motion (after teleports). */
  resetMotion() {
    for (const c of this.chains) { c.init = false; c.vx.fill(0); c.vz.fill(0); }
  }

  dispose() {
    this.group.removeFromParent();
    this.material.dispose();
    this.skeleton.dispose();
    const bp = this.blueprint;
    if (--bp.refs <= 0 && !bp.cached) bp.geometry.dispose();
  }
}

/** Assemble a blueprint from a Sculpt and definitions. bones: [{name,parent,pos}] in rest (model) space. */
export function makeBlueprint({ sculpt, bones, joints = [], sockets = [], chains = [], weapons = [], dims = {}, height = 1.8, radius = 0.35 }) {
  const boneMap = {};
  for (const b of bones) boneMap[b.name] = b;
  for (const n of sculpt.boneNames) if (!boneMap[n]) throw new Error(`rig: geometry references unknown bone "${n}"`);
  const geometry = sculpt.build();
  return { geometry, bones, boneMap, boneNames: sculpt.boneNames.slice(), joints, sockets, chains, weapons, dims, height, radius,
    refs: 0, cached: false, tris: geometry.index.count / 3 };
}

// ---------------------------------------------------------------------------------------------------------------------
// Humanoid builder
// ---------------------------------------------------------------------------------------------------------------------
/** Joint order used by the humanoid animation clips (anim.js). */
export const HUMANOID_JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'shoulderL', 'upperArmL', 'foreArmL', 'handL',
  'shoulderR', 'upperArmR', 'foreArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];

const DEFAULT_COLORS = {
  skin: 0xc79a7a, hair: 0x3a281c, eye: 0x1c1410, torso: 0x6a5846, sleeve: null, legs: 0x3a322a, boots: 0x2c2018,
  belt: 0x33241a, metal: 0x8a8f98, trim: 0xa8853a, cloak: 0x2c3a2c, lining: null, accent: 0x7a2a22, glow: 0xffa040, glove: null,
};
const DEFAULT_FACE = { width: 1, jaw: 1, nose: 1, eyes: 'normal', eyeSize: 1, eyeColor: null, brow: 0, browSize: 1, mouth: true,
  ears: 'round', earSize: 1, cheeks: 0 };

/**
 * Fill a humanoid spec with defaults.
 * @param {object} spec  height, legRatio, shoulderWidth, hipWidth, bulk, headScale, armScale, neck, belly, bust, footScale,
 *   handScale, detail (0 enemy / 1 hero), colors{}, face{}, hair{style,…}, beard{style,…}, sleeves, feet, hands, outfit[],
 *   attachments[], tail, horns, sway (cloak wind)
 */
export function humanoidSpec(spec = {}) {
  return {
    height: 1.8, legRatio: 0.5, shoulderWidth: 0.42, hipWidth: null, bulk: 1, headScale: 1, armScale: 1, neck: 1, belly: 0, bust: 0,
    footScale: 1, handScale: 1, detail: 1, sleeves: 'long', feet: 'boots', hands: 'skin', outfit: [], attachments: [],
    ...spec,
    colors: { ...DEFAULT_COLORS, ...(spec.colors ?? {}) },
    face: { ...DEFAULT_FACE, ...(spec.face ?? {}) },
    hair: typeof spec.hair === 'string' ? { style: spec.hair } : { style: 'short', ...(spec.hair ?? {}) },
    beard: typeof spec.beard === 'string' ? { style: spec.beard } : (spec.beard ?? null),
  };
}

const mixW = (a, b, t) => {
  const out = {};
  const A = typeof a === 'string' ? { [a]: 1 } : a, B = typeof b === 'string' ? { [b]: 1 } : b;
  for (const k in A) out[k] = (out[k] ?? 0) + A[k] * (1 - t);
  for (const k in B) out[k] = (out[k] ?? 0) + B[k] * t;
  return out;
};

/** Skin weights along a bone chain: d = distance from the first pivot, pivots = cumulative distances of the chain bones. */
export function chainWeights(d, pivots, names, parent) {
  if (d <= 0) return { [parent]: 0.5, [names[0]]: 0.5 };
  for (let k = 0; k < names.length; k++) {
    const d0 = pivots[k], d1 = k + 1 < pivots.length ? pivots[k + 1] : Infinity;
    if (d < d1 || k === names.length - 1) {
      const t = d1 === Infinity ? 0.5 + Math.min(0.5, (d - d0) / 0.2) : (d - d0) / (d1 - d0);
      if (t <= 0.5) return { [k === 0 ? parent : names[k - 1]]: 0.5 - t, [names[k]]: 0.5 + t };
      if (k === names.length - 1) return names[k];
      return { [names[k]]: 1.5 - t, [names[k + 1]]: t - 0.5 };
    }
  }
  return names[names.length - 1];
}

/** Point on the torso surface at height y and angle th (PI/2 = front) with its skin weights. */
export function onTorso(k, y, th, off = 0) {
  const t = k.torsoAt(y);
  return { p: [Math.cos(th) * (t.rx + off), y, t.cz + Math.sin(th) * (t.rz + off)], w: t.w };
}

/** Point on the skull at normalised head height y and angle th. */
export function onHead(k, y, th, off = 0) {
  const { hy, h, at } = k.head, c = at(y);
  return [Math.cos(th) * (c.rx + off), hy + y * h, c.cz + Math.sin(th) * (c.rz + off)];
}

/** Glowing diamond-shaped rune glyph lying in the XY plane (centre c, half width hw, half height hh, stroke t). */
export function runeDiamond(s, c, hw, hh, t, color, w) {
  const pts = [[0, hh], [hw, 0], [0, -hh], [-hw, 0]];
  for (let i = 0; i < 4; i++) {
    const a = pts[i], b = pts[(i + 1) % 4];
    s.slab([c[0] + a[0], c[1] + a[1], c[2]], [c[0] + b[0], c[1] + b[1], c[2]], t, t * 0.6, { color, mat: 'glow', w, noise: 0, seg: 4, axes: 'zy', cap: ['flat', 'flat'] });
  }
  s.ball(c, [t * 1.3, t * 1.3, t * 0.6], { color, mat: 'glow', w, seg: 6, rows: 4, noise: 0 });
}

/** Outfit piece registry: name -> (k, opts) => void. k is the humanoid build context (see buildHumanoidBlueprint). */
export const OUTFIT = {};
/** Register an additional outfit piece builder. */
export function registerOutfit(name, fn) { OUTFIT[name] = fn; }

/**
 * Build the blueprint (geometry + skeleton description) of a humanoid from a spec (see humanoidSpec).
 * @returns {RigBlueprint}
 */
export function buildHumanoidBlueprint(specIn) {
  const spec = humanoidSpec(specIn);
  const s = new Sculpt();
  const H = spec.height, u = Math.pow(H / 1.8, 0.7), B = spec.bulk;
  const C = spec.colors;
  if (C.sleeve == null) C.sleeve = C.torso;
  if (C.lining == null) C.lining = shade(C.cloak, 0.45);
  const seg = spec.detail >= 1 ? 10 : 8;

  // --- dimensions -------------------------------------------------------------------------------------------------
  const headH = 0.262 * spec.headScale * lerp(0.84, 1, clamp01((H - 1.0) / 0.8));
  const neckLen = 0.07 * spec.neck * Math.pow(H / 1.8, 0.5);
  const legLen = H * spec.legRatio;
  const ankleY = 0.075 * Math.pow(H / 1.8, 0.6);
  const kneeY = ankleY + (legLen - ankleY) * 0.49;
  const neckBaseY = H - headH - neckLen;
  const shoulderY = neckBaseY - 0.064 * u;
  const torsoLen = neckBaseY - legLen;
  const sw = spec.shoulderWidth / 2;
  const thR = 0.082 * B * u, knR = 0.056 * B * u, caR = 0.058 * B * u, anR = 0.04 * B * u;
  const hw = Math.max(spec.hipWidth != null ? spec.hipWidth / 2 : sw * 0.46, thR * 0.98);
  const uaR = 0.057 * B * u, elR = 0.043 * B * u, foR = 0.044 * B * u, wrR = 0.032 * B * u;
  const uaLen = 0.162 * H * spec.armScale, faLen = 0.146 * H * spec.armScale;
  const hs = 1.12 * Math.pow(H / 1.8, 0.75) * spec.handScale * Math.pow(B, 0.35);
  const chestX = sw - uaR * 0.35, chestZ = 0.112 * B * u;
  const waistX = chestX * lerp(0.8, 1.06, clamp01(spec.belly)), waistZ = 0.098 * B * u * (1 + spec.belly * 0.5);
  const pelvisX = hw + thR * 0.72, pelvisZ = 0.104 * B * u * (1 + spec.belly * 0.2);
  const neckR = 0.05 * Math.pow(B, 0.6) * u * (0.85 + 0.15 * spec.headScale);
  const hipsY = legLen + 0.06 * u, spineY = legLen + torsoLen * 0.32, chestY = legLen + torsoLen * 0.62;
  const headY = neckBaseY + neckLen;
  const footLen = 0.25 * Math.pow(H / 1.8, 0.8) * spec.footScale;
  const D = { H, u, B, headH, neckLen, legLen, ankleY, kneeY, neckBaseY, shoulderY, torsoLen, sw, hw, thR, knR, caR, anR, uaR, elR, foR,
    wrR, uaLen, faLen, hs, chestX, chestZ, waistX, waistZ, pelvisX, pelvisZ, neckR, hipsY, spineY, chestY, headY, footLen, seg };

  // --- skeleton -----------------------------------------------------------------------------------------------------
  const bones = [];
  const boneMap = {};
  const addBone = (name, parent, pos) => { const b = { name, parent, pos }; bones.push(b); boneMap[name] = b; return b; };
  addBone('root', null, [0, 0, 0]);
  addBone('hips', 'root', [0, hipsY, 0]);
  addBone('spine', 'hips', [0, spineY, 0]);
  addBone('chest', 'spine', [0, chestY, 0]);
  addBone('neck', 'chest', [0, neckBaseY, 0]);
  addBone('head', 'neck', [0, headY, 0]);
  const elbowY = shoulderY - uaLen, wristY = elbowY - faLen;
  for (const [S, sd] of [['L', 1], ['R', -1]]) {
    addBone('shoulder' + S, 'chest', [sd * sw * 0.45, shoulderY + 0.01, 0]);
    addBone('upperArm' + S, 'shoulder' + S, [sd * sw, shoulderY, 0]);
    addBone('foreArm' + S, 'upperArm' + S, [sd * sw, elbowY, 0]);
    addBone('hand' + S, 'foreArm' + S, [sd * sw, wristY, 0]);
    addBone('thigh' + S, 'hips', [sd * hw, legLen, 0]);
    addBone('shin' + S, 'thigh' + S, [sd * hw, kneeY, 0]);
    addBone('foot' + S, 'shin' + S, [sd * hw, ankleY, 0]);
  }
  const J = {};
  for (const b of bones) J[b.name] = b.pos;

  const sockets = [], chains = [], weapons = [];
  const slots = {
    handR: { bone: 'handR', pos: [-sw, wristY - 0.062 * hs, 0.004], rot: [Math.PI / 2, 0, 0] },
    handL: { bone: 'handL', pos: [sw, wristY - 0.062 * hs, 0.004], rot: [Math.PI / 2, 0, 0] },
    armL: { bone: 'foreArmL', pos: [sw + foR * 1.25, elbowY - faLen * 0.55, 0], rot: [0, Math.PI / 2, 0] },
    armR: { bone: 'foreArmR', pos: [-sw - foR * 1.25, elbowY - faLen * 0.55, 0], rot: [0, -Math.PI / 2, 0] },
    back: { bone: 'chest', pos: [0, shoulderY - 0.1 * u, -chestZ - 0.045 * u], rot: [0, Math.PI, 0] },
    hipL: { bone: 'hips', pos: [pelvisX + 0.03 * u, hipsY + 0.03 * u, 0], rot: [0, 0, 0] },
    hipR: { bone: 'hips', pos: [-pelvisX - 0.03 * u, hipsY + 0.03 * u, 0], rot: [0, 0, 0] },
    head: { bone: 'head', pos: [0, H + 0.02, 0], rot: [0, 0, 0] },
    chest: { bone: 'chest', pos: [0, chestY + 0.05 * u, chestZ], rot: [0, 0, 0] },
  };

  /** Build context handed to outfit pieces and attachments. */
  const k = { s, spec, C, D, J, bones, boneMap, addBone, sockets, chains, weapons, slots, seg, torso: null, torsoAt: null,
    /** Add a chain of bones through the given rest points; returns their names. */
    chain(prefix, parent, points, def = {}) {
      const names = [];
      let par = parent;
      points.forEach((p, i) => { const n = prefix + (i + 1); addBone(n, par, p); names.push(n); par = n; });
      chains.push({ bones: names, ...def });
      return names;
    } };

  const outfit = spec.outfit.map((o) => (typeof o === 'string' ? [o, {}] : Array.isArray(o) ? [o[0], o[1] ?? {}] : [o.piece, o]));
  const has = (name) => outfit.find((o) => o[0] === name)?.[1];
  k.has = has;

  sculptTorso(k);
  sculptLimbs(k);
  sculptHead(k);
  if (!has('helmet') || !['full', 'great'].includes(has('helmet').style ?? 'cap')) {
    if (!(has('hood')?.up)) sculptHair(k);
    else sculptHair(k, true);
  }
  if (spec.beard) sculptBeard(k);
  for (const [name, o] of outfit) {
    const fn = OUTFIT[name];
    if (fn) fn(k, o);
  }
  if (spec.tail) sculptTail(k, spec.tail === true ? {} : spec.tail);
  if (spec.horns) sculptHorns(k, spec.horns === true ? {} : spec.horns);

  // --- lantern pivot (hangs under gravity) ---------------------------------------------------------------------------
  const lanternHand = spec.lantern === 'handL' || spec.lantern === 'handR';
  const lp = lanternHand ? slots[spec.lantern].pos : [pelvisX * 0.9, hipsY - 0.02 * u, pelvisZ * 0.7];
  addBone('lanternPivot', lanternHand ? spec.lantern : 'hips', [lp[0], lp[1] - (lanternHand ? 0.03 * hs : 0), lp[2] + (lanternHand ? 0.01 : 0)]);
  chains.push({ bones: ['lanternPivot'], stiff: 55, damp: 5, drag: 0.07, sway: 0.02, upright: false, minX: -3.1, maxX: 3.1, maxZ: 1.5 });
  slots.lantern = { bone: 'lanternPivot', pos: boneMap.lanternPivot.pos, rot: [0, 0, 0] };

  // --- attachments (weapons & gear embedded into the same mesh) -----------------------------------------------------
  const slotQuat = (rot) => new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ'));
  const slotMatrix = (slot, extra) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...slot.pos), slotQuat(slot.rot), new THREE.Vector3(1, 1, 1));
    if (extra) m.multiply(extra);
    return m;
  };
  for (const att of spec.attachments) {
    const slot = slots[att.slot];
    if (!slot) continue;
    const name = att.name ?? att.id ?? ('att' + weapons.length);
    const boneName = 'w_' + name;
    addBone(boneName, slot.bone, slot.pos);
    const extra = new THREE.Matrix4();
    if (att.rot || att.pos || att.scale) {
      extra.compose(new THREE.Vector3(...(att.pos ?? [0, 0, 0])),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...(att.rot ?? [0, 0, 0]), 'YXZ')), new THREE.Vector3().setScalar(att.scale ?? 1));
    }
    const m = slotMatrix(slot, extra);
    const map = { main: boneName };
    for (const sub of att.bones ?? []) {
      const subName = boneName + '_' + sub.name;
      const wp = new THREE.Vector3(...sub.pos).applyMatrix4(m);
      addBone(subName, sub.parent ? boneName + '_' + sub.parent : boneName, [wp.x, wp.y, wp.z]);
      map[sub.name] = subName;
    }
    s.frame(m, { bone: boneName, map }, () => att.emit(s, att.opts ?? {}));
    const mq = new THREE.Quaternion();
    m.decompose(new THREE.Vector3(), mq, new THREE.Vector3());
    const def = { name, id: att.id ?? name, bone: boneName, slot: att.slot, hidden: !!att.hidden, subBones: map, meta: att.meta ?? null,
      quat: [mq.x, mq.y, mq.z, mq.w], home: { bone: slot.bone, pos: slot.pos } };
    if (att.stow && slots[att.stow.slot]) {
      const st = slots[att.stow.slot];
      const sm = slotMatrix(st, new THREE.Matrix4().compose(new THREE.Vector3(...(att.stow.pos ?? [0, 0, 0])),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...(att.stow.rot ?? [0, 0, 0]), 'YXZ')), new THREE.Vector3(1, 1, 1)));
      const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
      sm.decompose(pos, quat, scl);
      const base = new THREE.Quaternion();
      m.decompose(new THREE.Vector3(), base, new THREE.Vector3());
      def.stow = { bone: st.bone, pos: [pos.x, pos.y, pos.z], quat: quat.multiply(base.invert()) };
    }
    weapons.push(def);
    if (att.tip) {
      const tp = new THREE.Vector3(...att.tip).applyMatrix4(m);
      sockets.push({ name: att.slot === 'handR' ? 'weaponTip' : 'tip_' + name, bone: boneName, pos: [tp.x, tp.y, tp.z] });
    }
    if (att.sockets) {
      for (const sn in att.sockets) {
        const sp = new THREE.Vector3(...att.sockets[sn].pos).applyMatrix4(m);
        sockets.push({ name: sn, bone: att.sockets[sn].bone ? map[att.sockets[sn].bone] : boneName, pos: [sp.x, sp.y, sp.z] });
      }
    }
  }

  for (const name of ['handR', 'handL', 'back', 'head', 'chest', 'armL', 'armR', 'hipL', 'hipR']) sockets.push({ name, ...slots[name] });
  if (!sockets.some((x) => x.name === 'lantern')) {
    sockets.push({ name: 'lantern', bone: 'lanternPivot', pos: [slots.lantern.pos[0], slots.lantern.pos[1] - 0.14 * hs, slots.lantern.pos[2]] });
  }

  const dims = { height: H, legLen: legLen - ankleY, thighLen: legLen - kneeY, shinLen: kneeY - ankleY, ankleY, hipW: hw, hipsY,
    hipDrop: hipsY - legLen, shoulderY, shoulderW: sw, armLen: uaLen + faLen, headH, u, chestZ, footLen };
  const radius = Math.max(0.24, Math.max(sw + uaR, pelvisX) * 1.08);
  return makeBlueprint({ sculpt: s, bones, joints: HUMANOID_JOINTS, sockets, chains, weapons, dims, height: H, radius });
}

// --- body ------------------------------------------------------------------------------------------------------------
function sculptTorso(k) {
  const { s, D, C, spec } = k;
  const { legLen, spineY, chestY, shoulderY, neckBaseY, headY, pelvisX, pelvisZ, waistX, waistZ, chestX, chestZ, sw, neckR, uaR, u } = D;
  const b = spec.belly, bust = spec.bust;
  const rows = [
    { y: legLen - 0.07 * u, rx: pelvisX * 0.7, rz: pelvisZ * 0.82, cz: 0, w: 'hips' },
    { y: legLen + 0.015 * u, rx: pelvisX, rz: pelvisZ * (1 + b * 0.1), cz: b * 0.01, w: 'hips' },
    { y: lerp(legLen, spineY, 0.55), rx: lerp(pelvisX, waistX, 0.5), rz: lerp(pelvisZ, waistZ, 0.6) * (1 + b * 0.12), cz: b * 0.035 * u, w: { hips: 0.78, spine: 0.22 } },
    { y: spineY, rx: waistX, rz: waistZ, cz: b * 0.05 * u, w: { hips: 0.5, spine: 0.5 } },
    { y: lerp(spineY, chestY, 0.6), rx: lerp(waistX, chestX, 0.62), rz: lerp(waistZ, chestZ, 0.6), cz: b * 0.03 * u + bust * 0.012, w: { spine: 0.62, chest: 0.38 } },
    { y: chestY + (shoulderY - chestY) * 0.3, rx: chestX, rz: chestZ + bust * 0.012, cz: 0.008 * u + bust * 0.02, w: { chest: 0.85, spine: 0.15 } },
    { y: shoulderY - 0.012 * u, rx: sw - uaR * 0.4, rz: chestZ * 0.9, cz: 0.002, w: 'chest' },
    { y: lerp(shoulderY, neckBaseY, 0.62), rx: sw * 0.58, rz: chestZ * 0.68, cz: -0.004, w: { chest: 0.85, neck: 0.15 } },
    { y: neckBaseY + 0.004, rx: neckR * 1.3, rz: neckR * 1.22, cz: 0.004, w: { chest: 0.5, neck: 0.5 }, skin: true },
    { y: headY + 0.03 * u, rx: neckR, rz: neckR, cz: 0.008, w: { neck: 0.5, head: 0.5 }, skin: true },
  ];
  k.torso = rows;
  k.torsoAt = (y) => {
    let i = 0;
    while (i < rows.length - 2 && rows[i + 1].y < y) i++;
    const a = rows[i], c = rows[i + 1];
    const t = clamp01((y - a.y) / (c.y - a.y));
    return { rx: lerp(a.rx, c.rx, t), rz: lerp(a.rz, c.rz, t), cz: lerp(a.cz, c.cz, t), w: mixW(a.w, c.w, t) };
  };
  s.tube({
    seg: D.seg + 2, mat: spec.mats?.torso ?? 'cloth', color: C.torso, cap: ['round', 'none'],
    rings: rows.map((r, i) => ({ p: [0, r.y, r.cz], rx: r.rx, rz: r.rz, w: r.w, m: r.skin ? 'skin' : undefined,
      c: r.skin ? shade(C.skin, 0.93) : i < 3 ? shade(C.pelvis ?? C.legs, 0.9) : shade(C.torso, 0.86 + 0.14 * (i / 7)) })),
  });
}

function sculptLimbs(k) {
  const { s, D, C, J, spec } = k;
  const { u, thR, knR, caR, anR, uaR, elR, foR, wrR, legLen, kneeY, ankleY, hs, seg, footLen } = D;
  const legCol = C.legs, bootCol = C.boots;
  const bare = spec.feet === 'bare';
  const shortLegs = spec.legwear === 'short';
  for (const [S, sd] of [['L', 1], ['R', -1]]) {
    const hx = J['thigh' + S][0];
    const TH = 'thigh' + S, SH = 'shin' + S, FT = 'foot' + S;
    const thighLen = legLen - kneeY, shinLen = kneeY - ankleY;
    const skinLeg = shade(C.skin, 0.95);
    const lower = shortLegs || spec.legwear === 'none' ? skinLeg : legCol;
    const upper = spec.legwear === 'none' ? skinLeg : legCol;
    s.tube({
      seg, mat: spec.mats?.legs ?? (spec.legwear === 'none' ? 'skin' : 'cloth'), cap: ['round', 'none'],
      rings: [
        { p: [hx, legLen + thR * 0.35, 0], r: thR * 0.92, w: { hips: 0.75, [TH]: 0.25 }, c: shade(upper, 0.9) },
        { p: [hx, legLen - 0.03 * u, 0], r: thR, w: { hips: 0.4, [TH]: 0.6 }, c: shade(upper, 0.92) },
        { p: [hx, legLen - thighLen * 0.38, 0.004], r: thR * 0.93, w: TH, c: upper },
        { p: [hx, kneeY + 0.075 * u, 0.006], r: knR * 1.1, w: { [TH]: 0.82, [SH]: 0.18 }, c: upper },
        { p: [hx, kneeY, 0.01 * u], r: knR, w: { [TH]: 0.5, [SH]: 0.5 }, c: shortLegs ? shade(legCol, 0.85) : shade(upper, 0.9) },
        { p: [hx, kneeY - 0.07 * u, 0], r: caR * 0.97, w: { [TH]: 0.15, [SH]: 0.85 }, c: lower },
        { p: [hx, kneeY - shinLen * 0.36, -0.012 * u], r: caR, w: SH, c: lower },
        { p: [hx, ankleY + shinLen * 0.2, -0.004], r: anR * 1.12, w: SH, c: lower },
        { p: [hx, ankleY + 0.012, 0], r: anR, w: { [SH]: 0.6, [FT]: 0.4 }, c: bare ? skinLeg : shade(bootCol, 0.9) },
      ],
    });
    // foot
    const fl = footLen, fw = fl * (bare ? 0.235 : 0.2), fh = ankleY * (bare ? 0.5 : 0.56);
    const fc = bare ? shade(C.skin, 0.9) : bootCol;
    s.tube({
      seg: seg - 2, axes: 'xy', mat: bare ? 'skin' : 'leather', color: fc, sq: 2.6, cap: ['round', 'round'], w: FT, grad: [0.85, 1],
      rings: [
        { p: [hx, fh * 0.95, -fl * 0.2], rx: fw * 0.78, rz: fh * 0.95 },
        { p: [hx, fh * 1.05, -fl * 0.02], rx: fw * 0.92, rz: fh * 1.25 },
        { p: [hx, fh * 0.86, fl * 0.3], rx: fw * 1.06, rz: fh * 0.86 },
        { p: [hx + sd * fw * 0.08, fh * 0.62, fl * 0.56], rx: fw * (bare ? 1.22 : 1.0), rz: fh * 0.62 },
        { p: [hx + sd * fw * 0.08, fh * 0.5, fl * 0.74], rx: fw * (bare ? 1.05 : 0.72), rz: fh * 0.48 },
      ],
    });
    if (bare) {
      for (let t = 0; t < 4; t++) {
        const tx = hx + sd * fw * (0.08 + (t - 1.5) * 0.52 * -1), r = fw * (0.3 - t * 0.035);
        s.ball([tx, r * 0.9, fl * (0.8 - Math.abs(t - 1) * 0.035)], [r, r * 0.85, r * 1.25], { color: shade(C.skin, 0.96), mat: 'skin', w: FT, seg: 6, rows: 4 });
      }
    }

    // arm
    const ax = J['upperArm' + S][0], sy = J['upperArm' + S][1], ey = J['foreArm' + S][1], wy = J['hand' + S][1];
    const SHB = 'shoulder' + S, UA = 'upperArm' + S, FA = 'foreArm' + S, HD = 'hand' + S;
    const skinArm = shade(C.skin, 0.97);
    const upCol = spec.sleeves === 'none' ? skinArm : C.sleeve;
    const loCol = spec.sleeves === 'long' ? C.sleeve : skinArm;
    s.tube({
      seg, mat: spec.mats?.sleeve ?? (spec.sleeves === 'none' ? 'skin' : 'cloth'), cap: ['round', 'none'],
      rings: [
        { p: [ax - sd * uaR * 0.4, sy + uaR * 0.16, 0], r: uaR * 0.88, w: { chest: 0.25, [SHB]: 0.4, [UA]: 0.35 }, c: upCol },
        { p: [ax, sy - 0.012 * u, 0], r: uaR * 1.12, w: { [SHB]: 0.25, [UA]: 0.75 }, c: upCol },
        { p: [ax, sy - D.uaLen * 0.4, 0], r: uaR, w: UA, c: upCol },
        { p: [ax, ey + 0.055 * u, 0], r: elR * 1.08, w: { [UA]: 0.82, [FA]: 0.18 }, c: upCol },
        { p: [ax, ey, -0.004], r: elR, w: { [UA]: 0.5, [FA]: 0.5 }, c: shade(upCol, 0.92) },
        { p: [ax, ey - 0.055 * u, 0], r: foR, w: { [UA]: 0.15, [FA]: 0.85 }, c: loCol },
        { p: [ax, ey - D.faLen * 0.38, 0.003], r: foR * 1.04, w: FA, c: loCol },
        { p: [ax, wy + 0.03 * u, 0], r: wrR * 1.12, w: FA, c: loCol },
        { p: [ax, wy, 0], r: wrR, w: { [FA]: 0.5, [HD]: 0.5 }, c: spec.hands === 'skin' ? skinArm : loCol },
      ],
    });
    // hand (closed fist, palm facing the body)
    const glove = (C.glove != null && (spec.hands === 'gloves' || spec.hands === 'glove' + S)) ? C.glove : null;
    const hc = glove ?? (spec.hands === 'claws' ? shade(C.skin, 0.8) : C.skin);
    const fingers = spec.detail >= 1 && spec.hands !== 'claws', hm = glove != null ? 'leather' : 'skin';
    if (fingers) {      // back of the hand, four fingers closed around the grip and a thumb laid across
      s.tube({ seg, sq: 2.6, mat: hm, color: hc, cap: ['none', 'round'], capLen: 0.35, w: HD, rings: [
        { p: [ax, wy + 0.004, 0], rx: 0.024 * hs, rz: 0.028 * hs }, { p: [ax + sd * 0.003 * hs, wy - 0.03 * hs, 0.002], rx: 0.022 * hs, rz: 0.043 * hs },
        { p: [ax + sd * 0.008 * hs, wy - 0.066 * hs, 0.004], rx: 0.017 * hs, rz: 0.046 * hs }] });
      for (let i = 0; i < 4; i++) {
        const z = (0.037 - i * 0.0245) * hs, r = (0.0142 - Math.abs(i - 1.2) * 0.0012) * hs, y = wy - (0.066 - Math.abs(i - 1.3) * 0.004) * hs;
        s.tube({ seg: 5, axes: 'zy', mat: hm, color: shade(hc, i % 2 ? 0.94 : 1.02), cap: ['round', 'round'], w: HD, rings: [
          { p: [ax + sd * 0.014 * hs, y, z], r: r * 1.08 }, { p: [ax + sd * 0.017 * hs, y - 0.03 * hs, z], r },
          { p: [ax - sd * 0.006 * hs, y - 0.047 * hs, z * 0.96], r: r * 0.96 }, { p: [ax - sd * 0.028 * hs, y - 0.026 * hs, z * 0.94], r: r * 0.85 }] });
      }
      s.tube({ seg: 5, axes: 'xz', mat: hm, color: shade(hc, 0.97), cap: ['round', 'round'], w: HD, rings: [
        { p: [ax - sd * 0.004 * hs, wy - 0.022 * hs, 0.036 * hs], r: 0.016 * hs }, { p: [ax - sd * 0.02 * hs, wy - 0.05 * hs, 0.05 * hs], r: 0.0145 * hs },
        { p: [ax - sd * 0.034 * hs, wy - 0.074 * hs, 0.036 * hs], r: 0.0115 * hs }] });
    } else s.tube({
      seg: seg - 2, sq: 2.8, mat: glove != null ? 'leather' : 'skin', color: hc, cap: ['none', 'round'], w: HD,
      rings: [
        { p: [ax, wy + 0.004, 0], rx: 0.024 * hs, rz: 0.03 * hs },
        { p: [ax, wy - 0.035 * hs, 0.004], rx: 0.03 * hs, rz: 0.045 * hs },
        { p: [ax - sd * 0.006 * hs, wy - 0.078 * hs, 0.008], rx: 0.031 * hs, rz: 0.043 * hs },
        { p: [ax - sd * 0.012 * hs, wy - 0.1 * hs, 0.006], rx: 0.024 * hs, rz: 0.034 * hs },
      ],
    });
    if (!fingers) s.ball([ax - sd * 0.016 * hs, wy - 0.045 * hs, 0.044 * hs], [0.016 * hs, 0.026 * hs, 0.018 * hs], { color: shade(hc, 0.95), mat: glove != null ? 'leather' : 'skin', w: HD, seg: 6, rows: 4 });
    if (spec.hands === 'claws') {
      for (let c = 0; c < 3; c++) {
        const z = (c - 1) * 0.026 * hs;
        s.rod([ax, wy - 0.09 * hs, z], [ax - sd * 0.012 * hs, wy - 0.17 * hs, z + 0.02 * hs], 0.011 * hs, 0.002, { color: 0x2a2622, mat: 'bone', w: HD, seg: 4, cap: ['none', 'round'] });
      }
    }
  }
}

// --- head, face ------------------------------------------------------------------------------------------------------
const HEAD_PROFILE = [ // [height, half width, half depth, forward offset] in head units
  [0.0, 0.34, 0.36, 0.34], [0.07, 0.6, 0.64, 0.2], [0.2, 0.82, 0.86, 0.09], [0.36, 0.95, 0.97, 0.03], [0.52, 1.0, 1.0, 0],
  [0.68, 0.98, 1.0, -0.02], [0.8, 0.88, 0.92, -0.04], [0.88, 0.72, 0.76, -0.05], [0.94, 0.48, 0.52, -0.06],
];

/** Ring heights of a head that shows a face (denser between chin and brow). */
const FINE_HEAD = [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.31, 0.37, 0.43, 0.48, 0.53, 0.58, 0.64, 0.7, 0.77, 0.84, 0.9, 0.94];

/**
 * Relief of a face as an offset along the skull normal in head units: sockets, brow, cheekbones, the hollow below them, the
 * swell of the mouth and the chin. x, z in half widths / depths, y in head heights.
 */
function faceForm(x, y, z, f) {
  if (z < 0.15) return 0;
  const ax = Math.abs(x), bump = (cx, cy, rx, ry) => { const a = (ax - cx) / rx, b = (y - cy) / ry; return Math.exp(-(a * a + b * b)); };
  const v = -0.085 * bump(0.4, 0.495, 0.23, 0.062) + 0.04 * bump(0.36, 0.605, 0.34, 0.035) + 0.05 * bump(0.64, 0.38, 0.2, 0.06)
    - 0.045 * bump(0.66, 0.2, 0.2, 0.08) + 0.05 * bump(0, 0.2, 0.27, 0.075) - 0.04 * bump(0, 0.125, 0.3, 0.018) + 0.07 * bump(0, 0.055, 0.24, 0.05)
    + 0.03 * f.cheeks * bump(0.5, 0.31, 0.2, 0.06);
  return v * smoothstep(0.15, 0.45, z);
}

function sculptHead(k) {
  const { s, D, C, spec } = k;
  const f = spec.face;
  const h = D.headH, hy = D.headY, w = h * 0.4 * f.width, d = h * 0.46, zc = d * 0.14;
  const eyeY = hy + h * 0.5, jaw = f.jaw;
  const prof = HEAD_PROFILE.map(([y, rx, rz, cz]) => [y, rx * (y < 0.1 ? jaw : y < 0.3 ? Math.sqrt(jaw) : 1), rz, cz]);
  /** Skull cross-section at a normalised head height: {rx, rz, cz} in metres (cz = centre z). */
  const at = (y) => {
    let i = 0;
    while (i < prof.length - 2 && prof[i + 1][0] < y) i++;
    const a = prof[i], b = prof[i + 1], t = clamp01((y - a[0]) / (b[0] - a[0]));
    return { rx: lerp(a[1], b[1], t) * w, rz: lerp(a[2], b[2], t) * d, cz: zc + lerp(a[3], b[3], t) * d };
  };
  k.head = { h, hy, w, d, zc, eyeY, at };
  const eyeX = w * 0.4;
  const blush = rgb(0xc9614a), stubble = spec.beard?.style === 'stubble' ? rgb(spec.beard.color ?? C.hair) : null;
  const paint = (x, y, z, col) => {
    if (z < zc) return col;
    let c = col;
    if (f.eyes !== 'none') { // soft shadow band around the eyes
      const ex = (Math.abs(x) - eyeX) / (w * 0.42), ey = (y - eyeY - h * 0.015) / (h * 0.13);
      const sh = Math.exp(-(ex * ex + ey * ey)) * 0.34;
      c = [c[0] * (1 - sh), c[1] * (1 - sh * 1.05), c[2] * (1 - sh)];
    }
    if (f.cheeks > 0) {
      const cx = (Math.abs(x) - w * 0.62) / (w * 0.4), cy = (y - hy - h * 0.3) / (h * 0.13);
      c = mixColor(c, blush, Math.exp(-(cx * cx + cy * cy)) * 0.3 * f.cheeks);
    }
    if (stubble) c = mixColor(c, stubble, 0.42 * smoothstep(hy + h * 0.36, hy + h * 0.2, y) * smoothstep(zc, zc + d * 0.3, z));
    return c;
  };
  const fine = spec.detail >= 1, heights = fine ? FINE_HEAD : prof.map((q) => q[0]);
  const [head0] = s.tube({
    seg: fine ? 20 : D.seg + 6, mat: 'skin', color: C.skin, w: 'head', cap: ['flat', 'round'], capLen: 0.35, noise: 0.02, paint,
    rings: heights.map((y) => { const q = at(y); return { p: [0, hy + y * h, q.cz], rx: q.rx, rz: q.rz, c: shade(C.skin, 0.9 + 0.1 * Math.min(1, y / 0.36)) }; }),
  });
  if (fine) s.press(head0, (x, y, z) => faceForm((x) / w, (y - hy) / h, (z - zc) / d, f), w, d);
  // surface depth of the face at the eyes
  const eyeZ = zc + d * Math.sqrt(Math.max(0.05, 1 - (eyeX / w) * (eyeX / w)));
  for (const sd of [1, -1]) {
    if (f.eyes !== 'none') {
      const glow = f.eyes === 'glow';
      const es = f.eyeSize * (glow ? 1.1 : 1), narrow = f.eyes === 'narrow' ? 0.55 : 1;
      const rot = [0, sd * 0.38, -sd * 0.06], ball = (dx, dy, dz, r, color, mat) => s.ball([sd * eyeX + dx, eyeY + dy, eyeZ + dz], r, { color, mat, w: 'head', seg: 8, rows: 5, noise: 0, rot });
      if (glow) ball(0, 0, -d * 0.012, [w * 0.145 * es, h * 0.044 * es * narrow, d * 0.065], f.eyeColor ?? C.glow, 'eyeglow');
      else {   // white, iris with pupil, a spark of light, and lids that lie over the ball
        const lid = shade(C.skin, 0.86), iris = f.eyeColor ?? C.eye;
        ball(0, 0, -d * 0.055, [w * 0.19 * es, h * 0.043 * es * narrow, d * 0.075], 0xc4bbae, 'eye');
        ball(-sd * w * 0.015, -h * 0.002, -d * 0.03, [w * 0.096 * es, h * 0.042 * es * narrow, d * 0.07], iris, 'eye');
        ball(-sd * w * 0.017, -h * 0.002, -d * 0.0, [w * 0.05 * es, h * 0.025 * es * narrow, d * 0.052], 0x0d0a09, 'eye');
        ball(-sd * w * 0.05, h * 0.016 * narrow, d * 0.044, [w * 0.024, h * 0.0105, d * 0.012], 0xffffff, [0.3, 0, 0.5]);
        const arc = (lift, bow, out, r0, color, mat) => s.tube({ seg: 5, axes: 'yz', mat, color, w: 'head', noise: 0, cap: ['round', 'round'],
          rings: [-1, -0.5, 0, 0.5, 1].map((q) => { const x = eyeX + q * w * 0.215 * es; return { p: [sd * x, eyeY + h * (lift + bow * (1 - q * q)) * es * narrow + sd * 0 + (q > 0 ? h * 0.006 * q : -h * 0.004 * -q),
            zc + d * (Math.sqrt(Math.max(0.05, 1 - (x / w) * (x / w))) - 0.012 + out)], rx: h * r0 * (1 - 0.45 * Math.abs(q)), rz: d * r0 * 0.9 }; }) });
        arc(0.008, 0.041, 0.0, 0.024, lid, 'skin');
        arc(0.0, 0.032, 0.024, 0.008, 0x20140f, 'cloth');
        arc(-0.012, -0.04, -0.018, 0.013, shade(C.skin, 0.9), 'skin');
      }
      if (f.browSize > 0) {
        const bs = f.browSize, tilt = f.brow;
        s.tube({ seg: 5, axes: 'yz', mat: 'hair', color: shade(C.brow ?? C.hair, 0.72), w: 'head', noise: 0.04, cap: ['round', 'round'],
          rings: [-0.95, -0.35, 0.3, 1].map((q, i) => { const x = eyeX * 1.05 + q * w * 0.25 * bs;
            return { p: [sd * x, eyeY + h * (0.092 + 0.02 * (1 - q * q) + 0.045 * tilt * q), zc + d * (Math.sqrt(Math.max(0.05, 1 - (x / w) * (x / w))) + 0.018)], rx: h * [0.013, 0.021, 0.018, 0.006][i] * bs, rz: d * 0.03 }; }) });
      }
    }
    // ears
    const es = f.earSize;
    if (f.ears === 'round') {
      s.ball([sd * w * 0.99, eyeY - h * 0.03, zc - d * 0.08], [w * 0.09, h * 0.1 * es, d * 0.14 * es], { color: shade(C.skin, 0.9), mat: 'skin', w: 'head', seg: 6, rows: 4 });
    } else if (f.ears === 'pointed' || f.ears === 'long') {
      const long = f.ears === 'long', L = (long ? 0.36 : 0.22) * h * es;
      s.tube({
        seg: 6, mat: 'skin', color: shade(C.skin, 0.93), w: 'head', cap: ['round', 'round'], axes: 'zx',
        rings: [
          { p: [sd * w * 0.94, eyeY - h * 0.05, zc - d * 0.06], rx: d * 0.14, rz: w * 0.08 },
          { p: [sd * (w * 1.04 + L * 0.2), eyeY + L * 0.25, zc - d * 0.16], rx: d * 0.12, rz: w * 0.05 },
          { p: [sd * (w * 1.1 + L * (long ? 0.62 : 0.4)), eyeY + L * (long ? 0.72 : 0.85), zc - d * 0.36], rx: d * 0.03, rz: w * 0.018 },
        ],
      });
    }
  }
  if (f.nose > 0) {
    const nz = f.nose, nw = Math.sqrt(nz);
    s.tube({
      seg: fine ? 8 : 6, mat: 'skin', color: shade(C.skin, 1.03), w: 'head', cap: ['none', 'round'], noise: 0.02, capLen: 0.45,
      rings: [
        { p: [0, eyeY + h * 0.06, zc + d * 0.94], rx: w * 0.07, rz: d * 0.045 },
        { p: [0, eyeY - h * 0.02, zc + d * (0.975 + 0.025 * nz)], rx: w * 0.068 * nw, rz: d * 0.065 * nz },
        { p: [0, eyeY - h * 0.09, zc + d * (0.99 + 0.06 * nz)], rx: w * 0.088 * nw, rz: d * 0.085 * nz },
        { p: [0, eyeY - h * 0.145, zc + d * (1.0 + 0.085 * nz)], rx: w * 0.118 * nw, rz: d * 0.1 * nz, c: mixColor(C.skin, 0xb86a50, 0.2) },
        { p: [0, eyeY - h * 0.172, zc + d * (1.0 + 0.06 * nz)], rx: w * 0.09 * nw, rz: d * 0.075 * nz, c: shade(mixColor(C.skin, 0xb86a50, 0.2), 0.8) },
      ],
    });
    if (fine) for (const sd of [1, -1]) s.ball([sd * w * 0.1 * nw, eyeY - h * 0.158, zc + d * (0.965 + 0.04 * nz)], [w * 0.058 * nw, h * 0.028, d * 0.065], { color: shade(mixColor(C.skin, 0xb86a50, 0.2), 0.93), mat: 'skin', w: 'head', seg: 6, rows: 4, noise: 0 });
  }
  if (f.mouth) {
    const lips = rgb(f.lips ?? shade(mixColor(C.skin, 0x6a2018, 0.55), 0.72));
    if (!fine) {
      const mz = at(0.2);
      s.ball([0, hy + h * 0.2, mz.cz + mz.rz * 0.985], [w * 0.2, h * 0.012, d * 0.035], { color: f.lips ?? shade(mixColor(C.skin, 0x6a2018, 0.55), 0.62), mat: 'skin', w: 'head', seg: 6, rows: 4, noise: 0 });
    } else { // two lips with the dark seam between them, corners a touch raised
      const lip = (dy, r0, out, color, wide) => s.tube({ seg: 5, axes: 'yz', mat: 'skin', color, w: 'head', noise: 0, cap: ['round', 'round'], rings: [-1, -0.55, 0, 0.55, 1].map((q) => {
        const y = 0.198 + dy * (1 - 0.8 * q * q) + 0.008 * q * q, c = at(y), x = q * w * wide, F = faceForm(x / w, y, 0.95, f);
        return { p: [x, hy + h * y, c.cz + c.rz * (Math.sqrt(1 - Math.min(0.8, (x / c.rx) ** 2)) + out) + F * d * 0.95], rx: h * r0 * (1 - 0.55 * q * q), rz: d * r0 * 1.2 };
      }) });
      lip(0.014, 0.0125, 0.0, shade(lips, 0.92), 0.245);
      lip(-0.017, 0.0155, 0.0, shade(lips, 1.12), 0.2);
      lip(0, 0.006, 0.022, shade(lips, 0.3), 0.235);
    }
  }
}

/**
 * Hair shell hugging the skull. rows: [[height, half opening angle at the face in degrees], …] bottom → hairline;
 * above the last row the shell closes over the crown.
 */
function hairCap(k, col, rows, thick = 0.05) {
  const { s } = k;
  const { h, hy, at } = k.head;
  const off = thick * h, DEG = Math.PI / 180;
  const ring = (y, phi, grow, lift = 0) => {
    const p = at(Math.min(y, 0.94)), o2 = grow < 0.1 ? 0 : off;
    return { p: [0, hy + y * h + lift, p.cz - off * 0.3], rx: p.rx * grow + o2, rz: p.rz * grow + o2,
      a: [FRONT + phi * DEG + 0.002, FRONT + TAU - phi * DEG - 0.002], c: shade(col, 0.74 + 0.36 * clamp01(y)) };
  };
  const rings = rows.map(([y, phi]) => ring(y, phi, 1));
  rings.push(ring(0.8, 0, 1), ring(0.88, 0, 1), ring(0.94, 0, 1, off * 0.3), ring(0.94, 0, 0.5, h * 0.06 + off * 0.75), ring(0.94, 0, 0.02, h * 0.075 + off * 0.5));
  // clumped strands: broad waves with sharper grooves between them, and a hem that ends in points
  const clump = (th) => 1 - Math.abs(Math.sin(th * 6.5 + Math.sin(th * 3) * 0.6)), hem = 0.05 * h;
  s.tube({ seg: k.spec.detail >= 1 ? 32 : 22, mat: 'hair', color: col, w: 'head', rings, inner: shade(col, 0.35), thick: off * 0.7, noise: 0.06,
    ripple: (th, t) => (0.03 - clump(th) ** 3 * 0.085 + Math.sin(th * 5 + 1) * 0.02) * (1 - t * t),
    lift: (th, t) => (t < 0.01 ? (clump(th) - 0.75) * hem : 0) });
}

const HAIRLINES = {
  short: [[0.3, 118], [0.4, 106], [0.5, 86], [0.6, 64], [0.69, 46], [0.75, 22]],
  cropped: [[0.4, 112], [0.5, 96], [0.6, 66], [0.7, 46], [0.76, 24]],
  long: [[0.14, 100], [0.28, 84], [0.42, 70], [0.56, 60], [0.68, 46], [0.75, 22]],
  swept: [[0.2, 108], [0.32, 92], [0.46, 74], [0.6, 58], [0.71, 38], [0.77, 12]],
};

function sculptHair(k, hooded = false) {
  const { s, C, spec } = k;
  const { h, hy, w, d, zc } = k.head;
  const hair = spec.hair, style = hair.style;
  if (style === 'bald' || style === 'none') return;
  const col = hair.color ?? C.hair;
  const vol = hair.volume ?? 1, fine = spec.detail >= 1;
  if (hooded) { // only a fringe is visible under a raised hood
    s.ball([0, hy + h * 0.74, zc + d * 0.6], [w * 0.8, h * 0.12, d * 0.4], { color: shade(col, 0.85), mat: 'hair', w: 'head', seg: 8, rows: 5 });
    return;
  }
  const nape = [0, hy + h * 0.2, zc - d * 0.95];
  if (style === 'mohawk') {
    for (let i = 0; i < 6; i++) {
      const t = i / 5, a = -0.5 + t * 2.4;
      const py = hy + h * (0.62 + 0.4 * Math.cos(a - 0.5)), pz = zc - d * 0.1 - d * 1.0 * Math.sin(a - 0.5);
      s.rod([0, py, pz], [0, py + h * 0.24 * Math.cos(a - 0.5) * vol, pz - h * 0.24 * Math.sin(a - 0.5) * vol - 0.01], w * 0.2, w * 0.03, { color: shade(col, 0.85 + 0.2 * t), mat: 'hair', w: 'head', seg: 5 });
    }
    return;
  }
  const lines = style === 'short' || style === 'curly' || style === 'wild' ? HAIRLINES.short
    : style === 'bun' || style === 'topknot' || style === 'ponytail' ? HAIRLINES.swept
      : style === 'cropped' ? HAIRLINES.cropped : HAIRLINES.long;
  hairCap(k, col, lines, 0.05 * vol);
  if (hair.streak != null) {   // one pale lock swept back from the forehead
    s.tube({ seg: 5, mat: 'hair', color: hair.streak, w: 'head', cap: ['round', 'round'], axes: 'x',
      rings: [[0.76, 1.0], [0.9, 0.78], [1.0, 0.3], [1.0, -0.25], [0.9, -0.7]].map(([y, z], i) => ({ p: [-w * (0.34 + 0.05 * i), hy + h * y, zc + d * z], rx: w * 0.17 * (1 - 0.15 * i), rz: h * 0.045 })) });
  }
  /** Tapered lock of hair through points [x, y, z] (metres); r0 widest radius, flat = thickness share. */
  const lock = (pts, r0, tone, flat = 0.6, axes = 'xz') => s.tube({ seg: 5, mat: 'hair', color: shade(col, tone), w: 'head', axes, cap: ['none', 'round'], capLen: 0.8, noise: 0.05,
    rings: pts.map((p, i) => { const t = i / (pts.length - 1), r = r0 * (0.62 + 1.1 * t - 1.6 * t * t); return { p, rx: Math.max(r, r0 * 0.08), rz: Math.max(r * flat, r0 * 0.06) }; }) });
  for (let i = 0; i < (hair.tuft ?? 0) && fine; i++) {   // stubborn tuft on the crown: curls that will not lie down
    const a = (i / hair.tuft) * TAU + 0.4, ca = Math.cos(a), sa = Math.sin(a), up = 0.1 + 0.05 * ((i * 2) % 3);
    lock([[ca * w * 0.16, hy + h * 0.98, zc - d * 0.1 + sa * d * 0.16], [ca * w * 0.3, hy + h * (1.0 + up * 0.6), zc - d * 0.1 + sa * d * 0.3],
      [ca * w * 0.46, hy + h * (1.02 + up), zc - d * 0.08 + sa * d * 0.44], [ca * w * 0.64, hy + h * (0.99 + up * 0.95), zc - d * 0.04 + sa * d * 0.6], [ca * w * 0.66, hy + h * (0.95 + up * 0.7), zc + sa * d * 0.62]], w * 0.17, 1 + 0.12 * (i % 2), 0.9);
  }
  for (let i = 0; i < (hair.tuft ?? 0) && !fine; i++) {
    const a = (i / hair.tuft) * TAU, b = [Math.cos(a) * w * 0.25, hy + h * 1.0, zc - d * 0.1 + Math.sin(a) * d * 0.25];
    const e = [b[0] * 1.9, b[1] + h * (0.2 + 0.08 * (i % 2)), b[2] + Math.sin(a) * d * 0.25];
    s.rod(b, e, w * 0.2, w * 0.16, { color: shade(col, 1.05), mat: 'hair', w: 'head', seg: 6 });
    s.ball([e[0] * 1.25, e[1] + h * 0.02, e[2] + d * 0.08], w * 0.2, { color: shade(col, 1.25), mat: 'hair', w: 'head', seg: 6, rows: 5 });
  }
  if (style === 'curly' && fine) {   // rows of loose curls from crown to hairline, each rolling up at its tip
    let seed = 11;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const [row, [el, n, len, sweep]] of [[1.22, 6, 0.3, 0.2], [0.86, 10, 0.32, 0.26], [0.5, 12, 0.3, 0.24], [0.16, 11, 0.26, 0.2]].entries()) {
      for (let i = 0; i < n; i++) {
        const a = ((i + (row % 2) * 0.5) / n) * TAU + (rnd() - 0.5) * 0.25, turn = (rnd() < 0.5 ? -1 : 1) * sweep, L = len * vol * (0.85 + 0.35 * rnd());
        const front = Math.sin(a);
        if (row === 3 && front > 0.1) continue;                                  // keep the face free
        if (row === 2 && front > 0.62) continue;
        // scalp point with its outward, downward and sideways directions; the curl leaves the scalp, swings aside and rolls back in
        const ce = Math.cos(el), se = Math.sin(el), ca = Math.cos(a), N = [ca * ce, se, front * ce], T = [ca * se, -ce, front * se], S = [-front, 0, ca];
        const at3 = (down, out, aside) => [0, 1, 2].map((q) => [0, hy + h * 0.5, zc - d * 0.06][q] + [w, h * 0.49, d][q] * (N[q] * (1.02 + out) + T[q] * down * L * 2.1 + S[q] * aside));
        lock([at3(-0.25, 0.0, 0), at3(0.2, 0.13, turn * 0.25), at3(0.62, 0.2, turn * 0.7), at3(0.92, 0.27, turn * 0.65), at3(1.02, 0.38, turn * 0.3)],
          w * 0.185 * vol, 0.84 + rnd() * 0.34, 0.85, ce > 0.75 ? 'xz' : 'zx');
      }
    }
    return;
  }
  if (style === 'curly') {
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const n = hair.count ?? 22;
    for (let i = 0; i < n; i++) {
      const el = 0.2 + (i / n) * 1.25, a = (i / n) * TAU * 2.6 + rnd() * 0.5;   // spiral from the hairline to the crown
      const r = w * (0.25 + rnd() * 0.08) * vol, ce = Math.cos(el);
      const px = Math.cos(a) * ce * w * 1.06, py = hy + h * (0.6 + 0.42 * Math.sin(el)), pz = zc - d * 0.1 + Math.sin(a) * ce * d * 1.12;
      if (pz > zc + d * 0.55 && py < hy + h * 0.8) continue;      // keep the face free
      s.ball([px, py, pz], r, { color: shade(col, 0.82 + rnd() * 0.36), mat: 'hair', w: 'head', seg: 6, rows: 4 });
    }
    return;
  }
  if (style === 'wild') {   // long unruly locks blown back from the hairline over the nape
    for (let row = 0; row < 3; row++) for (let i = 0; i < 7; i++) {
      const a = ((i + (row % 2) * 0.5) / 6.5 - 0.5) * 2.7, el = 1.15 - row * 0.5, ce = Math.cos(el), jit = Math.sin(i * 5.1 + row * 2.3), L = h * vol * (0.62 + 0.14 * jit);
      const b = [Math.sin(a) * ce * w, hy + h * (0.5 + 0.48 * Math.sin(el)), zc - d * 0.12 - Math.cos(a) * ce * d * 0.85];
      const m = [b[0] * 1.22 + Math.sin(a) * w * 0.12, b[1] + h * (0.1 - row * 0.1), b[2] - L * 0.5];
      s.tube({ seg: 5, mat: 'hair', color: shade(col, 0.82 + 0.15 * ((i + row) % 3)), w: 'head', axes: 'xy', cap: ['round', 'round'], noise: 0.1,
        rings: [{ p: b, r: w * 0.2 }, { p: m, rx: w * 0.26, rz: h * 0.1 }, { p: [m[0] * 1.12 + jit * w * 0.1, m[1] - L * (0.42 + row * 0.12), m[2] - L * 0.32], r: w * 0.03 }] });
    }
    return;
  }
  if (fine && style === 'short') {   // hair combed back from the forehead in heavy, slightly unruly locks
    for (const [row, [y0, z0, n, L]] of [[0.79, 0.78, 6, 0.62], [0.95, 0.3, 6, 0.6], [0.9, -0.38, 6, 0.5]].entries()) for (let i = 0; i < n; i++) {
      const q = (i - (n - 1) / 2) / (n / 2), jit = Math.sin(i * 4.7 + row * 2.9), x = q * w * 0.82, drop = q * q;
      const y = hy + h * (y0 - 0.1 * drop), z = zc + d * (z0 - 0.3 * drop), up = 0.125 - 0.02 * row + 0.03 * jit;
      lock([[x, y, z], [x * 1.05 + jit * w * 0.03, y + h * up * (1.2 - row * 0.5), z - d * L * 0.35], [x * 1.1 + jit * w * 0.06, y + h * (up * 0.9 - row * 0.09 - 0.02 * drop), z - d * L * 0.85], [x * 1.12 + jit * w * 0.1, y + h * (0.02 - row * 0.2 - 0.06 * drop), z - d * L * 1.35]],
        w * 0.23, 0.88 + 0.1 * ((i + row) % 3), 0.62, 'xy');
    }
  }
  if (fine && (style === 'braid' || style === 'braids2' || style === 'long')) {   // locks that fall loose beside the face
    for (const sd of [1, -1]) for (let i = 0; i < 3; i++) {
      const y = 0.76 - i * 0.05, x = 0.5 + i * 0.22, z = 0.8 - i * 0.28;
      lock([[sd * w * (x - 0.22), hy + h * (y + 0.13), zc + d * (z - 0.12)], [sd * w * (x + 0.12), hy + h * (y + 0.02), zc + d * z], [sd * w * (x + 0.36), hy + h * (y - 0.18), zc + d * (z - 0.12)], [sd * w * (0.98 + 0.05 * i), hy + h * (y - 0.42 - 0.05 * i), zc + d * (z - 0.3)], [sd * w * (0.94 + 0.07 * i), hy + h * (0.24 - 0.06 * i), zc + d * (z - 0.34)]],
        w * 0.17, 0.92 + 0.08 * i, 0.55, 'zx');
    }
  } else if (hair.fringe && !fine) { // side-swept fringe lock
    s.ball([w * 0.25, hy + h * 0.8, zc + d * 0.74], [w * 0.62, h * 0.07, d * 0.3], { color: shade(col, 0.95), mat: 'hair', w: 'head', seg: 8, rows: 5, rot: [0.5, 0, -0.25] });
  }
  if (style === 'bun' || style === 'topknot') {
    const top = style === 'topknot';
    s.ball(top ? [0, hy + h * 1.1, zc - d * 0.25] : [0, hy + h * 0.72, zc - d * 1.3], w * 0.42 * vol, { color: shade(col, 0.9), mat: 'hair', w: 'head', seg: 8, rows: 6 });
    return;
  }
  if (style === 'long') { // hair falling over the nape to the shoulders
    const len = (hair.length ?? 0.5) * h * 2.2;
    s.tube({
      seg: 8, mat: 'hair', color: col, cap: ['round', 'round'], grad: [0.95, 0.78],
      rings: [
        { p: [0, hy + h * 0.34, zc - d * 0.62], rx: w * 1.06, rz: d * 0.5, w: 'head' },
        { p: [0, hy + h * 0.1, zc - d * 0.8], rx: w * 1.0, rz: d * 0.4, w: 'head' },
        { p: [0, hy + h * 0.1 - len * 0.5, zc - d * 0.95], rx: w * 0.86, rz: d * 0.3, w: { head: 0.5, neck: 0.25, chest: 0.25 } },
        { p: [0, hy + h * 0.1 - len, zc - d * 1.02], rx: w * 0.6, rz: d * 0.2, w: { chest: 0.75, head: 0.25 } },
      ],
    });
  }
  const braid = (prefix, parent, start, dirv, n, r0, def) => {
    const pts = [];
    const stepL = r0 * 1.45;
    for (let i = 0; i < n; i++) pts.push([start[0] + dirv[0] * stepL * i, start[1] + dirv[1] * stepL * i, start[2] + dirv[2] * stepL * i]);
    const half = Math.floor(n / 2);
    const names = k.chain(prefix, parent, [pts[0], pts[half]], { stiff: 60, damp: 6, drag: 0.09, sway: 0.02, minX: -0.5, maxX: 1.3, ...def });
    const piv = [0, stepL * half];
    for (let i = 0; i < n; i++) {
      const r = r0 * (1 - 0.4 * (i / n));
      if (!fine) s.ball(pts[i], [r, r * 0.95, r], { color: shade(col, i % 2 ? 0.8 : 1.04), mat: 'hair', w: chainWeights(stepL * i, piv, names, parent), seg: 6, rows: 4, rot: [0, i * 0.8, 0.3] });
      else for (const side of [1, -1]) {   // plaited: strands lean over each other left and right in turn
        const off = side > 0 ? 0 : 0.5, q = [pts[i][0] + side * r * 0.42, pts[i][1] + dirv[1] * stepL * off, pts[i][2] + dirv[2] * stepL * off + r * 0.08 * side];
        s.ball(q, [r * 0.62, r * 1.05, r * 0.72], { color: shade(col, side > 0 ? 1.04 : 0.86), mat: 'hair', w: chainWeights(stepL * (i + off), piv, names, parent), seg: 7, rows: 5, rot: [0, 0, side * 0.62] });
      }
      if (hair.rings != null && i % 3 === 2) s.ball([pts[i][0], pts[i][1] + stepL * 0.45, pts[i][2]], [r * 1.12, r * 0.4, r * 1.12], { color: hair.rings, mat: 'gold', w: chainWeights(stepL * i, piv, names, parent), seg: 8, rows: 4 });
    }
    const at = (f) => [pts[n - 1][0] + dirv[0] * stepL * f, pts[n - 1][1] + dirv[1] * stepL * f, pts[n - 1][2] + dirv[2] * stepL * f];
    s.ball(at(0.75), r0 * 0.52, { color: hair.tie ?? C.trim, mat: 'leather', w: names[1], seg: 6, rows: 4 });
    s.rod(at(1.0), at(2.2), r0 * 0.5, r0 * 0.12, { color: shade(col, 0.9), mat: 'hair', w: names[1], seg: 5 });
  };
  if (style === 'braid' && hair.side) { // braid laid forward over one shoulder
    const sd = hair.side === 'L' ? 1 : -1;
    braid('braid', 'head', [sd * w * 0.86, hy + h * 0.16, zc - d * 0.2], [sd * 0.16, -1, 0.34], hair.beads ?? 8, w * 0.28 * vol, { minX: -1.1, maxX: 0.4 });
  } else if (style === 'braid') {
    braid('braid', 'head', [nape[0], nape[1] + h * 0.04, nape[2] - d * 0.16], [0, -1, -0.1], hair.beads ?? 8, w * 0.3 * vol, {});
  } else if (style === 'braids2') {
    for (const sd of [1, -1]) {
      braid(sd > 0 ? 'braidL' : 'braidR', 'head', [sd * w * 1.0, hy + h * 0.2, zc + d * 0.3], [sd * 0.12, -1, 0.16], hair.beads ?? 7, w * 0.3 * vol, { minX: -0.9, maxX: 0.5 });
    }
  } else if (style === 'ponytail') {
    const names = k.chain('pony', 'head', [[0, hy + h * 0.66, zc - d * 1.12]], { stiff: 55, damp: 6, drag: 0.1, sway: 0.03, minX: -0.3, maxX: 1.4 });
    s.ball([0, hy + h * 0.68, zc - d * 1.14], w * 0.2, { color: hair.tie ?? C.trim, mat: 'leather', w: 'head', seg: 6, rows: 4 });
    s.tube({ seg: 6, mat: 'hair', color: col, w: names[0], grad: [1, 0.8], cap: ['round', 'round'],
      rings: [
        { p: [0, hy + h * 0.64, zc - d * 1.2], r: w * 0.22 * vol },
        { p: [0, hy + h * 0.4, zc - d * 1.42], r: w * 0.27 * vol },
        { p: [0, hy + h * 0.05, zc - d * 1.42], r: w * 0.2 * vol },
        { p: [0, hy - h * (hair.length ?? 0.3), zc - d * 1.3], r: w * 0.05 },
      ] });
  }
}

function sculptBeard(k) {
  const { s, C, spec, D } = k;
  const { h, hy, w, d, zc } = k.head;
  const b = spec.beard, col = b.color ?? C.hair, style = b.style;
  const moustache = () => {
    for (const sd of [1, -1]) {
      s.ball([sd * w * 0.24, hy + h * 0.245, zc + d * 0.95], [w * 0.3, h * 0.045, d * 0.1], { color: shade(col, 0.95), mat: 'hair', w: 'head', seg: 6, rows: 4, rot: [0, sd * 0.3, -sd * 0.35] });
    }
  };
  if (style === 'moustache') { moustache(); return; }
  if (style === 'stubble') return;                 // painted onto the head
  moustache();
  s.ball([0, hy + h * 0.12, zc + d * 0.34], [w * 0.9, h * 0.2, d * 0.8], { color: col, mat: 'hair', w: 'head', seg: 8, rows: 6 });
  if (style === 'short') return;
  const len = (b.length ?? 0.5) * D.torsoLen;
  s.tube({
    seg: 8, mat: 'hair', color: col, grad: [1, 0.82], cap: ['none', 'round'],
    rings: [
      { p: [0, hy + h * 0.1, zc + d * 0.52], rx: w * 0.8, rz: d * 0.5, w: 'head' },
      { p: [0, hy - len * 0.35, zc + d * 0.72], rx: w * 0.72, rz: d * 0.42, w: { head: 0.7, chest: 0.3 } },
      { p: [0, hy - len * 0.75, zc + d * 0.78], rx: w * 0.5, rz: d * 0.32, w: { head: 0.5, chest: 0.5 } },
      { p: [0, hy - len, zc + d * 0.8], rx: w * 0.2, rz: d * 0.16, w: { head: 0.4, chest: 0.6 } },
    ],
  });
  if (style === 'braided') {
    for (const sd of [1, -1]) {
      for (let i = 0; i < 4; i++) {
        const r = w * (0.2 - i * 0.025);
        s.ball([sd * w * 0.5, hy - len * (0.25 + i * 0.22), zc + d * (0.86 - i * 0.02)], r, { color: shade(col, i % 2 ? 0.8 : 1.05), mat: 'hair', w: { head: 0.6, chest: 0.4 }, seg: 6, rows: 4 });
      }
      s.ball([sd * w * 0.5, hy - len * 1.14, zc + d * 0.8], w * 0.1, { color: C.trim, mat: 'gold', w: { head: 0.5, chest: 0.5 }, seg: 6, rows: 4 });
    }
  }
}

function sculptTail(k, o) {
  const { s, D, C } = k;
  const n = o.segments ?? 3, len = (o.length ?? 0.5) * D.legLen;
  const start = [0, D.hipsY - 0.02, -D.pelvisZ * 0.8];
  const pts = [];
  for (let i = 0; i < n; i++) pts.push([0, start[1] - (i / n) * len * 0.5, start[2] - (i / n) * len * 0.87]);
  const names = k.chain('tail', 'hips', pts, { gravity: 0, upright: false, stiff: 45, damp: 5, drag: 0.08, sway: 0.09, swayFreq: 2.2, minX: -0.8, maxX: 0.8, maxZ: 0.9 });
  const rings = [];
  const piv = pts.map((_, i) => (i / n) * len);
  for (let i = 0; i <= n * 2; i++) {
    const t = i / (n * 2);
    rings.push({ p: [0, start[1] - t * len * 0.5, start[2] - t * len * 0.87], r: (o.radius ?? 0.035) * D.u * (1 - 0.8 * t), w: chainWeights(t * len, piv, names, 'hips') });
  }
  s.tube({ seg: 6, mat: 'skin', color: o.color ?? shade(C.skin, 0.85), rings, cap: ['none', 'round'] });
}

function sculptHorns(k, o) {
  const { s } = k;
  const { h, hy, w, d, zc } = k.head;
  const L = (o.length ?? 0.6) * h, col = o.color ?? 0x3a332c;
  for (const sd of [1, -1]) {
    const b = [sd * w * 0.7, hy + h * 0.82, zc - d * 0.1];
    const rings = [];
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const curl = o.style === 'ram' ? [sd * (0.5 * Math.sin(t * 2.4)), 0.25 * Math.sin(t * 3.0) - 0.2 * t, -0.6 * Math.sin(t * 2.2)] : [sd * 0.55 * t, 0.9 * t - 0.25 * t * t, -0.25 * t * t];
      rings.push({ p: [b[0] + curl[0] * L, b[1] + curl[1] * L, b[2] + curl[2] * L], r: w * 0.2 * (1 - 0.85 * t) });
    }
    s.tube({ seg: 6, mat: 'bone', color: col, w: 'head', rings, cap: ['none', 'round'], axes: 'zx', grad: [0.8, 1.25] });
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Outfit pieces
// ---------------------------------------------------------------------------------------------------------------------
const FRONT = Math.PI / 2;

/** Ring of a torso-hugging garment at height y with an offset. */
function hug(k, y, off, extra = {}) {
  const t = k.torsoAt(y);
  return { p: [0, y, t.cz + (extra.dz ?? 0)], rx: t.rx + off, rz: t.rz + off * (extra.zk ?? 1), w: t.w, ...extra };
}

OUTFIT.boots = (k, o) => {
  const { s, D, C, J } = k;
  const col = o.color ?? C.boots, top = D.ankleY + (D.kneeY - D.ankleY) * (o.height ?? 0.62);
  for (const [S] of [['L'], ['R']]) {
    const hx = J['thigh' + S][0], SH = 'shin' + S, FT = 'foot' + S;
    s.tube({ seg: D.seg, mat: 'leather', color: col, cap: ['flat', 'none'], grad: [1.1, 0.9],
      rings: [
        { p: [hx, top + 0.012, -0.008], r: D.caR * 1.36, w: SH, c: o.cuff ?? shade(col, 1.25) },
        { p: [hx, top - 0.03 * D.u, -0.008], r: D.caR * 1.3, w: SH, c: o.cuff ?? shade(col, 1.25) },
        { p: [hx, top - 0.045 * D.u, -0.008], r: D.caR * 1.16, w: SH },
        { p: [hx, D.ankleY + (top - D.ankleY) * 0.3, -0.002], r: D.anR * 1.36, w: SH },
        { p: [hx, D.ankleY + 0.008, 0.004], r: D.anR * 1.34, w: { [SH]: 0.55, [FT]: 0.45 } },
        { p: [hx, D.ankleY * 0.45, 0.012], r: D.anR * 1.3, w: FT },
      ] });
  }
};

OUTFIT.wraps = (k, o) => { // cloth leg wraps (peasants, wichte)
  const { s, D, C, J } = k;
  for (const S of ['L', 'R']) {
    const hx = J['thigh' + S][0];
    s.tube({ seg: D.seg - 2, mat: 'cloth', color: o.color ?? shade(C.legs, 1.3), cap: ['flat', 'none'], w: 'shin' + S,
      rings: [{ p: [hx, D.kneeY - 0.09 * D.u, -0.006], r: D.caR * 1.16 }, { p: [hx, D.ankleY + 0.03, 0], r: D.anR * 1.3 }] });
  }
};

OUTFIT.belt = (k, o) => {
  const { s, D, C } = k;
  const y = o.y ?? lerp(D.legLen, D.spineY, 0.72), hh = 0.022 * D.u * (o.width ?? 1);
  const col = o.color ?? C.belt;
  s.tube({ seg: D.seg + 2, mat: 'leather', color: col, sq: 2, cap: ['none', 'none'],
    rings: [hug(k, y - hh, 0.006), hug(k, y - hh * 0.7, 0.018), hug(k, y + hh * 0.7, 0.018), hug(k, y + hh, 0.006)] });
  const t = k.torsoAt(y);
  if (o.buckle !== false) {
    s.slab([0, y - hh * 1.2, t.cz + t.rz + 0.016], [0, y + hh * 1.2, t.cz + t.rz + 0.016], 0.026 * D.u, 0.008, { color: o.buckleColor ?? C.trim, mat: 'gold', w: t.w, axes: 'xz' });
  }
  k.beltY = y;
};

OUTFIT.pouch = (k, o) => {
  const { s, D, C } = k;
  const y = (k.beltY ?? lerp(D.legLen, D.spineY, 0.72)) - 0.055 * D.u, sd = o.side === 'L' ? 1 : -1;
  const t = k.torsoAt(y);
  const a = o.angle ?? 0.9;
  const px = sd * (t.rx + 0.02) * Math.cos(a), pz = t.cz + (t.rz + 0.03) * Math.sin(a);
  s.slab([px, y - 0.05 * D.u, pz], [px, y + 0.035 * D.u, pz], 0.04 * D.u, 0.026 * D.u, { color: o.color ?? shade(C.belt, 1.35), mat: 'leather', w: 'hips', sq: 3 });
  s.ball([px, y + 0.012 * D.u, pz + 0.027 * D.u * Math.sin(a)], 0.009 * D.u, { color: C.trim, mat: 'gold', w: 'hips', seg: 5, rows: 3 });
};

/** Uneven, torn hem: lowers / raises the vertices of the last rows (o.lift of Sculpt.tube). */
const tornHem = (amount, seed = 0) => (th, t) => (t > 0.8 ? (hash3(Math.round(th * 40), seed, 3) - 0.35) * amount * (t > 0.95 ? 1 : 0.4) : 0);

/**
 * Skirt-like garment below the waist. o: length (0..1 of thigh+shin), color, flare, split ('front'|'none'), mat, top, trim, tattered,
 * singe (ember colour: the hem is burnt black with a smouldering edge)
 */
OUTFIT.skirt = (k, o) => {
  const { s, D, C } = k;
  const col = o.color ?? C.torso, topY = o.top ?? lerp(D.legLen, D.spineY, 0.6);
  const botY = D.legLen - (o.length ?? 0.45) * (D.legLen - D.ankleY);
  const flare = o.flare ?? 0.35, rowsN = o.rows ?? 4;
  const t0 = k.torsoAt(topY);
  const split = o.split === 'front' ? 0.24 : 0;
  const arc = split ? [FRONT + split, FRONT + TAU - split] : [FRONT, FRONT + TAU];
  const rings = [];
  for (let i = 0; i <= rowsN; i++) {
    const t = i / rowsN, y = lerp(topY, botY, t);
    const grow = 1 + flare * t;
    const base = y > D.legLen ? k.torsoAt(y) : { rx: D.pelvisX, rz: D.pelvisZ, cz: 0 };
    const rx = Math.max(base.rx, lerp(t0.rx, D.pelvisX, Math.min(1, t * 2))) * grow + 0.016, rz = Math.max(base.rz, lerp(t0.rz, D.pelvisZ, Math.min(1, t * 2))) * grow + 0.02;
    const legT = clamp01((D.legLen - y) / (D.legLen - botY + 1e-3));
    rings.push({ p: [0, y, (y > D.legLen ? base.cz : 0) - 0.004], rx, rz,
      w: (th, x) => {
        if (y >= D.legLen) return mixW(base.w ?? 'hips', 'hips', 0.5);
        const side = clamp01(Math.abs(x) / (D.hw * 0.9));
        const lw = (0.25 + 0.55 * legT) * side;
        return { hips: 1 - lw, [x > 0 ? 'thighL' : 'thighR']: lw };
      } });
  }
  const lift = o.tattered || o.singe != null ? tornHem(0.1 * D.u) : undefined;
  if (o.singe != null) {
    const low = rings[rowsN], up = rings[rowsN - 1];
    rings.splice(rowsN, 0, { ...low, p: [0, lerp(low.p[1], up.p[1], 0.55), low.p[2]], rx: lerp(low.rx, up.rx, 0.55), rz: lerp(low.rz, up.rz, 0.55), c: shade(col, 0.75) },
      { ...low, p: [0, lerp(low.p[1], up.p[1], 0.2), low.p[2]], rx: lerp(low.rx, up.rx, 0.2), rz: lerp(low.rz, up.rz, 0.2), c: 0x1a1614 });
    Object.assign(low, { c: o.singe, m: 'glow' });
  }
  s.tube({ seg: D.seg + (lift ? 8 : 4), mat: o.mat ?? 'cloth', color: col, arc, rings, inner: o.inner ?? shade(col, 0.45), grad: [1, o.hemShade ?? 0.78], lift,
    ripple: (th, t) => Math.sin(th * 5) * 0.035 * t });
  if (o.trim != null) {
    const last = rings[rings.length - 1];
    s.tube({ seg: D.seg + 2, mat: 'cloth', color: o.trim, arc, rings: [
      { ...last, p: [0, botY + 0.03 * D.u, last.p[2]], rx: last.rx * 0.985 + 0.004, rz: last.rz * 0.985 + 0.004 },
      { ...last, p: [0, botY - 0.004, last.p[2]], rx: last.rx + 0.005, rz: last.rz + 0.005 }],
    ripple: (th) => Math.sin(th * 5) * 0.035 });
  }
};

/** Cape with segmented bones + mantle over the shoulders. o: length (0..1 of body height below the shoulders), color, lining,
 *  width, mantle (bool), tattered, patches [[u,v,color]…], clasp colour, id (bone prefix when a model wears two layers),
 *  sides [left, right] sweep factors (asymmetric cloaks), slant (hem height difference left − right in metres), out (layer offset) */
OUTFIT.cloak = (k, o) => {
  const { s, D, C } = k;
  const col = o.color ?? C.cloak, lining = o.lining ?? shade(col, 0.5);
  const topY = D.shoulderY + 0.012 * D.u, botY = Math.max(0.06, D.shoulderY - (o.length ?? 0.7) * D.shoulderY);
  const rowsN = o.rows ?? 7, segs = o.seg ?? 8;
  const width = o.width ?? 1;
  const backZ = -D.chestZ - 0.03 * D.u;
  const nb = o.bones ?? 3;
  const total = topY - botY;
  const pts = [];
  for (let i = 0; i < nb; i++) pts.push([0, topY - 0.03 - (i / nb) * total * 0.92, backZ - 0.012 * i]);
  const sides = o.sides ?? [1, 1], out = o.out ?? 0;
  const names = k.chain(o.id ?? 'cape', 'chest', pts, { stiff: 46, damp: 6.5, drag: 0.115, sway: (o.sway ?? 1) * 0.035, restX: 0.035, minX: -0.02, maxX: 1.5, maxZ: 0.5, back: D.pelvisZ + 0.07 * D.u });
  const piv = pts.map((p) => topY - 0.03 - p[1]);
  const rings = [];
  for (let i = 0; i <= rowsN; i++) {
    const t = i / rowsN, y = lerp(topY - 0.02, botY, t);
    const half = lerp(1.25, 1.05, t) * (0.75 + 0.25 * width);         // half sweep angle behind the body
    const rx = (D.sw + D.uaR * 0.9) * lerp(0.96, 1.22 * width, Math.pow(t, 0.8)), rz = (D.chestZ + 0.05 * D.u) * lerp(0.9, 1.5, t);
    const hem = o.tattered && i === rowsN;
    rings.push({ p: [0, y, backZ + rz * 0.55 - 0.02 * t], rx: rx + out, rz: rz + out, a: [-FRONT - half * sides[1], -FRONT + half * sides[0]],
      w: chainWeights(topY - 0.03 - y, piv, names, 'chest'),
      c: hem ? shade(col, 0.6) : undefined });
  }
  const torn = o.tattered ? tornHem(0.16 * D.u, o.seed ?? 1) : null, slant = o.slant ?? 0;
  s.tube({ seg: o.tattered ? segs + 6 : segs + 2, mat: 'wool', color: col, rings, inner: lining, thick: 0.014, grad: [1.0, 0.72],
    ripple: (th, t) => Math.sin(th * 8 + 1) * 0.05 * t, lift: torn || slant ? (th, t) => (torn ? torn(th, t) : 0) - Math.cos(th) * slant * 0.5 * t : undefined });
  for (const [pu, pv, pc] of o.patches ?? []) {
    const y = lerp(topY, botY, pv), t = pv;
    const half = lerp(1.25, 1.05, t), th = -FRONT + pu * half;
    const rx = (D.sw + D.uaR * 0.9) * lerp(0.96, 1.22 * width, Math.pow(t, 0.8)) + 0.006, rz = (D.chestZ + 0.05 * D.u) * lerp(0.9, 1.5, t) + 0.006;
    const cz = backZ + rz * 0.55 - 0.02 * t;
    const px = Math.cos(th) * rx, pz = cz + Math.sin(th) * rz;
    s.slab([px, y - 0.035 * D.u, pz], [px, y + 0.035 * D.u, pz], 0.04 * D.u, 0.006, { color: pc, mat: 'wool', sq: 6, w: chainWeights(topY - 0.03 - y, piv, names, 'chest'),
      axes: [[Math.sin(th) * -1, 0, Math.cos(th)], [Math.cos(th), 0, Math.sin(th)]] });
  }
  if (o.mantle !== false) {
    const mcol = o.mantleColor ?? col;
    const nbY = D.neckBaseY;
    s.tube({ seg: D.seg + 2, mat: 'wool', color: mcol, cap: ['none', 'none'], grad: [1.08, 0.85],
      ripple: (th, t) => Math.sin(th * 6) * 0.02 * t,
      rings: [
        { p: [0, nbY + 0.012 * D.u, 0.002], rx: D.neckR * 1.5, rz: D.neckR * 1.45, w: { chest: 0.7, neck: 0.3 } },
        { p: [0, nbY - 0.012 * D.u, 0], rx: D.sw * 0.66, rz: D.chestZ * 0.82, w: 'chest' },
        { p: [0, D.shoulderY + 0.004, 0], rx: D.sw + D.uaR * 0.95, rz: D.chestZ * 1.12,
          w: (th, x) => { const sdw = clamp01((Math.abs(x) - D.sw * 0.55) / (D.sw * 0.5)); return { chest: 1 - 0.5 * sdw, [x > 0 ? 'shoulderL' : 'shoulderR']: 0.5 * sdw }; } },
        { p: [0, D.shoulderY - 0.085 * D.u, 0.002], rx: D.sw + D.uaR * 1.3, rz: D.chestZ * 1.27,
          w: (th, x) => { const sdw = clamp01((Math.abs(x) - D.sw * 0.55) / (D.sw * 0.5)); return { chest: 1 - 0.6 * sdw, [x > 0 ? 'upperArmL' : 'upperArmR']: 0.35 * sdw, [x > 0 ? 'shoulderL' : 'shoulderR']: 0.25 * sdw }; } },
        { p: [0, D.shoulderY - 0.1 * D.u, 0.002], rx: D.sw + D.uaR * 1.2, rz: D.chestZ * 1.2, c: shade(mcol, 0.45),
          w: (th, x) => { const sdw = clamp01((Math.abs(x) - D.sw * 0.55) / (D.sw * 0.5)); return { chest: 1 - 0.6 * sdw, [x > 0 ? 'upperArmL' : 'upperArmR']: 0.35 * sdw, [x > 0 ? 'shoulderL' : 'shoulderR']: 0.25 * sdw }; } },
      ] });
    if (o.clasp !== false) {
      s.ball([0, D.shoulderY - 0.02 * D.u, D.chestZ * 1.05 + 0.012], [0.022 * D.u, 0.022 * D.u, 0.01], { color: o.clasp ?? C.trim, mat: 'gold', w: 'chest', seg: 8, rows: 4 });
    }
  }
};

/** Hood. o.up: raised over the head (dark inner shadow) or resting on the shoulders. */
OUTFIT.hood = (k, o) => {
  const { s, D, C } = k;
  const { h, hy, w, d, zc } = k.head;
  const col = o.color ?? C.cloak;
  if (o.up) {
    const rows = [
      [-0.16, 1.5, 1.4, -0.1, 66, { chest: 0.6, neck: 0.4 }], [0.1, 1.34, 1.36, -0.04, 60, { head: 0.6, neck: 0.4 }], [0.44, 1.32, 1.46, 0, 54, 'head'],
      [0.76, 1.28, 1.5, -0.02, 50, 'head'], [1.0, 1.06, 1.36, -0.1, 42, 'head'], [1.13, 0.62, 0.95, -0.3, 26, 'head'], [1.19, 0.12, 0.3, -0.62, 6, 'head'],
    ];
    s.tube({ seg: D.seg + 2, mat: 'wool', color: col, inner: shade(col, 0.28), thick: 0.016,
      rings: rows.map(([y, rx, rz, cz, phi, wt]) => ({ p: [0, hy + y * h, zc + cz * d], rx: rx * w, rz: rz * d, w: wt,
        a: [FRONT + phi * Math.PI / 180, FRONT + TAU - phi * Math.PI / 180] })) });
    return;
  }
  // lowered: bunched roll around the neck + pouch on the upper back
  const y = D.neckBaseY + 0.012 * D.u, R = D.neckR * 1.55;
  const rings = [];
  for (let i = 0; i <= 14; i++) {
    const a = FRONT + 0.5 + (i / 14) * (TAU - 1.0);
    const back = Math.max(0, -Math.sin(a)), end = Math.min(1, Math.min(i, 14 - i) / 2);
    rings.push({ p: [Math.cos(a) * (R + 0.022 * D.u), y - 0.014 * D.u + back * 0.012, Math.sin(a) * (R + 0.014 * D.u) - back * 0.02 * D.u],
      rx: (0.024 + 0.026 * back) * D.u * (o.size ?? 1) * (0.6 + 0.4 * end), rz: (0.03 + 0.034 * back) * D.u * (o.size ?? 1) * (0.6 + 0.4 * end) });
  }
  s.tube({ seg: 7, mat: 'wool', color: shade(col, 1.1), axes: 'y', w: { chest: 0.8, neck: 0.2 }, rings });
  s.ball([0, D.neckBaseY - 0.05 * D.u, -D.chestZ * 0.9 - 0.03 * D.u], [0.105 * D.u, 0.1 * D.u, 0.062 * D.u], { color: col, mat: 'wool', w: 'chest', seg: 8, rows: 6, rot: [0.3, 0, 0] });
};

OUTFIT.scarf = (k, o) => {
  const { s, D, C } = k;
  const col = o.color ?? C.accent;
  const y = D.neckBaseY + 0.018 * D.u, R = D.neckR * 1.45;
  const rings = [];
  for (let i = 0; i <= 8; i++) {
    const a = FRONT + 0.15 + (i / 8) * (TAU - 0.3);
    rings.push({ p: [Math.cos(a) * R, y + Math.sin(a) * 0.01, Math.sin(a) * R + 0.004], r: 0.027 * D.u * (o.size ?? 1) });
  }
  s.tube({ seg: 6, mat: 'wool', color: col, axes: 'y', w: { chest: 0.6, neck: 0.4 }, rings });
  if (o.tail !== false) {
    const sd = o.side === 'L' ? 1 : -1;
    s.tube({ seg: 6, sq: 4, mat: 'wool', color: col, grad: [1, 0.8], w: 'chest', cap: ['round', 'flat'],
      rings: [
        { p: [sd * R * 0.5, y - 0.01, D.chestZ * 0.75 + 0.01], rx: 0.03 * D.u, rz: 0.012 },
        { p: [sd * R * 0.7, y - 0.08 * D.u, D.chestZ * 1.08 + 0.012], rx: 0.034 * D.u, rz: 0.01 },
        { p: [sd * R * 0.8, y - (o.length ?? 0.2) * D.torsoLen - 0.08 * D.u, D.chestZ * 1.1 + 0.014], rx: 0.036 * D.u, rz: 0.008 },
      ] });
  }
};

OUTFIT.collar = (k, o) => { // fur or high collar
  const { s, D, C } = k;
  const col = o.color ?? shade(C.cloak, 1.3), fur = o.fur !== false;
  const y = D.neckBaseY + 0.004, n = 14;
  const rings = [];
  for (let i = 0; i <= n; i++) {
    const a = FRONT + 0.36 + (i / n) * (TAU - 0.72), end = 0.55 + 0.45 * Math.min(1, Math.min(i, n - i) / 2);
    const rr = Math.max(D.neckR * 1.5, D.sw * 0.56);
    rings.push({ p: [Math.cos(a) * rr, y - 0.012 + (fur ? Math.sin(i * 2.3) * 0.005 : 0), Math.sin(a) * (D.chestZ * 0.86) - 0.005],
      r: (o.size ?? 1) * 0.04 * D.u * end * (fur ? 1 + 0.14 * Math.sin(i * 1.9) : 0.8) });
  }
  s.tube({ seg: 7, mat: fur ? 'fur' : 'cloth', color: col, axes: 'y', w: 'chest', rings, noise: fur ? 0.16 : 0.05 });
};

OUTFIT.pauldrons = (k, o) => {
  const { s, D, C, J } = k;
  const col = o.color ?? C.metal, size = o.size ?? 1, mat = o.mat ?? 'metal';
  for (const [S, sd] of [['L', 1], ['R', -1]]) {
    if (o.side && o.side !== 'both' && o.side !== S) continue;
    const p = J['upperArm' + S];
    const w = { ['shoulder' + S]: 0.55, ['upperArm' + S]: 0.45 };
    const r = D.uaR * 1.55 * size;
    // overlapping lames: a cap on the shoulder and (layered / spike) two narrower plates sliding over the upper arm
    const lame = (x, y, k0, wt, f) => s.tube({ seg: 8, mat, w: wt, cap: ['round', 'none'], axes: [[0, 0, 1], [sd * 0.5, 0.86, 0]], color: col,
      rings: [{ p: [p[0] + sd * (x - r * 0.5), p[1] + y + r * 0.62 * k0, 0], rx: r * 0.72 * k0, rz: r * 0.5 * k0, c: shade(col, 1.18 * f) },
        { p: [p[0] + sd * (x + r * 0.02), p[1] + y + r * 0.42 * k0, 0], rx: r * 1.08 * k0, rz: r * 0.78 * k0, c: shade(col, 1.02 * f) },
        { p: [p[0] + sd * (x + r * 0.34), p[1] + y - r * 0.02, 0], rx: r * 1.2 * k0, rz: r * 0.86 * k0, c: shade(col, 0.8 * f) },
        { p: [p[0] + sd * (x + r * 0.37), p[1] + y - r * 0.09, 0], rx: r * 1.22 * k0, rz: r * 0.88 * k0, c: o.trim ?? shade(col, 0.6 * f), m: o.trim != null ? 'gold' : undefined }] });
    if (o.style === 'layered' || o.style === 'spike') {
      lame(D.uaR * 0.28, -r * 1.02, 0.72, 'upperArm' + S, 0.8);
      lame(D.uaR * 0.26, -r * 0.5, 0.86, 'upperArm' + S, 0.9);
    }
    lame(D.uaR * 0.22, 0, 1, w, 1);
    if (o.style === 'spike') s.rod([p[0] + sd * D.uaR * 0.5, p[1] + r * 0.6, 0], [p[0] + sd * D.uaR * 1.5, p[1] + r * 1.7, 0], r * 0.3, 0.004, { color: shade(col, 1.1), mat, w, seg: 5 });
    if (o.rune != null) s.ball([p[0] + sd * r * 0.72, p[1] + r * 0.38, 0], [r * 0.12, r * 0.3, r * 0.3], { color: o.rune, mat: 'glow', w, seg: 6, rows: 4, rot: [0, 0, -sd * 0.6], noise: 0 });
  }
};

OUTFIT.breastplate = (k, o) => {
  const { s, D, C } = k;
  const col = o.color ?? C.metal, mat = o.mat ?? 'metal';
  const y0 = o.bottom ?? lerp(D.spineY, D.chestY, o.high ?? 0.15), y1 = D.shoulderY - 0.02 * D.u;   // high: 0 full cuirass … 1 chest plate only
  const off = 0.012 * D.u + (o.thick ?? 0);
  const ys = [y0, lerp(y0, y1, 0.35), lerp(y0, y1, 0.7), y1, y1 + 0.03 * D.u];
  s.tube({ seg: D.seg + 2, mat, color: col, cap: ['none', 'none'],
    rings: ys.map((y, i) => hug(k, y, off * (i === 4 ? 0.3 : 1), { dz: i === 2 ? 0.012 * D.u : i === 1 ? 0.006 * D.u : 0, c: shade(col, 0.78 + i * 0.09) })) });
  if (o.rune != null) {
    const y = lerp(y0, y1, 0.62), t = k.torsoAt(y);
    const z = t.cz + t.rz + off + 0.012 * D.u;
    runeDiamond(s, [0, y, z], 0.036 * D.u, 0.05 * D.u, 0.007 * D.u, o.rune, 'chest');
  }
  if (o.trim != null) {
    s.tube({ seg: D.seg + 2, mat: 'gold', color: o.trim, cap: ['none', 'none'], rings: [hug(k, y0 - 0.006, off + 0.006), hug(k, y0 + 0.016 * D.u, off + 0.008)] });
  }
};

OUTFIT.bracers = (k, o) => {
  const { s, D, C, J } = k;
  const col = o.color ?? C.metal, mat = o.mat ?? 'metal';
  for (const [S, sd] of [['L', 1], ['R', -1]]) {
    if (o.side && o.side !== 'both' && o.side !== S) continue;
    const ax = J['upperArm' + S][0], ey = J['foreArm' + S][1], wy = J['hand' + S][1];
    s.tube({ seg: D.seg - 2, mat, color: col, cap: ['flat', 'flat'], w: 'foreArm' + S, grad: [1.12, 0.85],
      rings: [
        { p: [ax, ey - D.faLen * 0.22, 0], r: D.foR * 1.34 }, { p: [ax, ey - D.faLen * 0.5, 0.002], r: D.foR * 1.3 },
        { p: [ax, wy + 0.022 * D.u, 0], r: D.wrR * 1.5 },
      ] });
    if (o.rune != null) {
      s.slab([ax + sd * D.foR * 1.3, ey - D.faLen * 0.74, 0], [ax + sd * D.foR * 1.32, ey - D.faLen * 0.34, 0], 0.005, 0.011 * D.u, { color: o.rune, mat: 'glow', w: 'foreArm' + S, noise: 0 });
    }
  }
};

OUTFIT.greaves = (k, o) => {
  const { s, D, C, J } = k;
  const col = o.color ?? C.metal, mat = o.mat ?? 'metal';
  for (const S of ['L', 'R']) {
    const hx = J['thigh' + S][0];
    s.tube({ seg: D.seg - 2, mat, color: col, cap: ['flat', 'flat'], w: 'shin' + S, grad: [1.1, 0.8],
      rings: [
        { p: [hx, D.kneeY - 0.05 * D.u, 0.006], r: D.caR * 1.32 }, { p: [hx, D.kneeY - (D.kneeY - D.ankleY) * 0.4, -0.004], r: D.caR * 1.3 },
        { p: [hx, D.ankleY + 0.035, 0.002], r: D.anR * 1.5 },
      ] });
    if (o.knee !== false) {
      s.ball([hx, D.kneeY + 0.004, D.knR * 0.75], [D.knR * 0.95, D.knR * 1.1, D.knR * 0.8], { color: shade(col, 1.1), mat, w: { ['thigh' + S]: 0.5, ['shin' + S]: 0.5 }, seg: 8, rows: 5 });
    }
  }
};

OUTFIT.tassets = (k, o) => { // hip plates
  const { s, D, C } = k;
  const col = o.color ?? C.metal;
  const y = k.beltY ?? lerp(D.legLen, D.spineY, 0.72);
  for (const [S, sd] of [['L', 1], ['R', -1]]) {
    s.slab([sd * (D.pelvisX + 0.012), y - 0.02 * D.u, 0.01], [sd * (D.pelvisX + 0.03), y - 0.2 * D.u, 0.015], 0.014, D.pelvisZ * 0.82,
      { color: col, mat: o.mat ?? 'metal', w: { hips: 0.55, ['thigh' + S]: 0.45 }, taper: 0.8, grad: [1.1, 0.8] });
  }
};

OUTFIT.strap = (k, o) => { // diagonal chest strap
  const { s, D, C } = k;
  const col = o.color ?? C.belt, dir = o.side === 'L' ? 1 : -1;
  const n = 10, rings = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const y = lerp(D.spineY + 0.02, D.shoulderY - 0.01, 0.5 + 0.5 * Math.cos(a));
    const t = k.torsoAt(y);
    rings.push({ p: [Math.sin(a) * (t.rx * 0.2) * dir + dir * t.rx * 0.55 * Math.cos(a), y, t.cz + Math.sin(a) * (t.rz + 0.012)], rx: 0.006, rz: 0.02 * D.u, w: t.w });
  }
  s.tube({ seg: 4, sq: 4, mat: 'leather', color: col, axes: 'x', rings, cap: ['none', 'none'] });
};

OUTFIT.apron = (k, o) => {
  const { s, D } = k;
  const col = o.color ?? 0x4a3828;
  const y1 = D.chestY + 0.02, y0 = D.legLen - 0.3 * (D.legLen - D.ankleY);
  const rings = [];
  for (let i = 0; i <= 4; i++) {
    const y = lerp(y1, y0, i / 4);
    const t = y > D.legLen ? k.torsoAt(y) : { rx: D.pelvisX, rz: D.pelvisZ, cz: 0, w: 'hips' };
    rings.push({ p: [0, y, t.cz], rx: t.rx + 0.014, rz: t.rz + 0.016 + 0.01 * i, w: y > D.legLen ? t.w : 'hips' });
  }
  s.tube({ seg: 6, mat: 'leather', color: col, arc: [FRONT - 0.85, FRONT + 0.85], rings, inner: shade(col, 0.5), grad: [1, 0.8] });
};

OUTFIT.backpack = (k, o) => {
  const { s, D, C } = k;
  const col = o.color ?? 0x5a4630;
  const y = lerp(D.spineY, D.shoulderY, 0.5), z = -D.chestZ - 0.07 * D.u;
  s.slab([0, y - 0.12 * D.u, z], [0, y + 0.1 * D.u, z], D.sw * 0.62, 0.06 * D.u, { color: col, mat: 'leather', w: { chest: 0.7, spine: 0.3 }, sq: 3.5, grad: [0.85, 1.05] });
  s.rod([-D.sw * 0.6, y + 0.13 * D.u, z], [D.sw * 0.6, y + 0.13 * D.u, z], 0.04 * D.u, 0.04 * D.u, { color: o.roll ?? shade(C.cloak, 1.2), mat: 'wool', w: 'chest', axes: 'zy' });
};

OUTFIT.quiver = (k, o) => {
  const { s, D, C } = k;
  const col = o.color ?? 0x4a3524;
  const hip = o.at !== 'back';
  const w = hip ? 'hips' : 'chest';
  const p0 = hip ? [-D.pelvisX - 0.035 * D.u, D.hipsY - 0.34 * D.u, -0.1 * D.u] : [D.sw * 0.5, D.spineY, -D.chestZ - 0.06 * D.u];
  const p1 = hip ? [-D.pelvisX - 0.055 * D.u, D.hipsY + 0.1 * D.u, -0.2 * D.u] : [-D.sw * 0.75, D.shoulderY + 0.06 * D.u, -D.chestZ - 0.08 * D.u];
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
  s.tube({ seg: 8, mat: 'leather', color: col, w, cap: ['round', 'flat'], grad: [0.8, 1.1],
    rings: [{ p: p0, r: 0.034 * D.u }, { p: [p0[0] + dx * 0.5, p0[1] + dy * 0.5, p0[2] + dz * 0.5], r: 0.042 * D.u }, { p: p1, r: 0.046 * D.u, c: o.rim ?? C.trim }] });
  const n = o.arrows ?? 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, ox = Math.cos(a) * 0.02 * D.u, oz = Math.sin(a) * 0.02 * D.u;
    const b = [p1[0] + ox, p1[1], p1[2] + oz], t = 0.16 + (i % 3) * 0.02;
    const e = [b[0] + dx * t + ox * 0.6, b[1] + dy * t, b[2] + dz * t + oz * 0.6];
    s.rod(b, e, 0.005, 0.005, { color: 0x8a7350, mat: 'wood', w, seg: 4 });
    s.slab([lerp(b[0], e[0], 0.45), lerp(b[1], e[1], 0.45), lerp(b[2], e[2], 0.45)], e, 0.016 * D.u, 0.004, { color: o.fletch ?? 0xcfc8b4, mat: 'cloth', w, sq: 2, seg: 4 });
  }
  s.rod([p0[0], D.hipsY + 0.04, p0[2] + 0.02], [lerp(p0[0], p1[0], 0.8), lerp(p0[1], p1[1], 0.8), lerp(p0[2], p1[2], 0.8)], 0.008, 0.008, { color: shade(col, 0.8), mat: 'leather', w, seg: 4 });
};

/** Helmets. style: cap | nasal | kettle | crest | horned | full | circlet | mask */
OUTFIT.helmet = (k, o) => {
  const { s, D, C } = k;
  const { h, hy, w, d, zc } = k.head;
  const col = o.color ?? C.metal, mat = o.mat ?? 'metal', style = o.style ?? 'cap';
  if (style === 'circlet') {
    const rings = [];
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * TAU;
      rings.push({ p: [Math.cos(a) * w * 1.07, hy + h * 0.69 + Math.sin(a) * h * 0.035, zc - d * 0.03 + Math.sin(a) * d * 1.1], r: h * 0.03 });
    }
    s.tube({ seg: 5, mat: 'gold', color: col, axes: 'y', w: 'head', rings, cap: ['none', 'none'] });
    if (o.gem != null) s.ball([0, hy + h * 0.73, zc + d * 1.1], [h * 0.04, h * 0.055, h * 0.03], { color: o.gem, mat: 'glow', w: 'head', seg: 6, rows: 4, noise: 0 });
    return;
  }
  if (style === 'mask') {
    s.tube({ seg: 8, mat, color: col, w: 'head', arc: [FRONT - 1.25, FRONT + 1.25], inner: shade(col, 0.4),
      rings: [[0.1, 0.7, 0.72, 0.16], [0.3, 0.95, 0.95, 0.06], [0.5, 1.06, 1.06, 0.02], [0.68, 1.04, 1.05, 0]].map(([y, rx, rz, cz]) => ({ p: [0, hy + y * h, zc + cz * d], rx: rx * w, rz: rz * d + 0.006 })) });
    return;
  }
  if (style === 'full') {
    const prof = [[-0.04, 0.8, 0.86, 0.16], [0.1, 0.98, 1.0, 0.1], [0.36, 1.1, 1.12, 0.03], [0.6, 1.13, 1.14, 0], [0.82, 1.0, 1.04, -0.03], [0.98, 0.62, 0.68, -0.05], [1.06, 0.2, 0.24, -0.05]];
    s.tube({ seg: D.seg + 2, mat, color: col, w: 'head', cap: ['flat', 'round'], grad: [0.8, 1.15],
      rings: prof.map(([y, rx, rz, cz]) => ({ p: [0, hy + y * h, zc + cz * d], rx: rx * w, rz: rz * d })) });
    s.slab([-w * 0.72, hy + h * 0.5, zc + d * 1.08], [w * 0.72, hy + h * 0.5, zc + d * 1.08], h * 0.035, d * 0.1, { color: 0x050505, mat: 'cloth', w: 'head', axes: 'zy', noise: 0 });
    s.slab([0, hy + h * 0.14, zc + d * 1.13], [0, hy + h * 0.86, zc + d * 1.15], w * 0.07, d * 0.06, { color: shade(col, 1.15), mat, w: 'head' });
    if (o.glow != null) {
      for (const sd of [1, -1]) s.ball([sd * w * 0.36, hy + h * 0.5, zc + d * 1.1], [w * 0.14, h * 0.028, d * 0.05], { color: o.glow, mat: 'eyeglow', w: 'head', seg: 6, rows: 4, noise: 0 });
    }
  } else {
    // open helmets: skull cap above the brow
    s.ball([0, hy + h * 0.66, zc - d * 0.08], [w * 1.17, h * 0.43, d * 1.2], { color: col, mat, w: 'head', seg: 10, rows: 7, rot: [-0.12, 0, 0],
      colorFn: (x, y) => shade(col, 0.75 + 0.45 * clamp01((y - hy - h * 0.5) / (h * 0.5))) });
    const rim = [];
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * TAU;
      rim.push({ p: [Math.cos(a) * w * 1.16, hy + h * 0.66 + Math.sin(a) * h * 0.045, zc - d * 0.08 + Math.sin(a) * d * 1.19], r: h * (style === 'kettle' ? 0.075 : 0.034) });
    }
    s.tube({ seg: 5, mat: o.trim != null ? 'gold' : mat, color: o.trim ?? shade(col, 0.8), axes: 'y', w: 'head', rings: rim, cap: ['none', 'none'], sq: style === 'kettle' ? 3 : 2 });
    if (style === 'nasal' || style === 'crest') s.slab([0, hy + h * 0.72, zc + d * 1.12], [0, hy + h * 0.36, zc + d * 1.2], w * 0.09, d * 0.05, { color: shade(col, 0.9), mat, w: 'head' });
    if (style === 'cheeks' || o.cheeks) {
      for (const sd of [1, -1]) s.slab([sd * w * 1.06, hy + h * 0.62, zc + d * 0.2], [sd * w * 0.92, hy + h * 0.2, zc + d * 0.4], 0.008, d * 0.34, { color: shade(col, 0.88), mat, w: 'head', taper: 0.6 });
    }
  }
  if (style === 'crest' || o.crest != null) {
    const cc = o.crest ?? C.accent;
    const rings = [];
    for (let i = 0; i <= 5; i++) {
      const a = -0.5 + (i / 5) * 2.6;
      rings.push({ p: [0, hy + h * (0.66 + 0.5 * Math.cos(a - 0.45)), zc - d * 0.08 + d * 1.25 * Math.sin(0.45 - a)], rx: w * 0.07, rz: h * 0.085 });
    }
    s.tube({ seg: 6, sq: 3, mat: 'hair', color: cc, w: 'head', rings, axes: [[1, 0, 0], null] });
  }
  if (style === 'horned' || o.horns) sculptHorns(k, { length: 0.55, color: 0xcbbfa6, ...(o.horns === true ? {} : o.horns) });
  if (o.spike) s.rod([0, hy + h * 1.04, zc - d * 0.1], [0, hy + h * 1.3, zc - d * 0.12], w * 0.14, 0.004, { color: shade(col, 1.1), mat, w: 'head', seg: 5 });
};

/** Heavy rune-etched gauntlet on one hand with light in its joints (Kael). o: { side, color (runes), metal, dark } */
OUTFIT.runeGlove = (k, o) => {
  const { s, D, C, J } = k;
  const S = o.side ?? 'L', sd = S === 'L' ? 1 : -1;
  const ax = J['upperArm' + S][0], ey = J['foreArm' + S][1], wy = J['hand' + S][1], col = o.color ?? C.glow, hs = D.hs, u = D.u;
  const metal = o.metal ?? 0x6d6f7a, dark = o.dark ?? 0x2a2a33, FA = 'foreArm' + S, HD = 'hand' + S;
  // flared cuff, segmented vambrace with glowing gaps, knuckle plate
  s.tube({ seg: 8, mat: 'metal', color: metal, cap: ['none', 'none'], w: FA, sq: 2.6,
    rings: [{ p: [ax, ey - D.faLen * 0.02, 0], r: D.foR * 2.05, c: shade(metal, 1.25) }, { p: [ax, ey - D.faLen * 0.2, 0], r: D.foR * 1.62 }, { p: [ax, ey - D.faLen * 0.42, 0], r: D.foR * 1.5, c: shade(metal, 0.8) }] });
  s.tube({ seg: 8, mat: 'glow', color: col, cap: ['none', 'none'], w: FA, noise: 0.1, rings: [{ p: [ax, ey - D.faLen * 0.41, 0], r: D.foR * 1.36 }, { p: [ax, ey - D.faLen * 0.52, 0], r: D.foR * 1.36 }] });
  s.tube({ seg: 8, mat: 'metal', color: metal, cap: ['none', 'none'], w: FA, sq: 2.6,
    rings: [{ p: [ax, ey - D.faLen * 0.51, 0], r: D.foR * 1.58, c: shade(metal, 1.15) }, { p: [ax, wy + 0.02 * u, 0], r: D.wrR * 1.75, c: shade(metal, 0.85) }] });
  s.tube({ seg: 8, mat: 'glow', color: col, cap: ['none', 'none'], w: { [FA]: 0.5, [HD]: 0.5 }, noise: 0.1, rings: [{ p: [ax, wy + 0.024 * u, 0], r: D.wrR * 1.5 }, { p: [ax, wy - 0.012 * hs, 0], r: D.wrR * 1.5 }] });
  s.slab([ax + sd * 0.016 * hs, wy - 0.012 * hs, 0.004], [ax + sd * 0.016 * hs, wy - 0.095 * hs, 0.006], 0.028 * hs, 0.05 * hs, { color: dark, mat: 'metal', w: HD, sq: 4 });
  runeDiamondSide(s, [ax + sd * 0.047 * hs, wy - 0.053 * hs, 0.006], 0.026 * hs, 0.034 * hs, 0.006 * hs, col, HD);
  runeDiamondSide(s, [ax + sd * D.foR * 1.56, ey - D.faLen * 0.23, 0], 0.022 * u, 0.03 * u, 0.006 * u, col, FA);
};

/** Rune glyph lying in the ZY plane (outer side of an arm): half depth hd, half height hh, stroke t. */
function runeDiamondSide(s, c, hd, hh, t, color, w) {
  const pts = [[0, hh], [hd, 0], [0, -hh], [-hd, 0]];
  for (let i = 0; i < 4; i++) {
    const a = pts[i], b = pts[(i + 1) % 4];
    s.slab([c[0], c[1] + a[1], c[2] + a[0]], [c[0], c[1] + b[1], c[2] + b[0]], t * 0.7, t, { color, mat: 'glow', w, noise: 0, seg: 4, axes: 'xy', cap: ['flat', 'flat'] });
  }
}

/** Waistcoat / vest over the torso (open at the front). */
OUTFIT.vest = (k, o) => {
  const { s, D, C } = k;
  const col = o.color ?? C.accent;
  const y0 = o.bottom ?? lerp(D.legLen, D.spineY, 0.5), y1 = D.shoulderY - 0.012 * D.u;
  const gap = o.gap ?? 0.16;
  const ys = [y0, lerp(y0, y1, 0.3), lerp(y0, y1, 0.62), y1, lerp(y1, D.neckBaseY, 0.55)];
  s.tube({ seg: D.seg + 2, mat: o.mat ?? 'wool', color: col, arc: [FRONT + gap, FRONT + TAU - gap], inner: shade(col, 0.5), thick: 0.01, grad: [0.86, 1.05],
    rings: ys.map((y, i) => hug(k, y, 0.014 * D.u * (i === 4 ? 0.5 : 1), { a: i >= 3 ? [FRONT + gap + 0.3 * (i - 2), FRONT + TAU - gap - 0.3 * (i - 2)] : undefined })) });
  if (o.buttons != null) {
    for (let i = 0; i < 3; i++) {
      const y = lerp(y0, y1, 0.18 + i * 0.22), t = k.torsoAt(y);
      s.ball([Math.cos(FRONT + gap + 0.05) * (t.rx + 0.016), y, t.cz + Math.sin(FRONT + gap + 0.05) * (t.rz + 0.02)], 0.011 * D.u, { color: o.buttons, mat: 'gold', w: t.w, seg: 5, rows: 3 });
    }
  }
};

/** Spikes / shards along the back (frost or stone creatures). */
OUTFIT.spikes = (k, o) => {
  const { s, D } = k;
  const col = o.color ?? 0xbfd8e6, n = o.count ?? 4;
  for (let i = 0; i < n; i++) {
    const y = lerp(D.spineY, D.shoulderY, i / Math.max(1, n - 1)), t = k.torsoAt(y);
    const L = (o.length ?? 0.16) * D.u * (0.7 + 0.5 * Math.sin(i * 1.7 + 1));
    s.rod([0, y, t.cz - t.rz + 0.01], [0, y + L * 0.5, t.cz - t.rz - L], 0.03 * D.u, 0.003, { color: col, mat: o.mat ?? 'ice', w: t.w, seg: 5, cap: ['none', 'round'] });
  }
};
