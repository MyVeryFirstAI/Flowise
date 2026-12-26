// A prop model: geometry per material plus the colliders, fire/glow emitters and moving parts that belong to it,
// all in the model's local space (origin on the ground, +Z is the front).
import { Geo } from './geo.js';

/**
 * Builder handed to model functions. `m(material)` returns the geometry accumulator of that material.
 */
export class Parts {
  /** @param {number} seed @param {boolean} [dark] nothing burns or glows in this model */
  constructor(seed = 1, dark = false) {
    this.seed = seed;
    /** a building without fire: no flames, lamps or embers, panes and lamps are black */
    this.dark = dark;
    this.geos = new Map();
    /** local colliders: {x,z,r,h?} or {x1,z1,x2,z2,thick,h?} */
    this.colliders = [];
    /** local emitters: {kind,x,y,z,w,h,color,amp,light?} */
    this.emitters = [];
    /** separately animated parts: {name, mat, data, pivot:[x,y,z], axis:'x'|'y'|'z', speed} */
    this.movers = [];
  }

  /**
   * Geometry accumulator for a prop material key (created on first use).
   * @param {string} mat @returns {Geo}
   */
  m(mat) {
    let g = this.geos.get(mat);
    if (!g) {
      g = new Geo(this.seed * 31 + this.geos.size * 7 + 3);
      g.vary(0.07);
      if (mat === 'stone') g.uvS = 0.3;        // large ashlar blocks: reads as masonry from afar instead of a fine checker
      this.geos.set(mat, g);
    }
    return g;
  }

  /** Circle collider. */
  circle(x, z, r, h) { this.colliders.push({ x, z, r, h }); return this; }

  /** Rectangle collider (w along X, d along Z) approximated by a thick segment along its longer side. */
  rect(w, d, x = 0, z = 0, h) {
    if (w >= d) { const half = Math.max(0.01, (w - d) / 2); this.colliders.push({ x1: x - half, z1: z, x2: x + half, z2: z, thick: d, h }); }
    else { const half = Math.max(0.01, (d - w) / 2); this.colliders.push({ x1: x, z1: z - half, x2: x, z2: z + half, thick: w, h }); }
    return this;
  }

  /** Thick segment collider. */
  segment(x1, z1, x2, z2, thick, h) { this.colliders.push({ x1, z1, x2, z2, thick, h }); return this; }

  /**
   * Flame sprite with its halo; `light` adds a candidate for the point-light pool.
   * @param {{color?:number|number[], amp?:number, light?:{intensity?:number, dist?:number, color?:number, priority?:number}|null, glow?:number}} [o]
   */
  flame(x, y, z, w, h, o = {}) {
    this.emitters.push({ kind: 'flame', x, y, z, w, h, color: o.color, amp: o.amp ?? 1 });
    if (o.glow !== 0) this.emitters.push({ kind: 'glow', x, y: y + h * 0.4, z, w: w * (o.glow ?? 4.5), h: w * (o.glow ?? 4.5), color: o.color, amp: 0.3 });
    if (o.light !== null) this.light(x, y + h * 0.5, z, o.light ?? {});
    return this;
  }

  /** Soft halo sprite. */
  halo(x, y, z, size, color, amp = 0.5) { this.emitters.push({ kind: 'glow', x, y, z, w: size, h: size, color, amp }); return this; }

  /** Light source candidate (see FireSystem.addLight). */
  light(x, y, z, o = {}) { this.emitters.push({ kind: 'light', x, y, z, ...o }); return this; }

  /** Finished model. */
  build() {
    const parts = [];
    for (const [mat, g] of this.geos) {
      if (!g.count || (this.dark && mat === 'ember')) continue;
      const data = g.data();
      if (this.dark && mat === 'glow') for (let k = 0; k < data.color.length; k++) data.color[k] = Math.min(18, data.color[k] >> 4);
      parts.push({ mat, data });
    }
    return { parts, colliders: this.colliders, emitters: this.dark ? [] : this.emitters, movers: this.movers };
  }
}

/**
 * @typedef {{parts:{mat:string, data:import('./geo.js').GeoData}[], colliders:object[], emitters:object[], movers:object[]}} Model
 */
