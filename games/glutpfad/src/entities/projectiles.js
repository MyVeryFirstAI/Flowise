// Pooled projectiles. One InstancedMesh per kind (one draw call per kind in flight), ballistic arcs, homing,
// target leading, piercing, returning throws, impact areas, terrain hits via the level.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { clamp, distToSegment } from '../core/util.js';
import { factionsHostile } from '../combat/combat.js';

const Z_AXIS = new THREE.Vector3(0, 0, 1);
const X_AXIS = new THREE.Vector3(1, 0, 0);
const GLOW_OPTS = { count: 1, scale: 0.5 };

/** Per-kind defaults. Geometry is built lazily in createProjectiles. */
export const PROJECTILE_KINDS = {
  arrow:    { speed: 36, gravity: 3,  radius: 0.14, life: 2.5, dmgKind: 'phys',   cap: 48, hitSfx: 'arrow_hit', hitFx: 'sparks' },
  bolt:     { speed: 30, gravity: 2,  radius: 0.14, life: 2.5, dmgKind: 'phys',   cap: 16, hitSfx: 'arrow_hit', hitFx: 'sparks' },
  axe:      { speed: 18, gravity: 0,  radius: 0.4,  life: 4,   dmgKind: 'phys',   cap: 6,  hitSfx: 'hit_metal', hitFx: 'sparks', spin: 16, trail: 0xcfd6e0 },
  fireball: { speed: 16, gravity: 0,  radius: 0.32, life: 4,   dmgKind: 'fire',   cap: 12, hitSfx: 'explosion', hitFx: 'fire', glow: 'fire', light: 0xff8a3a, trail: 0xff7a2a, pulse: 0.18 },
  rock:     { speed: 14, gravity: 12, radius: 0.36, life: 5,   dmgKind: 'phys',   cap: 12, hitSfx: 'hit_stone', hitFx: 'rock_debris', spin: 5 },
  spit:     { speed: 13, gravity: 9,  radius: 0.2,  life: 4,   dmgKind: 'nature', cap: 12, hitSfx: 'hit_flesh', hitFx: 'splash', glow: 'magic_nature' },
  frost:    { speed: 20, gravity: 0,  radius: 0.2,  life: 3,   dmgKind: 'frost',  cap: 12, hitSfx: 'spell_frost', hitFx: 'frost', glow: 'frost', trail: 0xbfe6ff },
  shadow:   { speed: 11, gravity: 0,  radius: 0.28, life: 5,   dmgKind: 'shadow', cap: 12, hitSfx: 'spell_shadow', hitFx: 'shadow', glow: 'shadow', trail: 0x8a4dff, pulse: 0.22 },
  light:    { speed: 22, gravity: 0,  radius: 0.22, life: 3,   dmgKind: 'light',  cap: 12, hitSfx: 'spell_cast', hitFx: 'light', glow: 'light', light: 0xffe6b0, trail: 0xfff0c0, pulse: 0.15 },
  thorn:    { speed: 24, gravity: 1,  radius: 0.12, life: 2,   dmgKind: 'nature', cap: 24, hitSfx: 'arrow_hit', hitFx: 'magic_nature' },
};

/** Merge simple geometries into one non-indexed position+normal geometry. */
function mergeGeometries(parts) {
  let count = 0;
  const flat = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of flat) count += g.attributes.position.count;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3);
  let o = 0;
  for (const g of flat) {
    pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o);
    o += g.attributes.position.count * 3;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  for (const g of parts) g.dispose();
  for (const g of flat) g.dispose();
  return out;
}

// All shapes point along +Z.
function shaftGeometry(length, shaft, head, fletch) {
  const parts = [
    new THREE.CylinderGeometry(shaft, shaft, length, 5).rotateX(Math.PI / 2),
    new THREE.ConeGeometry(head, head * 3.4, 5).rotateX(Math.PI / 2).translate(0, 0, length * 0.5 + head * 1.4),
  ];
  if (fletch > 0) {
    parts.push(new THREE.BoxGeometry(fletch, 0.006, fletch * 1.9).translate(0, 0, -length * 0.5 + fletch * 0.9));
    parts.push(new THREE.BoxGeometry(0.006, fletch, fletch * 1.9).translate(0, 0, -length * 0.5 + fletch * 0.9));
  }
  return mergeGeometries(parts);
}

function buildGeometry(kind) {
  switch (kind) {
    case 'arrow': return shaftGeometry(1.05, 0.02, 0.05, 0.11);
    case 'bolt': return shaftGeometry(0.6, 0.028, 0.06, 0.08);
    case 'thorn': return new THREE.ConeGeometry(0.075, 0.8, 5).rotateX(Math.PI / 2);
    case 'axe': return mergeGeometries([
      new THREE.CylinderGeometry(0.03, 0.035, 0.7, 5),
      new THREE.BoxGeometry(0.035, 0.3, 0.26).translate(0, 0.24, 0.15),
      new THREE.ConeGeometry(0.17, 0.2, 4).rotateX(Math.PI / 2).scale(0.2, 1, 1).translate(0, 0.24, 0.36),
    ]);
    case 'rock': return new THREE.DodecahedronGeometry(0.34, 0);
    case 'spit': return new THREE.SphereGeometry(0.17, 7, 5).scale(1, 1, 1.5);
    case 'frost': return new THREE.OctahedronGeometry(0.16, 0).scale(1, 1, 3);
    case 'fireball': return new THREE.IcosahedronGeometry(0.3, 1);
    case 'shadow': return new THREE.IcosahedronGeometry(0.27, 1);
    default: return new THREE.IcosahedronGeometry(0.22, 1);
  }
}

function buildMaterial(kind) {
  switch (kind) {
    case 'arrow': return new THREE.MeshStandardMaterial({ color: 0xd9caa2, roughness: 0.7, emissive: 0x4a4030 });
    case 'bolt': return new THREE.MeshStandardMaterial({ color: 0x6b5a4a, roughness: 0.6, metalness: 0.3, emissive: 0x241c16 });
    case 'thorn': return new THREE.MeshStandardMaterial({ color: 0x6f8f45, roughness: 0.8, emissive: 0x1f2f12 });
    case 'axe': return new THREE.MeshStandardMaterial({ color: 0xaab2bc, roughness: 0.35, metalness: 0.8, emissive: 0x2a2f36 });
    case 'rock': return new THREE.MeshStandardMaterial({ color: 0x77726a, roughness: 0.95, flatShading: true });
    case 'spit': return new THREE.MeshBasicMaterial({ color: 0xb9d94e, toneMapped: false });
    case 'frost': return new THREE.MeshBasicMaterial({ color: 0xc8ecff, toneMapped: false });
    case 'fireball': return new THREE.MeshBasicMaterial({ color: 0xffa23c, toneMapped: false });
    case 'shadow': return new THREE.MeshBasicMaterial({ color: 0x8a4dff, toneMapped: false });
    default: return new THREE.MeshBasicMaterial({ color: 0xfff1c4, toneMapped: false });
  }
}

/**
 * Create the projectile system (assign to G.projectiles). Its root group attaches itself to G.scene.
 * @param {{light?:boolean}} [cfg] light: keep one pooled point light for glowing projectiles (default true)
 * @returns {{root:THREE.Group, spawn(opts):object|null, update(dt):void, clear():void, dispose():void, activeCount:number}}
 */
export function createProjectiles(cfg = {}) {
  const root = new THREE.Group();
  root.name = 'projectiles';
  const kinds = {};         // kind → {def, mesh, list:[proj], active}
  const all = [];
  const m4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), spinQ = new THREE.Quaternion();
  const scl = new THREE.Vector3(), dirV = new THREE.Vector3(), aim = new THREE.Vector3(), tmp = new THREE.Vector3();
  const seg = { t: 0, x: 0, z: 0 };
  const hitOpts = { amount: 0, kind: 'phys', knockback: 0, stagger: 0, status: null, crit: undefined, ranged: true, dir: null, heavy: false };
  let frame = 0;

  const light = cfg.light === false ? null : new THREE.PointLight(0xff8a3a, 0, 10, 2);
  if (light) root.add(light);
  // The travelling light is a luxury of the 'high' tier: on phones every point light costs in all lit shaders.
  const syncLight = () => { if (light) light.visible = (G.renderer?.quality ?? 'high') === 'high'; };
  syncLight();
  const offQuality = G.events?.on?.('quality:changed', syncLight);

  const api = { root, spawn, update, clear, dispose, prepare, activeCount: 0 };

  /** Create the meshes of all kinds, so that no shader has to be built when the first one flies. */
  function prepare() {
    for (const kind in PROJECTILE_KINDS) kindState(kind);
    if (G.scene && root.parent !== G.scene) G.scene.add(root);
  }

  function kindState(kind) {
    let k = kinds[kind];
    if (k) return k;
    const def = PROJECTILE_KINDS[kind] ?? PROJECTILE_KINDS.light;
    const mesh = new THREE.InstancedMesh(buildGeometry(kind), buildMaterial(kind), def.cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.count = 0; mesh.visible = false;
    root.add(mesh);
    k = kinds[kind] = { def, mesh, list: [], kind };
    return k;
  }

  function makeProjectile(k) {
    const p = {
      kind: k.kind, def: k.def, active: false, pos: new THREE.Vector3(), prev: new THREE.Vector3(), vel: new THREE.Vector3(),
      rayFrom: new THREE.Vector3(), anchor: null, trail: null, hits: [], age: 0, born: 0, flightTime: 0, index: all.length,
    };
    k.list.push(p); all.push(p);
    return p;
  }

  /**
   * Launch a projectile.
   * @param {object} o {kind, from:Vector3, dir:Vector3|null, target?:Actor, speed?, damage=0, dmgKind?, faction, source?,
   *   gravity?, pierce=0, aoe? (radius | {r, damage?, kind?, status?, knockback?}), status?, life?,
   *   homing? (turn rate rad/s toward target), lead? (0..1 aim prediction when dir is null), spread? (rad),
   *   radius?, scale=1, knockback?, stagger?, crit?, heavy?, returnTo?:Actor + range? (boomerang),
   *   visual? (true = decoration, never hits actors), onHit?(target, dealt, proj), onExpire?(proj) called once
   *   when the projectile ends for any reason}
   * @returns {object|null} the live projectile (pooled — do not keep after it ended)
   */
  function spawn(o) {
    const k = kindState(o.kind);
    const def = k.def;
    let p = null;
    for (let i = 0; i < k.list.length; i++) if (!k.list[i].active) { p = k.list[i]; break; }
    if (!p) {
      if (k.list.length < def.cap) p = makeProjectile(k);
      else {                       // pool exhausted: recycle the oldest
        p = k.list[0];
        for (let i = 1; i < k.list.length; i++) if (k.list[i].born < p.born) p = k.list[i];
        release(p);
      }
    }
    const src = o.source ?? null;
    p.active = true; p.age = 0; p.born = frame + all.length * 1e-3 + Math.random() * 1e-4;
    p.source = src; p.faction = o.faction ?? src?.faction ?? 'enemy';
    p.target = o.target ?? null;
    p.speed = o.speed ?? def.speed;
    p.gravity = o.gravity ?? def.gravity;
    p.damage = o.damage ?? 0; p.dmgKind = o.dmgKind ?? def.dmgKind;
    p.pierce = o.pierce ?? 0; p.status = o.status ?? null;
    p.aoe = o.aoe ?? null;
    p.life = o.life ?? def.life;
    p.homing = o.homing ?? 0;
    p.radius = o.radius ?? def.radius; p.scale = o.scale ?? 1;
    p.knockback = o.knockback ?? 0; p.stagger = o.stagger ?? 0; p.crit = o.crit; p.heavy = o.heavy === true;
    p.returnTo = o.returnTo ?? null; p.range = o.range ?? 12; p.returning = false; p.traveled = 0;
    p.visual = o.visual === true;
    p.onHit = o.onHit ?? null; p.onExpire = o.onExpire ?? null;
    p.hits.length = 0; p.spin = Math.random() * 6;

    p.pos.copy(o.from); p.prev.copy(o.from); p.rayFrom.copy(o.from);
    if (o.dir) dirV.copy(o.dir);
    else if (p.target?.pos) aimAt(p, o.lead ?? (p.faction === 'hero' ? 1 : 0.5));
    else { const yaw = src?.yaw ?? 0; dirV.set(Math.sin(yaw), 0, Math.cos(yaw)); }
    if (dirV.lengthSq() < 1e-8) dirV.set(0, 0, 1);
    dirV.normalize();
    if (o.spread) {
      dirV.x += (Math.random() - 0.5) * 2 * o.spread; dirV.y += (Math.random() - 0.5) * o.spread; dirV.z += (Math.random() - 0.5) * 2 * o.spread;
      dirV.normalize();
    }
    p.vel.copy(dirV).multiplyScalar(p.speed);
    if (!o.dir && p.target?.pos && p.gravity > 0) p.vel.y += 0.5 * p.gravity * p.flightTime;

    if (def.trail !== undefined && !p.visual && G.fx?.trail) {
      if (!p.anchor) { p.anchor = new THREE.Object3D(); root.add(p.anchor); }
      p.anchor.position.copy(p.pos);
      p.trail = G.fx.trail(p.anchor, { color: def.trail, width: p.radius * 1.4, life: 0.3 }) ?? null;
    }
    return p;
  }

  // Aim at the target's torso, predicting its movement; flightTime feeds the ballistic lift.
  function aimAt(p, lead) {
    const t = p.target;
    aim.set(t.pos.x, t.pos.y + t.height * 0.6, t.pos.z);
    let time = aim.distanceTo(p.pos) / p.speed;
    if (lead > 0 && t.vel) {
      aim.x += t.vel.x * time * lead; aim.z += t.vel.z * time * lead;
      time = aim.distanceTo(p.pos) / p.speed;
    }
    p.flightTime = time;
    dirV.copy(aim).sub(p.pos);
  }

  // The single exit of every projectile: impact, lifetime, return, recycling and clear() all end here.
  function release(p) {
    if (!p.active) return;
    p.active = false;
    const done = p.onExpire;
    p.onExpire = null;
    done?.(p);
    p.trail?.stop?.(); p.trail = null;
    p.source = null; p.target = null; p.returnTo = null; p.onHit = null; p.onExpire = null; p.status = null; p.aoe = null;
    p.hits.length = 0;
  }

  function burst(p, type, count) {
    G.fx?.burst?.(type, p.pos, { count, scale: clamp(p.radius * 3, 0.5, 1.6) });
  }

  function explode(p, direct) {
    const a = p.aoe;
    if (!a) return;
    const r = typeof a === 'number' ? a : a.r;
    const spec = typeof a === 'number' ? null : a;
    G.fx?.ring?.(p.pos, { r0: 0.3, r1: r, dur: 0.3, color: p.def.light ?? p.def.trail ?? 0xffffff });
    burst(p, p.def.hitFx, 18);
    if (G.combat) {
      G.combat.aoe({
        x: p.pos.x, z: p.pos.z, r, damage: spec?.damage ?? p.damage * 0.6, kind: spec?.kind ?? p.dmgKind,
        faction: p.faction, source: p.source, telegraph: false, knockback: spec?.knockback ?? p.knockback,
        stagger: p.stagger, status: spec?.status ?? p.status, exclude: direct,
      });
    }
  }

  function hitActor(p, t) {
    p.hits.push(t);
    let dealt = 0;
    hitOpts.amount = p.damage; hitOpts.kind = p.dmgKind; hitOpts.knockback = p.knockback; hitOpts.stagger = p.stagger;
    hitOpts.status = p.status; hitOpts.crit = p.crit; hitOpts.dir = p.vel; hitOpts.heavy = p.heavy; hitOpts.source = p.source;
    if (p.damage > 0 || p.status) dealt = G.combat ? G.combat.damage(p.source, t, hitOpts) : t.takeDamage(hitOpts);
    G.audio?.playSfx?.(p.def.hitSfx, { pos: p.pos });
    p.onHit?.(t, dealt, p);
    if (p.aoe) explode(p, t);
    if (p.pierce > 0) { p.pierce--; return false; }
    return true;
  }

  function hitWorld(p) {
    if (p.returnTo) { if (!p.returning) { p.returning = true; p.hits.length = 0; } return false; }
    if (p.visual) { burst(p, 'dust', 3); return true; }
    burst(p, p.def.hitFx, 8);
    G.audio?.playSfx?.(p.def.hitSfx, { pos: p.pos, vol: 0.6 });
    explode(p, null);
    return true;
  }

  function step(p, dt) {
    p.age += dt;
    p.life -= dt;
    if (p.life <= 0) { release(p); return; }

    if (p.returning) {
      const o = p.returnTo;
      if (!o?.alive) { release(p); return; }
      tmp.set(o.pos.x - p.pos.x, o.pos.y + o.height * 0.6 - p.pos.y, o.pos.z - p.pos.z);
      const d = tmp.length();
      if (d < 0.9 + p.speed * dt) { release(p); return; }
      p.vel.copy(tmp).multiplyScalar(p.speed / d);
    } else if (p.homing > 0 && p.target?.alive) {
      const t = p.target;
      tmp.set(t.pos.x - p.pos.x, t.pos.y + t.height * 0.6 - p.pos.y, t.pos.z - p.pos.z).normalize();
      dirV.copy(p.vel).normalize().lerp(tmp, Math.min(1, p.homing * dt)).normalize();
      p.vel.copy(dirV).multiplyScalar(p.speed);
    }
    if (p.gravity > 0 && !p.returning) p.vel.y -= p.gravity * dt;

    p.prev.copy(p.pos);
    p.pos.addScaledVector(p.vel, dt);
    p.traveled += p.speed * dt;
    if (p.returnTo && !p.returning && p.traveled >= p.range) { p.returning = true; p.hits.length = 0; }

    if (!p.visual) {
      const actors = G.actors;
      for (let i = 0; i < actors.length; i++) {
        const t = actors[i];
        if (!t.alive || !factionsHostile(p.faction, t.faction) || p.hits.includes(t)) continue;
        const reach = t.radius + p.radius;
        if (distToSegment(t.pos.x, t.pos.z, p.prev.x, p.prev.z, p.pos.x, p.pos.z, seg) > reach) continue;
        const y = p.prev.y + (p.pos.y - p.prev.y) * seg.t;
        const base = t.pos.y + (t.yOffset ?? 0);
        if (y < base - 0.25 || y > base + t.height + 0.35) continue;
        p.pos.set(seg.x, y, seg.z);
        if (hitActor(p, t)) { release(p); return; }
      }
    }

    const level = G.level;
    if (!level) { if (p.pos.y <= 0) { p.pos.y = 0; if (hitWorld(p)) release(p); } return; }
    const ground = level.heightAt(p.pos.x, p.pos.z);
    if (p.pos.y <= ground + 0.03) {
      p.pos.y = ground + 0.03;
      if (hitWorld(p)) { release(p); return; }
    }
    // Static colliders: cast every other frame over the distance covered since the last cast.
    if (!p.visual && !p.returning && level.raycast && ((frame + p.index) & 1) === 0) {
      tmp.copy(p.pos).sub(p.rayFrom);
      const len = tmp.length();
      if (len > 1e-3) {
        tmp.multiplyScalar(1 / len);
        const hit = level.raycast(p.rayFrom, tmp, len);
        if (hit) {
          if (hit.point) p.pos.copy(hit.point); else p.pos.copy(p.rayFrom).addScaledVector(tmp, hit.dist);
          if (hitWorld(p)) { release(p); return; }
        }
      }
      p.rayFrom.copy(p.pos);
    }
  }

  /** Advance all projectiles and refresh the instance buffers. */
  function update(dt) {
    frame++;
    if (G.scene && root.parent !== G.scene) G.scene.add(root);
    let active = 0, lit = null;
    for (const kind in kinds) {
      const k = kinds[kind];
      const def = k.def, mesh = k.mesh, list = k.list;
      let n = 0;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (!p.active) continue;
        step(p, dt);
        if (!p.active) continue;
        // Orientation follows the velocity; thrown things tumble.
        dirV.copy(p.vel);
        const sp = dirV.length();
        if (sp > 1e-4) quat.setFromUnitVectors(Z_AXIS, dirV.multiplyScalar(1 / sp));
        if (def.spin) { p.spin += def.spin * dt; quat.multiply(spinQ.setFromAxisAngle(X_AXIS, p.spin)); }
        const s = p.scale * (def.pulse ? 1 + Math.sin(p.age * 22) * def.pulse : 1);
        m4.compose(p.pos, quat, scl.set(s, s, s));
        mesh.setMatrixAt(n++, m4);
        if (p.anchor) p.anchor.position.copy(p.pos);
        if (def.glow && !p.visual && ((frame + i) & 3) === 0) G.fx?.burst?.(def.glow, p.pos, GLOW_OPTS);
        if (def.light !== undefined && !lit) lit = p;
      }
      mesh.count = n; mesh.visible = n > 0;
      if (n > 0) mesh.instanceMatrix.needsUpdate = true;
      active += n;
    }
    api.activeCount = active;
    if (light) {
      if (lit) { light.position.copy(lit.pos); light.color.setHex(lit.def.light); light.intensity += (14 - light.intensity) * Math.min(1, dt * 12); }
      else if (light.intensity > 0) { light.intensity -= dt * 60; if (light.intensity < 0) light.intensity = 0; }
    }
  }

  /** Remove every projectile in flight (chapter unload / retry). */
  function clear() {
    for (let i = 0; i < all.length; i++) release(all[i]);
    for (const kind in kinds) { kinds[kind].mesh.count = 0; kinds[kind].mesh.visible = false; }
    api.activeCount = 0;
    if (light) light.intensity = 0;
  }

  /** Free GPU resources and detach from the scene. */
  function dispose() {
    offQuality?.();
    clear();
    for (const kind in kinds) {
      const k = kinds[kind];
      k.mesh.geometry.dispose(); k.mesh.material.dispose(); k.mesh.dispose();
      delete kinds[kind];
    }
    all.length = 0;
    root.parent?.remove(root);
  }

  return api;
}
