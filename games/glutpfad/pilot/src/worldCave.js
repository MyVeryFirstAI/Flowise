// The shape of a mine around the height field of a level: hewn walls, rock ceilings and the floor between them, made while the
// level loads. The ground people walk on is the level's own to the millimetre; walls stand behind the last step that is possible, and
// the ceiling that stops the camera (terrain.ceiling) is always a hand lower than the one that is seen.
//   const cave = planCave(level, { rooms, tunnel, mouths, shaft, hall, vault, mark })      rooms: [[x, z, r, height]…]
//   hall(x, z) 0…1: built, not only dug: walls stand further back (behind the arcade, worldHalls.js), the roof is `vault`; mark(x, z, s) → two
//   numbers 0…1 for the floor (ballast, slabs); low(x, z): the camera must not climb higher here
//   cave.shell(chunk), cave.floor(chunk) → geometry arrays · cave.look(x, z) → what can be seen from there: cave.sees(x, z, r)
import { clamp01, noise, smooth } from './worldScatter.js';

const lattice = (x, y, z, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 1103515245) ^ Math.imul(z, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise3(x, y, z, s) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h);
  const at = (b, c) => { const p = lattice(i, j + b, k + c, s); return p + (lattice(i + 1, j + b, k + c, s) - p) * u; };
  const a = at(0, 0), b = at(1, 0), c = at(0, 1), d = at(1, 1), e = a + (b - a) * v;
  return e + (c + (d - c) * v - e) * w;
}

export const CHUNK = 24;                                     // metres: pieces that are drawn or not
const WALL = 2.35, SAFE = 0.30, STEP = 0.75, SEE = 4;         // where walls begin (metres beyond the edge), hand between the two ceilings, size of the net, cells of the view

export function planCave(level, { rooms, tunnel = 5.8, mouths = [], shaft = null, hall = () => 0, low = () => 99, vault = null, mark = () => [0, 0] }) {
  const T = level.terrain, { nx, nz, cell, heights: H, edge: E } = T, n = nx * nz;
  // the floor goes on under the walls as it was in front of them, and out through the mouths
  const out = (x, z) => { let d = 99; for (const [ax, az, bx, bz, w] of mouths) { const ex = bx - ax, ez = bz - az, t = clamp01(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)); d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t) - w); } return d; };
  const F = new Float32Array(n), known = new Uint8Array(n), want = [];
  for (let i = 0; i < n; i++) { if (E[i] <= 1.05) { F[i] = H[i]; known[i] = 1; } else if (E[i] < 9 || out(i % nx * cell, Math.floor(i / nx) * cell) < 5) want.push(i); }
  for (let left = want, turn = 0; left.length && turn < 40; turn++) {
    const next = [], found = [];
    for (const i of left) {
      const x = i % nx, z = (i - x) / nx; let s = 0, k = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const u = x + a, v = z + b, q = v * nx + u; if (u < 0 || v < 0 || u >= nx || v >= nz || !known[q]) continue; s += F[q]; k++; }
      if (k) found.push([i, s / k]); else next.push(i);
    }
    for (const [i, y] of found) { F[i] = y; known[i] = 1; }
    left = next;
  }
  const mean = (data, x, z) => {
    const gx = Math.min(nx - 1.001, Math.max(0, x / cell)), gz = Math.min(nz - 1.001, Math.max(0, z / cell)), i = gx | 0, j = gz | 0, f = gx - i, g = gz - j, q = j * nx + i;
    return (data[q] * (1 - f) + data[q + 1] * f) * (1 - g) + (data[q + nx] * (1 - f) + data[q + nx + 1] * f) * g;
  };
  const edge = (x, z) => Math.min(T.edgeAt(x, z), out(x, z));
  const floorAt = (x, z) => (T.edgeAt(x, z) < 0.2 ? T.heightAt(x, z) : mean(F, x, z) + 0.30 * smooth(1.0, 2.6, edge(x, z)) * noise(x * 0.7, z * 0.7, 3));
  // how high it is: every room vaults up, the walls lean in
  const high = (x, z, s) => {
    let h = tunnel; for (const [a, b, r, y] of rooms) { const k = smooth(r + 3, r * 0.45, Math.hypot(x - a, z - b)); if (y > tunnel) h = Math.max(h, tunnel + (y - tunnel) * k); }
    for (const [a, b, r, y] of rooms) if (y <= tunnel) h += (y - h) * smooth(r + 4, r, Math.hypot(x - a, z - b));      // and low places
    return h * (1 - 0.32 * smooth(-3.2, 2.4, s));
  };
  const K = new Float32Array(n), R = new Float32Array(n), BACK = 2.1, LOW = 14;                 // hall or not; the roof that is seen (the camera stops earlier, at LOW)
  const was = T.ceiling ? T.ceiling.slice() : null, C = T.ceiling ?? new Float32Array(n).fill(99);
  for (let i = 0; i < n; i++) { const x = i % nx * cell, z = Math.floor(i / nx) * cell, s = Math.min(E[i], out(x, z)); if (s > 10) { C[i] = R[i] = H[i] - 4; continue; } K[i] = hall(x, z); const raw = high(x, z, s), y = vault && K[i] > 0 ? vault(x, z, s, raw) : raw; R[i] = F[i] + y; C[i] = F[i] + Math.min(y, Math.max(LOW, raw), low(x, z)); }
  if (shaft) for (let i = 0; i < n; i++) if (Math.hypot(i % nx * cell - shaft.x, Math.floor(i / nx) * cell - shaft.z) < shaft.r) { C[i] += 3; R[i] += 3; }
  const roofAt = (x, z) => mean(R, x, z), wallAt = (x, z) => WALL + BACK * mean(K, x, z);

  // ── what belongs to which piece
  const pieces = new Map(), reach = WALL + 2.2 + (vault ? BACK : 0);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = i * cell, z = j * cell; if (edge(x, z) < reach) for (const a of [-1, 1]) for (const b of [-1, 1]) { const u = Math.floor((x + a) / CHUNK), v = Math.floor((z + b) / CHUNK); pieces.set(`${u},${v}`, [u, v]); } }

  const field = (x, y, z, s, roof, wall) => {
    let a = roof + SAFE - y, b = wall - s; const rough = 1 - 0.62 * (wall - WALL) / BACK;
    if (shaft) { const d = shaft.r - Math.hypot(x - shaft.x, z - shaft.z); if (d > -2.5 && y < shaft.top) a = Math.max(a, d); }
    const k = 1.5, h = Math.max(k - Math.abs(a - b), 0) / k;
    let f = Math.min(a, b) - h * h * k * 0.25 + 0.36;
    if (Math.abs(f) < 1.9) {
      const lump = noise3(x / 2.7, y / 2.2, z / 2.7, 7), cut = Math.abs(noise3(x / 1.25 + 9, y / 1.05, z / 1.25, 8) - 0.5) * 2;       // broken faces with edges
      f += (lump * 0.95 + (1 - cut) * 0.42) * rough;
    }
    return f;
  };
  /** Walls and ceiling of one piece: a net of quads through the zero of the field. */
  function shell(cu, cv, step = STEP) {
    const m = Math.round(CHUNK / step) + 1, x0 = cu * CHUNK, z0 = cv * CHUNK, W = m + 2;       // one row more on every side for the slopes
    const sCol = new Float32Array(W * W), roof = new Float32Array(W * W), floor = new Float32Array(W * W), wall = new Float32Array(W * W); let lo = 1e9, hi = -1e9, any = false;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const x = x0 + (i - 1) * step, z = z0 + (j - 1) * step, q = j * W + i, s = edge(x, z); sCol[q] = s;
      if (s > reach + 0.8) continue;
      floor[q] = floorAt(x, z); roof[q] = roofAt(x, z); wall[q] = wallAt(x, z); any = true; lo = Math.min(lo, floor[q]); hi = Math.max(hi, roof[q]);
      if (shaft && Math.hypot(x - shaft.x, z - shaft.z) < shaft.r + 2) hi = Math.max(hi, shaft.top - 2.5);
    }
    if (!any) return null;
    lo = Math.floor((lo - 0.8) / step) * step; const L = Math.ceil((hi + 2.4 - lo) / step) + 1, D = new Float32Array(W * W * L).fill(-3), at = (i, j, k) => (k * W + j) * W + i;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const q = j * W + i; if (sCol[q] > reach + 0.8) continue;
      const x = x0 + (i - 1) * step, z = z0 + (j - 1) * step;
      for (let k = 0; k < L; k++) { const y = lo + k * step; if (y < floor[q] - 1.1) { D[at(i, j, k)] = NaN; continue; } D[at(i, j, k)] = field(x, y, z, sCol[q], roof[q], wall[q]); }
    }
    const idx = new Int32Array(W * W * L).fill(-1), pos = [], nor = [], kk = [], index = [];
    for (let k = 0; k < L - 1; k++) for (let j = 0; j < W - 1; j++) for (let i = 0; i < W - 1; i++) {
      let mask = 0, bad = false, sx = 0, sy = 0, sz = 0, c = 0; const v = [];
      for (let q = 0; q < 8; q++) { const d = D[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (d !== d) { bad = true; break; } v.push(d); if (d > 0) mask |= 1 << q; }
      if (bad || mask === 0 || mask === 255) continue;
      for (const [a, b] of EDGES) if ((v[a] > 0) !== (v[b] > 0)) { const t = v[a] / (v[a] - v[b]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sz += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sy += (a >> 2) + ((b >> 2) - (a >> 2)) * t; c++; }
      sx /= c; sy /= c; sz /= c;
      const gx = (v[1] - v[0]) * (1 - sz) * (1 - sy) + (v[3] - v[2]) * sz * (1 - sy) + (v[5] - v[4]) * (1 - sz) * sy + (v[7] - v[6]) * sz * sy;
      const gz = (v[2] - v[0]) * (1 - sx) * (1 - sy) + (v[3] - v[1]) * sx * (1 - sy) + (v[6] - v[4]) * (1 - sx) * sy + (v[7] - v[5]) * sx * sy;
      const gy = (v[4] - v[0]) * (1 - sx) * (1 - sz) + (v[5] - v[1]) * sx * (1 - sz) + (v[6] - v[2]) * (1 - sx) * sz + (v[7] - v[3]) * sx * sz, gl = Math.hypot(gx, gy, gz) || 1;
      const x = x0 + (i - 1 + sx) * step, y = lo + (k + sy) * step, z = z0 + (j - 1 + sz) * step, s = edge(x, z), over = y - floorAt(x, z), under = roofAt(x, z) + SAFE - y;
      const built = mean(K, x, z), deep = clamp01((Math.max(s - WALL - BACK * built, -under) + 0.15) / 1.1), dim = 1 - 0.80 * smooth(6.5, 21, over);      // light does not climb that high                          // how far the rock is hollowed here
      idx[at(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(gx / gl, gy / gl, gz / gl);
      kk.push(255 * (0.40 + 0.60 * smooth(-0.1, 1.2, over)) * (1 - 0.42 * deep) * dim, Math.min(255, Math.max(0, over * 16)), Math.min(255, Math.max(0, (under + 2) * 25)), 255 * built);
    }
    // a face for every edge of the lattice that the surface cuts; the last row belongs to the neighbour
    for (let k = 0; k < L - 1; k++) for (let j = 1; j < W - 1; j++) for (let i = 1; i < W - 1; i++) {
      const d = D[at(i, j, k)]; if (d !== d) continue;
      for (let ax = 0; ax < 3; ax++) {
        const e = D[ax === 0 ? at(i + 1, j, k) : ax === 1 ? at(i, j + 1, k) : at(i, j, k + 1)]; if (e !== e || (d > 0) === (e > 0)) continue;
        if (i > m - 1 || j > m - 1 || (ax !== 2 && k < 1)) continue;
        if (ax === 2 && k < 0) continue;
        const [a, b, c, f] = ax === 0 ? [idx[at(i, j, k)], idx[at(i, j - 1, k)], idx[at(i, j - 1, k - 1)], idx[at(i, j, k - 1)]] : ax === 1 ? [idx[at(i, j, k)], idx[at(i, j, k - 1)], idx[at(i - 1, j, k - 1)], idx[at(i - 1, j, k)]] : [idx[at(i, j, k)], idx[at(i - 1, j, k)], idx[at(i - 1, j - 1, k)], idx[at(i, j - 1, k)]];
        if (a < 0 || b < 0 || c < 0 || f < 0) continue;
        if (d > 0) index.push(a, b, c, a, c, f); else index.push(a, c, b, a, f, c);
      }
    }
    return index.length ? { pos: new Float32Array(pos), nor: new Float32Array(nor), k: Uint8Array.from(kk), index: new Uint32Array(index) } : null;
  }
  /** Ground of one piece, a point every metre, on the same slopes the feet use. */
  function floorOf(cu, cv) {
    const m = CHUNK + 1, x0 = cu * CHUNK, z0 = cv * CHUNK, pos = [], nor = [], kk = [], index = [], idx = new Int32Array(m * m).fill(-1);
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      const x = x0 + i, z = z0 + j, s = edge(x, z); if (s > reach + 1.6) continue;
      const y = floorAt(x, z), gx = floorAt(x + 1, z) - floorAt(x - 1, z), gz = floorAt(x, z + 1) - floorAt(x, z - 1), l = Math.hypot(gx, 2, gz);
      idx[j * m + i] = pos.length / 3; pos.push(x, y, z); nor.push(-gx / l, 2 / l, -gz / l); const [bed, slab] = mark(x, z, s); kk.push(255 * (1 - 0.45 * smooth(-0.6, 2.6, s) * (1 - 0.6 * slab)), 0, 255 * (1 - bed), 255 * slab);
    }
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) { const a = idx[j * m + i], b = idx[j * m + i + 1], c = idx[(j + 1) * m + i], d = idx[(j + 1) * m + i + 1]; if (a < 0 || d < 0) continue; if (b >= 0) index.push(a, d, b); if (c >= 0) index.push(a, c, d); }
    return index.length ? { pos: new Float32Array(pos), nor: new Float32Array(nor), k: Uint8Array.from(kk), index: new Uint32Array(index) } : null;
  }

  // ── what one can see: rays through the plan of the mine from where the eye is
  const vw = Math.ceil(T.size[0] / SEE) + 2, vh = Math.ceil(T.size[1] / SEE) + 2, vis = new Uint8Array(vw * vh), lit = new Uint8Array(vw * vh); let lx = 1e9, lz = 1e9;
  const open = new Uint8Array(Math.ceil(T.size[0]) * Math.ceil(T.size[1])), ow = Math.ceil(T.size[0]), oh = Math.ceil(T.size[1]);
  for (let j = 0; j < oh; j++) for (let i = 0; i < ow; i++) open[j * ow + i] = edge(i + 0.5, j + 0.5) < WALL + 2.2 + BACK * mean(K, i, j) ? 1 : 0;
  function look(x, z, far = 210) {
    if (Math.hypot(x - lx, z - lz) < 0.4) return false;
    lx = x; lz = z; lit.fill(0);
    for (let r = 0; r < 480; r++) {
      const a = r / 480 * 6.2831853, dx = Math.cos(a) * 0.8, dz = Math.sin(a) * 0.8; let px = x, pz = z;
      for (let d = 0; d < far; d += 0.8) { const u = px | 0, v = pz | 0; if (u < 0 || v < 0 || u >= ow || v >= oh || !open[v * ow + u]) { if (d > 2) break; } lit[(v / SEE | 0) * vw + (u / SEE | 0)] = 1; px += dx; pz += dz; }
    }
    for (let j = 0; j < vh; j++) for (let i = 0; i < vw; i++) { let k = 0; for (let b = -1; b <= 1 && !k; b++) for (let a = -1; a <= 1; a++) { const u = i + a, v = j + b; if (u >= 0 && v >= 0 && u < vw && v < vh && lit[v * vw + u]) { k = 1; break; } } vis[j * vw + i] = k; }
    return true;
  }
  /** Whether anything of a circle can be seen from where the last look was taken. */
  function sees(x, z, r = 0) {
    if (lx > 1e8) return true;
    const a0 = Math.max(0, Math.floor((x - r) / SEE)), a1 = Math.min(vw - 1, Math.floor((x + r) / SEE)), b0 = Math.max(0, Math.floor((z - r) / SEE)), b1 = Math.min(vh - 1, Math.floor((z + r) / SEE));
    for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) if (vis[j * vw + i]) return true;
    return false;
  }
  return { pieces: [...pieces.values()], shell, floorOf, floorAt, roofAt, edge, look, sees, restore() { if (was) T.ceiling.set(was); } };
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
