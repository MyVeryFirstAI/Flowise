// The buildings of the chapter: houses, hut, barn, mill, Lampenhaus, bridge, walls, stalls, stones and the great beacon, on the
// places and footprints of the old ones (whose colliders stay). Models come from village.glb (tools/world_village.py).
//   await loadVillage();  const v = createVillage(ctx);     // ctx: see CHAPTER1.md; before the ground is painted: v adds to lamps and dirt
//   v.update(dt, camera, seen) once per frame · v.setTier(name) · v.flames · v.chimneys · v.bowl · v.dispose()
// Drawn as: everything of stone and timber (1 call), its shadows (1 per map), hung cloth (1), banners (1), what turns or swings (≤ 2 in one view).
import * as THREE from '../../src/three.js';
import { lineEnds } from '../../src/world/props/lines.js';
import { loadModels } from './worldAssets.js';
import { chapterInfo, modulesOf } from './chapters.js';
import { solidMaterial, STYLE, U } from './worldMaterials.js';
import { landKey, weather } from './worldWet.js';

/** Files of this module, relative to assets/world/. */
export const VILLAGE_FILES = ['village.glb'];
/** Picture layers that belong to it: s10 old masonry, s11 split shakes, s12 sheet of cloth, iron, rope, carvings. */
export const VILLAGE_LAYERS = [10, 11, 12];

let pack = null, job = null;
/** Fetch and unpack the models. @returns {Promise<{parts:object, tiles:{places:object, sheet:object}}>} */
export const loadVillage = () => !modulesOf(chapterInfo().id).village ? Promise.resolve(null) : (job ??= loadModels('village.glb').then((p) => (pack = p)).catch((err) => { job = null; throw err; }));

/** near, mid: metres up to which a building of usual size shows its first and second degree of detail · cast: reach of shadows · cloth: moving banners */
const REACH = {
  low: { near: 9, mid: 42, cast: 26, cloth: 0 },
  medium: { near: 15, mid: 58, cast: 40, cloth: 26 },
  high: { near: 27, mid: 85, cast: 58, cloth: 45 },
  ultra: { near: 44, mid: 130, cast: 85, cloth: 70 },
};
/** Who switches a light: the number stands in byte 3 of the vertex data. */
/** What a chapter builds with things of its own (worldThings3.js …) and how deep its houses stand in the water. */
const ELSEWHERE = { ch03: ['beacon', 'bridge'], ch04: ['market_stall'] }, SUNK = { house: [1.75, 2.7, 1.9], barn: [1.9], windmill: [2.3], hut: [1.0] };
const WARM = 0, COLD = 1, DARK = 2, TOWER = 3, RUNE = 4, FEST = 5, BARN = 6;
const SLOTS = 64;

const shared = {
  /** Colour and strength of each group of lights. */
  uGroup: { value: Array.from({ length: 8 }, () => new THREE.Vector4(1, 1, 1, 0)) },
  /** Dither per item and degree of detail: 1 whole, 0…1 comes, −1…0 goes. */
  uFade: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4(1, 1, 1, 1)) },
  uAsh: { value: 1 }, uGust: { value: new THREE.Vector4(0.8, 0, 0.6, 1) }, uSunTone: { value: new THREE.Color(1, 0.7, 0.45) },
};

// ───────────────────────────────────────────── material ─────────────────────────────────────────────

/** The stone and timber material of the world, plus ash on what looks at the sky, lamp light received by walls, and lights in groups. */
function villageMaterial({ low, cloth = false, still = false }) {
  const m = solidMaterial({ low, glow: true }), before = m.onBeforeCompile, key = m.customProgramCacheKey;
  if (cloth) m.side = THREE.DoubleSide;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    Object.assign(s.uniforms, shared, { tMask: U.tMask, uTime: U.uTime, uWater: U.uWater });
    let v = s.vertexShader, f = s.fragmentShader;
    const miss = [], swap = (text, a, b) => { if (text.includes(a)) return text.replace(a, b); miss.push(a.slice(0, 40)); return text; };
    v = swap(v, 'attribute float aLayer;', `attribute vec4 aDat; ${still ? '' : 'attribute vec2 aSlot;'}
      #define aLayer aDat.x
      uniform vec4 uFade[${SLOTS}]; uniform vec4 uGust; varying vec2 vAL; varying vec3 vAt; flat varying float vGrp; flat varying float vDz;`);
    v = v.replace('#include <begin_vertex>', `#include <begin_vertex>`);
    v = swap(v, '#include <project_vertex>', `
      vAL = aDat.yz / 255.0; vGrp = aDat.w;
      ${still ? 'vDz = 1.0;' : 'int sl = int(aSlot.x + 0.5); vDz = uFade[sl >> 2][sl & 3];'}
      ${cloth && !still ? `{ float q = vAL.x; q *= q; float ph = dot(transformed.xz, vec2(0.9, 0.7));
        float gust = 0.55 + 0.45 * sin(uTime * 0.7 + ph * 0.25) + 0.25 * sin(uTime * 1.9 + ph * 0.6);
        transformed += uGust.xyz * uGust.w * q * (0.30 * gust + 0.13 * sin(uTime * 4.6 + ph * 3.0) * gust);
        transformed.y += q * 0.10 * gust * abs(sin(uTime * 3.1 + ph * 2.0)); }` : ''}
      vAt = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #include <project_vertex>`);
    f = swap(f, 'uniform sampler2DArray tSolid;', `uniform sampler2DArray tSolid; uniform vec4 uGroup[8]; uniform float uAsh; uniform vec3 uSunTone;
      varying vec2 vAL; varying vec3 vAt; flat varying float vGrp; flat varying float vDz;${/uniform sampler2D tMask;/.test(f) ? '' : ' uniform sampler2D tMask;'}${/uniform vec4 uWater;/.test(f) || !weather('', '') ? '' : ' uniform vec4 uWater;'}`);
    f = swap(f, '#include <clipping_planes_fragment>', `if (abs(vDz) < 0.999) { float dz = ign(gl_FragCoord.xy); if (vDz >= 0.0 ? dz > vDz : dz <= -vDz) discard; }
      #include <clipping_planes_fragment>`);
    f = swap(f, 'diffuseColor.rgb = sT.rgb * vCol.rgb;', `diffuseColor.rgb = sT.rgb * vCol.rgb;
      { float big = texture2D(tMask, vAt.xz * 0.045 + vAt.y * 0.02).a, fine = texture2D(tMask, vAt.xz * 0.61 + vAt.y * 0.13).a;
        ${cloth ? 'float lies = smoothstep(0.55, 0.95, abs(normalize(vWN).y)) * 0.55;' : 'float lies = vAL.x;'}
        float ash = smoothstep(0.42, 0.95, lies * (0.62 + 0.75 * big) + (fine - 0.5) * 0.55 + (dot(sT.rgb, vec3(0.8)) - 0.12) * -0.6) * uAsh;
        diffuseColor.rgb = mix(diffuseColor.rgb, ${STYLE.land === 'marsh' ? 'mix(vec3(0.030, 0.040, 0.012), vec3(0.075, 0.088, 0.030), fine)' : 'vec3(0.150, 0.146, 0.142) * (0.62 + 0.75 * fine)'}, ash * 0.80); }${weather('vAt', 'vWN')}`);
    f = swap(f, 'if (vCol.a > 0.01) {', `int gi = int(vGrp + 0.5); vec3 gTone = uGroup[gi].rgb * uGroup[gi].a;
      outgoingLight += diffuseColor.rgb * uWarm * gTone * (vAL.y * 5.2 * uFlick);
      ${cloth ? 'outgoingLight += diffuseColor.rgb * uSunTone * 0.10;' : ''}
      if (gi == ${FEST}) {                                               // paper with a light in it
        float up = clamp(vCol.a * 2.0, 0.0, 1.0);
        outgoingLight += sT.rgb * sT.rgb * vec3(3.4, 1.5, 0.55) * gTone * uFlick * up * 3.0;
      } else if (gi == ${RUNE} && vCol.a > 0.42) {
        outgoingLight += vec3(1.0, 0.46, 0.10) * gTone * uFlick * 2.4;
      } else if (vCol.a > 0.01) {`);
    f = swap(f, 'outgoingLight += mix(vec3(1.0, 0.10, 0.01)', 'outgoingLight += gTone * mix(vec3(1.0, 0.10, 0.01)');
    f = swap(f, 'outgoingLight = room * uFlick', 'outgoingLight = room * gTone * uFlick');
    f = swap(f, 'mix(vec3(1.0, 0.36, 0.08), vec3(1.0, 0.62, 0.26), exp(-dot(pq, pq) * 6.0)) * uFlick * (0.7 + 2.6 * exp(-dot(pq * vec2(1.3, 1.0), pq) * 7.0))',
      'mix(vec3(0.62, 0.150, 0.012), vec3(1.0, 0.50, 0.12), exp(-dot(pq * vec2(2.0, 1.0), pq) * 9.0)) * uFlick * (0.10 + 0.34 * exp(-dot(pq, pq) * 5.0) + 2.4 * exp(-dot(pq * vec2(5.0, 1.7), pq + vec2(0.0, -0.10)) * 9.0))');   // a flame behind horn, not a white pane
    f = swap(f, 'outgoingLight = mix(vec3(0.62, 0.150', 'outgoingLight = outgoingLight * 0.25 + gTone * mix(vec3(0.62, 0.150');
    // the world's shaders take corners as world positions; what turns brings its own matrix
    if (still) v = v.replace(/mistAt\(transformed/g, 'mistAt((modelMatrix * vec4(transformed, 1.0)).xyz').replace(/vW = transformed/g, 'vW = (modelMatrix * vec4(transformed, 1.0)).xyz').replace(/vWN = objectNormal/g, 'vWN = mat3(modelMatrix) * objectNormal');
    if (cloth) f = swap(f, 'float nl = saturate(dot(n, l.direction)) * gSelf;', 'float nl0 = dot(n, l.direction), nl = max(nl0, -0.62 * nl0) * gSelf;');
    if (miss.length) console.warn(`[village] shader parts not found: ${miss.join(' | ')}`);
    s.vertexShader = v; s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `${key.call(m)}-village${landKey()}${cloth ? 'Cloth' : ''}${still ? 'Still' : ''}`;
  m.name = `real:village${cloth ? 'Cloth' : ''}`;
  return m;
}

// ───────────────────────────────────────────── one mesh for many things ─────────────────────────────────────────────

const v3 = new THREE.Vector3(), n3 = new THREE.Vector3(), mn = new THREE.Matrix3(), m4 = new THREE.Matrix4();

/** Attributes for `n` corners as they go to the graphics card (36 bytes each). */
const room = (n) => ({ position: new THREE.BufferAttribute(new Float32Array(n * 3), 3), normal: new THREE.BufferAttribute(new Int8Array(n * 4), 4, true), aUv: new THREE.BufferAttribute(new Float32Array(n * 2), 2),
  aCol: new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true), aDat: new THREE.BufferAttribute(new Uint8Array(n * 4), 4), aSlot: new THREE.BufferAttribute(new Uint8Array(n * 4), 2) });

/** Write one model part into `A` at corner `at`. */
function pour(A, at, p, matrix, { warp, tint = 1, slot = 0 } = {}) {
  mn.getNormalMatrix(matrix);
  const n = p.pos.length / 3, P = A.position.array, N = A.normal.array, C = A.aCol.array;
  for (let i = 0; i < n; i++) {
    const o = (at + i) * 3, q = (at + i) * 4;
    v3.set(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]).applyMatrix4(matrix); warp?.(v3);
    v3.toArray(P, o);
    n3.set(p.nor[i * 3], p.nor[i * 3 + 1], p.nor[i * 3 + 2]).applyMatrix3(mn).normalize();
    N[q] = Math.round(n3.x * 127); N[q + 1] = Math.round(n3.y * 127); N[q + 2] = Math.round(n3.z * 127);
    for (let k = 0; k < 3; k++) C[q + k] = Math.min(255, p.col[i * 4 + k] * tint);
    C[q + 3] = p.col[i * 4 + 3];
    if (A.aSlot) A.aSlot.array[q] = slot;                            // two-byte pairs are read as one number each: see fuse()
  }
  A.aUv.array.set(p.uv, at * 2); A.aDat.array.set(p.dat, at * 4);
  return n;
}

/** Many things in three degrees of detail in one buffer; the index lists what the view needs. */
class Store {
  /** @param things [{ x, y, z, r, size, first, bits: [[ [part, matrix, opt] … ] per degree of detail] }] */
  constructor(things, material, name, casts) {
    this.things = things; this.spans = []; this.key = ''; this.castKey = '';
    let nv = 0, ni = 0;
    for (const t of things) for (const list of t.bits) for (const [p] of list) { nv += p.pos.length / 3; ni += p.index.length; }
    const A = room(nv), slots = new Uint16Array(nv * 2); A.aSlot = null;
    this.all = new Uint32Array(ni);
    let v = 0, i = 0;
    for (const t of things) {
      t.spans = t.bits.map((list, l) => {
        const from = i;
        for (const [p, matrix, opt] of list) {
          const n = pour(A, v, p, matrix, opt);
          for (let k = v; k < v + n; k++) slots[k * 2] = t.slot + l;
          for (let k = 0; k < p.index.length; k++) this.all[i++] = p.index[k] + v;
          v += n;
        }
        return [from, i - from];
      });
      t.bits = null;
    }
    A.aSlot = new THREE.BufferAttribute(slots, 2);
    const geo = () => { const g = new THREE.BufferGeometry(); for (const k in A) g.setAttribute(k, A[k]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return g; };
    const g = geo(); let most = 0, cast = 0;
    for (const t of things) { most += Math.max(...t.spans.map((s) => s[1])) + (t.spans[1]?.[1] ?? 0); cast += t.spans[Math.min(1, t.spans.length - 1)][1]; }
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(most), 1).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, material); this.mesh.name = name; this.mesh.matrixAutoUpdate = false; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    if (casts) {
      const s = geo(); s.setIndex(new THREE.BufferAttribute(new Uint32Array(cast), 1).setUsage(THREE.DynamicDrawUsage)); s.setDrawRange(0, 0);
      this.shade = new THREE.Mesh(s, material); this.shade.name = `${name}:shade`; this.shade.castShadow = true; this.shade.matrixAutoUpdate = false; this.shade.frustumCulled = false;
      this.count = 0; this.shade.onBeforeShadow = () => s.setDrawRange(0, this.count); this.shade.onAfterShadow = () => s.setDrawRange(0, 0);
    }
    this.want = []; this.cast = []; this.tris = 0;
  }
  fill(g, list) {
    let n = 0;
    for (const [s, c] of list) { g.index.array.set(this.all.subarray(s, s + c), n); n += c; }
    g.index.clearUpdateRanges(); g.index.addUpdateRange(0, n); g.index.needsUpdate = true;
    return n;
  }
  end() {
    const key = this.want.map((s) => s[0]).join();
    if (key !== this.key) { this.key = key; const n = this.fill(this.mesh.geometry, this.want); this.mesh.geometry.setDrawRange(0, n); this.mesh.visible = n > 0; this.tris = n / 3; }
    if (!this.shade) return;
    const casts = this.cast.map((s) => s[0]).join();
    if (casts !== this.castKey) { this.castKey = casts; this.count = this.fill(this.shade.geometry, this.cast); this.shade.visible = this.count > 0; }
  }
  dispose() { this.mesh.geometry.dispose(); this.shade?.geometry.dispose(); }
}

// ───────────────────────────────────────────── banners ─────────────────────────────────────────────

/** Cloth of points and threads: hangs on a bar, moves with gusts, lies against its pole. */
class Banners {
  /** poor: what robbers fly instead: grey-violet cloth, torn off below, a cross of whitewash on it (needs no picture: `rect` lies on plain cloth) */
  constructor(list, material, rect, poor = false) {
    this.list = list; this.W = 8; this.L = 14; this.acc = 0; this.t = 0;
    const { W, L } = this, one = (W + 1) * (L + 1), n = one * list.length;
    this.one = one;
    const g = new THREE.BufferGeometry(), idx = [];
    this.pos = new Float32Array(n * 3); this.old = new Float32Array(n * 3); this.nor = new Float32Array(n * 3);
    const uv = new Float32Array(n * 2), col = new Uint8Array(n * 4).fill(128), dat = new Uint8Array(n * 4);
    this.rest = new Float32Array(one * 2);                           // sideways, down
    for (let j = 0; j <= L; j++) for (let i = 0; i <= W; i++) {
      const u = i / W, v = j / L, cut = 0.42 * (1 - Math.abs(2 * u - 1));                // swallowtail
      this.rest[(j * (W + 1) + i) * 2] = (u - 0.5) * 1.3; this.rest[(j * (W + 1) + i) * 2 + 1] = poor ? v * (2.05 + v * (0.30 * Math.sin(i * 2.3) + 0.22 * Math.sin(i * 5.1 + 1))) : v * (2.9 - cut * v);
    }
    list.forEach((b, k) => {
      b.c = Math.cos(b.yaw); b.s = Math.sin(b.yaw); b.at = k * one; b.live = false;
      for (let q = 0; q < one; q++) {
        const o = b.at + q, x = this.rest[q * 2], y = this.rest[q * 2 + 1];
        this.pos[o * 3] = b.x + x * b.c + 0.10 * b.s; this.pos[o * 3 + 1] = b.y - y; this.pos[o * 3 + 2] = b.z - x * b.s + 0.10 * b.c + 0.05 * Math.sin(y * 2 + x * 5);
        uv[o * 2] = rect[0] + (x / 1.3 + 0.5) * rect[2]; uv[o * 2 + 1] = rect[1] + y / 2.9 * rect[3];
        dat[o * 4] = 12; col[o * 4 + 3] = 0;
        if (poor) { const p = Math.max(0, 1 - Math.abs(Math.abs(x) - Math.abs(y - 0.92) * 0.62) / 0.13) * (Math.abs(y - 0.92) < 0.62 ? 1 : 0), old = 0.86 + 0.14 * Math.sin(x * 7 + y * 3 + k); dat[o * 4] = 14; for (let c = 0; c < 3; c++) col[o * 4 + c] = Math.min(255, 128 * (([0.50, 0.42, 0.56][c] * (1 - p) + [1.15, 1.08, 0.98][c] * p) * old)); }
      }
      for (let j = 0; j < L; j++) for (let i = 0; i < W; i++) { const a = b.at + j * (W + 1) + i, d = a + W + 1; idx.push(a, d, d + 1, a, d + 1, a + 1); }
    });
    this.old.set(this.pos);
    g.setAttribute('position', this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', this.aNor = new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aDat', new THREE.BufferAttribute(dat, 4));
    g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mesh = new THREE.Mesh(g, material); this.mesh.name = 'real:banners'; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
    for (let i = 0; i < 90; i++) for (const b of list) this.step(b, i / 60, 1 / 60);
    for (const b of list) this.shape(b);
  }
  step(b, t, h) {
    const { pos: P, old: O, rest: R, W, L } = this, w = W + 1, gust = 0.62 + 0.38 * Math.sin(t * 0.63 + b.x) + 0.30 * Math.sin(t * 1.7 + b.z) * Math.sin(t * 0.31);
    const wx = 5.2 * gust, wz = 3.6 * gust;
    for (let j = 1; j <= L; j++) for (let i = 0; i <= W; i++) {
      const o = (b.at + j * w + i) * 3, wave = Math.sin(t * 5.1 + j * 0.7 + b.x + i * 0.35) * 1.9 * gust;
      const nx = this.nor[o], nz = this.nor[o + 2], push = (wx * nx + wz * nz) * 0.75;       // pressure of the wind on the slope of the cloth
      const ax = nx * push + wave * nx + wx * 0.12, az = nz * push + wave * nz + wz * 0.12, ay = -9.8 + this.nor[o + 1] * push;
      for (let k = 0; k < 3; k++) { const x = P[o + k]; P[o + k] = x + (x - O[o + k]) * 0.975 + (k === 0 ? ax : k === 1 ? ay : az) * h * h; O[o + k] = x; }
    }
    const pull = (a, c, len, hard) => {
      const p = (b.at + a) * 3, q = (b.at + c) * 3, dx = P[q] - P[p], dy = P[q + 1] - P[p + 1], dz = P[q + 2] - P[p + 2], d = Math.hypot(dx, dy, dz) || 1e-4;
      const top = a < w, e = (d - len) / d * (hard ? 1 : d < len ? 0.25 : 1) * (top ? 1 : 0.5);
      P[q] -= dx * e; P[q + 1] -= dy * e; P[q + 2] -= dz * e; if (!top) { P[p] += dx * e; P[p + 1] += dy * e; P[p + 2] += dz * e; }
    };
    for (let r = 0; r < 3; r++) for (let j = 1; j <= L; j++) for (let i = 0; i <= W; i++) {
      const a = j * w + i, up = a - w;
      pull(up, a, R[a * 2 + 1] - R[up * 2 + 1], true);
      if (i < W) { const c = a + 1; pull(a, c, Math.hypot(R[c * 2] - R[a * 2], R[c * 2 + 1] - R[a * 2 + 1]), false); }
      if (r === 0 && i < W) { const c = a + 1; pull(up, c, Math.hypot(R[c * 2] - R[up * 2], R[c * 2 + 1] - R[up * 2 + 1]), false); }
    }
    for (let j = 1; j <= L; j++) for (let i = 0; i <= W; i++) {        // the pole behind it
      const o = (b.at + j * w + i) * 3, dx = P[o] - b.x, dz = P[o + 2] - b.z, side = dx * b.c - dz * b.s, front = dx * b.s + dz * b.c;
      if (Math.abs(side) < 0.12 && front < 0.10) { P[o] += b.s * (0.10 - front); P[o + 2] += b.c * (0.10 - front); }
    }
  }
  shape(b) {
    const { pos: P, nor: N, W, L } = this, w = W + 1;
    for (let j = 0; j <= L; j++) for (let i = 0; i <= W; i++) {
      const at = (jj, ii) => (b.at + Math.min(L, Math.max(0, jj)) * w + Math.min(W, Math.max(0, ii))) * 3, a = at(j, i - 1), c = at(j, i + 1), d = at(j - 1, i), e = at(j + 1, i), o = at(j, i);
      const ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2], vx = P[d] - P[e], vy = P[d + 1] - P[e + 1], vz = P[d + 2] - P[e + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
      N[o] = nx / l; N[o + 1] = ny / l; N[o + 2] = nz / l;
    }
  }
  update(dt, wanted) {
    this.mesh.visible = this.list.some((b) => b.seen);
    const live = this.list.filter((b) => b.seen && wanted(b));
    if (!live.length) return;
    this.acc = Math.min(this.acc + dt, 0.05); let any = false;
    while (this.acc >= 1 / 60) { this.acc -= 1 / 60; this.t += 1 / 60; any = true; for (const b of live) this.step(b, this.t, 1 / 60); }
    if (!any) return;
    for (const b of live) this.shape(b);
    this.aPos.needsUpdate = this.aNor.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); }
}

// ───────────────────────────────────────────── small shapes made here ─────────────────────────────────────────────

/** Collects free quads and triangles of cloth: ropes and pennants of the garlands. */
class Strips {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.dat = []; this.index = []; }
  corner(p, n, u, v, c, wind) { this.pos.push(...p); this.nor.push(...n); this.uv.push(u, v); this.col.push(...c.map((x) => Math.min(255, Math.round(x * 128))), 0); this.dat.push(12, Math.round(wind * 255), 0, 0); return this.pos.length / 3 - 1; }
  part() { return this.pos.length ? { pos: new Float32Array(this.pos), nor: new Float32Array(this.nor), uv: new Float32Array(this.uv), col: new Uint8Array(this.col), dat: new Uint8Array(this.dat), index: new Uint32Array(this.index) } : null; }
}

const PENNANTS = [[0.95, 0.17, 0.11], [1.3, 0.86, 0.28], [0.18, 0.30, 0.50], [1.35, 1.22, 0.98], [0.24, 0.42, 0.20]];

// ───────────────────────────────────────────── the village ─────────────────────────────────────────────

export function createVillage(ctx) {
  if (!modulesOf(ctx.def?.id).village) return null;                 // no village in the forest: its hut and walls come from worldThings2.js
  const parts = pack?.parts ?? (typeof ctx.parts === 'function' ? ctx.parts('village') : ctx.parts), tiles = pack?.tiles ?? { places: {}, sheet: {} };
  if (!parts?.house0_0) { console.warn('[village] village.glb is not loaded: call loadVillage() first'); return null; }
  const { level, def, H, lamps = [], dirt = [], group } = ctx, places = tiles.places, sheet = tiles.sheet;
  const bin = [], own = (o) => { bin.push(o); return o; };
  const place = (x, y, z, yaw = 0, s = 1) => m4.compose(v3.set(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(s, s, s)).clone();
  const away = ELSEWHERE[def.id] ?? [], marsh = def.id === 'ch03', bed = level.terrain?.groundAt ?? H, tide = level.waterLevel ?? -99;
  const of = (type) => (away.includes(type) ? [] : (def.props ?? []).filter((p) => p.type === type)), at = (p) => { const a = level.pos ? level.pos(p.at) : { x: p.at[0], z: p.at[1] }; return [a.x, a.z]; };
  const rnd = ((s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(4711);
  const state = (id, key) => !!level.objects?.[id]?.state?.[key] || !!level.objects?.[id]?.[key];
  let tier = typeof ctx.tier === 'function' ? ctx.tier() : ctx.tier ?? 'medium';
  if (!REACH[tier]) tier = 'medium';

  // ── what stands where
  const things = [], cloths = [], movers = [], flames = [], chimneys = [], hooks = [], banners = [], pools = [];
  const lods = (name) => { const out = []; for (let l = 0; l < 3; l++) out.push(parts[`${name}_${l}`] ?? out[l - 1]); return out; };
  /** One building: its model in three degrees of detail. size: factor on the reach of detail. */
  function stand(name, x, z, yaw, { y = H(x, z), r = 6, h = 3, size = 1, s = 1, low = 0 } = {}) {
    const M = place(x, y - low, z, yaw, s), L = lods(name), T = { name, x, y: y + h, z, r, size, bits: L.map((p) => (p.solid ? [[p.solid, M]] : [])) };
    things.push(T);
    if (L[0].cloth) cloths.push({ name, x, y: y + h, z, r, size, bits: L.map((p) => [[p.cloth, M]]) });
    return { M, T, spots: (kind) => (places[name]?.[kind] ?? []).map((p) => new THREE.Vector3(...p).applyMatrix4(M)) };
  }
  /** Where a building stands: on the ground, or, where the lake has taken the village, so deep in the water that its windows and roof look out. */
  const floorAt = (type, v, x, z) => { const y = H(x, z), k = SUNK[type]; return marsh && k && y < tide - 0.4 ? Math.max(y, tide - k[v % k.length] - 0.45 * Math.sin(x * 1.7 + z)) : y; };
  /** Lowest ground under a footprint, so that nothing floats on a slope. */
  const lowest = (x, z, r) => { let y = H(x, z); for (let a = 0; a < 6.28; a += 0.785) y = Math.min(y, H(x + Math.cos(a) * r, z + Math.sin(a) * r)); return y; };
  const glow = (p, k, r = 4.6, nx = 0, nz = 0) => lamps.push({ x: p.x, z: p.z, r, k, nx, nz });

  of('house').forEach((p, i) => {
    const [x, z] = at(p), yaw = p.rot ?? 0, v = p.variant ?? 0, lit = p.lit !== false, same = [0, 1, 2, 3, 4, 5, 6].filter((k) => HOUSES[k][0] === v);
    const k = HOUSES[i]?.[0] === v && HOUSES[i][1] === lit && of('house').length === HOUSES.length ? i : same.find((q) => HOUSES[q][1] === lit) ?? same[0], h = stand(`house${k}`, x, z, yaw, { y: floorAt('house', v, x, z), r: [5, 6, 7][v], h: v === 1 ? 4.5 : 3 });
    if (HOUSES[k][1]) {
      for (const q of h.spots('lamp')) { glow(q, 0.50, 4.6, Math.sin(yaw), Math.cos(yaw)); flames.push({ x: q.x, y: q.y, z: q.z, strength: 0.45, lit: () => true }); }
      const inner = h.spots('winb'); h.spots('win').forEach((q, n) => { const nx = q.x - inner[n].x, nz = q.z - inner[n].z, l = Math.hypot(nx, nz) || 1; glow(q, 0.40, 4.4, nx / l, nz / l); });
      for (const q of h.spots('chimney')) chimneys.push({ x: q.x, y: q.y, z: q.z });
    }
    for (const q of h.spots('hook')) hooks.push({ p: q, owner: `h${i}`, nx: Math.sin(yaw), nz: Math.cos(yaw) });
    const dx = v === 2 ? -1.6 : 0.4, dz = [5.0, 5.4, 5.2][v] / 2 + 1.4;
    dirt.push({ x: x + dx * Math.cos(yaw) + dz * Math.sin(yaw), z: z - dx * Math.sin(yaw) + dz * Math.cos(yaw), r: 3.6, k: 0.95 });
  });
  for (const p of of('hut')) { const [x, z] = at(p); stand('hut', x, z, p.rot ?? 0, { y: def.id === 'ch04' ? lowest(x, z, 2.6) + 0.05 : floorAt('hut', 0, x, z), r: 4, h: 2.5 }); dirt.push({ x: x + 3.6 * Math.sin(p.rot ?? 0), z: z + 3.6 * Math.cos(p.rot ?? 0), r: 3, k: 0.9 }); }

  /** Something that turns or swings on its own: near and middle model, its own matrix. */
  function mover(name, M, casts = true) {
    const m = { L: [0, 1].map((l) => parts[`${name}_${l}`]?.solid ?? parts[name]?.solid ?? parts[`${name}_0`].solid), base: M, turn: new THREE.Matrix4(), mesh: null, visible: true, x: M.elements[12], y: M.elements[13], z: M.elements[14], r: 7 };
    m.geo = m.L.map((p) => { const n = p.pos.length / 3, A = room(n); delete A.aSlot; pour(A, 0, p, new THREE.Matrix4()); const g = own(new THREE.BufferGeometry()); for (const k in A) g.setAttribute(k, A[k]); g.setIndex(new THREE.BufferAttribute(p.index, 1)); g.computeBoundingSphere(); m.r = g.boundingSphere.radius + g.boundingSphere.center.length(); return g; });
    m.mesh = new THREE.Mesh(m.geo[0], null); m.mesh.name = `real:${name}`; m.mesh.matrixAutoUpdate = false; m.mesh.castShadow = casts; m.mesh.receiveShadow = true;
    movers.push(m); return m;
  }
  const mills = [], barns = [];
  for (const p of of('windmill')) {
    const [x, z] = at(p), yaw = p.rot ?? 0, y = floorAt('windmill', 0, x, z); stand('mill', x, z, yaw, { y, r: 7, h: 6, size: 1.25 });
    const m = mover('sails', place(x, y, z, yaw).multiply(new THREE.Matrix4().makeTranslation(0, 8.6, 3.15))); m.a = 0.4; mills.push(m);
    dirt.push({ x: x + 4.2 * Math.sin(yaw), z: z + 4.2 * Math.cos(yaw), r: 3.5, k: 0.9 });
  }
  for (const p of of('barn')) {
    const [x, z] = at(p), yaw = p.rot ?? 0, y = floorAt('barn', 0, x, z), b = stand('barn', x, z, yaw, { y, r: 7, h: 3 }), near = (def.props ?? []).filter((o) => o.type === 'barricade' && Math.hypot(at(o)[0] - x, at(o)[1] - z) < 14)[0];
    const wings = [-1, 1].map((s) => { const m = mover(s < 0 ? 'wing_l' : 'wing_r', b.M.clone().multiply(new THREE.Matrix4().makeTranslation(s * 1.55, 0.62, 3.3 + 0.02))); m.side = s; return m; });
    barns.push({ wings, open: near ? 0 : 1, id: near?.id, v: 0 });
    if (y < tide - 0.4) continue;                                    // nobody lights a lamp under water
    for (const q of b.spots('barnlamp')) flames.push({ x: q.x, y: q.y, z: q.z, strength: 0.5, lit: () => true });
    const [lx, lz] = [x + 4.4 * Math.sin(yaw), z + 4.4 * Math.cos(yaw)]; glow({ x: lx, z: lz }, 0.30, 3.4, Math.sin(yaw), Math.cos(yaw)); dirt.push({ x: lx, z: lz, r: 5, k: 0.95 });
  }
  // the house of the lamps: its light goes out with the hearth in front of it
  let tower = null;
  for (const p of of('tower')) {
    const [x, z] = at(p), yaw = p.rot ?? 0, t = stand('tower', x, z, yaw, { r: 5.5, h: 7, size: 1.35 }), hearth = (def.props ?? []).filter((o) => o.type === 'brazier' && Math.hypot(at(o)[0] - x, at(o)[1] - z) < 14)[0];
    const leaf = parts.tower_door?.solid;
    if (leaf) { const M = t.M.clone().multiply(m4.makeTranslation(-0.57, 0.13, 2.36)).multiply(new THREE.Matrix4().makeRotationY(-1.95)); for (const l of [0, 1]) t.T.bits[l].push([leaf, M]); }
    tower = { x, z, y: H(x, z), id: hearth?.id, k: 1 };
    const lit = () => tower.k > 0.4;
    flames.push({ x, y: tower.y + 9.4, z, strength: 1.6, lit }, { x: x + 2.4 * Math.sin(yaw), y: tower.y + 1.5, z: z + 2.4 * Math.cos(yaw), strength: 1.0, lit });
    pools.push({ x: x + 2.75 * Math.sin(yaw), z: z + 2.75 * Math.cos(yaw), yaw, w: 1.15, len: 5.2 });
    dirt.push({ x: x + 5 * Math.sin(yaw), z: z + 5 * Math.cos(yaw), r: 6, k: 1 });
  }
  let bowl = null, beaconId = null, tarp = null;
  for (const p of of('beacon')) {
    const [x, z] = at(p), yaw = p.rot ?? 0, b = stand('beacon', x, z, yaw, { r: 5, h: 5, size: 1.35 });
    bowl = b.spots('bowl')[0]; beaconId = p.id; tarp = mover('tarp', b.M.clone());
    dirt.push({ x, z, r: 6, k: 0.8 });
  }
  for (const p of of('statue')) { const [x, z] = at(p); stand('statue', x, z, p.rot ?? 0, { r: 2.6, h: 2.2, size: 0.95 }); }
  for (const p of of('ruin_pillar')) { const [x, z] = at(p); stand(`pillar${(p.variant ?? 0) % 3}`, x, z, p.rot ?? 0, { r: 3, h: 2, size: 0.8 }); }
  for (const p of of('market_stall')) {
    const [x, z] = at(p), yaw = p.rot ?? 0, s = stand(`stall${(p.variant ?? 0) % 3}`, x, z, yaw, { y: lowest(x, z, 1.2), r: 2.8, h: 1.4, size: 0.75 });
    if (parts.hrail) for (const q of [-1.68, 1.68]) {                   // a thin pole on the back post carries the garland over all heads
      const pole = s.M.clone().multiply(new THREE.Matrix4().makeTranslation(q, 1.5, -0.98)).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(0.62, 0.62, 2.55));
      s.T.bits.forEach((l) => l.push([parts.hrail.solid, pole, { tint: 1.1 }]));
      hooks.push({ p: new THREE.Vector3(q, 4.0, -0.98).applyMatrix4(s.M), owner: `s${x}`, nx: 0, nz: 0 });
    }
    dirt.push({ x, z, r: 2.8, k: 0.8 });
  }
  for (const p of of('banner')) {
    const [x, z] = at(p), yaw = p.rot ?? 0; stand('flagpole', x, z, yaw, { r: 1.2, h: 2.6, size: 0.8 });
    banners.push({ x: x + 0.06 * Math.sin(yaw), y: H(x, z) + 4.66, z: z + 0.06 * Math.cos(yaw), yaw });
    hooks.push({ p: new THREE.Vector3(x, H(x, z) + 4.98, z), owner: `b${x}`, nx: 0, nz: 0 });
  }

  // graves stand exactly where the level's own scatter put them
  const known = level.props?.batch?._pools, stones = [];
  for (const q of Array.isArray(known) ? known : []) {
    const v = /^graves:(\d)$/.exec(q.key)?.[1];
    if (v !== undefined && q.matrices) for (let i = 0; i + 16 <= q.matrices.length; i += 16) stones.push({ v: +v % 3, m: new THREE.Matrix4().fromArray(q.matrices, i) });
  }
  if (!stones.length) for (const p of of('graves')) { const [x, z] = at(p); for (const c of level.props?.colliders ?? []) if (c.r > 0.2 && c.r < 0.4 && Math.hypot(c.x - x, c.z - z) < (p.r ?? 10) + 1) stones.push({ v: stones.length % 3, m: place(c.x, H(c.x, c.z), c.z, p.rot ?? 0, c.r / 0.3) }); }
  const yard = new Map();
  for (const { v, m } of stones) {
    const x = m.elements[12], z = m.elements[14], k = `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
    if (!yard.has(k)) { const t = { name: 'graves', x: 0, y: H(x, z) + 0.6, z: 0, r: 6.5, size: 0.55, n: 0, bits: [[], [], []] }; yard.set(k, t); things.push(t); }
    const t = yard.get(k); t.x += x; t.z += z; t.n++; lods(`grave${v}`).forEach((p, l) => t.bits[l].push([p.solid, m]));
  }
  for (const t of yard.values()) { t.x /= t.n; t.z /= t.n; }

  /** A line made of pieces of one length that follow the ground. */
  function line(p, kit, len, size, tall = 1) {
    const e = lineEnds(level, p); if (!e) return;
    const dx = e.b.x - e.a.x, dz = e.b.z - e.a.z, L = Math.hypot(dx, dz), n = Math.max(1, Math.round(L / len)), k = L / n / len, ux = dx / L, uz = dz / L, yaw = Math.atan2(dx, dz), per = 4;
    for (let c = 0; c < n; c += per) {
      const m = Math.min(n, c + per), t = { name: kit, x: e.a.x + dx * (c + m) / 2 / n, z: e.a.z + dz * (c + m) / 2 / n, r: L / n * per / 2 + 1, size, bits: [[], [], []] }; t.y = H(t.x, t.z) + 1.2;
      for (let i = c; i < m; i++) {
        const x = e.a.x + dx * i / n, z = e.a.z + dz * i / n, M = place(x, 0, z, yaw).multiply(new THREE.Matrix4().makeScale(1, tall, k)), y0 = [H(x, z), H(x + dx / n, z + dz / n)].map((y) => (marsh ? Math.max(y, tide - 0.7) : y));
        const warp = (q) => { const s = Math.max(0, Math.min(1, ((q.x - x) * ux + (q.z - z) * uz) / (L / n))); q.y += y0[0] + (y0[1] - y0[0]) * s; };
        lods(`${kit}${Math.floor(rnd() * 3)}`).forEach((q, l) => t.bits[l].push([q.solid, M, { warp }]));
      }
      things.push(t);
    }
  }
  for (const p of of('wall')) line(p, 'vwall', 2.4, 0.7, def.id !== 'ch01' && p.height ? Math.max(1, p.height / 2.25) : 1);
  for (const p of of('palisade')) line(p, 'pal', 2.2, 0.75);

  for (const p of of('bridge')) {                                    // feet stand on the ground: the planks lie just over it (old deck: + 0.1, shoes sank in)
    const [x, z] = at(p), yaw = p.rot ?? 0, len = Math.max(6, p.length ?? 12), w = Math.max(2.4, p.width ?? 3.4), s = Math.sin(yaw), c = Math.cos(yaw), water = level.waterLevel === null ? -Infinity : level.waterLevel + 0.16;
    const to = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c], deck = (lz) => Math.max(H(...to(0, lz)) + 0.07, water), bits = [[], []];
    const flat = (lz) => (deck(lz - 0.5) + 2 * deck(lz) + deck(lz + 0.5)) / 4;                    // the ground is a little uneven, planks are not
    const spot = (lx, ly, lz, pitch, sc = [1, 1, 1], turn = 0) => new THREE.Matrix4().compose(new THREE.Vector3(...to(lx, lz)).setZ(to(lx, lz)[1]).setY(ly), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw + turn, 0, 'YXZ')), new THREE.Vector3(...sc));
    const slope = (lz, d = 0.3) => -Math.atan2(flat(lz + d) - flat(lz - d), 2 * d), n = Math.round(len / 0.292);
    for (let i = 0; i < n; i++) { const lz = -len / 2 + (i + 0.5) * len / n, m = spot((rnd() - 0.5) * 0.10, Math.max(flat(lz), deck(lz) - 0.02) + (rnd() - 0.5) * 0.012, lz, slope(lz), [w / 4.12, 1, len / n / 0.292], (rnd() - 0.5) * 0.025); for (const l of bits) l.push([parts[`plank${Math.floor(rnd() * 4)}`].solid, m, { tint: 0.82 + rnd() * 0.32 }]); }
    const seg = Math.round(len / 1.75);
    for (let i = 0; i < seg; i++) {
      const a = -len / 2 + i * len / seg, b = a + len / seg, ya = flat(a), yb = flat(b), d = Math.hypot(b - a, yb - ya), pitch = -Math.atan2(yb - ya, b - a);
      for (const e of [-1, 1]) {
        for (const l of bits) { l.push([parts.stringer.solid, spot(e * (w / 2 - 0.25), ya, a, pitch, [1, 1, d])]); for (const h of [0.95, 0.50]) l.push([parts.hrail.solid, spot(e * (w / 2 - 0.06), ya + h, a, pitch, h > 0.6 ? [1, 1, d] : [0.62, 0.62, d]), { tint: h > 0.6 ? 1 : 0.85 }]); }
      }
    }
    for (let i = 0; i <= seg; i++) { const lz = Math.max(-len / 2 + 0.1, Math.min(len / 2 - 0.1, -len / 2 + i * len / seg)); for (const e of [-1, 1]) for (const l of bits) l.push([parts.rpost.solid, spot(e * (w / 2 - 0.06), flat(lz), lz, 0, [1, 1, 1], e < 0 ? Math.PI : 0)]); }
    for (const e of [-1, 1]) {
      for (const l of bits) l.push([parts.abut.solid, spot(0, deck(e * len / 2) - 0.10, e * len / 2, 0, [(w + 2.2) / 6.1, 1, 1])]);
      for (const f of [-1, 1]) bits.forEach((l, k) => l.push([(parts[`bpillar_${k}`]).solid, spot(f * (w / 2 + 0.55), deck(e * len / 2) - 0.05, e * len / 2, 0, [1, 1, 1], e > 0 ? 0 : Math.PI)]));
    }
    things.push({ name: 'bridge', x, y: deck(0) + 0.8, z, r: len / 2 + 1.5, size: 0.9, bits: [bits[0], bits[1], bits[1]] });
    dirt.push({ x: to(0, len / 2 + 1.5)[0], z: to(0, len / 2 + 1.5)[1], r: 3.4, k: 0.9 }, { x: to(0, -len / 2 - 1.5)[0], z: to(0, -len / 2 - 1.5)[1], r: 3.4, k: 0.9 });
  }

  // garlands between eaves, stalls and poles: hung for a feast that never came; one has torn
  const homes = of('house').map((p) => at(p)), strung = [], used = new Map();
  if (of('market_stall').length) {
    const pairs = [];
    hooks.forEach((a, i) => hooks.forEach((b, j) => {
      if (j <= i || a.owner === b.owner) return;
      const d = Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z);
      if (d < 5 || d > 22) return;
      for (const [hx, hz] of homes) { const t = Math.max(0, Math.min(1, ((hx - a.p.x) * (b.p.x - a.p.x) + (hz - a.p.z) * (b.p.z - a.p.z)) / (d * d))); if (t > 0.08 && t < 0.92 && Math.hypot(a.p.x + (b.p.x - a.p.x) * t - hx, a.p.z + (b.p.z - a.p.z) * t - hz) < 4.2) return; }
      let sag = 0.045 * d + 0.25;                                       // no lower than a tall man reaches; towards the eaves it may come down
      for (let t = 0.1; t < 0.95; t += 0.1) { const e = Math.min(t, 1 - t) * d, floor = H(a.p.x + (b.p.x - a.p.x) * t, a.p.z + (b.p.z - a.p.z) * t) + (e < 2 ? 2.2 : 2.75); sag = Math.min(sag, (a.p.y + (b.p.y - a.p.y) * t - floor) / (4 * t * (1 - t))); }
      if (sag < 0.12) return;
      pairs.push({ a, b, d, sag });
    }));
    pairs.sort((p, q) => p.d - q.d);
    for (const g of pairs) { const { a, b, d } = g; const key = [a.owner, b.owner].sort().join(); if (strung.length >= 9 || used.get(a) || used.get(b) || used.get(key)) continue; used.set(a, 1); used.set(b, 1); used.set(key, 1); strung.push({ a: a.p, b: b.p, d, sag: g.sag }); }
  }
  strung.forEach((g, gi) => {
    const S = new Strips(), n = Math.max(6, Math.round(g.d / 0.55)), sag = g.sag, dx = (g.b.x - g.a.x) / g.d, dz = (g.b.z - g.a.z) / g.d, side = [-dz, 0, dx], torn = gi === 3;
    const pt = (t) => torn && t > 0.42 ? null : [g.a.x + (g.b.x - g.a.x) * (torn ? Math.min(t, 0.10 + t * 0.25) : t), (torn ? g.a.y - Math.min(g.a.y - H(g.a.x, g.a.z) - 0.25, t * g.d * 0.85) : g.a.y + (g.b.y - g.a.y) * t - sag * 4 * t * (1 - t)), g.a.z + (g.b.z - g.a.z) * (torn ? Math.min(t, 0.10 + t * 0.25) : t)];
    const [rx, ry, , rh] = sheet.rope ?? [0, 0, 1, 1], [lx, ly, lw, lh] = sheet.linen ?? [0, 0, 1, 1], T = { name: 'garland', x: (g.a.x + g.b.x) / 2, z: (g.a.z + g.b.z) / 2, y: (g.a.y + g.b.y) / 2 - sag / 2, r: g.d / 2 + 1, size: 1.2, bits: [[], [], []] }, R = { ...T, bits: [[], [], []] };
    let last = null;
    for (let i = 0; i <= n; i++) {
      const p = pt(i / n); if (!p) break;
      const free = torn ? i / n : 0.12 * Math.sin(Math.PI * i / n), at2 = [0.011, -0.011].map((o) => S.corner([p[0] + side[0] * o * 0.6, p[1] + o, p[2] + side[2] * o * 0.6], [side[0], 0.3, side[2]], rx + 0.08 * (o > 0), ry + rh * (i % 2), [1, 0.95, 0.85], free));
      if (last) S.index.push(last[0], last[1], at2[1], last[0], at2[1], at2[0]);
      last = at2;
      const q = pt((i + 0.8) / n);
      if (i === n || !q) continue;
      if (!torn && i % 5 === 2 && Math.min(i, n - i) / n * g.d > 1.6 && p[1] - H(p[0], p[2]) > 2.95) {
        const M = place(p[0], p[1], p[2], rnd() * 6.28, 0.9 + rnd() * 0.3), lamp = lods('festlamp');
        lamp.forEach((l, k) => { if (l.cloth) T.bits[k].push([l.cloth, M]); if (l.solid) R.bits[k].push([l.solid, M]); });
      } else {
        const c = PENNANTS[(i + gi) % 5].map((k) => k * (0.8 + rnd() * 0.3)), mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.34 - rnd() * 0.05, (p[2] + q[2]) / 2], u = lx + (0.1 + rnd() * 0.6) * lw, v = ly + (0.1 + rnd() * 0.6) * lh;
        const a = S.corner(p, side, u, v, c, free), b = S.corner(q, side, u + 0.09, v, c, free), m = S.corner(mid, side, u + 0.045, v + 0.08, c, Math.min(1, free + 0.75));
        S.index.push(a, m, b);
      }
    }
    const strip = S.part(); if (strip) for (const l of T.bits) l.push([strip, new THREE.Matrix4()]);
    cloths.push(T); if (R.bits[0].length) things.push(R);
  });

  // ── meshes
  let slot = 0;
  for (const t of things.concat(cloths)) { t.slot = slot; slot += 3; t.f = 1; t.lod = undefined; }
  if (slot > SLOTS * 4) { console.warn(`[village] ${slot} places for ${SLOTS * 4}`); for (const t of things.concat(cloths)) t.slot = Math.min(t.slot, SLOTS * 4 - 3); }
  const mats = {};
  const M = (kind) => { const low = tier === 'low'; return (mats[`${kind}${low ? 'Low' : ''}`] ??= own(villageMaterial({ low, cloth: kind === 'cloth' || kind === 'flag', still: kind === 'move' || kind === 'flag' }))); };
  const root = new THREE.Group(); root.name = 'real:village'; group?.add(root);
  const store = own(new Store(things, M('solid'), 'real:buildings', true)), hung = cloths.length ? own(new Store(cloths, M('cloth'), 'real:cloths', true)) : null, flags = banners.length ? own(new Banners(banners, M('flag'), def.id === 'ch04' ? [0.53, 0.53, 0.38, 0.38] : sheet.banner ?? [0, 0, 1, 1], def.id === 'ch04')) : null;
  root.add(store.mesh, store.shade); if (hung) root.add(hung.mesh, hung.shade); if (flags) root.add(flags.mesh);
  for (const m of movers) { m.mesh.material = M('move'); root.add(m.mesh); }

  // light that falls out of the tower door on whatever ground lies there: it multiplies the picture, so grass and stones stay visible
  let spill = null;
  if (pools.length) {
    const P = [], Q = [], I = [];
    for (const p of pools) {
      const n = 10, m = 6, from = P.length / 3;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) {
        const v = j / n, u = i / m * 2 - 1, w = p.w * (0.62 + v * 1.7), lx = u * w, lz = v * p.len, x = p.x + lx * Math.cos(p.yaw) + lz * Math.sin(p.yaw), z = p.z - lx * Math.sin(p.yaw) + lz * Math.cos(p.yaw);
        P.push(x, H(x, z) + 0.035, z); Q.push(u, v);
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = from + j * (m + 1) + i, b = a + m + 1; I.push(a, b, b + 1, a, b + 1, a + 1); }
    }
    const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(Q), 2)); g.setIndex(I); g.computeBoundingSphere();
    const mat = own(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { uK: { value: 0 }, uFlick: U.uFlick }, vertexShader: 'varying vec2 vQ; void main() { vQ = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vQ; uniform float uK; uniform float uFlick; void main() { float e = smoothstep(1.0, 0.25 + 0.3 * (1.0 - vQ.y), abs(vQ.x)) * pow(1.0 - vQ.y, 1.6) * smoothstep(0.0, 0.05, vQ.y + 0.03); gl_FragColor = vec4(vec3(3.4, 1.5, 0.45) * e * uK * uFlick, 0.0); }' }));
    spill = new THREE.Mesh(g, mat); spill.name = 'real:doorlight'; spill.renderOrder = 5; spill.matrixAutoUpdate = false; root.add(spill);
  }

  // ── every frame
  const eye = new THREE.Vector3(1e9, 0, 0), ball = new THREE.Sphere(), frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), rot = new THREE.Matrix4(), sum = { tris: 0, shade: 0, ms: 0 };
  let time = 0, flare = beaconId && state(beaconId, 'lit') ? 1 : 0, wake = flare, fresh = true;
  const seen = (t, more) => { ball.center.set(t.x, t.y, t.z); ball.radius = t.r + more; return frustum.intersectsSphere(ball); };
  const fades = shared.uFade.value, setFade = (s, f) => { const v = fades[s >> 2], k = s & 3; if (k === 0) v.x = f; else if (k === 1) v.y = f; else if (k === 2) v.z = f; else v.w = f; };

  function choose(S, dt, jump) {
    const R = REACH[tier];
    S.want.length = S.cast.length = 0;
    for (const t of S.things) {
      const d = Math.max(0, Math.hypot(t.x - eye.x, t.y - eye.y, t.z - eye.z) - t.r), near = R.near * t.size, mid = R.mid * t.size, slack = t.lod === undefined ? 0 : 1.2;
      if (d < R.cast) S.cast.push(t.spans[1]);
      if (!seen(t, t.shown ? 5 : 2)) { t.shown = false; t.lod = t.lod !== undefined && t.f >= 1 && !jump ? t.lod : undefined; continue; }
      const want = d < near + (t.lod === 0 ? slack : -slack) ? 0 : d < mid + (t.lod === 2 ? -slack : slack) ? 1 : 2;
      if (t.lod === undefined || jump || !t.shown) { t.lod = want; t.f = 1; } else if (want !== t.lod && t.f >= 1) { t.old = t.lod; t.lod = want; t.f = 0; }
      t.shown = true;
      if (t.f < 1) t.f = Math.min(1, t.f + dt * 2.5);
      setFade(t.slot + t.lod, t.f >= 1 ? 1 : Math.max(0.002, t.f));
      S.want.push(t.spans[t.lod]);
      if (t.f < 1) { setFade(t.slot + t.old, -Math.max(0.002, t.f)); S.want.push(t.spans[t.old]); }
    }
    S.end();
  }

  /** Lights follow the story: the hearth of the tower goes out, the great fire wakes the candles. */
  function lights(dt) {
    const G = shared.uGroup.value, hearth = !tower?.id || state(tower.id, 'lit'), fire = !!beaconId && state(beaconId, 'lit');
    if (tower) tower.k += ((hearth || fire ? 1 : 0) - tower.k) * Math.min(1, dt * (hearth ? 1.5 : 2.6));
    flare += ((fire ? 1 : 0) - flare) * Math.min(1, dt * 0.8);                                           // runes and embers
    wake += ((fire ? 1 : 0) - wake) * Math.min(1, dt * 0.28);                                            // the village follows slowly
    const pulse = 0.9 + 0.1 * Math.sin(time * 1.3) * Math.sin(time * 0.71);
    G[WARM].set(1, 1, 1, 1 + 0.35 * wake);
    const c = 1 - wake; G[COLD].set(0.40 * c + wake, 1.05 * c + wake, 4.4 * c + wake, (0.42 * c + wake) * pulse);
    G[DARK].set(1, 1, 1, 0.012 + 0.25 * wake);
    G[TOWER].set(1, 1, 1, tower ? tower.k * (1.25 + 0.06 * Math.sin(time * 7.3)) : 1);
    G[RUNE].set(1, 1, 1, flare * (1 + 0.12 * Math.sin(time * 2.1)));
    G[FEST].set(1, 1, 1, 0.015 + 0.9 * wake);
    G[BARN].set(1, 1, 1, marsh ? 0 : 0.85);
    if (spill) { spill.material.uniforms.uK.value = tower?.k ?? 0; spill.visible = (tower?.k ?? 0) > 0.02 && Math.hypot(tower.x - eye.x, tower.z - eye.z) < 60; }
    if (tarp) tarp.visible = flare < 0.05;
  }

  function moves(dt) {
    for (const m of mills) { m.a -= dt * (marsh ? 0.05 : 1) * (0.42 + 0.10 * Math.sin(time * 0.21)); m.turn.makeRotationZ(m.a); }
    for (const b of barns) {
      const go = b.id ? state(b.id, 'broken') : true; b.v += ((go ? 1 : 0) - b.v) * Math.min(1, dt * 1.4); if (go && b.v > 0.995) b.v = 1;
      const breath = 0.012 * Math.sin(time * 0.9) * (1 - b.v);
      for (const w of b.wings) w.turn.makeRotationY(w.side * ((w.side < 0 ? 0.10 : 0.17) + breath + (w.side < 0 ? 1.75 : 1.95) * b.v));
    }
    for (const m of movers) {
      const d = Math.hypot(m.x - eye.x, m.z - eye.z);
      ball.center.set(m.x, m.y, m.z); ball.radius = m.r;
      m.mesh.visible = m.visible && (d < 45 || frustum.intersectsSphere(ball)) && d < 260;
      if (!m.mesh.visible) continue;
      m.mesh.geometry = m.geo[d < REACH[tier].near * 1.5 ? 0 : 1]; m.mesh.castShadow = d < REACH[tier].cast;
      m.mesh.matrix.multiplyMatrices(m.base, rot.copy(m.turn)); m.mesh.matrixWorldNeedsUpdate = true;
    }
  }

  const village = {
    group: root, flames, chimneys, /** Middle of the iron bowl of the great beacon, on its rim. */ bowl,
    /** Places of the sheet s12 for others who want iron, rope, linen or paper: name → [u, v, w, h]. */ sheet, stats: sum,
    update(dt, camera) {
      const t0 = performance.now(); time += dt;
      camera.updateMatrixWorld(); pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
      const jump = fresh || camera.position.distanceTo(eye) > 2.5; eye.copy(camera.position); fresh = false;
      choose(store, dt, jump); if (hung) choose(hung, dt, jump);
      lights(dt); moves(dt);
      if (flags) { for (const b of flags.list) { ball.center.set(b.x, b.y - 1.5, b.z); ball.radius = 2.4; b.d = Math.hypot(b.x - eye.x, b.z - eye.z); b.seen = b.d < 200 && (frustum.intersectsSphere(ball) || b.d < 25); } flags.update(dt, (b) => b.d < REACH[tier].cloth); }
      sum.tris = store.tris + (hung?.tris ?? 0); sum.shade = (store.count + (hung?.count ?? 0)) / 3; sum.ms = performance.now() - t0;
    },
    setTier(name) {
      if (!REACH[name] || name === tier) return;
      tier = name; fresh = true;
      store.mesh.material = store.shade.material = M('solid'); if (hung) hung.mesh.material = hung.shade.material = M('cloth'); if (flags) flags.mesh.material = M('flag');
      for (const m of movers) m.mesh.material = M('move');
    },
    /** 0 … 1: how much ash lies on roofs and sills (default 1). */
    setAsh(k) { shared.uAsh.value = k; },
    dispose() { root.removeFromParent(); for (const o of bin) o.dispose?.(); },
  };
  return village;
}

/** variant and lit of the seven houses in village.glb, in the order of the chapter (HOUSES in world_village.py). */
const HOUSES = [[1, true], [0, false], [2, true], [0, false], [2, false], [1, false], [0, true]];
