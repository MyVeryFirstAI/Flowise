// Cliffs, scree and boulders: walks along the rim of the valley and stands scanned pieces of rock in front of every steep wall.
import * as THREE from '../../src/three.js';
import { item, makeRandom, Merge, noise, smooth } from './worldScatter.js';

const RIM = 2.4, STEP = 0.5;                 // the line that is followed (metres beyond the walkable ground)
/** Pieces: long walls and, in between, layered outcrops with an overhang. `grow` = usual scale. */
const WALLS = ['cliff0', 'cliff1', 'cliff2', 'cliff3', 'cliff4'];
const FACES = { face0: 2.35, face1: 3.6 };

/** Extent of a part: half width, height, and how far its lower half sticks out in front. */
function measure(part) {
  const p = part.pos, front = [];
  let w = 0, h = 0;
  for (let i = 0; i < p.length; i += 3) { w = Math.max(w, Math.abs(p[i])); h = Math.max(h, p[i + 1]); }
  for (let i = 0; i < p.length; i += 3) if (p[i + 1] < h * 0.45) front.push(p[i + 2]);
  front.sort((a, b) => a - b);
  return { w, h, front: front[Math.floor(front.length * 0.96)] };
}

/** One closed walk along the rim: [{x, z, ox, oz (outwards), rise (height of the wall behind)}]. */
export function walkRim(level) {
  const T = level.terrain, [sx, sz] = level.size, E = (x, z) => T.edgeAt(x, z), out = [];
  const grad = (x, z) => { const a = E(x + 0.7, z) - E(x - 0.7, z), b = E(x, z + 0.7) - E(x, z - 0.7), l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
  let x = sx / 2, z = sz / 2;
  while (E(x, z) < RIM && x < sx - 1) x += 0.25;
  const x0 = x, z0 = z;
  for (let i = 0; i < 9000; i++) {
    let [gx, gz] = grad(x, z);
    const off = (RIM - E(x, z)) * 0.6;
    x += gx * off; z += gz * off; [gx, gz] = grad(x, z);
    out.push({ x, z, ox: gx, oz: gz, rise: Math.max(T.heightAt(x + gx * 3, z + gz * 3), T.heightAt(x + gx * 4.5, z + gz * 4.5)) - T.heightAt(x - gx * 2.4, z - gz * 2.4) });
    x += -gz * STEP; z += gx * STEP;
    if (i > 40 && Math.hypot(x - x0, z - z0) < STEP) break;
  }
  return out;
}

/** The scans were cut off straight at both sides: bend the ends back into the hillside, so that no cut edge shows. Once per part, for every degree of detail alike. */
export function roundEnds(parts) {
  for (const k in parts) {
    const o = parts[k].solid; if (!o || o.round || !(WALLS.includes(k.slice(0, -2)) || k.slice(0, -2) in FACES)) continue;
    let w = 0; o.round = true;
    for (let i = 0; i < o.pos.length; i += 3) w = Math.max(w, Math.abs(o.pos[i]));
    for (let i = 0; i < o.pos.length; i += 3) { const q = Math.max(0, (Math.abs(o.pos[i]) / w - 0.52) / 0.48); o.pos[i + 2] -= 0.62 * w * q * q; }
  }
}

/** What stands along the rim: { cliffs: [{part, item}], scree: items, ledges: places for plants }. */
export function planRock(level, parts, clear, { rocky = () => true, blocked = () => false, seed = 404 } = {}) {
  const rim = walkRim(level), T = level.terrain, rnd = makeRandom(seed), size = {}, cliffs = [], scree = [], ledges = [], n = rim.length;
  roundEnds(parts);
  for (const k of [...WALLS, ...Object.keys(FACES)]) size[k] = measure(parts[`${k}_1`].solid);
  // only long walls: a short steep bank stays earth
  const steep = rim.map((_, i) => { let m = 99; for (let k = -5; k <= 5; k++) m = Math.min(m, rim[(i + k + n) % n].rise); return m > 4.6 && rocky(rim[i].x, rim[i].z, i * STEP) && !blocked(rim[i].x + rim[i].ox * 3, rim[i].z + rim[i].oz * 3); });
  const foot = (i, half) => { let y = 1e9; for (let k = -2; k <= 2; k++) { const p = rim[(i + Math.round(half * k * 0.45) + n * 2) % n]; for (const q of [RIM - 0.4, RIM - 1.2]) y = Math.min(y, T.heightAt(p.x - p.ox * q, p.z - p.oz * q)); } return y; };
  /** How far a piece moves back from the rim: as deep as possible, but in front of the real slope, its low rocks no further than the edge of the walkable ground. */
  const settle = (name, p, y, yaw, s, start) => {
    const { pos, nor } = parts[`${name}_2`].solid, c = Math.cos(yaw), q = Math.sin(yaw);
    let best = start, most = 1e9;
    for (let b = start; b > start - 5.4; b -= 0.3) {
      let hid = 0, all = 0, bad = 0;
      for (let i = 0; i < pos.length; i += 9) {                // every third corner will do
        if (nor[i + 2] < 0.25 || pos[i + 1] * s < 0.9) continue;
        const X = pos[i] * s, Z = pos[i + 2] * s, x = p.x + p.ox * b + X * c + Z * q, z = p.z + p.oz * b + Z * c - X * q, g = T.heightAt(x, z);
        all++; if (g > pos[i + 1] * s + y) hid++;
        if (pos[i + 1] * s < 3 && T.edgeAt(x, z) < 0.1) bad++;
      }
      const cost = hid / all + 3 * Math.max(0, bad / all - 0.02);
      if (cost < most - 0.02) { most = cost; best = b; }
    }
    return best;
  };
  /** Lowers a piece until its front stands in the ground. */
  const sunk = (m, p, b, y, yaw, s) => {
    const c = Math.cos(yaw), q = Math.sin(yaw);
    for (let u = -0.8; u <= 0.81; u += 0.32) for (const f of [m.front, m.front * 0.4]) y = Math.min(y, T.heightAt(p.x + p.ox * b + u * m.w * s * c + f * s * q, p.z + p.oz * b + f * s * c - u * m.w * s * q) - 0.35);
    return y;
  };
  const yawOf = (p, turn) => Math.atan2(-p.ox, -p.oz) + turn;
  let last = -1, last2 = -1, gap = 0;
  /** An outcrop that hides a joint or the cut end of a wall. */
  const outcrop = (qi, grow, sink) => {
    const f = rnd() < 0.55 ? 'face0' : 'face1', q = rim[(qi + n) % n], fs = FACES[f] * grow, fm = size[f], y = foot((qi + n) % n, 4) - 0.4 - sink, yaw = yawOf(q, (rnd() - 0.5) * 0.5), b = settle(f, q, y, yaw, fs, fm.front * fs - (RIM - 0.45));
    cliffs.push({ part: f, item: item(q.x + q.ox * b, sunk(fm, q, b, y, yaw, fs), q.z + q.oz * b, yaw, fs, 0.84 + rnd() * 0.22, { r: fm.w * fs, h: fm.h * fs }) });
  };
  for (let i = 0; i < n;) {
    const p = rim[i];
    if (!steep[i]) { i++; continue; }
    let k; do k = Math.floor(rnd() * WALLS.length); while (k === last || k === last2);
    last2 = last; last = k;
    const m = size[WALLS[k]], s = Math.min(1.75, Math.max(0.72, (p.rise + 1.2 + rnd() * 2.4) / m.h)), half = Math.round(m.w * s / STEP), at = (i + Math.round(half * 0.7)) % n, mid = rim[at];
    // the lowest rocks may reach to the edge of the walkable ground, no further
    const y = foot(at, half) - 0.7 - rnd() * 0.5, ends = (steep[(i + Math.round(half * 1.45)) % n] ? 0 : 0.26) - (steep[(i - 2 + n) % n] ? 0 : 0.26), yaw = yawOf(mid, (rnd() - 0.5) * 0.34 + ends), back = settle(WALLS[k], mid, y, yaw, s, m.front * s - (RIM - 0.55) + rnd() * 0.5);
    cliffs.push({ part: WALLS[k], item: item(mid.x + mid.ox * back, sunk(m, mid, back, y, yaw, s), mid.z + mid.oz * back, yaw, s, 0.86 + rnd() * 0.24, { r: m.w * s, h: m.h * s }) });
    if (!steep[(i - 2 + n) % n]) outcrop(i, 0.85 + rnd() * 0.3, rnd() * 0.8);
    const qi = (i + Math.round(half * 1.45)) % n;
    if (!steep[qi]) outcrop(i + Math.round(half * 1.25), 0.85 + rnd() * 0.3, rnd() * 0.8); else if (++gap % 4) outcrop(qi, 0.8 + rnd() * 0.4, rnd() * 1.2);
    i += Math.max(6, Math.round(half * 1.42));
  }
  for (let i = 0; i < n; i++) {
    const p = rim[i];
    if (p.rise < 4) continue;                                 // stones at the foot do not block a view: they lie everywhere
    for (let q = 0; q < 2; q++) {
      const a = rnd(), b = rnd(), heap = noise(i / 14, 3, 8), at = -RIM + 0.45 + 2.6 * b * b, x = p.x + p.ox * at, z = p.z + p.oz * at;
      if (a > 0.10 + 0.55 * heap * heap || clear(x, z) < 0.3 || T.heightAt(x, z) - T.heightAt(p.x - p.ox * RIM, p.z - p.oz * RIM) > 1.5) continue;
      const big = rnd() ** 3, s = 0.16 + 0.75 * big + 0.3 * heap;
      scree.push(item(x, T.heightAt(x, z) - s * 0.16, z, rnd() * 6.28, s, 0.80 + rnd() * 0.3, { k: Math.floor(rnd() * 4), big: s > 0.5 }));
    }
    if (rnd() < 0.10) ledges.push({ x: p.x - p.ox * (RIM - 0.7), z: p.z - p.oz * (RIM - 0.7), ox: p.ox, oz: p.oz });
  }
  return { cliffs, scree, ledges };
}

/**
 * Steep ground outside the walkable country, broken up into beds of rock: every bed stands upright and ends in a ledge, blocks step in and
 * out, hollows lie under the ledges. Works on the finished triangles of the level's chunks (their edges stay shared, so nothing gapes);
 * the height field stays as it is. The length of a normal tells the shader how dark a place is.
 * @param list [{ geometry, x, z, r }] @param held (x, z) → 0…1 how much of it is hidden behind scanned pieces anyway @returns new geometries (null = nothing steep in there)
 */
export function breakSlopes(list, level, held = () => 0, fine = 0.55) {
  const T = level.terrain, E = (x, z) => T.edgeAt(x, z), cell = T.cell ?? 1, n = Math.max(1, Math.round(cell / fine)), sum = new Map();
  const step = (a, b, x) => smooth(a, b, x), hash = (i, j, k) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const much = (x, z, ny) => { if (ny > 0.80) return 0; const e = E(x, z); return e < 0.4 || e > 62 ? 0 : step(0.80, 0.62, ny) * step(0.4, 1.8, e) * step(62, 48, e); };
  const out = [0, 0, 0, 0];
  const move = (x, y, z, nx, ny, nz, k) => {
    const h = Math.hypot(nx, nz) || 1, ox = nx / h, oz = nz / h, tan = h / Math.max(ny, 0.12), bow = y + (noise(x / 11, z / 11, 301) - 0.5) * 3.4 + (noise(x / 3.7, z / 3.7, 302) - 0.5) * 0.7;
    const thick = 2.7, bed = Math.floor(bow / thick), half = 0.36 + 0.28 * hash(bed, 7, 1); let t = bow / thick - bed; const upper = t > half; t = upper ? (t - half) / (1 - half) : t / half;      // beds of unequal height
    const id = bed * 2 + (upper ? 1 : 0), high = thick * (upper ? 1 - half : half), ledge = 0.80;
    const run = high / tan, wall = (t - step(ledge, 1, t)) * run;
    // the same once more in large: benches six metres high, so that the outline of a hill has steps, not only its face
    const tall = 5.6, sway = y + (noise(x / 23, z / 23, 311) - 0.5) * 7, bench = Math.floor(sway / tall), T2 = sway / tall - bench, set = (T2 - step(0.78, 1, T2)) * tall / tan;
    const w2 = 4.6, c0 = hash(bench, 5, 21) * 7, bu = (x * 0.80 - z * 0.60 + c0) / w2 + (noise(x / 5, z / 5, 312) - 0.5) * 0.5, bv = (z * 0.80 + x * 0.60 + c0) / w2 + (noise(x / 5, z / 5, 313) - 0.5) * 0.5, big = hash(Math.floor(bu), Math.floor(bv), bench + 90), rift = Math.min(Math.abs(bu - Math.round(bu)), Math.abs(bv - Math.round(bv))) * w2;
    const wide = 1.7 + 1.6 * hash(id, 3, 2), u = x * 0.94 + z * 0.34 + hash(id, 1, 5) * 9, v = z * 0.94 - x * 0.34 + hash(id, 2, 5) * 9, block = hash(Math.floor(u / wide), Math.floor(v / wide), id);
    const spur = Math.max(0, noise(x / 8.5, z / 8.5, 305) - 0.42) * 3.4, crack = Math.min(Math.abs(u / wide - Math.round(u / wide)), Math.abs(v / wide - Math.round(v / wide))) * wide;
    let d = Math.min(1.1, wall * 0.8) + Math.min(2.6, set * 0.95) + (block - 0.25) * 0.62 + (big - 0.3) * 1.7 + spur - 0.30 * step(0.32, 0.05, crack) - 0.8 * step(0.9, 0.1, rift);
    d *= k; d = Math.min(d, Math.max(0, E(x, z) - 1.4));          // one can walk up to a metre beyond the rim: nothing leans out over that
    if (d < 0) d *= 0.6;
    out[0] = x + ox * d; out[1] = y - 0.16 * k * step(0, 0.2, t) * hash(id, 9, 4); out[2] = z + oz * d;
    out[3] = 1 - k * (0.46 * step(0.34, 0.0, t) + 0.30 * step(0.34, 0.06, crack) * step(0.95, 0.6, t) + 0.22 * step(0.8, 0.1, rift) + 0.18 * step(0.25, 0, T2));
  };
  const jobs = list.map(({ geometry }) => {
    const P = geometry.attributes.position.array, N = geometry.attributes.normal.array, I = geometry.index.array, nv = P.length / 3, amp = new Float32Array(nv); let any = false;
    for (let i = 0; i < nv; i++) { amp[i] = much(P[i * 3], P[i * 3 + 2], N[i * 3 + 1]); if (amp[i] > 0) { amp[i] *= 1 - 0.75 * held(P[i * 3], P[i * 3 + 2]); any = true; } }
    if (!any) return null;
    const pos = [], nor = [], k = [], dark = [], index = [], at = new Map(), plain = new Map();
    const corner = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], amp[i]];
    const keep = (i) => { let v = plain.get(i); if (v === undefined) { v = pos.length / 3; plain.set(i, v); pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); nor.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); k.push(0); dark.push(1); } return v; };
    const put = (c) => {
      const key = `${Math.round(c[0] * 50)},${Math.round(c[2] * 50)}`; let v = at.get(key);
      if (v === undefined) { v = pos.length / 3; at.set(key, v); if (c[6] > 0) move(c[0], c[1], c[2], c[3], c[4], c[5], c[6]); else { out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; out[3] = 1; } pos.push(out[0], out[1], out[2]); nor.push(c[3], c[4], c[5]); k.push(c[6]); dark.push(out[3]); }
      return v;
    };
    const mid = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t), len = (a, b) => Math.round(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[2] - b[2])) / cell);
    const cut = (a, b, c) => {
      const la = len(a, b), lb = len(b, c), lc = len(c, a);
      if (!(la === lb && lb === lc)) {                          // a fan at the change from large to small cells: halve its long side
        if (la > lb && la > lc) { const m = mid(a, b, 0.5); cut(a, m, c); cut(m, b, c); return; }
        if (lb > la && lb > lc) { const m = mid(b, c, 0.5); cut(a, b, m); cut(a, m, c); return; }
        if (lc > la && lc > lb) { const m = mid(c, a, 0.5); cut(a, b, m); cut(m, b, c); return; }
      }
      const q = Math.max(1, la) * n, row = [];
      for (let i = 0; i <= q; i++) { const l = mid(a, b, i / q), r = mid(a, c, i / q); row.push(Array.from({ length: i + 1 }, (_, j) => put(i ? mid(l, r, j / i) : a))); }
      for (let i = 0; i < q; i++) for (let j = 0; j <= i; j++) { index.push(row[i][j], row[i + 1][j], row[i + 1][j + 1]); if (j < i) index.push(row[i][j], row[i + 1][j + 1], row[i][j + 1]); }
    };
    for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]]; if (amp[a] > 0 || amp[b] > 0 || amp[c] > 0) cut(corner(a), corner(b), corner(c)); else index.push(keep(a), keep(b), keep(c)); }
    // normals of the broken faces, added up over all chunks: no seam where two of them meet
    const A = new Float32Array(pos.length);
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], X = uy * vz - uz * vy, Y = uz * vx - ux * vz, Z = ux * vy - uy * vx;
      for (const q of [a, b, c]) { A[q] += X; A[q + 1] += Y; A[q + 2] += Z; }
    }
    for (const [key, v] of at) { let s = sum.get(key); if (!s) sum.set(key, s = [0, 0, 0]); s[0] += A[v * 3]; s[1] += A[v * 3 + 1]; s[2] += A[v * 3 + 2]; }
    return { pos, nor, k, dark, index, at };
  });
  return jobs.map((o, i) => {
    if (!o) return null;
    for (const [key, v] of o.at) { const s = sum.get(key), l = Math.hypot(...s) || 1, m = Math.min(1, o.k[v] * 3), q = v * 3; let l2 = 0; for (let c = 0; c < 3; c++) { o.nor[q + c] = o.nor[q + c] * (1 - m) + s[c] / l * m; l2 += o.nor[q + c] ** 2; } l2 = o.dark[v] / (Math.sqrt(l2) || 1); for (let c = 0; c < 3; c++) o.nor[q + c] *= l2; }
    const g = new THREE.BufferGeometry(), nv = o.pos.length / 3;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(o.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(o.nor), 3));
    g.setIndex(new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(o.index) : new Uint16Array(o.index), 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  });
}

/** Boulders of the level (two crossed boxes each): one large scan laid over them and a few pieces around. */
export function planBoulders(level, parts, place, asked = null) {          // asked: places of the boulders when the caller knows them
  const T = level.terrain, rnd = makeRandom(91), out = [], small = [];
  const made = (level.chapter?.props ?? []).filter((p) => /^(market_stall|palisade|lorestone|statue|gate|bridge|cart|boat|well|barricade|ruin_pillar)$/.test(p.type)).map((p) => (p.from ? [...p.from, ...p.to, 1.4] : [...(typeof p.at === 'string' ? level.chapter.pois[p.at] : p.at), ...(typeof p.at === 'string' ? level.chapter.pois[p.at] : p.at), 2.6]));
  const byHand = (x, z) => made.some(([a, b, c, d, r]) => { const ex = c - a, ez = d - b, t = Math.min(1, Math.max(0, ((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - a - ex * t, z - b - ez * t) < r; });      // boxes of things that people have built
  const real = asked ?? (level.chapter?.id === 'ch02' ? level.chapter.props.filter((p) => p.type === 'rock').map((p) => p.at) : null);          // the forest has so much built by hands: there only what is asked for as rock
  for (const c of level.props.colliders) {
    if (c.r !== undefined || !(c.h > 1.6 && c.h < 6) || c.h === 2.3) continue;
    const x = (c.x1 + c.x2) / 2, z = (c.z1 + c.z2) / 2; if (real ? !real.some(([a, b]) => Math.hypot(x - a, z - b) < (asked ? 1.8 : 1.2)) : byHand(x, z)) continue;
    const L = Math.hypot(c.x2 - c.x1, c.z2 - c.z1), yaw = Math.atan2(c.x2 - c.x1, c.z2 - c.z1), k = out.length % 3;
    const p = parts[`bould${k}_1`].solid.pos; let hx = 0, hy = 0, hz = 0;
    for (let i = 0; i < p.length; i += 3) { hx = Math.max(hx, Math.abs(p[i])); hy = Math.max(hy, p[i + 1]); hz = Math.max(hz, Math.abs(p[i + 2])); }
    const scale = [(c.thick + 1.0) / 2 / hx, (c.h + 0.55) / hy, (L + 0.9) / 2 / hz], mean = (scale[0] + scale[2]) / 2;
    scale[0] = (scale[0] + mean) / 2; scale[2] = (scale[2] + mean) / 2;
    out.push({ k, x, z, matrix: place(x, T.heightAt(x, z) - 0.32, z, yaw, scale), r: L / 2 + 1 });
    for (let i = 0; i < 5; i++) { const a = rnd() * 6.28, d = L / 2 + 0.25 + rnd() * 0.9, s = 0.18 + rnd() ** 2 * 0.5, u = x + Math.cos(a) * d, v = z + Math.sin(a) * d; small.push(item(u, T.heightAt(u, v) - s * 0.15, v, rnd() * 6.28, s, 0.85 + rnd() * 0.25, { k: Math.floor(rnd() * 4), big: s > 0.45 })); }
  }
  return { boulders: out, small };
}

/** All cliffs and boulders in one mesh. Every piece exists in several degrees of detail; the index lists those that the view needs. */
export class Quarry {
  /** @param pieces [{ part: name, matrix, x, z, y, r, h, tint }] @param lods suffixes, finest first */
  constructor(pieces, parts, lods, material, name, depth) {
    const m = new Merge();
    this.pieces = pieces; this.lods = lods;
    for (const l of lods) for (const p of pieces) m.add(parts[`${p.part}_${l}`].solid, p.matrix, { foot: true, tint: p.tint });
    this.mesh = m.build(material, name, true);
    this.all = this.mesh.geometry.index.array; this.spans = this.mesh.userData.pieces;
    this.mesh.castShadow = false; this.mesh.frustumCulled = false;
    this.mesh.geometry.setIndex(new THREE.BufferAttribute(new this.all.constructor(this.all.length), 1).setUsage(THREE.DynamicDrawUsage));
    this.list = []; this.last = '';
    if (depth) {                                             // the coarsest pieces throw the shadows
      const g = new THREE.BufferGeometry(); for (const k in this.mesh.geometry.attributes) g.setAttribute(k, this.mesh.geometry.attributes[k]);
      g.setIndex(new THREE.BufferAttribute(this.all.slice(this.spans[(lods.length - 1) * pieces.length][0]), 1).setUsage(THREE.DynamicDrawUsage)); g.boundingSphere = this.mesh.geometry.boundingSphere;
      this.shade = new THREE.Mesh(g, depth); this.shade.name = `${this.mesh.name}:shade`; this.shade.castShadow = true; this.shade.matrixAutoUpdate = false;
      this.cast = []; this.lastCast = ''; this.count = 0; g.setDrawRange(0, 0);
      this.shade.onBeforeShadow = () => g.setDrawRange(0, this.count); this.shade.onAfterShadow = () => g.setDrawRange(0, 0);
    }
  }
  begin() { this.list.length = 0; if (this.cast) this.cast.length = 0; }
  /** Piece i throws a shadow. */
  throws(i) { this.cast.push(i); }
  /** Show piece i with detail l. */
  push(i, l) { this.list.push(l * this.pieces.length + i); }
  end() {
    const fill = (g, list) => {
      let n = 0;
      for (const k of list) { const [s, c] = this.spans[k]; g.index.array.set(this.all.subarray(s, s + c), n); n += c; }
      g.index.clearUpdateRanges(); g.index.addUpdateRange(0, n); g.index.needsUpdate = true;
      return n;
    };
    const key = this.list.join(), g = this.mesh.geometry;
    this.mesh.visible = this.list.length > 0;
    if (key !== this.last) { this.last = key; const n = fill(g, this.list); g.setDrawRange(0, n); this.tris = n / 3; }
    if (!this.shade) return;
    const casts = this.cast.join(); this.shade.visible = this.cast.length > 0;
    if (casts !== this.lastCast) { this.lastCast = casts; const from = (this.lods.length - 1) * this.pieces.length; this.count = fill(this.shade.geometry, this.cast.map((i) => i + from)); }
  }
  dispose() { this.mesh.geometry.dispose(); this.shade?.geometry.dispose(); }
}
