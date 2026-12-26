// Small things that people carry, wear or put down during the story (beat `thing`): Veit's hat, a cooking spoon on its peg,
// the soup pot and its bowls, a handful of embers. One small mesh each, drawn with the material of the collectibles, so
// nothing has to be compiled when one appears.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { TAU } from '../core/util.js';
import { Geo, toGeometry } from './props/geo.js';
import { propMaterial } from './props/mats.js';

const BUILD = {
  // a wide felt hat, worn thin, with a leather band and a wick stuck into it; origin: inner rim
  hat(g) {
    g.color(0x3a2a1c, 0x6e5236).lathe([[0.135, -0.004], [0.2, -0.012], [0.262, 0.012], [0.268, 0.024], [0.2, 0.004], [0.14, 0.014], [0.136, 0.09], [0.122, 0.142], [0.07, 0.166], [0, 0.152]], 14);
    g.color(0x241a12, 0x3a2a1c).lathe([[0.143, 0.012], [0.145, 0.05], [0.139, 0.052]], 14);
    g.at(0.128, 0.03, 0.05, 0.4, 0, -0.35);
    g.color(0xc8b890, 0xf0e4c4).cyl(0.009, 0.007, 0.15, 5, {});
    g.end();
  },
  // a peg in the wood with a long wooden spoon hanging from it; origin: the peg
  spoon(g) {
    g.color(0x30241a, 0x54402c).cyl(0.02, 0.014, 0.1, 6, { y: -0.02 });
    g.at(0, 0.03, 0.055, 0, 0, 0.09);
    g.color(0x8a6438, 0xc09860).cyl(0.012, 0.015, 0.34, 6, { y: -0.33 });
    g.color(0x8a6438, 0xb88e56).blob(0.05, 0.066, 0.022, 1, { y: -0.38, amp: 0 });
    g.color(0x5a4024).blob(0.034, 0.046, 0.012, 0, { y: -0.375, z: 0.018, amp: 0 });
    g.end();
  },
  // an iron pot on three legs, steaming hot inside; origin: the ground
  pot(g) {
    g.color(0x16161a, 0x3c3a3c).lathe([[0, 0.3], [0.2, 0.33], [0.33, 0.46], [0.36, 0.6], [0.3, 0.76], [0.35, 0.82], [0.31, 0.82], [0.27, 0.74]], 14);
    g.color(0x8a4a1c, 0xc07a34).disc(0.285, 0.74, 14);
    g.color(0x16161a, 0x2c2a2c);
    for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + 0.4; g.beam([Math.sin(a) * 0.24, 0.42, Math.cos(a) * 0.24], [Math.sin(a) * 0.36, -0.06, Math.cos(a) * 0.36], 0.05); }
    for (const s of [-1, 1]) g.tube([[s * 0.34, 0.7, -0.08, 0.016], [s * 0.43, 0.76, 0, 0.016], [s * 0.34, 0.7, 0.08, 0.016]], 5);
    g.color(0x8a6438, 0xb08850).beam([0.1, 0.7, 0], [0.32, 1.12, -0.1], 0.028);         // the stick he stirs with
  },
  // a glazed bowl of soup with a spoon in it; origin: its foot
  bowl(g) {
    g.color(0x6a4630, 0xb08a60).lathe([[0.06, 0], [0.068, 0.014], [0.12, 0.05], [0.142, 0.1], [0.131, 0.1], [0.112, 0.074]], 14);
    g.color(0xb06a2c, 0xc88440).disc(0.121, 0.082, 14);
    g.color(0x8a6438, 0xc09860).beam([0.03, 0.08, 0], [0.17, 0.17, 0.05], 0.016);
  },
  // glowing coals in the hollow of a hand
  embers(g, rng) {
    g.glow = 1;
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; g.color(0xc03a08, 0xffa040).blob(0.028, 0.02, 0.026, 0, { x: Math.sin(a) * 0.03 * (k ? 1 : 0), z: Math.cos(a) * 0.03 * (k ? 1 : 0), y: rng() * 0.02, amp: 0.3 }); }
  },
};

/** Where a thing sits on somebody: offset in metres from the socket and turn (rad), by kind and socket. */
const ON = {
  'hat:head': { pos: [0, -0.1, -0.012], rot: [-0.12, 0.3, 0.04] },
  'hat:handR': { pos: [0.02, -0.06, 0.12], rot: [-0.5, 0, 0] },
  'embers:handR': { pos: [0.02, -0.04, 0.05], rot: [0, 0, 0] },
};

const shapes = new Map();
function shape(kind) {
  let geometry = shapes.get(kind);
  if (!geometry) {
    const g = new Geo(kind.length * 7 + 3);
    g.vary(0.05);
    let s = 1;
    BUILD[kind](g, () => (s = (s * 16807) % 2147483647) / 2147483647);
    g._hasGlow = true;                    // the material reads the glow of every vertex
    geometry = toGeometry(g.data());
    shapes.set(kind, geometry);
  }
  return geometry;
}

/** The things of one chapter run, by id; owned by the script runner. */
export class Things {
  constructor() { this.byId = new Map(); }

  /**
   * Put a thing somewhere, move it, or take it away.
   * @param {{id:string, kind?:string, scale?:number, rot?:number, remove?:boolean, socket?:string}} def
   * @param {{x:number,y:number,z:number}|null} at place in the world, or null when it sits on somebody
   * @param {object|null} actor who carries or wears it, on his `socket` ('head' or 'handR')
   */
  put(def, at, actor) {
    let mesh = this.byId.get(def.id);
    if (def.remove) { mesh?.removeFromParent(); this.byId.delete(def.id); return; }
    if (!mesh) {
      if (!BUILD[def.kind]) return;
      mesh = new THREE.Mesh(shape(def.kind), propMaterial('item'));
      mesh.name = `thing:${def.id}`;
      mesh.userData.kind = def.kind;
      this.byId.set(def.id, mesh);
    }
    mesh.scale.setScalar(def.scale ?? (mesh.scale.x || 1));
    const socket = actor?.rig?.sockets?.[def.socket ?? 'handR'];
    if (socket) {
      const fit = ON[`${mesh.userData.kind}:${def.socket ?? 'handR'}`] ?? { pos: [0, 0, 0], rot: [0, 0, 0] };
      mesh.position.set(...fit.pos);
      mesh.rotation.set(...fit.rot);
      socket.add(mesh);
    } else if (at) {
      mesh.position.set(at.x, at.y, at.z);
      mesh.rotation.set(0, def.rot ?? 0, 0);
      G.scene?.add(mesh);
    }
  }

  clear() { for (const mesh of this.byId.values()) mesh.removeFromParent(); this.byId.clear(); }
}

