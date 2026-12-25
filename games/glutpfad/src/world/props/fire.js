// Fire and glow for props: every flame, halo and light pillar of a level is one instanced billboard mesh with an
// animated shader; real point lights come from a tiny pool that follows the lit sources nearest to the player.
import * as THREE from '../../three.js';
import { G } from '../../core/ctx.js';
import { getNoiseTexture } from '../../render/materials.js';
import { lin } from './geo.js';

/** Sprite kinds (stored per instance). */
export const SPRITE = { flame: 0, glow: 1, pillar: 2 };

/** Warm fire colour used by default (linear). */
export const FIRE_COLOR = [1.0, 0.36, 0.07];

const VERT = /* glsl */`
  attribute vec3 iPos;
  attribute vec4 iParam;      // width, height, seed, kind
  attribute vec4 iColor;      // rgb, amplitude
  uniform float uTime;
  varying vec2 vUv;
  varying vec4 vColor;
  varying vec2 vSeedKind;
  varying float vDepth;
  void main() {
    float kind = iParam.w;
    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 right = camRight, up = camUp;
    vec2 q = position.xy;
    if (kind > 0.5 && kind < 1.5) {
      q.y -= 0.5;                                           // halo: centred, faces the camera
    } else {
      right = normalize(vec3(camRight.x, 0.0, camRight.z)); // flame and pillar stay upright
      up = vec3(0.0, 1.0, 0.0);
    }
    float flick = kind < 0.5 ? 1.0 + 0.07 * sin(uTime * 9.0 + iParam.z * 40.0) : 1.0;
    vec3 wp = iPos + right * (q.x * iParam.x) + up * (q.y * iParam.y * flick);
    vec4 mv = viewMatrix * vec4(wp, 1.0);
    gl_Position = projectionMatrix * mv;
    if (kind > 0.5 && kind < 1.5) {
      // depth-test halos a little closer to the camera: the ground must not cut them off in a hard line
      float pull = min(min(iParam.x * 0.9, 1.6), max(0.0, -mv.z * 0.5));
      vec4 near = projectionMatrix * vec4(mv.xy, mv.z + pull, 1.0);
      gl_Position.z = near.z / near.w * gl_Position.w;
    }
    vUv = uv;
    vColor = iColor;
    vSeedKind = vec2(iParam.z, kind);
    vDepth = -mv.z;
  }
`;

const FRAG = /* glsl */`
  uniform sampler2D uNoise;
  uniform float uTime;
  uniform float uFogDensity;
  varying vec2 vUv;
  varying vec4 vColor;
  varying vec2 vSeedKind;
  varying float vDepth;
  void main() {
    float seed = vSeedKind.x, kind = vSeedKind.y;
    vec3 tint = vColor.rgb;
    vec3 col;
    float fogK = 1.0;
    if (kind < 0.5) {
      // flame: teardrop mask eaten by upward scrolling noise
      float n1 = texture2D(uNoise, vec2(vUv.x * 0.55 + seed, vUv.y * 0.5 - uTime * 0.85 + seed * 3.0)).r;
      float n2 = texture2D(uNoise, vec2(vUv.x * 1.2 - seed, vUv.y * 1.0 - uTime * 1.55)).g;
      float n = n1 * 0.62 + n2 * 0.38;
      float x = (vUv.x - 0.5) * 2.0 + (n - 0.5) * 0.7 * vUv.y;
      float width = (1.0 - vUv.y) * (0.5 + 0.5 * smoothstep(0.0, 0.22, vUv.y)) * 0.92;
      float body = clamp((width - abs(x)) / max(width, 0.001), 0.0, 1.0);
      float heat = body * (1.15 - vUv.y * 0.8) + (n - 0.55) * (0.35 + vUv.y * 0.9);
      heat *= smoothstep(1.0, 0.72, vUv.y) * smoothstep(1.0, 0.62, abs(x));       // nothing may touch the quad border
      heat = clamp(heat, 0.0, 1.0) * smoothstep(0.0, 0.07, vUv.y);
      vec3 edge = tint * vec3(0.85, 0.42, 0.3);
      col = mix(edge, tint, smoothstep(0.12, 0.45, heat));
      col = mix(col, mix(tint, vec3(1.0), 0.72), smoothstep(0.5, 0.95, heat));
      col *= smoothstep(0.05, 0.3, heat) * 3.4;
    } else if (kind < 1.5) {
      float r = length(vUv - 0.5) * 2.0;
      float a = pow(max(0.0, 1.0 - r), 2.4);
      col = tint * a * (0.92 + 0.08 * sin(uTime * 7.0 + seed * 50.0));
    } else {
      // light pillar: soft column with slow rising shimmer, fading into the sky
      float x = abs(vUv.x - 0.5) * 2.0;
      float n = texture2D(uNoise, vec2(vUv.x * 0.35 + seed, vUv.y * 2.2 - uTime * 0.07)).r;
      float core = pow(max(0.0, 1.0 - x), 3.0);
      float halo = pow(max(0.0, 1.0 - x), 1.4) * 0.35;
      float vert = smoothstep(0.0, 0.015, vUv.y) * pow(1.0 - vUv.y, 1.6);
      col = tint * (core * (0.75 + 0.5 * n) + halo) * vert;
      fogK = 0.35;                                          // a landmark: it reaches through the haze
    }
    float fog = exp(-uFogDensity * uFogDensity * vDepth * vDepth * fogK);
    gl_FragColor = vec4(col * vColor.a * fog, 1.0);
  }
`;

// Point lights are the most expensive thing in the lit shaders: with Milo's lantern and the effect pool the mobile
// tiers stay at the contract's four (low 1 + 1 + 1, medium 1 + 2 + 1).
const LIGHT_SLOTS = { low: 1, medium: 2, high: 2 };
const RESELECT_INTERVAL = 0.15;

/**
 * Owns the sprite mesh and the point-light pool of one level.
 */
export class FireSystem {
  /** @param {number} [capacity] initial number of sprites */
  constructor(capacity = 96) {
    this.root = new THREE.Group();
    this.root.name = 'props:fire';
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { uTime: { value: 0 }, uNoise: { value: getNoiseTexture() }, uFogDensity: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.count = 0;
    this._free = [];
    this._alloc(capacity);
    /** @type {LightSource[]} */
    this.sources = [];
    this.lights = [];
    const slots = LIGHT_SLOTS[G.renderer?.quality] ?? 3;
    for (let k = 0; k < slots; k++) {
      const light = new THREE.PointLight(0xffa050, 0, 20, 2);
      light.castShadow = false;
      this.root.add(light);
      this.lights.push({ light, src: null, want: null, level: 0 });
    }
    this._time = 0;
    this._reselect = 0;
    this._best = new Array(slots).fill(null);
  }

  _alloc(capacity) {
    const old = this.geometry;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const make = (name, size) => {
      const attr = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
      attr.setUsage(THREE.DynamicDrawUsage);
      if (old) attr.array.set(old.getAttribute(name).array);
      g.setAttribute(name, attr);
      return attr;
    };
    this._pos = make('iPos', 3);
    this._param = make('iParam', 4);
    this._color = make('iColor', 4);
    g.instanceCount = this.count;
    this.capacity = capacity;
    this.geometry = g;
    if (this.mesh) { this.mesh.geometry = g; old.dispose(); } else {
      this.mesh = new THREE.Mesh(g, this.material);
      this.mesh.name = 'sprites';
      this.mesh.frustumCulled = false;
      this.mesh.renderOrder = 5;
      this.root.add(this.mesh);
    }
  }

  /**
   * Add a billboard sprite.
   * @param {{kind?:'flame'|'glow'|'pillar', x:number, y:number, z:number, w:number, h?:number, color?:number|number[], amp?:number}} o
   *   flame/pillar: (x,y,z) is the bottom centre; glow: the centre. color: hex sRGB or linear rgb.
   * @returns {number} sprite handle
   */
  add(o) {
    let i = this._free.pop();
    if (i === undefined) {
      if (this.count >= this.capacity) this._alloc(this.capacity * 2);
      i = this.count++;
      this.geometry.instanceCount = this.count;
    }
    const c = lin(o.color ?? FIRE_COLOR);
    this._pos.setXYZ(i, o.x, o.y, o.z);
    this._param.setXYZW(i, o.w, o.h ?? o.w, Math.random(), SPRITE[o.kind ?? 'flame'] ?? 0);
    this._color.setXYZW(i, c[0], c[1], c[2], o.amp ?? 1);
    this._pos.needsUpdate = this._param.needsUpdate = this._color.needsUpdate = true;
    return i;
  }

  /** Brightness of a sprite (0 hides it). */
  setAmp(i, amp) {
    if (this._color.getW(i) === amp) return;
    this._color.setW(i, amp);
    this._color.needsUpdate = true;
  }

  /** Move a sprite. */
  setPos(i, x, y, z) { this._pos.setXYZ(i, x, y, z); this._pos.needsUpdate = true; }

  /** Resize a sprite. */
  setSize(i, w, h = w) { this._param.setX(i, w); this._param.setY(i, h); this._param.needsUpdate = true; }

  /** Hide a sprite and recycle its slot. */
  remove(i) { this.setAmp(i, 0); this._free.push(i); }

  /**
   * Register a light source that may receive one of the pooled point lights while it is among the nearest.
   * @param {{x:number, y:number, z:number, color?:number|number[], intensity?:number, dist?:number, flicker?:number, on?:number, priority?:number}} o
   * @returns {LightSource} mutable record: change `on` (0..1), position or intensity at any time
   */
  addLight(o) {
    const c = lin(o.color ?? 0xffa24a);
    const src = { x: o.x, y: o.y, z: o.z, color: new THREE.Color(c[0], c[1], c[2]), intensity: o.intensity ?? 30, dist: o.dist ?? 16,
      flicker: o.flicker ?? 0.14, on: o.on ?? 1, priority: o.priority ?? 1, phase: Math.random() * 60, score: 0 };
    this.sources.push(src);
    return src;
  }

  /** Forget a light source. */
  removeLight(src) {
    const k = this.sources.indexOf(src);
    if (k >= 0) { this.sources[k] = this.sources[this.sources.length - 1]; this.sources.pop(); }
    for (const slot of this.lights) if (slot.src === src) slot.src = null;
  }

  _select(focus) {
    const best = this._best, sources = this.sources;
    best.fill(null);
    for (let k = 0; k < sources.length; k++) {
      const s = sources[k];
      if (s.on < 0.02) { s.score = Infinity; continue; }
      const dx = s.x - focus.x, dz = s.z - focus.z, reach = s.dist * 2.5 * s.priority;
      const d2 = dx * dx + dz * dz;
      s.score = d2 > reach * reach ? Infinity : d2 / (s.priority * s.priority);
      if (s.score === Infinity) continue;
      for (let b = 0; b < best.length; b++) {            // insertion into the short best list
        if (best[b] === null || s.score < best[b].score) {
          for (let m = best.length - 1; m > b; m--) best[m] = best[m - 1];
          best[b] = s;
          break;
        }
      }
    }
    for (const slot of this.lights) if (slot.src && !best.includes(slot.src)) slot.want = null; else slot.want = slot.src;
    for (let b = 0; b < best.length; b++) {
      const s = best[b];
      if (!s || this.lights.some((slot) => slot.want === s)) continue;
      const free = this.lights.find((slot) => slot.want === null && (slot.src === null || slot.level < 0.03));
      if (free) { free.src = s; free.want = s; free.level = 0; }
    }
  }

  /**
   * Animate flames and reassign the pooled lights.
   * @param {number} dt @param {{x:number, z:number}|null} focus player or camera position
   */
  update(dt, focus) {
    this._time += dt;
    const u = this.material.uniforms;
    u.uTime.value = this._time;
    const fog = G.scene?.fog;
    u.uFogDensity.value = fog ? (fog.isFogExp2 ? fog.density : 1.6 / Math.max(1, fog.far ?? 200)) : 0;
    this._reselect -= dt;
    if (this._reselect <= 0 && focus) { this._reselect = RESELECT_INTERVAL; this._select(focus); }
    const t = this._time;
    for (const slot of this.lights) {
      const s = slot.src, active = s !== null && slot.want === s;
      slot.level += ((active ? 1 : 0) - slot.level) * Math.min(1, dt * (active ? 3.5 : 6));
      if (!s) { slot.light.intensity = 0; continue; }
      if (!active && slot.level < 0.02) { slot.src = null; slot.light.intensity = 0; continue; }
      const f = 1 + s.flicker * (0.5 * Math.sin(t * 11.3 + s.phase) + 0.3 * Math.sin(t * 23.7 + s.phase * 2.1) + 0.2 * Math.sin(t * 5.1 + s.phase * 0.7));
      slot.light.position.set(s.x, s.y, s.z);
      slot.light.color.copy(s.color);
      slot.light.distance = s.dist;
      slot.light.intensity = s.intensity * s.on * slot.level * f;
    }
  }

  /** Free GPU resources. */
  dispose() {
    this.geometry.dispose();
    this.material.dispose();
    this.root.removeFromParent();
    this.root.clear();
    this.sources.length = 0;
    this.lights.length = 0;
  }
}

/**
 * @typedef {{x:number, y:number, z:number, color:THREE.Color, intensity:number, dist:number, flicker:number, on:number,
 *            priority:number, phase:number, score:number}} LightSource
 */
