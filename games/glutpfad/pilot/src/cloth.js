// Hanging cloth of the realistic figures (coat skirt, cloak): a small position-based solver over a grid of joints.
//   const cloth = createCloth(body, spec)      spec = asset.extras.cloth, see below; null when joints are missing
//   cloth.update(dt)                           once per drawn frame, after pose and feet are final; dt = seconds of the figure's own time
//   cloth.reset()                              after a jump of the figure (also found out by itself)        cloth.release()   joints back to rest
// spec: { bones: [cols * rows joint names, row by row, row 0 = fixed], cols, rows, closed: last column joined to the first?,
//   slit: [column, row]: below that row the cloth is cut open in front of this column, anchor: 'hips',
//   stiff: pull back to the sewn shape (1/s, fades towards the hem), bend: 0..1, damp: 1/s, drag: 1/s air, wind: factor, thickness: m,
//   inertia: 0..1 share of the figure's travel that the cloth feels, capsules: [[bone, bone, radius, radius, side, reach], …] in metres;
//   side -1 = the limb hangs outside and presses the cloth in (arms), reach = how far it goes on behind the second bone (share of its length) }
// The joints only need to rest without rotation (pilot/CONTRACT.md). They get full affine matrices: cloth that is pushed together deepens
// its modelled folds, cloth that is pulled out flattens them. Runs in world space, in small fixed steps, so it behaves alike at 15 and 120 fps.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { feature, onTier } from './tier.js';

const FAR = 26, GRAVITY = 9.81, TOP_SPEED = 11;
const UP = 0.8, LONG = 0.22;
const STEP = [0, 1 / 90, 1 / 150], MOST = [0, 6, 10];        // length and number of small steps, by level (feature 'cloth')
const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3();
const _tip = new THREE.Quaternion(), UPWARD = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Capsules of a grown man of 1.8 m; other bodies are scaled by the height of their hips. */
const LIMBS = [['thighL', 'shinL', 0.105, 0.072], ['thighR', 'shinR', 0.105, 0.072], ['shinL', 'footL', 0.080, 0.058], ['shinR', 'footR', 0.080, 0.058],
  ['thighL', 'thighR', 0.112, 0.112], ['hips', 'chest', 0.135, 0.15]];
const ARMS = [['foreArmL', 'handL', 0.045, 0.045, -1, 0.55], ['foreArmR', 'handR', 0.045, 0.045, -1, 0.35]];

export function createCloth(body, spec) {
  if (!spec?.bones?.length || spec.bones.length !== spec.cols * spec.rows) return null;
  const bones = spec.bones.map((n) => body.bones[n]), anchor = body.bones[spec.anchor ?? 'hips'];
  if (!anchor || bones.some((b) => !b)) return null;
  const { cols, rows } = spec, N = cols * rows, closed = !!spec.closed, tpl = body.tpl;
  const o = { stiff: 1.2, bend: 0.35, damp: 0.6, drag: 1.1, wind: 1, thickness: 0.012, inertia: 0.6, ...spec };
  const restAt = (name) => { const v = new THREE.Vector3(); let n = tpl.joints[name]; while (n && n !== tpl.scene) { v.add(n.position); n = n.parent; } return v; };
  const home = restAt(anchor.name), size = restAt('hips').y / 0.95;
  const [cut, cutRow] = o.slit ?? [-1, 0];
  const at = (c, r) => r * cols + c, cuts = (c, d, r) => r >= cutRow && (d > 0 ? c < cut && c + d >= cut : c >= cut && c + d < cut);
  /** Column `d` further, or -1 where the cloth ends. */
  const side = (c, d, r) => (cut >= 0 && cuts(c, d, r) ? -1 : closed ? (c + d + cols) % cols : c + d < 0 || c + d >= cols ? -1 : c + d);

  // ── what was sewn: positions relative to the anchor, tangents, constraints
  const R = new Float32Array(N * 3), out = new Float32Array(N * 3), base = new Float32Array(N * 9), offset = new Float32Array(N * 3);
  spec.bones.forEach((n, i) => {
    const v = restAt(n), p = bones[i].parent === anchor ? home : restAt(bones[i].parent.name);
    offset.set([v.x - p.x, v.y - p.y, v.z - p.z], i * 3); v.sub(home); R.set([v.x, v.y, v.z], i * 3);
  });
  const mid = new THREE.Vector3();
  for (let i = 0; i < N; i++) mid.add(_v.set(R[i * 3], 0, R[i * 3 + 2]));
  mid.multiplyScalar(1 / N);
  if (closed || (R[0] - R[(cols - 1) * 3]) ** 2 < 0.1) mid.set(0, 0, 0);           // a skirt runs around the body; a cloak hangs on one side of it
  const U = new THREE.Vector3(), W = new THREE.Vector3(), M3 = new THREE.Matrix3(), flip = { s: 1 };
  function tangents(P, i, c, r) {
    const a = side(c, -1, r), b = side(c, 1, r), l = a < 0 ? i : at(a, r), m = b < 0 ? i : at(b, r), u = r ? i - cols : i, d = r < rows - 1 ? i + cols : i;
    U.set(P[m * 3] - P[l * 3], P[m * 3 + 1] - P[l * 3 + 1], P[m * 3 + 2] - P[l * 3 + 2]);
    W.set(P[d * 3] - P[u * 3], P[d * 3 + 1] - P[u * 3 + 1], P[d * 3 + 2] - P[u * 3 + 2]);
  }
  for (let r = 0, i = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
    _v.set(R[i * 3] - mid.x, 0, R[i * 3 + 2] - mid.z).normalize(); out.set([_v.x, 0, _v.z], i * 3);
    tangents(R, i, c, r);
    _n.crossVectors(U, W).normalize();
    if (!i) flip.s = _n.dot(_v) < 0 ? -1 : 1;
    _n.multiplyScalar(flip.s);
    M3.set(U.x, W.x, _n.x, U.y, W.y, _n.y, U.z, W.z, _n.z).invert();
    base.set(M3.elements, i * 9);
  }
  const A = [], B = [], L = [], KS = [], KC = [];                 // pairs: length, stiffness against stretching and against pushing together
  const join = (a, b, ks, kc) => { A.push(a); B.push(b); KS.push(ks); KC.push(kc); L.push(Math.hypot(R[a * 3] - R[b * 3], R[a * 3 + 1] - R[b * 3 + 1], R[a * 3 + 2] - R[b * 3 + 2])); };
  for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = at(c, r), e = side(c, 1, r), g = side(c, 2, r);
    join(i - cols, i, 1, 0.9);
    if (e >= 0) { join(i, at(e, r), 0.95, 0.10 + 0.25 * o.bend); join(i - cols, at(e, r), 0.30, 0.12); join(at(e, r - 1), i, 0.30, 0.12); }
    if (r > 1) join(i - 2 * cols, i, 0.1, 0.45 * o.bend);
    if (g >= 0) join(i, at(g, r), 0.05, 0.22 * o.bend);
  }
  const pairs = A.length, ia = Uint16Array.from(A), ib = Uint16Array.from(B), len = Float32Array.from(L), ks = Float32Array.from(KS), kc = Float32Array.from(KC);
  const tether = new Float32Array(N);
  for (let i = cols; i < N; i++) { const u = i - cols; tether[i] = tether[u] + Math.hypot(R[i * 3] - R[u * 3], R[i * 3 + 1] - R[u * 3 + 1], R[i * 3 + 2] - R[u * 3 + 2]); }
  const k1 = new Float32Array(pairs), k2 = new Float32Array(pairs), pull = new Float32Array(rows);

  // ── moving parts
  const P = new Float32Array(N * 3), Q = new Float32Array(N * 3), S = new Float32Array(N * 3), F0 = new Float32Array(N * 3), F1 = new Float32Array(N * 3), D = new Float32Array(N * 3), hit = new Uint8Array(N);
  const scaled = (list) => list.map((l) => [l[0], l[1], l[2] * size, l[3] * size, l[4], l[5]]);
  const limbs = [...(o.capsules ?? scaled(LIMBS)), ...scaled(ARMS)].map(([a, b, ra, rb, sd = 1, reach = 0]) => ({ a: body.bones[a], b: body.bones[b], ra: ra + o.thickness, rb: rb + o.thickness, sd, reach, p: new Float32Array(12), now: new Float32Array(6) })).filter((l) => l.a && l.b);
  // at rest no limb is thicker than the room the cloth was sewn with, else it would stand off the body all the time; a leg that is swung out gets its full size back on that side
  for (const l of limbs) {
    l.fa = l.ra; l.fb = l.rb;
    if (l.sd < 0) continue;
    const a = restAt(l.a.name).sub(home), b = restAt(l.b.name).sub(home), d = b.clone().sub(a), dd = d.lengthSq() + 1e-9;
    for (let i = 0; i < N * 3; i += 3) {
      const t = clamp(_v.set(R[i], R[i + 1], R[i + 2]).sub(a).dot(d) / dd, 0, 1), room = _v.set(R[i], R[i + 1], R[i + 2]).sub(a).addScaledVector(d, -t).length() + 0.002;
      if (l.ra + (l.rb - l.ra) * t > room) { if (t < 0.5) l.ra = (room - l.rb * t) / (1 - t); else l.rb = (room - l.ra * (1 - t)) / t; }
    }
    l.ra = Math.max(l.ra, 0.03 * size); l.rb = Math.max(l.rb, 0.03 * size); if (/^thigh/.test(l.a.name) && /^shin/.test(l.b.name)) { l.way = d.normalize(); l.gone = [0, 0, 0]; }
  }
  const last = new THREE.Matrix4(), ground = new THREE.Vector4(0, 1, 0, -1e3), gust = Math.random() * 20;
  let ready = false, asleep = false, held = false, time = 0, stepK = 0, tumbled = false, rescue = 0;

  /** World matrices of the bones that matter, without touching the rest of the scene. */
  function pose() {
    anchor.updateWorldMatrix(true, false);
    for (const l of limbs) { l.a.updateWorldMatrix(true, false); l.b.updateWorldMatrix(true, false); }
  }
  function targets(T) {
    const e = anchor.matrixWorld.elements;
    for (let i = 0; i < N * 3; i += 3) {
      const x = R[i], y = R[i + 1], z = R[i + 2];
      T[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; T[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; T[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
  }
  function reset() {
    pose(); targets(F1); P.set(F1); F0.set(F1); S.fill(0);
    for (const l of limbs) { limbEnds(l, true); for (let j = 0; j < 6; j++) l.now[j] = l.p[j + 6]; }
    if (closed) upright();
    last.copy(anchor.matrixWorld); ready = true;
  }
  function limbEnds(l, both) {
    const e = l.a.matrixWorld.elements, f = l.b.matrixWorld.elements, p = l.p;
    for (let k = 0; k < 3; k++) { p[k] = p[k + 6]; p[k + 3] = p[k + 9]; p[k + 6] = e[12 + k]; p[k + 9] = f[12 + k] + (f[12 + k] - e[12 + k]) * l.reach; }
    if (both) for (let k = 0; k < 6; k++) p[k] = p[k + 6];
    if (l.way) {
      _w.copy(l.way).transformDirection(anchor.matrixWorld);                    // where the limb has gone from its rest, length 1 from about 35 degrees on
      const s = Math.hypot(f[12] - e[12], f[13] - e[13], f[14] - e[14]) + 1e-9;
      _v.set(f[12] - e[12], f[13] - e[13], f[14] - e[14]).multiplyScalar(1 / s).sub(_w).multiplyScalar(1.7).clampLength(0, 1).toArray(l.gone);
    }
  }

  /** Push the point (x, y, z) out of the limbs. Leaves the way in _n and returns its length, 0 = free. */
  function press(x, y, z, i) {
    if (rescue > 0) { _n.set(0, 0, 0); return 0; }
    let deep = 0, nx = 0, ny = 0, nz = 0;
    for (const l of limbs) {
      const a = l.now, dx = a[3] - a[0], dy = a[4] - a[1], dz = a[5] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
      const t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz + 1e-9), 0, 1);
      let r = l.ra + (l.rb - l.ra) * t;
      let ex = px - dx * t, ey = py - dy * t, ez = pz - dz * t;
      const q = ex * ex + ey * ey + ez * ez;
      if (l.gone) { const g = (ex * l.gone[0] + ey * l.gone[1] + ez * l.gone[2]) / Math.sqrt(q + 1e-9); if (g > 0) r += (l.fa + (l.fb - l.fa) * t - r) * g; }
      if (q >= r * r) continue;
      const d = Math.sqrt(q) + 1e-6, sink = r - d;
      if (sink <= deep) continue;
      deep = sink; ex /= d; ey /= d; ez /= d;
      const lean = (0.25 + 0.9 * sink / r) * l.sd;                 // the deeper it sits, the more it goes to the side of the body it was sewn on
      ex += D[i] * lean; ey += D[i + 1] * lean; ez += D[i + 2] * lean;
      const m = Math.hypot(ex, ey, ez) + 1e-6; nx = ex / m; ny = ey / m; nz = ez / m;
    }
    _n.set(nx, ny, nz);
    return deep;
  }

  /** The place outside of both legs next to a sewn place, seen from the axis of the body; into _n. */
  function around(x, y, z) {
    const e = anchor.matrixWorld.elements, ux = x - e[12], uz = z - e[14], l = Math.hypot(ux, uz) + 1e-6, dx = ux / l, dz = uz / l;
    let r = l;
    for (const q of limbs) {
      if (q.sd < 0) continue;
      const a = q.now, t = clamp((y - a[1]) / (Math.abs(a[4] - a[1]) > 1e-3 ? a[4] - a[1] : 1e-3), 0, 1), cx = a[0] + (a[3] - a[0]) * t - e[12], cz = a[2] + (a[5] - a[2]) * t - e[14];
      const along = cx * dx + cz * dz, off = cx * dz - cz * dx, w = Math.max(q.fa, q.fb) + 0.03;
      if (along > 0 && off * off < w * w) r = Math.max(r, along + Math.sqrt(w * w - off * off));
    }
    _n.set(e[12] + dx * r, y, e[14] + dz * r);
  }

  /** A skirt hangs down, however the pelvis is tipped: laid out along it, shins would stand outside from the first moment and stay there. */
  function upright() {
    const e = anchor.matrixWorld.elements, s = Math.hypot(e[0], e[1], e[2]);
    if (e[5] < 0.35 * s) return;                                              // lies or tumbles
    _w.set(e[4], e[5], e[6]).divideScalar(s); _tip.setFromUnitVectors(_w, UPWARD);
    for (let i = cols * 3, n = cols; i < N * 3; i += 3, n++) {                // each thread hangs from its place at the belt
      const a = (n % cols) * 3;
      _v.set(F1[i] - F1[a], F1[i + 1] - F1[a + 1], F1[i + 2] - F1[a + 2]).applyQuaternion(_tip);
      const y = Math.max(F1[a + 1] + _v.y, G.level?.heightAt ? G.level.heightAt(F1[a] + _v.x, F1[a + 2] + _v.z) + 0.012 : -1e9);
      around(F1[a] + _v.x, y, F1[a + 2] + _v.z); _n.toArray(P, i);
    }
  }

  function step(h, k, fine, wx, wy, wz) {
    const back = 1 - Math.exp(-16 * h), calm = Math.exp(-o.damp * h), air = 1 - Math.exp(-o.drag * h), lift = 1 - Math.exp(-o.drag * 2.6 * h);
    for (let i = cols * 3, n = cols; i < N * 3; i += 3, n++) {
      let vx = S[i], vy = S[i + 1] - GRAVITY * h, vz = S[i + 2];
      let rx = wx - vx, ry = wy - vy, rz = wz - vz;
      const s = (rx * D[i] + ry * D[i + 1] + rz * D[i + 2]) * lift;           // broadside the air takes hold, edge-on it slips by
      vx = (vx + rx * air * 0.35 + D[i] * s) * calm; vy = (vy + ry * air * 0.35 + D[i + 1] * s) * calm; vz = (vz + rz * air * 0.35 + D[i + 2] * s) * calm;
      const v = Math.hypot(vx, vy, vz);
      if (v > TOP_SPEED) { const q = TOP_SPEED / v; vx *= q; vy *= q; vz *= q; }
      Q[i] = P[i]; Q[i + 1] = P[i + 1]; Q[i + 2] = P[i + 2];
      const y = rescue > 0 ? Math.max(pull[(n / cols) | 0], back) : pull[(n / cols) | 0], tx = F0[i] + (F1[i] - F0[i]) * k, ty = F0[i + 1] + (F1[i + 1] - F0[i + 1]) * k, tz = F0[i + 2] + (F1[i + 2] - F0[i + 2]) * k;
      P[i] += vx * h; P[i + 1] += vy * h; P[i + 2] += vz * h;
      if (rescue > 0) { around(tx, ty, tz); P[i] += (_n.x - P[i]) * y; P[i + 1] += (ty - P[i + 1]) * y; P[i + 2] += (_n.z - P[i + 2]) * y; hit[n] = 1; continue; }
      P[i] += (tx - P[i]) * y; P[i + 1] += (ty - P[i + 1]) * y; P[i + 2] += (tz - P[i + 2]) * y;
      hit[n] = 0;
    }
    for (let i = 0; i < cols * 3; i++) P[i] = F0[i] + (F1[i] - F0[i]) * k;
    for (const l of limbs) for (let j = 0; j < 6; j++) l.now[j] = l.p[j] + (l.p[j + 6] - l.p[j]) * k;
    for (let round = 0; round < (fine ? 2 : 1); round++) {
      for (let q = 0; q < pairs; q++) {
        const a = ia[q] * 3, b = ib[q] * 3, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-7;
        const diff = d - len[q] * scale, s = diff > 0 ? k1[q] : k2[q], wa = a < cols * 3 ? 0 : 1, m = (diff / d) * s / (wa + 1);
        if (wa) { P[a] += dx * m; P[a + 1] += dy * m; P[a + 2] += dz * m; }
        P[b] -= dx * m; P[b + 1] -= dy * m; P[b + 2] -= dz * m;
      }
      // nothing is longer than it was cut, however hard it is pulled
      for (let i = cols * 3, n = cols; i < N * 3; i += 3, n++) {
        const a = (n % cols) * 3, dx = P[i] - P[a], dy = P[i + 1] - P[a + 1], dz = P[i + 2] - P[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), most = tether[n] * scale * 1.015;
        if (d > most) { const s = most / d; P[i] = P[a] + dx * s; P[i + 1] = P[a + 1] + dy * s; P[i + 2] = P[a + 2] + dz * s; }
      }
      for (let i = cols * 3, n = cols; i < N * 3; i += 3, n++) {
        const deep = press(P[i], P[i + 1], P[i + 2], i);
        if (deep) { P[i] += _n.x * deep; P[i + 1] += _n.y * deep; P[i + 2] += _n.z * deep; hit[n] = 1; }
        const g = P[i] * ground.x + P[i + 1] * ground.y + P[i + 2] * ground.z - ground.w;
        if (g < 0.012) { const u = 0.012 - g; P[i] += ground.x * u; P[i + 1] += ground.y * u; P[i + 2] += ground.z * u; hit[n] = 2; }
      }
      // between the belt and the first free row, where a raised thigh is thickest
      for (let c = 0; c < cols; c++) for (let s = 0.5; s < 0.9; s += 0.25) {
        const a = c * 3, b = a + cols * 3, deep = press(P[a] + (P[b] - P[a]) * s, P[a + 1] + (P[b + 1] - P[a + 1]) * s, P[a + 2] + (P[b + 2] - P[a + 2]) * s, b);
        if (deep) { const m = Math.min(deep, 0.03); P[b] += _n.x * m; P[b + 1] += _n.y * m; P[b + 2] += _n.z * m; hit[cols + c] ||= 1; }
      }
      // the cloth between the joints: middles of the meshes and of their lower edges, so no knee slips through
      for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) {
        const o1 = side(c, 1, r);
        if (o1 < 0) continue;
        const a = at(c, r - 1) * 3, b = at(o1, r - 1) * 3, d = at(c, r) * 3, e = at(o1, r) * 3;
        let deep = press((P[d] + P[e]) / 2, (P[d + 1] + P[e + 1]) / 2, (P[d + 2] + P[e + 2]) / 2, d);
        if (deep) for (let j = 0, q = d; j < 2; j++, q = e) { P[q] += _n.x * deep; P[q + 1] += _n.y * deep; P[q + 2] += _n.z * deep; hit[q / 3] ||= 1; }
        if (!fine) continue;
        deep = press((P[a] + P[b] + P[d] + P[e]) / 4, (P[a + 1] + P[b + 1] + P[d + 1] + P[e + 1]) / 4, (P[a + 2] + P[b + 2] + P[d + 2] + P[e + 2]) / 4, d);
        if (deep) {
          const top = r > 1 ? deep : 0, low = r > 1 ? deep : deep * 2;
          if (top) for (let j = 0, q = a; j < 2; j++, q = b) { P[q] += _n.x * top; P[q + 1] += _n.y * top; P[q + 2] += _n.z * top; }
          for (let j = 0, q = d; j < 2; j++, q = e) { P[q] += _n.x * low; P[q + 1] += _n.y * low; P[q + 2] += _n.z * low; hit[q / 3] ||= 1; }
        }
      }
    }
    for (let i = cols * 3, n = cols; i < N * 3; i += 3, n++) {
      const f = hit[n] === 2 ? 0.75 : hit[n] ? 0.93 : 1;                     // wool rubs on wool, more on the ground
      S[i] = (P[i] - Q[i]) / h * f; S[i + 1] = (P[i + 1] - Q[i + 1]) / h * f; S[i + 2] = (P[i + 2] - Q[i + 2]) / h * f;
    }
  }

  let scale = 1;
  const api = {
    spec: o, bones, points: P, get awake() { return ready && !asleep; }, reset,

    /** Joints back to their place in the anchor (old springs take over, or the figure is put away). */
    release() {
      ready = false;
      if (!held) return;
      held = false;
      bones.forEach((b, i) => { b.matrixAutoUpdate = true; b.position.fromArray(offset, i * 3); b.quaternion.identity(); b.scale.set(1, 1, 1); });
    },

    update(dt) {
      const level = clamp(feature('cloth') ?? 1, 0, 2) | 0;
      if (!level) { api.release(); return false; }
      const cam = G.camera, g = body.character.group.position;
      if (cam && (cam.position.x - g.x) ** 2 + (cam.position.y - g.y) ** 2 + (cam.position.z - g.z) ** 2 > FAR * FAR) { asleep = true; return true; }
      if (!(dt > 0) && ready && !asleep) return true;                         // time stands still
      if (!ready || asleep) { asleep = false; reset(); dt = Math.max(dt, 1 / 60); time += dt; }
      pose();
      const e = anchor.matrixWorld.elements, z = last.elements;
      scale = Math.hypot(e[0], e[1], e[2]);
      const jx = e[12] - z[12], jy = e[13] - z[13], jz = e[14] - z[14], way = Math.hypot(jx, jy, jz);
      if (way > 0.5 + 14 * dt) {                                              // set down somewhere else: the cloth comes along as it hangs
        _m.copy(anchor.matrixWorld).multiply(_inv.copy(last).invert());
        for (let i = 0; i < N * 3; i += 3) {
          _v.fromArray(P, i).applyMatrix4(_m).toArray(P, i); _v.fromArray(F1, i).applyMatrix4(_m).toArray(F1, i);
        }
        S.fill(0);
        for (const l of limbs) limbEnds(l, true);
      } else if (o.inertia < 1) {                                             // the air moves a little with the figure, else every run would be a storm
        const c = 1 - o.inertia;
        for (let i = 0; i < N * 3; i += 3) { P[i] += jx * c; P[i + 1] += jy * c; P[i + 2] += jz * c; F1[i] += jx * c; F1[i + 1] += jy * c; F1[i + 2] += jz * c; }
        for (const l of limbs) for (let k = 0; k < 6; k++) l.p[k + 6] += [jx, jy, jz][k % 3] * c;
      }
      // after a somersault the legs may stick out through the cloth: for a moment it lets them pass and falls back to where it was sewn
      if (e[5] < 0.35 * scale) tumbled = true; else if (tumbled && e[5] > UP * scale) { tumbled = false; rescue = LONG; }
      last.copy(anchor.matrixWorld);
      F0.set(F1); targets(F1);
      for (const l of limbs) limbEnds(l, way > 0.5 + 14 * dt);
      // the ground below, as a plane
      const land = G.level;
      if (land?.heightAt) { land.normalAt?.(g.x, g.z, _w) ?? _w.set(0, 1, 0); if (!(_w.y > 0.2)) _w.set(0, 1, 0); ground.set(_w.x, _w.y, _w.z, _w.x * g.x + _w.y * land.heightAt(g.x, g.z) + _w.z * g.z); } else ground.set(0, 1, 0, g.y);
      // directions of the cloth: which way it faces, seen from the body
      for (let r = 1, i = cols; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
        tangents(P, i, c, r); _n.crossVectors(U, W).multiplyScalar(flip.s).normalize();
        const j = i * 3; _w.set(out[j], 0, out[j + 2]).transformDirection(anchor.matrixWorld);
        if (_n.dot(_w) < 0) _n.lerp(_w, 0.8).normalize();
        _n.toArray(D, j);
      }
      time += dt;
      const t = time + gust, blow = (0.55 + 0.35 * Math.sin(t * 0.61) + 0.3 * Math.sin(t * 1.73 + 1.1)) * o.wind;
      const steps = clamp(Math.ceil(dt / STEP[level] - 0.05), 1, MOST[level]), h = Math.min(dt / steps, 1 / 60);
      if (h !== stepK) {                                                      // stiffness per second, not per step
        stepK = h;
        const rel = h * 150;
        for (let q = 0; q < pairs; q++) { k1[q] = 1 - (1 - Math.min(ks[q], 0.98)) ** rel; k2[q] = 1 - (1 - Math.min(kc[q], 0.98)) ** rel; }
        for (let r = 1; r < rows; r++) pull[r] = 1 - Math.exp(-o.stiff * h * (r === 1 ? 14 : 5 * (1 - (r - 1) / (rows - 1)) ** 2 + 0.35));
      }
      if (!closed) {                                                          // whoever bends down has the weight of the cloak on his back: its shape is only sewn for somebody who stands
        const lean = clamp((e[5] / scale - 0.78) / 0.19, 0, 1);
        for (let r = 1; r < rows; r++) pull[r] = 1 - Math.exp(-o.stiff * h * (r === 1 ? 14 * (0.25 + 0.75 * lean) : (5 * (1 - (r - 1) / (rows - 1)) ** 2 + 0.35) * lean));
      }
      for (let s = 1; s <= steps; s++) step(h, s / steps, level > 1, 0.75 * blow, 0.05 * blow * Math.sin(t * 2.3), (-0.44 + 0.25 * Math.sin(t * 0.9)) * blow);
      if (!(Math.abs(P[N * 3 - 1]) < 1e6)) { ready = false; reset(); }        // never let a broken number live on
      rescue = Math.max(0, rescue - dt);
      api.write();
      return true;
    },

    /** Joint matrices from the points: place, and how the cloth around it is turned, pulled and pushed together. */
    write() {
      held = true;
      for (let r = 0, i = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) {
        const b = bones[i], j = i * 9, k = i * 3;
        b.matrixAutoUpdate = false;
        if (i === 0 || b.parent !== bones[i - 1].parent) { b.parent.updateWorldMatrix(true, false); _inv.copy(b.parent.matrixWorld).invert(); }
        if (!r) { b.matrix.makeTranslation(offset[k], offset[k + 1], offset[k + 2]); continue; }
        tangents(P, i, c, r);
        _n.crossVectors(U, W); const a = _n.length();
        const wide = U.length(), rest = restWide[i] * scale, tight = clamp(wide / rest, 0.55, 1.35);
        if (wide / rest > 1.12) U.multiplyScalar(1.12 * rest / wide);
        _n.multiplyScalar(flip.s * clamp(1 + (1 - tight) * 1.6, 0.6, 1.6) * scale / (a + 1e-9));
        // [U W N] * inverse of the same at rest
        const q = base, m0 = q[j], m1 = q[j + 1], m2 = q[j + 2], m3 = q[j + 3], m4 = q[j + 4], m5 = q[j + 5], m6 = q[j + 6], m7 = q[j + 7], m8 = q[j + 8];
        _m.set(U.x * m0 + W.x * m1 + _n.x * m2, U.x * m3 + W.x * m4 + _n.x * m5, U.x * m6 + W.x * m7 + _n.x * m8, P[k],
          U.y * m0 + W.y * m1 + _n.y * m2, U.y * m3 + W.y * m4 + _n.y * m5, U.y * m6 + W.y * m7 + _n.y * m8, P[k + 1],
          U.z * m0 + W.z * m1 + _n.z * m2, U.z * m3 + W.z * m4 + _n.z * m5, U.z * m6 + W.z * m7 + _n.z * m8, P[k + 2], 0, 0, 0, 1);
        b.matrix.multiplyMatrices(_inv, _m);
        b.matrixWorldNeedsUpdate = true;
      }
    },
  };
  const off = onTier(() => { if (!feature('cloth')) api.release(); });
  api.dispose = off;
  const restWide = new Float32Array(N);
  for (let r = 0, i = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) { tangents(R, i, c, r); restWide[i] = U.length(); }
  return api;
}
