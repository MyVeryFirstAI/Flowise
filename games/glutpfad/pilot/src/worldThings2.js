// Things of chapter 2 "Der Flüsterwald" that worldObjects.js does not know: the burners' hut and kilns, the carts, the old elven way
// (stone, arch, pillar, walls, three shrines), the root gate, the poachers' tent and cage, the resin of the old trees.
//   await loadThings2();  const t = createThings2(ctx);      ctx: see CHAPTER1.md; same contract as createObjects of worldObjects.js
// Every thing mirrors the state of its game object; logic, sound and colliders of the old one stay.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { SIGHT_PARS, sightBody, uSight } from '../../src/render/sight.js';
import { lineEnds } from '../../src/world/props/lines.js';
import { loadModels } from './worldAssets.js';
import { U } from './worldMaterials.js';
import { baseGeometry, item, Merge } from './worldScatter.js';
import { Carving, frontOf, Mover, thingMaterial, withFx } from './worldObjects.js';
import { FEATURES, pilotTier } from './tier.js';

export const THINGS2_TYPES = ['hut', 'haystack', 'cart', 'shrine', 'obelisk', 'ruin_arch', 'ruin_pillar', 'ruin_wall', 'wall', 'gate', 'tent', 'cage'];
export const loadThings2 = () => loadModels('things2.glb');

const TAU = Math.PI * 2, NEAR_SNAP = 60, BARK = 8;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const clampX = (x) => Math.max(-2.2, Math.min(2.2, x));
const mix = (a, b, t) => a + (b - a) * t;
const hash = (n) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };

// ───────────────────────────── carved trees and the script of the way stone ─────────────────────────────

/** Grooves in stone: dark while they sleep; then light runs through them from the root to the tips and lies softly on the stone beside. */
const GROOVE = /* glsl */`
layout(location = 1) out highp vec4 fxExtra;
#define FX_MAIN main
uniform float uTime; uniform vec3 uTint[10]; varying vec3 vAt; varying float vK, vFog; flat varying int vWho; varying vec3 vViewPosition;
${SIGHT_PARS}float h(float x) { return fract(sin(x * 91.7) * 4375.5); }
float n1(float x) { float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.0), f * f * (3.0 - 2.0 * f)); }
void FX_MAIN() {
${sightBody('0.3, 1.5', 0.12).replace('#include <clipping_planes_fragment>', '')}  float d = abs(vAt.y) * 3.2, rough = (n1(vAt.x * 38.0 + vAt.z * 31.0) - 0.5) * 0.34;                  // the stroke is the inner third, its glow the rest
  float cut = smoothstep(1.02, 0.62, d + rough), lip = smoothstep(1.5, 1.0, d + rough) * (1.0 - cut) * step(vAt.y, 0.0);
  float k = clamp(vK * 1.9 - vAt.z * 0.9, 0.0, 1.0), run = exp(-pow((vK * 1.9 - vAt.z * 0.9 - 0.5) * 3.0, 2.0)) * step(vK, 0.97) * step(0.03, vK);
  float life = 0.80 + 0.20 * n1(vAt.x * 5.0 - uTime * 0.7 + vAt.z * 13.0), core = smoothstep(0.75, 0.0, d + rough * 0.6);
  vec3 c = uTint[vWho] * (cut * (0.34 + 0.75 * core) * life * k + (0.15 * k + 0.35 * run) * exp(-d * d * 0.42) * (1.0 - smoothstep(2.4, 3.2, d)));
  c += vec3(0.040, 0.050, 0.060) * lip * (1.0 - 0.5 * k);              // the lower lip catches the moon
  float a = cut * 0.84;
  gl_FragColor = vec4(c * vFog, a * vFog); fxExtra = vec4(0.0, 0.0, 0.0, a * vFog);
}`;

/** Three trees as strokes: 0 a young birch, 1 an oak in full leaf with its roots, 2 a dead tree. (x across, y up; both in metres on the stone) → stroke(points, widths, turn) */
function carveTree(kind, stroke) {
  let seed = kind * 37 + 5; const rnd = () => hash(seed++ * 1.73);
  const y0 = 0.62, top = [2.02, 1.98, 1.72][kind], order = (y) => clamp01((y - 0.45) / (top - 0.45));
  const wave = (pts, w0, w1) => stroke(pts, pts.map((_, i) => mix(w0, w1, i / (pts.length - 1)) * 3.2), order(pts[0][1]) * 0.55 + order(pts.at(-1)[1]) * 0.45);
  const arc = (x, y, a, l, bend, w0, w1, n = 7) => { const p = [[x, y]]; let q = a; for (let i = 0; i < n; i++) { q += bend / n; x += Math.sin(q) * l / n; y += Math.cos(q) * l / n; p.push([x, y]); } wave(p, w0, w1); return { p, a: q }; };
  const leaf = (x, y, a, l) => { for (const s of [-1, 1]) { const p = []; for (let i = 0; i <= 5; i++) { const u = i / 5, o = s * Math.sin(u * Math.PI) * l * 0.27; p.push([x + Math.sin(a) * l * u + Math.cos(a) * o, y + Math.cos(a) * l * u - Math.sin(a) * o]); } wave(p, 0.0045, 0.0045); } };
  if (kind === 0) {                                          // slender, a little bent, few twigs with single leaves
    const trunk = arc(-0.03, y0, 0.06, 1.18, -0.10, 0.017, 0.007, 12).p;
    for (let i = 0; i < 7; i++) { const b = trunk[4 + i], s = i % 2 ? 1 : -1, l = 0.36 - i * 0.030, t = arc(b[0], b[1], s * 0.55, l, s * 1.0, 0.008, 0.004); for (const u of [3, 5, 7]) leaf(...t.p[u], s * (0.9 + 0.5 * rnd()) + (u === 5 ? -s * 1.3 : 0), 0.085); }
    leaf(...trunk.at(-1), 0.1, 0.10); for (const s of [-1, 1]) arc(-0.03, y0 + 0.02, s * 1.9, 0.20, s * 0.5, 0.010, 0.004, 4);
  } else if (kind === 1) {                                   // broad: thick stem of three strands, a round crown, roots as wide as it
    for (const s of [-1, 0, 1]) arc(s * 0.075, y0 + 0.06, -s * 0.10, 0.52, s * 0.18, 0.017, 0.014);
    for (const s of [-1, 1]) {
      for (const [a, l, b, w] of [[1.75, 0.42, 0.55, 0.014], [2.15, 0.30, 0.3, 0.011], [1.45, 0.34, 0.9, 0.009]]) arc(s * 0.06, y0 + 0.08, s * a, l, s * b, w, 0.004);
      for (const [y, a, l, b] of [[1.10, 1.05, 0.44, -0.75], [1.16, 0.75, 0.52, -0.35], [1.18, 0.34, 0.62, 0.15]]) {
        const t = arc(s * 0.05, y, s * a, l, s * b, 0.012, 0.005, 8);
        for (const u of [4, 6, 8]) { leaf(...t.p[u], t.a + s * (u === 6 ? -1.0 : 0.9), 0.095); if (u > 4) leaf(...t.p[u], t.a - s * 0.4, 0.085); }
      }
    }
    const crown = []; for (let i = 0; i <= 44; i++) { const a = -2.62 + i / 44 * 5.24, r = 0.47 + 0.022 * Math.abs(Math.sin(a * 4.5)); crown.push([Math.sin(a) * r * 1.04, 1.46 + Math.cos(a) * r]); } crown.unshift([-0.09, 0.96]); crown.push([0.09, 0.96]); wave(crown, 0.008, 0.008);
    for (const s of [0.0]) { const t = arc(s, 1.18, 0, 0.66, 0.1, 0.012, 0.005, 8); for (const u of [3, 5, 7]) for (const q of [-1, 1]) leaf(...t.p[u], q * 0.8, 0.09); }
  } else {                                                   // bare, broken, angular; one last leaf on the ground
    const zig = (x, y, a, l, n, w0, w1) => { const p = [[x, y]]; for (let i = 0; i < n; i++) { a += (rnd() - 0.5) * 1.1; x += Math.sin(a) * l / n; y += Math.cos(a) * l / n; p.push([x, y]); } wave(p, w0, w1); return { p, a }; };
    const x = -0.16, stem = zig(x, y0, 0.05, 0.90, 5, 0.020, 0.012); arc(x + 0.075, y0 + 0.02, -0.05, 0.55, 0.05, 0.010, 0.006);
    for (const [u, s, l] of [[2, 1, 0.40], [3, -1, 0.26], [3, 1, 0.34], [4, -1, 0.22], [5, 1, 0.16], [5, -1, 0.20]]) { const t = zig(...stem.p[u], s * 0.95, l, 4, 0.010, 0.004); zig(...t.p[2], s * 0.1, l * 0.5, 3, 0.006, 0.003); zig(...t.p[3], s * 1.7, l * 0.35, 2, 0.005, 0.003); }
    for (const s of [-1, 1]) zig(x, y0 + 0.02, s * 1.8, 0.24, 3, 0.012, 0.004);
    leaf(0.20, 0.60, 1.25, 0.12);
  }
}

/** Distance of the skin of a slender standing stone from its axis, at height y towards angle a. */
function skinRound(part) {
  const { pos, index } = part;
  return (y, a) => {
    const dx = Math.sin(a), dz = Math.cos(a); let best = 0.4;
    for (let i = 0; i < index.length; i += 3) {
      const A = index[i] * 3, B = index[i + 1] * 3, C = index[i + 2] * 3;
      if (Math.max(pos[A + 1], pos[B + 1], pos[C + 1]) < y || Math.min(pos[A + 1], pos[B + 1], pos[C + 1]) > y) continue;
      // across the ray and up: where the triangle meets the line
      const u = (o) => pos[o] * dz - pos[o + 2] * dx, r = (o) => pos[o] * dx + pos[o + 2] * dz;
      const x0 = u(A), y0 = pos[A + 1] - y, x1 = u(B) - x0, y1 = pos[B + 1] - pos[A + 1], x2 = u(C) - x0, y2 = pos[C + 1] - pos[A + 1], d = x1 * y2 - x2 * y1; if (Math.abs(d) < 1e-9) continue;
      const s = (-x0 * y2 + x2 * y0) / d, t = (-x1 * y0 + x0 * y1) / d; if (s < -0.001 || t < -0.001 || s + t > 1.001) continue;
      best = Math.max(best, r(A) + s * (r(B) - r(A)) + t * (r(C) - r(A)));
    }
    return best;
  };
}

// ───────────────────────────── living roots ─────────────────────────────

/** Smooth way through points, asked by share of its length. */
function wayThrough(points) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), N = 40, a = new Float32Array((N + 1) * 3), v = new THREE.Vector3();
  for (let i = 0; i <= N; i++) c.getPointAt(i / N, v).toArray(a, i * 3);
  return (s, out) => { const f = clamp01(s) * N, i = Math.min(N - 1, Math.floor(f)), k = f - i, o = i * 3; return out.set(mix(a[o], a[o + 3], k), mix(a[o + 1], a[o + 4], k), mix(a[o + 2], a[o + 5], k)); };
}

/** The roots that close the passage. Each knows its way across it and the coil it lies in when the way is free; in between it lets go at the tip,
 *  draws back along its own way and curls up beside the trunk. All in the space of the gate: passage |x| < 2.3, y 0…4, the players come from −z. */
class Roots {
  constructor(material, base) {
    this.base = base; this.list = []; this.t = 0; this.shown = NaN;
    const add = (closed, coil, r, wait, o = {}) => this.list.push({ way: wayThrough(closed), coil: wayThrough(coil), r, wait, n: o.n ?? 24, m: o.m ?? 8, keep: o.keep ?? 0.34, seed: this.list.length * 7.31 + 2, tint: o.tint ?? 0.85 + 0.35 * hash(this.list.length * 3.1), tip: o.tip ?? 0.16, moss: 0.5 + 0.5 * hash(this.list.length) });
    const R = (k) => hash(k * 5.13 + 1);
    /** Coil beside a trunk: from the anchor out to the front, then rolled up like a young fern. */
    const fern = (s, x, y, z, k, size = 1) => {
      const front = Math.sign(z || -1), out = 0.80 + 0.28 * R(k + 4), side = 2.80 + 0.55 * R(k + 9), p = [[x, y, z]];
      if (k % 3 !== 1) {                                   // hangs down along the trunk, a hook at its end
        const y1 = Math.max(0.16, y * (0.42 + 0.2 * R(k + 6)) - 0.1); for (let i = 1; i <= 7; i++) { const u = i / 7, h = mix(y + 0.12, y1, u ** 0.8); p.push([s * (side + 0.13 * Math.sin(u * 5 + k)), Math.max(0.12, h), front * (out + 0.10 * Math.sin(u * 4 + k * 2) + 0.10 * (1 - h / 4))]); }
        const q = p.at(-1), r = 0.17 * size; for (let i = 1; i <= 5; i++) { const a = i / 5 * 3.6; p.push([q[0] + s * (1 - Math.cos(a)) * r, Math.max(0.10, q[1] - Math.sin(a) * r * 0.8 + 0.02 * i), q[2] + front * 0.04 * i]); } return p;
      }
      const cy = Math.max(0.34, y * 0.80 + 0.1), turn = R(k + 2) > 0.5 ? 1 : -1, wide = 0.26 + 0.14 * R(k + 7);
      for (let i = 0; i <= 12; i++) { const u = i / 12, a = -1.2 * turn + turn * u * TAU * (0.85 + 0.35 * R(k + 8)), r = size * mix(wide, 0.10, u); p.push([s * (side + 0.12 * Math.sin(a * 1.3)), Math.max(0.10, cy + Math.sin(a) * r * 1.35 - 0.12 * u), front * (out + Math.cos(a) * r * 0.45)]); } return p;
    };
    /** A way with bends: from a to b through n points that stray sideways, forward and back. */
    const winding = (a0, b0, n, k, up, deep) => { const p = [a0]; for (let i = 1; i < n; i++) { const u = i / n, w = Math.sin(u * Math.PI) ** 0.6; p.push([mix(a0[0], b0[0], u) + (R(k * 3 + i * 1.7) - 0.5) * 0.35 * w, Math.max(0.10, mix(a0[1], b0[1], u) + (R(k * 5 + i * 2.3) - 0.5) * up * w), mix(a0[2], b0[2], u) + (R(k * 7 + i * 3.1) - 0.5) * deep * w]); } p.push(b0); return p; };
    // across, from both sides in turn and slanting: the thick ones low, thinner ones above, before and behind one another
    const rows = [[-1, 0.15, 0.95, 0.25], [1, 0.30, 1.45, 0.24], [-1, 1.25, 0.20, 0.20], [1, 1.55, 0.35, 0.21], [-1, 0.75, 2.35, 0.19], [1, 0.95, 2.70, 0.18], [-1, 2.35, 1.05, 0.17], [1, 2.60, 1.25, 0.16], [-1, 1.85, 3.35, 0.15], [1, 2.15, 3.70, 0.145], [-1, 3.35, 2.10, 0.13], [1, 3.60, 2.45, 0.125], [-1, 3.0, 4.2, 0.11], [1, 3.25, 4.3, 0.10]];
    rows.forEach(([s, y0, y1, r], k) => {
      const z = [-0.30, 0.26, 0.02, -0.14, 0.34][k % 5] + (R(k) - 0.5) * 0.12, z1 = (R(k + 50) - 0.5) * 0.6, a0 = [s * 3.0, y0 + 0.12, z * 1.3];
      add(winding(a0, [-s * 2.95, y1 + 0.35, z1 * 1.2], 7, k + 1, 0.85, 0.50), fern(s, ...a0, k, 0.75 + r * 2.2), r, 0.10 + 0.55 * R(k + 77) + (k < 2 ? 0.35 : 0), { n: 30, m: 9, keep: 0.32, tip: 0.30 });
    });
    // slender ones that have wound themselves round the others
    for (let k = 0; k < 11; k++) {
      const s = k % 2 ? 1 : -1, y0 = 0.4 + 3.3 * R(k + 101), y1 = Math.max(0.1, Math.min(4.2, y0 + (R(k + 102) - 0.5) * 3.8)), a0 = [s * 2.8, y0, (R(k + 103) - 0.5) * 0.7];
      add(winding(a0, [-s * (0.6 + 2.0 * R(k + 104)), y1, (R(k + 105) - 0.5) * 0.9], 9, k + 40, 0.95, 0.85), fern(s, ...a0, k + 60, 0.55), 0.035 + 0.035 * R(k + 106), 0.05 + 0.4 * R(k + 107), { n: 30, m: 6, keep: 0.25, tip: 0.35 });
    }
    // down from the arch
    for (let k = 0; k < 10; k++) {
      const x = -2.05 + k * 0.455 + (R(k + 11) - 0.5) * 0.3, z = (k % 2 ? 0.32 : -0.32) + (R(k + 12) - 0.5) * 0.2, top = 4.95 - Math.abs(x) * 0.22, r = 0.055 + 0.065 * R(k + 13), w = (R(k + 14) - 0.5) * 2.2, s = x < 0 ? -1 : 1, a0 = [x, top + 0.25, z * 0.6];
      const coil = [a0]; for (let i = 0; i <= 10; i++) { const u = i / 10, a = u * TAU * 1.2, q = mix(0.24, 0.06, u); coil.push([x + s * (0.10 + 0.25 * u) + Math.sin(a) * q * 0.6, top - 0.12 - 0.20 * u + Math.cos(a) * q - 0.24, z * 1.1 + Math.sin(a) * q * Math.sign(z)]); }
      add([...winding(a0, [clampX(x + w), 0.25, z], 7, k + 20, 0.3, 0.45).map(([px, py, pz], i) => [px + (i % 7 ? 0.16 * Math.sin(i * 2.1 + k) : 0), py, pz]), [clampX(x + w + 0.30 * s), -0.10, z * 1.7]], coil, r, 0.05 + 0.5 * R(k + 15), { m: 7, n: 28, keep: 0.18, tip: 0.30 });
    }
    // out of the ground, in the middle first
    for (let k = 0; k < 7; k++) {
      const x = -1.8 + k * 0.6 + (R(k + 21) - 0.5) * 0.3, z = k % 2 ? 0.40 : -0.44, s = R(k + 25) < 0.5 ? -1 : 1, h = 1.0 + 1.5 * R(k + 22), r = 0.085 + 0.07 * R(k + 23), lean = s * (0.5 + 1.0 * R(k + 26));
      add([[x - s * 0.7, -0.35, z * 1.7], [x - s * 0.25, 0.06, z * 1.3], ...winding([x, 0.30, z], [clampX(x + lean), h, -z * 0.5], 4, k + 90, 0.5, 0.35)], [[x - s * 0.7, -0.50, z * 1.7], [x - s * 0.4, -0.46, z * 1.5], [x, -0.5, z * 1.4], [x + s * 0.3, -0.55, z * 1.3]], r, 0.02 + 0.25 * R(k + 24), { m: 7, n: 20, keep: 0.45, tip: 0.22 });
    }
    // hair: fine rootlets that go with their root
    this.hair = [];
    this.list.forEach((q, k) => { const n = q.r > 0.12 ? 7 : 4; for (let i = 0; i < n; i++) this.hair.push({ q: k, s: 0.16 + 0.76 * (i + R(k * 9 + i)) / n, a: R(k * 11 + i) * TAU, l: 0.16 + 0.34 * R(k * 13 + i), r: 0.010 + 0.012 * R(k * 17 + i), bend: (R(k * 19 + i) - 0.5) * 2, down: R(k * 23 + i) }); });
    let nv = 0, ni = 0; for (const q of this.list) { q.at = nv; nv += (q.n + 1) * (q.m + 1); ni += q.n * q.m * 6; } for (const h of this.hair) { h.at = nv; nv += 5 * 4; ni += 4 * 3 * 6; }
    const p = { pos: new Float32Array(nv * 3), nor: new Float32Array(nv * 3), uv: new Float32Array(nv * 2), col: new Uint8Array(nv * 4), dat: new Uint8Array(nv * 4), index: new Uint32Array(ni) };
    let o = 0; const tube = (at, n, m) => { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = at + i * (m + 1) + j, b = a + m + 1; p.index.set([a, a + 1, b + 1, a, b + 1, b], o); o += 6; } };
    for (let i = 0; i < nv; i++) p.dat[i * 4] = BARK;
    for (const q of this.list) {
      tube(q.at, q.n, q.m); const long = 5.2;
      for (let i = 0; i <= q.n; i++) for (let j = 0; j <= q.m; j++) { const v = q.at + i * (q.m + 1) + j, s = i / q.n; p.uv.set([j / q.m * (q.r > 0.12 ? 1.0 : 0.6) + q.seed, s * long * 1.15 + q.seed * 0.3], v * 2); const c = q.tint * (0.86 + 0.28 * hash(v * 0.7)) * mix(1, 0.8, s) * 128; p.col.set([c * 0.88, c * 0.81, c * 0.74, 0].map((x) => Math.min(255, x)), v * 4); }
    }
    for (const h of this.hair) { tube(h.at, 4, 3); for (let i = 0; i < 20; i++) { p.uv.set([(i % 4) * 0.1 + h.a, Math.floor(i / 4) * 0.1], (h.at + i) * 2); p.col.set([92, 80, 68, 0], (h.at + i) * 4); } }
    const g = withFx(baseGeometry(p, THREE.BufferGeometry)); g.index = new THREE.BufferAttribute(nv > 65535 ? p.index : new Uint16Array(p.index), 1);
    this.P = g.getAttribute('position').setUsage(THREE.DynamicDrawUsage); this.N = g.getAttribute('normal').setUsage(THREE.DynamicDrawUsage); this.fx = g.getAttribute('aFx');
    this.mesh = new THREE.Mesh(g, material); this.mesh.name = 'real:roots'; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.matrixAutoUpdate = false; 
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2.4, 0).applyMatrix4(base), 4.6);
    // what does not change while they move: round the root, its ridges, their slope, how deep the furrow is
    this.skin = new Float32Array(nv * 5);
    for (const q of this.list) for (let i = 0; i <= q.n; i++) for (let j = 0; j <= q.m; j++) { const u = (j % q.m) / q.m * TAU, s = i / q.n, w = u * 3 + s * 7 + q.seed; this.skin.set([Math.cos(u), Math.sin(u), 1 + 0.14 * Math.cos(w) + 0.06 * Math.cos(u * 2 - s * 17), 0.42 * Math.sin(w), 100 - 100 * Math.cos(w)], (q.at + i * (q.m + 1) + j) * 5); }
    this.line = this.list.map((q) => ({ p: Array.from({ length: q.n + 1 }, () => new THREE.Vector3()), d: Array.from({ length: q.n + 1 }, () => new THREE.Vector3()), x: Array.from({ length: q.n + 1 }, () => new THREE.Vector3()) }));
  }
  static LONG = 4.4;
  /** @param t seconds since the roots began to move (LONG: all open) */
  pose(t) {
    if (t === this.shown) return; this.shown = t;
    const a = _a, b = _b, y = _y, S = this.skin, P = this.P.array, N = this.N.array, F = this.fx.array;
    this.list.forEach((q, k) => {
      const L = this.line[k], w = q.wait, e = smooth(w, w + 3.2, t), let0 = smooth(w, w + 1.7, t), roll = smooth(w + 0.75, w + 3.5, t), alive = Math.sin(clamp01((t - w * 0.3) / (3.9 - w * 0.3)) * Math.PI);
      const reach = 1 - (1 - q.keep) * (0.45 * let0 + 0.55 * e);
      for (let i = 0; i <= q.n; i++) {
        const s = i / q.n, p = L.p[i]; q.way(s * reach, a); q.coil(s, b);
        const c = smooth(0, 1, clamp01(roll * 1.6 - (1 - s) * 0.6)); p.copy(a).lerp(b, c * smooth(-0.05, 0.25, s + roll * 0.2));
        const sway = alive * s * s * 0.20 * (1 - 0.5 * c);
        p.x += Math.sin(t * 2.3 + s * 5.0 + q.seed) * sway * 0.6; p.y += Math.sin(t * 2.9 + s * 6.5 + q.seed * 2) * sway * 0.7 + alive * (1 - c) * s * 0.10; p.z += Math.sin(t * 2.6 + s * 4.0 + q.seed * 3) * sway + Math.sign(b.z || -1) * alive * (1 - c) * s * 0.34;
      }
      for (let i = 0; i <= q.n; i++) L.d[i].copy(L.p[Math.min(q.n, i + 1)]).sub(L.p[Math.max(0, i - 1)]).normalize();
      L.x[0].set(0, 0, 1).addScaledVector(L.d[0], -L.d[0].z).normalize();
      for (let i = 1; i <= q.n; i++) L.x[i].copy(L.x[i - 1]).addScaledVector(L.d[i], -L.x[i - 1].dot(L.d[i])).normalize();
      for (let i = 0; i <= q.n; i++) {
        const s = i / q.n, p = L.p[i], x = L.x[i]; y.crossVectors(L.d[i], x);
        const r = q.r * (mix(1, q.tip * (0.45 + 0.55 * smooth(0.5, 1, reach)), s ** 1.2)) * (s > 0.96 ? 0.55 : 1) * (1 + 0.13 * Math.sin(s * 23 + q.seed) + 0.07 * Math.sin(s * 41 + q.seed * 2)) * (1 + 0.10 * (1 - reach) * (1 - s)), pulse = alive > 0.01 ? Math.exp(-(((s - (1.25 - t * 0.42 + w * 0.2)) * 4.2) ** 2)) * alive : 0;
        for (let j = 0; j <= q.m; j++) {
          const at = q.at + i * (q.m + 1) + j, c = at * 5, v = at * 3, ca = S[c], sa = S[c + 1], k2 = S[c + 2], nx = x.x * ca + y.x * sa, ny = x.y * ca + y.y * sa, nz = x.z * ca + y.z * sa;
          P[v] = p.x + nx * r * k2; P[v + 1] = p.y + ny * r * k2; P[v + 2] = p.z + nz * r * k2;
          const o = S[c + 3]; N[v] = nx + (y.x * ca - x.x * sa) * o; N[v + 1] = ny + (y.y * ca - x.y * sa) * o; N[v + 2] = nz + (y.z * ca - x.z * sa) * o;
          F[at * 4 + 2] = pulse * S[c + 4];      // light runs back through the furrows of the bark
        }
      }
    });
    for (const h of this.hair) {
      const q = this.list[h.q], L = this.line[h.q], f = h.s * q.n, i = Math.floor(f), p = L.p[i], x = L.x[i], d = L.d[i]; y.crossVectors(d, x);
      const ca = Math.cos(h.a), sa = Math.sin(h.a), r0 = q.r * mix(1, q.tip, h.s ** 1.35) * 0.85;
      a.copy(x).multiplyScalar(ca).addScaledVector(y, sa);                // out of the bark, then along and down
      for (let m = 0; m < 5; m++) {
        const u = m / 4, l = h.l * u; b.copy(p).addScaledVector(a, r0 + l * 0.75).addScaledVector(d, l * 0.55 * h.bend * u); b.y -= l * u * (0.35 + 0.6 * h.down);
        const r = h.r * (1 - u * 0.85);
        for (let j = 0; j < 4; j++) { const v = (h.at + m * 4 + j) * 3, cx = HAIR[j * 2], sx = HAIR[j * 2 + 1]; N[v] = d.x * cx + y.x * sx; N[v + 1] = d.y * cx + y.y * sx + 0.2; N[v + 2] = d.z * cx + y.z * sx; P[v] = b.x + d.x * cx * r + y.x * sx * r; P[v + 1] = b.y + d.y * cx * r + y.y * sx * r; P[v + 2] = b.z + d.z * cx * r + y.z * sx * r; }
      }
    }
    const E = this.base.elements;                          // the material counts in places of the world
    for (let v = 0; v < P.length; v += 3) { const x = P[v], y2 = P[v + 1], z = P[v + 2], nx = N[v], nz = N[v + 2]; P[v] = E[0] * x + E[8] * z + E[12]; P[v + 1] = y2 + E[13]; P[v + 2] = E[2] * x + E[10] * z + E[14]; N[v] = E[0] * nx + E[8] * nz; N[v + 2] = E[2] * nx + E[10] * nz; }
    this.P.needsUpdate = this.N.needsUpdate = this.fx.needsUpdate = true;
  }
}
const HAIR = [0, 1, 2, 0].flatMap((j) => [Math.cos(j / 3 * TAU), Math.sin(j / 3 * TAU)]);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _y = new THREE.Vector3();

// ───────────────────────────── the things ─────────────────────────────

export async function createThings2(ctx) {
  const { level, def, place, H, dirt, blockers, group } = ctx, { parts } = await loadModels('things2.glb');
  const own = ctx.own ?? ((o) => o), objects = level.objects ?? {}, pois = def.pois ?? {};
  let tier = ctx.tier?.() ?? pilotTier();
  const mats = [own(thingMaterial(false, false, true)), own(thingMaterial(true, false, true))], mat = () => mats[(FEATURES[tier]?.rockDetail ?? 1) > 0 ? 0 : 1];
  const of = (type) => (def.props ?? []).filter((p) => p.type === type).map((p) => { const at = typeof p.at === 'string' ? pois[p.at] : p.at; return { ...p, x: at?.[0], z: at?.[1], yaw: p.rot ?? 0 }; }), byId = (type) => Object.values(objects).filter((o) => o.type === type);
  const spot = (o) => place(o.x, o.y ?? H(o.x, o.z), o.z, o.yaw, o.scale ?? 1);
  const meshes = [], add = (mesh) => { group.add(mesh); meshes.push(mesh); own(mesh.geometry); return mesh; }, steps = [], movers = [];
  const camAt = new THREE.Vector3(1e9, 0, 0), far = (o) => Math.hypot(o.x - camAt.x, o.z - camAt.z);
  const atOnce = (o, value) => { const c = o._channels?.[0]; return !c || Math.abs(c.v - (value ? 1 : 0)) < 0.02 || far(o) > NEAR_SNAP; };
  const soil = (x, z, r, k) => dirt?.push({ x, z, r, k }), keep = (x, z, yaw, w, d) => blockers?.push(item(x, H(x, z), z, yaw, 1, 1, { yaw, w, d }));

  // ── what never moves: one mesh per 45 m, small matter only near by
  const cells = new Map(), fineCells = new Map();
  const cell = (map, size, x, z) => { const k = `${size > 40 ? 0 : Math.floor(x / size)}:${Math.floor(z / size)}`; if (!map.has(k)) map.set(k, { merge: new Merge(), x: 0, z: 0, n: 0 }); const c = map.get(k); c.x += x; c.z += z; c.n++; return c.merge; };
  /** The lowest `h` metres go with the ground, above that the thing stands straight. */
  const drape = (x, z, h = 0.5) => ({ warp: (q, ly) => { const k = 1 - smooth(h, h + 0.9, ly); if (k > 0) q.y += (H(q.x, q.z) - H(x, z)) * k; } });
  function stand(name, x, z, yaw = 0, opt = drape(x, z), s = 1) {
    const m = place(x, H(x, z), z, yaw, s);
    if (parts[name]) cell(cells, 45, x, z).add(parts[name].solid, m, opt);
    for (const end of ['more', 'fine']) if (parts[`${name}_${end}`]) cell(fineCells, 24, x, z).add(parts[`${name}_${end}`].solid, m, opt);
    return m;
  }
  for (const p of of('hut')) { stand('hut2', p.x, p.z, p.yaw); soil(p.x, p.z, 4.6, 0.9); keep(p.x, p.z, p.yaw, 5.2, 5.4); }
  for (const p of of('haystack')) { stand(`kiln${p.variant ? 1 : 0}`, p.x, p.z, p.yaw, drape(p.x, p.z, 0.3)); soil(p.x, p.z, 4.0, 1); keep(p.x, p.z, p.yaw, 3.8, 3.8); }
  for (const p of of('tent')) { stand('tent', p.x, p.z, p.yaw); soil(p.x, p.z, 3.2, 0.75); keep(p.x, p.z, p.yaw, 3.4, 4.2); }
  for (const p of of('cage')) { stand('cage', p.x, p.z, p.yaw, drape(p.x, p.z, 9)); soil(p.x, p.z, 2.4, 0.7); }
  for (const p of of('ruin_arch')) { stand('arch1', p.x, p.z, p.yaw); soil(p.x, p.z, 3.6, 0.5); }
  for (const p of of('ruin_pillar')) { stand('pillar0', p.x, p.z, p.yaw); soil(p.x, p.z, 1.6, 0.4); }
  for (const p of of('ruin_wall')) { stand('rwall2', p.x, p.z, p.yaw); soil(p.x, p.z, 2.6, 0.45); }
  for (const p of byId('cart')) { const lost = (p.def?.variant ?? 0) === 2; stand(lost ? 'cart_lost' : 'cart_coal', p.x, p.z, p.yaw, lost ? lean(p, 0.16) : drape(p.x, p.z, -0.6)); soil(p.x, p.z, 2.6, 0.6); }
  /** A cart that lost its wheel leans over; what lies beside it stays on the ground. */
  function lean(o, a) {
    const fore = place(o.x, H(o.x, o.z), o.z, o.yaw), back = fore.clone().invert(), v = new THREE.Vector3(), ca = Math.cos(a), sa = Math.sin(a), y0 = H(o.x, o.z);
    return { warp: (q) => { v.copy(q).applyMatrix4(back); if (v.x > 1.25 && v.y < 0.45) { q.y += H(q.x, q.z) - y0; return; } const x = v.x + 0.98, y = v.y; v.x = x * ca + y * sa - 0.98; v.y = -x * sa + y * ca; q.copy(v.applyMatrix4(fore)); } };
  }
  for (const p of of('wall')) {                            // the old wall on both sides of the root gate
    const e = lineEnds(level, p); if (!e) continue;
    for (const [end, other] of [['a', 'b'], ['b', 'a']]) {  // it runs on into the trunk of the gate
      const g = byId('gate').find((o) => Math.hypot(o.x - e[end].x, o.z - e[end].z) < 6); if (!g) continue;
      const l = Math.hypot(e[end].x - e[other].x, e[end].z - e[other].z), k = 1.1 / l; e[end] = { x: e[end].x + (e[end].x - e[other].x) * k, z: e[end].z + (e[end].z - e[other].z) * k };
    }
    const dx = e.b.x - e.a.x, dz = e.b.z - e.a.z, len = Math.hypot(dx, dz), n = Math.max(1, Math.round(len / 2.4)), k = len / n / 2.4, yaw = Math.atan2(dx, dz), ux = dx / len, uz = dz / len, tall = (p.height ?? 2) / 3.6;
    for (let i = 0; i < n; i++) { const x = e.a.x + ux * len * i / n, z = e.a.z + uz * len * i / n; cell(cells, 45, x, z).add(parts[`gwall${(i + Math.round(e.a.x)) % 3}`].solid, place(x, 0, z, yaw, [1, tall, k * 1.012]), { warp: (q, ly, lz) => { const s = len * i / n + lz * k; q.y += H(e.a.x + ux * s, e.a.z + uz * s); } }); if (i % 2) soil(x, z, 2, 0.35); }
  }

  // ── stones with signs
  const signs = new Carving(), fog = { value: 0 }, tints = Array.from({ length: 10 }, () => new THREE.Vector3(1, 0.8, 0.5));
  const SHRINES = { stein_birke: 0, stein_eiche: 1, stein_tot: 2 }, HUES = [[0.92, 0.98, 0.58], [1.05, 0.78, 0.34], [0.62, 0.86, 1.02]];
  for (const o of byId('shrine')) {
    const v = SHRINES[o.id] ?? (o.def?.variant ?? 0) % 3, m = stand(`shrine${v}`, o.x, o.z, o.yaw, drape(o.x, o.z, -0.6)), who = signs.n++, front = frontOf(parts[`shrine${v}`].solid), at = new THREE.Vector3();
    soil(o.x, o.z, 1.9, 0.55); tints[who].set(...HUES[v]);
    carveTree(v, (pts, w, turn) => signs.line(pts, w, turn, who, (x, y) => { const z = front(x, y); return at.set(x, y, (z > -1 ? z : 0) + 0.007).applyMatrix4(m).toArray(); }));
    let k = -1;
    steps.push((dt) => {
      const on = !!o.state.active; if (k < 0) k = on ? 1 : 0;
      k = on ? (atOnce(o, true) && far(o) > NEAR_SNAP ? 1 : Math.min(1, k + dt / 2.8)) : Math.max(0, k - dt / 0.9);
      const chosen = G.state === 'playing' && G.player?.interactTarget === o; signs.k.value[who] = Math.max(k * (0.97 + 0.03 * Math.sin(U.uTime.value * 1.7 + v)), 0.0) + (chosen && !on ? 0.07 : 0);
    });
  }
  for (const p of of('obelisk')) {
    const m = stand('obelisk', p.x, p.z, p.yaw, drape(p.x, p.z, -0.6)), who = signs.n++, out = skinRound(parts.obelisk.solid), at = new THREE.Vector3(), TALL = 6.9, TWIST = 1.35;
    soil(p.x, p.z, 2.2, 0.5); keep(p.x, p.z, p.yaw, 1.6, 1.6); tints[who].set(0.42, 0.90, 0.78);
    for (const f of [0, Math.PI]) {                          // a stem that turns with the stone, on it the words like leaves
      const skin = (x, y) => { const a = f + TWIST * clamp01(y / TALL) + Math.atan2(x, 0.46), r = out(y, a) + 0.010; return at.set(Math.sin(a) * r, y, Math.cos(a) * r).applyMatrix4(m).toArray(); };
      const bow = (y) => 0.05 * Math.sin(y * 2.1 + f), stem = Array.from({ length: 34 }, (_, i) => { const y = 1.05 + i / 33 * 5.35; return [bow(y), y]; }); signs.line(stem, 0.030, 0.4, who, skin);
      for (let k = 0; k < 17; k++) {
        const y = 1.25 + k * 0.30, s = k % 2 ? 1 : -1, kind = Math.floor(hash(k * 3.3 + f) * 4), x0 = bow(y), t = (y - 1) / 6, line = (p2) => signs.line(p2, 0.024, t, who, skin), arc = (cx, cy, r, a0, a1, n = 8) => line(Array.from({ length: n + 1 }, (_, i) => { const a = mix(a0, a1, i / n); return [cx + s * Math.cos(a) * r, cy + Math.sin(a) * r * 1.15]; }));
        arc(x0 + s * 0.0, y + 0.17, 0.17, -1.5, 0.35);
        if (kind === 0) arc(x0 + s * 0.13, y + 0.24, 0.055, -0.9, 3.6); else if (kind === 1) { arc(x0 + s * 0.10, y + 0.18, 0.10, -1.2, 1.4); arc(x0 + s * 0.19, y + 0.07, 0.022, 0, TAU, 6); } else if (kind === 2) line([[x0 + s * 0.06, y + 0.06], [x0 + s * 0.10, y + 0.16], [x0 + s * 0.07, y + 0.27]]); else { arc(x0 + s * 0.07, y + 0.21, 0.045, 0.3, 5.2); arc(x0 + s * 0.21, y + 0.26, 0.020, 0, TAU, 6); }
      }
    }
    steps.push(() => { const t = U.uTime.value, near = smooth(16, 5, Math.hypot((G.player?.pos.x ?? 1e9) - p.x, (G.player?.pos.z ?? 1e9) - p.z)); signs.k.value[who] = 0.24 + 0.10 * Math.sin(t * 0.55) + 0.30 * near; });
  }
  const signMesh = signs.p.length ? add(signs.build(fog, { frag: GROOVE, uniforms: { uTint: { value: tints }, uSight } })) : null;
  if (signMesh) signMesh.material.vertexShader = signMesh.material.vertexShader.replace('varying float vK, vFog;', 'varying float vK, vFog; flat varying int vWho; varying vec3 vViewPosition;').replace('vK = uK[w];', 'vK = uK[w]; vWho = w;').replace('gl_Position =', 'vViewPosition = -mv.xyz; gl_Position =');

  // ── the root gate
  const gates = [];
  for (const o of byId('gate')) {
    stand('rootgate', o.x, o.z, o.yaw, drape(o.x, o.z, 0.35)); soil(o.x, o.z, 5.0, 0.6);
    for (const s of [-1, 1]) { const c = Math.cos(o.yaw), q = Math.sin(o.yaw); keep(o.x + c * s * 3.4, o.z - q * s * 3.4, o.yaw, 2.6, 2.8); }
    const roots = new Roots(mat(), place(o.x, H(o.x, o.z), o.z, o.yaw)); add(roots.mesh); gates.push({ o, roots });
    let was = null, t = 0, dust = 0;
    steps.push((dt) => {
      const on = !!o.state.open;
      if (on !== was) { if (was === null || atOnce(o, on)) t = on ? Roots.LONG : 0; else dust = 0; was = on; }
      if (on ? t < Roots.LONG : t > 0) {
        t = on ? Math.min(Roots.LONG, t + dt) : Math.max(0, t - dt * 1.6);
        if (on && t - dust > 0.22 && t < 3.4) { dust = t; const x = (hash(t * 91) - 0.5) * 4.2, high = hash(t * 37) > 0.5, c = Math.cos(o.yaw), q = Math.sin(o.yaw); G.fx?.burst?.(high ? 'leaves' : 'dust', _y.set(o.x + c * x, H(o.x, o.z) + (high ? 3.6 : 0.2), o.z - q * x), { count: 3, scale: 0.7 }); }
      }
      if (roots.mesh.visible || t === Roots.LONG || t === 0) roots.pose(t);
    });
  }

  // ── resin on torn roots, where the script lets one gather it
  const beats = def.script ?? def.beats ?? [], resins = [];
  beats.forEach((b, step) => { if (b?.do === 'collect' && b.kind === 'harz') for (const it of b.items ?? []) if (Array.isArray(it.at)) resins.push({ step, x: it.at[0], z: it.at[1] }); });
  resins.forEach((r, i) => {
    const v = i % 2, yaw = hash(i * 7.7) * TAU, o = { x: r.x, z: r.z }; stand(`resin${v}`, r.x, r.z, yaw, drape(r.x, r.z, 0.02), 1.15); soil(r.x, r.z, 1.1, 0.4);
    const part = parts[`resin${v}_drops`].solid, m = new Mover([{ part, id: 0 }], mat(), `resin:${i}`, place(r.x, H(r.x, r.z), r.z, yaw, 1.15)); add(m.mesh); m.mesh.castShadow = false; m.o = o; m.reach = 45; movers.push(m);
    const depth = new Float32Array(m.n); for (let k = 0; k < m.n; k++) depth[k] = part.dat[k * 4 + 1] / 255;
    let item0 = null, taken = false, k = -1, shown = -1, gone = 0;
    steps.push((dt) => {
      const now = G.script?.beatIndex ?? 0;
      if (Math.abs(now - r.step) <= 1) for (const q of Object.values(objects)) if (q !== item0 && q.type === 'pickup' && q.kind === 'harz' && (!q.state.taken || !item0) && Math.hypot(q.x - r.x, q.z - r.z) < 0.8) { item0 = q; taken = false; q.group?.traverse((c) => c.layers.disableAll()); }      // the old lump that floats; after a defeat there is a new one
      if (item0?.state.taken) taken = true; else if (!item0) taken = now > r.step; else if (now < r.step) item0 = null;
      const bright = item0 && !taken ? 0.86 + 0.14 * Math.sin(U.uTime.value * 2.1 + i) : 0.34;
      k = k < 0 ? bright : k + (bright - k) * Math.min(1, dt * 2.5); gone = taken ? (gone < 0 || far(o) > NEAR_SNAP || !item0 ? 1 : Math.min(1, gone + dt / 0.9)) : 0;
      m.gone = gone >= 1; if (m.gone) return;
      const key = Math.round(k * 60) + Math.round(gone * 100) * 100; if (key === shown || (!m.mesh.visible && shown >= 0)) return; shown = key;
      m.extra(2, (c) => depth[c] * k * (1 - gone * gone));
      if (gone > 0) { const e = Math.max(0.02, 1 - gone); m.pose(() => _m.makeTranslation(0, 0.30 * (1 - e), 0).multiply(_n.makeScale(e, e, e))); } else if (m.moved) m.pose(() => null);
      m.moved = gone > 0;
    });
  });

  // ── put the cells together; the value a model keeps for its light goes where the material looks for it
  const lit = (mesh) => { const g = withFx(mesh.geometry), w = g.getAttribute('aWind').array, f = g.getAttribute('aFx').array; const l = g.getAttribute('aLayer').array, c = g.getAttribute('aCol').array;
    for (let i = 0; i < w.length; i++) { f[i * 4 + 2] = 255 * w[i]; if (l[i] === 2 && c[i * 4] < 27) f[i * 4] = 235; }      // wood as dark as that is charcoal
    return mesh; };
  const statics = [...cells.values()].map((c) => lit(add(c.merge.build(mat(), 'things2'))));
  const fine = [...fineCells.values()].map((c) => { const mesh = lit(add(c.merge.build(mat(), 'things2Fine'))); mesh.castShadow = false; return { mesh, x: c.x / c.n, z: c.z / c.n }; });

  function update(dt, camera) {
    camAt.copy(camera.position); fog.value = G.scene?.fog?.density ?? 0;
    for (const g of gates) g.roots.mesh.visible = far(g.o) < 110;
    for (const f of steps) f(dt, camera);
    for (const m of movers) m.mesh.visible = !m.gone && far(m.o) < m.reach;
    for (const f of fine) f.mesh.visible = Math.hypot(f.x - camAt.x, f.z - camAt.z) < 34;
  }
  update(0, { position: new THREE.Vector3(1e6, 0, 0) });
  return {
    types: THINGS2_TYPES, flames: [], update, movers, gates, parts,
    setTier(name) { tier = name ?? pilotTier(); const m = mat(); for (const s of [...statics, ...fine.map((f) => f.mesh), ...movers.map((x) => x.mesh), ...gates.map((g) => g.roots.mesh)]) s.material = m; },
    dispose() { for (const m of meshes) m.removeFromParent(); },
  };
}
const _m = new THREE.Matrix4(), _n = new THREE.Matrix4();
