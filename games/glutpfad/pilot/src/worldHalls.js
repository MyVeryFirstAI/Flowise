// The halls of Tiefenhall: which part of the mine was built and not only dug, how high its vault goes, and where the piers of its arcades
// stand. Everything stands behind the last step anybody can take (edge > 1.05), or hangs higher than a head.
//   HALLS, hallAt(x, z) → { k: 0 raw rock … 1 hall, h: the hall }      vaultOver(x, z, s, raw) → height of the roof that is seen
//   arcades(cave) → [{ hall, from, to, len, yaw, mid, bend }]  one per bay; piersOf(bays), ribsOf(cave, pier)
import { clamp01, smooth } from './worldScatter.js';

/** line: middle of the hall, r: how far it reaches, L: metres from the wall to the crown of the vault, spring: height of the cornice, top: of the crown. */
export const HALLS = [
  { name: 'mund', line: [[150, 24], [150, 58]], r: 13, L: 9.5, spring: 7.0, top: 13.5 },
  { name: 'schmelze', line: [[200, 170], [200, 174]], r: 27, L: 18, spring: 9.2, top: 23 },
  { name: 'tor', line: [[197, 188], [195, 203]], r: 13, L: 9.5, spring: 9.2, top: 15 },
  { name: 'kaue', line: [[194, 209], [190, 226], [178, 244], [165, 262], [150, 278], [136, 292], [126, 301]], r: 19, L: 10.5, spring: 6.9, top: 14.5 },
  { name: 'kammer', line: [[112, 317]], r: 18, L: 12, spring: 5.9, top: 11 },
  { name: 'halle', line: [[160, 453], [152, 474], [150, 490]], r: 33, L: 22, spring: 9.8, top: 28 },
  { name: 'halle2', line: [[164, 508], [168, 525]], r: 14, L: 12, spring: 9.8, top: 17 },
];
/** Cross walls with a gate in them: the vault comes down to them. */
export const GATES = [[[174, 206], [216, 206], 9.6], [[144, 443.5], [178, 452.5], 8.5]];
export const PIER = 2.62, BAY = 5.2, HIGH = 8.74;              // metres beyond the edge where the piers stand; the arcade as it was modelled

const toLine = (x, z, l) => { if (l.length < 2) return Math.hypot(x - l[0][0], z - l[0][1]); let d = 1e9; for (let i = 1; i < l.length; i++) { const [a, b] = l[i - 1], ex = l[i][0] - a, ez = l[i][1] - b, t = clamp01(((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez)); d = Math.min(d, Math.hypot(x - a - ex * t, z - b - ez * t)); } return d; };
export function hallAt(x, z) {
  let k = 0, h = null; for (const e of HALLS) { const q = smooth(e.r + 2.5, e.r - 1.5, toLine(x, z, e.line)); if (q > k) { k = q; h = e; } }
  return { k, h };
}
/** Nobody looks over a gate: the camera stays under its lintel. */
export const underGate = (x, z) => (GATES.some(([a, b]) => toLine(x, z, [a, b]) < 8) ? 5.3 : 99);
/** Height of the vault over the floor, s metres from the edge (negative inside); where two halls meet they pass into each other. */
export function vaultOver(x, z, s, raw) {
  let sum = 0, y = 0, most = 0;
  for (const e of HALLS) { const q = smooth(e.r + 2.5, e.r - 1.5, toLine(x, z, e.line)); if (q <= 0) continue; const d = clamp01((PIER - s) / e.L); sum += q; most = Math.max(most, q); y += q * (e.spring + 0.25 + (e.top - e.spring) * Math.sqrt(1 - (1 - d) ** 2)); }
  if (!sum) return raw; y = raw + (y / sum - raw) * most;
  for (const [a, b, low] of GATES) y += (Math.min(y, low) - y) * smooth(7.5, 1.6, toLine(x, z, [a, b])); return y;
}

/** The line of the piers along every wall of the halls, cut into bays of about five metres. */
export function arcades(cave, size, free = () => true) {
  const [w, h] = size, at = (i, j) => cave.edge(i, j) - PIER, next = new Map(), pts = new Map(), out = [];
  const near = (x, z) => hallAt(x, z).k > 0.02;
  // marching squares, one metre a square; the hall lies on the left hand
  const F = new Float32Array((w + 1) * (h + 1)).fill(9); for (let j = 1; j < h; j++) for (let i = 1; i < w; i++) if (near(i, j)) F[j * (w + 1) + i] = at(i, j);
  const cut = (i, j, a, b, c, d) => { const p = F[(j + b) * (w + 1) + i + a], q = F[(j + d) * (w + 1) + i + c], t = p / (p - q), x = i + a + (c - a) * t, z = j + b + (d - b) * t, key = `${2 * i + a + c},${2 * j + b + d}`; pts.set(key, [x, z]); return key; };
  const SIDE = [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]];
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const v = [F[j * (w + 1) + i], F[j * (w + 1) + i + 1], F[(j + 1) * (w + 1) + i + 1], F[(j + 1) * (w + 1) + i]]; if (v.some((q) => q === 9)) continue;
    const enter = [], leave = []; for (let q = 0; q < 4; q++) { const a = v[q] < 0, b = v[(q + 1) % 4] < 0; if (a !== b) (a ? leave : enter).push(cut(i, j, ...SIDE[q])); }
    for (let q = 0; q < Math.min(enter.length, leave.length); q++) next.set(leave[q], enter[q]);
  }
  const starts = new Set(next.keys()); for (const v of next.values()) starts.delete(v);
  const seen = new Set();
  for (const first of [...starts, ...next.keys()]) {
    if (seen.has(first)) continue; const line = []; let k = first; while (k && !seen.has(k)) { seen.add(k); line.push(pts.get(k)); k = next.get(k); }
    if (line.length < 7) continue;
    // calm the line, keep it out of the way of feet
    let p = line; for (let turn = 0; turn < 10; turn++) p = p.map((q, i) => { if (!i || i === p.length - 1) return q; const x = (p[i - 1][0] + p[i + 1][0] + 2 * q[0]) / 4, z = (p[i - 1][1] + p[i + 1][1] + 2 * q[1]) / 4; return cave.edge(x, z) > PIER - 0.55 ? [x, z] : q; });
    const run = [0]; for (let i = 1; i < p.length; i++) run.push(run[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const total = run[run.length - 1], n = Math.max(1, Math.round(total / BAY)); let i = 0;
    const spot = (d) => { i = 0; while (i < p.length - 2 && run[i + 1] < d) i++; const t = clamp01((d - run[i]) / (run[i + 1] - run[i] || 1)); return [p[i][0] + (p[i + 1][0] - p[i][0]) * t, p[i][1] + (p[i + 1][1] - p[i][1]) * t]; };
    const posts = Array.from({ length: n + 1 }, (_, q) => spot(total * q / n)); let last = null;
    for (let q = 0; q < n; q++) {
      const a = posts[q], b = posts[q + 1], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], { k: on, h: hall } = hallAt(...mid); if (on < 0.55 || !free(...a) || !free(...b) || !free(...mid)) { last = null; continue; }
      let yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); const nx = Math.sin(yaw), nz = Math.cos(yaw); if (cave.edge(mid[0] + nx * 2, mid[1] + nz * 2) > cave.edge(mid[0] - nx * 2, mid[1] - nz * 2)) yaw += Math.PI;      // it looks into the hall
      const e = { hall, from: a, to: b, mid, len: Math.hypot(b[0] - a[0], b[1] - a[1]), yaw, first: !last }; out.push(e); last = e;
    }
  }
  return out;
}
/** The piers between the bays, each once: { x, z, yaw, hall }. */
export function piersOf(bays) {
  const out = []; for (const b of bays) for (const [x, z] of [b.from, b.to]) { const was = out.find((o) => Math.hypot(o.x - x, o.z - z) < 1.2); if (was) { was.sx += Math.sin(b.yaw); was.sz += Math.cos(b.yaw); } else out.push({ x, z, hall: b.hall, sx: Math.sin(b.yaw), sz: Math.cos(b.yaw) }); }
  for (const o of out) o.yaw = Math.atan2(o.sx, o.sz); return out;
}
/** Stones of the rib over a pier: they follow the vault inwards until the wall on the other side comes nearer again. → [{ x, y, z, yaw, pitch, up }] */
export function ribOf(cave, pier, H) {
  const out = [], dx = Math.sin(pier.yaw), dz = Math.cos(pier.yaw), roof = (d) => cave.roofAt(pier.x + dx * d, pier.z + dz * d) + 0.1; let d = -0.15, was = cave.edge(pier.x, pier.z), far = 0;
  const floor = H(pier.x, pier.z);
  while (d < pier.hall.L * 1.15 && out.length < 40) {
    let e = 0.95; for (let q = 0; q < 3; q++) e = Math.max(0.16, e * 1.0 / Math.max(0.3, Math.hypot(e, roof(d + e) - roof(d))));      // a metre along the vault
    const y0 = roof(d), y1 = roof(d + e), m = d + e / 2, x = pier.x + dx * m, z = pier.z + dz * m, s = cave.edge(x, z); if (s > was + 0.05 && ++far > 1) break; was = s;
    out.push({ x, y: (y0 + y1) / 2, z, yaw: pier.yaw, pitch: -Math.atan2(y1 - y0, e), long: Math.hypot(e, y1 - y0), over: (y0 + y1) / 2 - floor }); d += e;
  }
  return out;
}
