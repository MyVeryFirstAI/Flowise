// Active abilities of the three protectors, their heavy strikes and the small runtime (timers + rune wall)
// that carries multi-step effects. Numbers scale with the hero's attack and the skill mods (`player.mod(key)`).
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { TAU, clamp } from '../core/util.js';

const v = new THREE.Vector3(), v2 = new THREE.Vector3(), dir = new THREE.Vector3();
const pt = { x: 0, z: 0 };
const outDir = { x: 0, z: 0 };
const groundY = (x, z) => G.level?.heightAt?.(x, z) ?? 0;
const burst = (type, x, y, z, opts) => G.fx?.burst?.(type, v.set(x, y, z), opts);
const sfx = (name, pos, opts) => G.audio?.playSfx?.(name, opts ? { pos, ...opts } : { pos });

/**
 * Timers and persistent effects owned by the player. All times are simulation seconds.
 * @returns {{after(delay:number, fn:Function):void, runeWall(opts:object):void, update(dt:number):void, clear():void, dispose():void}}
 */
export function createAbilityRuntime() {
  const timers = [];
  let wall = null;      // lazily built rune wall (visual + zone state)

  function after(delay, fn) {
    let t = null;
    for (let i = 0; i < timers.length; i++) if (!timers[i].fn) { t = timers[i]; break; }
    if (!t) { t = { t: 0, fn: null }; timers.push(t); }
    t.t = delay; t.fn = fn;
  }

  /** A lamp sign of thin bars – a flame within a flame over two strokes –, about 0.4 × 0.8 m, upright in the xy plane. */
  function runeGeometry() {
    const at = [[0, 0.42, 0.18, 0.1], [0.18, 0.1, 0, -0.14], [0, -0.14, -0.18, 0.1], [-0.18, 0.1, 0, 0.42],
      [0, 0.22, 0.07, 0.09], [0.07, 0.09, 0, 0], [0, 0, -0.07, 0.09], [-0.07, 0.09, 0, 0.22], [-0.16, -0.24, 0.16, -0.24], [-0.09, -0.34, 0.09, -0.34]];
    const pos = [], index = [], half = 0.022;
    for (const [x0, y0, x1, y1] of at) {
      const l = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / l * half, uy = (y1 - y0) / l * half, n = pos.length / 3;
      pos.push(x0 - ux - uy, y0 - uy + ux, 0, x0 - ux + uy, y0 - uy - ux, 0, x1 + ux - uy, y1 + uy + ux, 0, x1 + ux + uy, y1 + uy - ux, 0);
      index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setIndex(index);
  }

  function buildWall() {
    const group = new THREE.Group();
    group.name = 'runeWall';
    const glow = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide };
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x7fd0ff, opacity: 0.85, ...glow });
    const discMat = new THREE.MeshBasicMaterial({ color: 0x4aa6e8, opacity: 0.08, ...glow });
    const stoneMat = new THREE.MeshBasicMaterial({ color: 0x8fd6ff, opacity: 0.9, ...glow });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 64).rotateX(-Math.PI / 2), ringMat);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.94, 48).rotateX(-Math.PI / 2), discMat);
    const stones = new THREE.InstancedMesh(runeGeometry(), stoneMat, 8);
    stones.frustumCulled = false;
    ring.renderOrder = disc.renderOrder = stones.renderOrder = 2;
    group.add(disc, ring, stones);
    group.visible = false;
    return {
      group, ring, disc, stones, ringMat, discMat, stoneMat, m4: new THREE.Matrix4(), q: new THREE.Quaternion(), s: new THREE.Vector3(1, 1, 1),
      active: false, x: 0, z: 0, r: 4, left: 0, dur: 0, age: 0, tickT: 0, owner: null, dmg: 0, shield: 0,
      inside: new Set(), prev: new Set(), shielded: new Set(),
    };
  }

  /**
   * Raise the rune wall: a ring that shields allies inside and burns enemies that enter or linger.
   * @param {{owner:object, x:number, z:number, r:number, dur:number, damage:number, shield:number}} o
   */
  function runeWall(o) {
    if (!wall) wall = buildWall();
    const w = wall;
    w.active = true; w.owner = o.owner; w.x = o.x; w.z = o.z; w.r = o.r; w.left = o.dur; w.dur = o.dur; w.age = 0; w.tickT = 0;
    w.dmg = o.damage; w.shield = o.shield;
    w.inside.clear(); w.prev.clear(); w.shielded.clear();
    w.group.position.set(o.x, groundY(o.x, o.z) + 0.08, o.z);
    w.ring.scale.set(o.r, 1, o.r); w.disc.scale.set(o.r, 1, o.r);
    w.group.visible = true;
    if (G.scene && w.group.parent !== G.scene) G.scene.add(w.group);
  }

  /** Build the wall unseen (its shaders are prepared while a chapter loads). */
  function prepare() {
    wall ??= buildWall();
    if (G.scene && wall.group.parent !== G.scene) G.scene.add(wall.group);
  }

  function endWall() {
    if (!wall?.active) return;
    wall.active = false; wall.owner = null; wall.group.visible = false;
    wall.inside.clear(); wall.prev.clear(); wall.shielded.clear();
  }

  function shieldAlly(w, a) {
    if (!a?.alive || w.shielded.has(a)) return;
    if (Math.hypot(a.pos.x - w.x, a.pos.z - w.z) > w.r) return;
    w.shielded.add(a);
    a.statuses.add('shield', { dur: w.left, power: w.shield, source: w.owner });
  }

  function tickWall(w) {
    const owner = w.owner, combat = G.combat;
    if (combat) {
      const cur = w.prev; cur.clear();
      pt.x = w.x; pt.z = w.z;
      const list = combat.targetsInRange(pt, w.r, owner.faction);
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        const entering = !w.inside.has(e);
        outDir.x = e.pos.x - w.x; outDir.z = e.pos.z - w.z;
        combat.damage(owner, e, {
          amount: entering ? w.dmg * 2.4 : w.dmg, kind: 'light', knockback: entering ? 7 : 0, stagger: entering ? 24 : 4,
          dir: outDir, canBlock: false, ranged: true, status: SLOW_SHORT,
        });
        if (entering) burst('magic_rune', e.pos.x, e.pos.y + e.height * 0.5, e.pos.z, { count: 10 });
        cur.add(e);
      }
      w.prev = w.inside; w.inside = cur;
    }
    shieldAlly(w, G.player); shieldAlly(w, G.halfling);
    const npcs = G.npcs;
    for (let i = 0; i < npcs.length; i++) if (npcs[i].faction === 'hero') shieldAlly(w, npcs[i]);
  }

  function updateWall(w, dt) {
    w.left -= dt; w.age += dt;
    if (w.left <= 0 || !w.owner?.alive) { endWall(); return; }
    w.tickT -= dt;
    if (w.tickT <= 0) { w.tickT += 0.4; tickWall(w); }
    // Visual: fade in/out, slow spin, bobbing rune stones.
    const fade = clamp(w.age / 0.3, 0, 1) * clamp(w.left / 0.6, 0, 1);
    const pulse = 0.85 + Math.sin(w.age * 5) * 0.15;
    w.ringMat.opacity = 0.85 * fade * pulse; w.discMat.opacity = 0.09 * fade; w.stoneMat.opacity = 0.9 * fade;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + w.age * 0.5;
      v.set(Math.sin(a) * w.r, 0.55 + Math.sin(w.age * 2.2 + i * 1.7) * 0.12, Math.cos(a) * w.r);
      w.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, a);
      w.stones.setMatrixAt(i, w.m4.compose(v, w.q, w.s));
    }
    w.stones.instanceMatrix.needsUpdate = true;
    if (((w.age * 10) | 0) !== (((w.age - dt) * 10) | 0)) {
      const a = Math.random() * TAU;
      burst('magic_rune', w.x + Math.sin(a) * w.r, w.group.position.y + 0.3, w.z + Math.cos(a) * w.r, { count: 2, scale: 0.6 });
    }
  }

  function update(dt) {
    for (let i = 0; i < timers.length; i++) {
      const t = timers[i];
      if (!t.fn) continue;
      t.t -= dt;
      if (t.t <= 0) { const fn = t.fn; t.fn = null; fn(); }
    }
    if (wall?.active) updateWall(wall, dt);
  }

  function clear() {
    for (let i = 0; i < timers.length; i++) timers[i].fn = null;
    endWall();
  }

  function dispose() {
    clear();
    if (!wall) return;
    wall.group.parent?.remove(wall.group);
    for (const m of [wall.ring, wall.disc, wall.stones]) { m.geometry.dispose(); m.material.dispose(); }
    wall.stones.dispose();
    wall = null;
  }

  return { after, runeWall, prepare, update, clear, dispose };
}

const SLOW_SHORT = { id: 'slow', dur: 1.2, power: 0.35 };

/**
 * Ability registry. `use(player, aim)` fires the effect at the cast point; aim = {target, x, y, z, yaw}.
 * cooldown in seconds · castTime = length of the cast action · castPoint = moment the effect happens ·
 * range = how far a target is searched (0 = centred on the hero) · needsTarget = refuse to cast without one ·
 * icon = icon name understood by the HUD and the touch buttons.
 */
export const ABILITIES = {
  // ───────────────────────── Sylwen ─────────────────────────
  pfeilhagel: {
    id: 'pfeilhagel', classId: 'elf', name: 'Pfeilhagel', icon: 'arrows',
    desc: 'Sylwen schießt eine Salve in den Himmel. Fünf Wellen von Pfeilen regnen auf ein Gebiet herab und verlangsamen alle Feinde darin.',
    cooldown: 14, unlockLevel: 1, clip: 'bow_release', castTime: 0.55, castPoint: 0.25, range: 18, reach: 9, sfx: 'bow_release',
    use(p, aim) {
      const r = 4.4 * (1 + p.mod('pfeilhagel.radius'));
      const dmg = p.stats.atk * 0.6 * (1 + p.mod('pfeilhagel.damage'));
      const x = aim.x, z = aim.z, y = groundY(x, z);
      G.fx?.telegraph?.({ x, z, r, dur: 0.5, shape: 'circle', color: 0xbfe08a });
      for (let i = 0; i < 5; i++) {
        p.runtime.after(0.5 + i * 0.32, () => {
          for (let k = 0; k < 8; k++) {
            const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * r;
            v2.set(x + Math.sin(a) * d - 1.5, y + 13, z + Math.cos(a) * d - 0.8);
            G.projectiles?.spawn({ kind: 'arrow', from: v2, dir: dir.set(0.115, -1, 0.06), speed: 46, gravity: 0, faction: p.faction, source: p, visual: true, life: 0.5 });
          }
          sfx('arrow_hit', v.set(x, y, z), { vol: 0.7 });
          G.combat?.aoe({ x, z, r, damage: dmg, kind: 'phys', faction: p.faction, source: p, telegraph: false, stagger: 8, status: SLOW_SHORT });
        });
      }
    },
  },

  dornenranken: {
    id: 'dornenranken', classId: 'elf', name: 'Dornenranken', icon: 'leaf',
    desc: 'Dornige Ranken brechen in einer Linie aus dem Boden, verletzen alle Feinde auf ihrem Weg und fesseln sie an Ort und Stelle.',
    cooldown: 11, unlockLevel: 2, clip: 'cast', castTime: 0.6, castPoint: 0.28, range: 12, reach: 6, sfx: 'spell_nature',
    use(p, aim) {
      const fxn = Math.sin(aim.yaw), fzn = Math.cos(aim.yaw);
      const ox = p.pos.x, oz = p.pos.z;
      const dmg = p.stats.atk * 1.2 * (1 + p.mod('dornenranken.damage'));
      const status = [{ id: 'root', dur: 2.5 + p.mod('dornenranken.root') }, { id: 'bleed', dur: 4, power: p.stats.atk * 0.1 }];
      const done = new Set();
      for (let k = 0; k < 6; k++) {
        p.runtime.after(k * 0.07, () => {
          const cx = ox + fxn * (1.6 + k * 1.9), cz = oz + fzn * (1.6 + k * 1.9), cy = groundY(cx, cz);
          burst('magic_nature', cx, cy + 0.4, cz, { count: 12 });
          for (let i = 0; i < 4; i++) {
            v2.set(cx + (Math.random() - 0.5) * 1.8, cy + 0.06, cz + (Math.random() - 0.5) * 1.8);
            dir.set((Math.random() - 0.5) * 0.5, 1, (Math.random() - 0.5) * 0.5);
            G.projectiles?.spawn({ kind: 'thorn', from: v2, dir, speed: 5.5, gravity: 11, scale: 1.7, faction: p.faction, visual: true, life: 0.9 });
          }
          if (!G.combat) return;
          pt.x = cx; pt.z = cz;
          const list = G.combat.targetsInRange(pt, 1.7, p.faction);
          for (const t of list) {
            if (done.has(t)) continue;
            done.add(t);
            G.combat.damage(p, t, { amount: dmg, kind: 'nature', stagger: 14, status, ranged: true, canBlock: false });
          }
        });
      }
    },
  },

  heilender_tau: {
    id: 'heilender_tau', classId: 'elf', name: 'Heilender Tau', icon: 'heal',
    desc: 'Kühler Waldtau heilt Sylwen und Milo über sechs Sekunden und wäscht Gift, Feuer und Fesseln von ihnen ab.',
    cooldown: 22, unlockLevel: 4, clip: 'cast', castTime: 0.5, castPoint: 0.22, range: 0, sfx: 'heal',
    use(p) {
      const frac = 0.3 * (1 + p.mod('heilender_tau.heal'));
      const haste = p.mod('heilender_tau.haste') > 0;
      const bless = (a) => {
        if (!a?.alive || a.downed) return;
        a.statuses.cleanse();
        a.heal(a.hpMax * frac * 0.25);
        a.statuses.add('regen', { dur: 6, power: (a.hpMax * frac * 0.75) / 6, source: p });
        if (haste) a.statuses.add('haste', { dur: 4, power: 0.25, source: p });
        burst('heal', a.pos.x, a.pos.y + a.height * 0.5, a.pos.z, { count: 20 });
      };
      bless(p);
      const milo = G.halfling;
      if (milo && p.distanceTo(milo) <= 16) bless(milo);
      G.fx?.ring?.(p.pos, { r0: 0.4, r1: 3.5, dur: 0.6, color: 0x9fe07a });
    },
  },

  // ───────────────────────── Hilka ─────────────────────────
  erdstoss: {
    id: 'erdstoss', classId: 'dwarf', name: 'Erdstoß', icon: 'slam',
    desc: 'Hilka rammt ihre Axt in den Boden. Die Erschütterung trifft alle Feinde ringsum und betäubt sie.',
    cooldown: 12, unlockLevel: 1, clip: 'heavy', castTime: 0.8, castPoint: 0.4, range: 0, sfx: 'swing_heavy', armor: true,
    use(p) {
      const r = 5 * (1 + p.mod('erdstoss.radius'));
      const x = p.pos.x, z = p.pos.z;
      G.combat?.aoe({
        x, z, r, damage: p.stats.atk * 1.6, kind: 'phys', faction: p.faction, source: p, telegraph: false, knockback: 4,
        stagger: 60, heavy: true, status: { id: 'stun', dur: 1.5 + p.mod('erdstoss.stun') },
      });
      G.fx?.ring?.(p.pos, { r0: 0.5, r1: r, dur: 0.35, color: 0xd9b27a });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        burst(i & 1 ? 'dust' : 'rock_debris', x + Math.sin(a) * r * 0.6, p.pos.y + 0.2, z + Math.cos(a) * r * 0.6, { count: 8 });
      }
      sfx('explosion', p.pos, { pitch: 0.7 }); sfx('hit_stone', p.pos);
      G.cam?.shake?.(0.7, 0.4);
    },
  },

  runenwall: {
    id: 'runenwall', classId: 'dwarf', name: 'Runenwall', icon: 'rune',
    desc: 'Ein Ring aus leuchtenden Runen schützt Hilka und Milo mit einem Schild. Feinde, die ihn betreten, werden zurückgeworfen und verbrannt. Steht Milo weiter weg, entsteht der Ring bei ihm.',
    cooldown: 20, unlockLevel: 2, clip: 'cast', castTime: 0.6, castPoint: 0.3, range: 0, sfx: 'spell_rune',
    use(p) {
      // Close to Milo the ring covers both; from further away it is sent to him — he cannot defend himself.
      const milo = G.halfling;
      const d = milo?.alive ? p.distanceTo(milo) : Infinity;
      const c = v2.copy(p.pos);
      if (d <= 7.5) c.lerp(milo.pos, 0.5); else if (d <= 14) c.copy(milo.pos);
      p.runtime.runeWall({
        owner: p, x: c.x, z: c.z, r: 4.2, dur: 8 + p.mod('runenwall.dur'),
        damage: p.stats.atk * 0.35 * (1 + p.mod('runenwall.damage')), shield: p.hpMax * 0.22,
      });
      G.fx?.ring?.(c, { r0: 0.5, r1: 4.2, dur: 0.4, color: 0x7fd0ff });
      burst('magic_rune', c.x, c.y + 0.5, c.z, { count: 24 });
    },
  },

  axtwurf: {
    id: 'axtwurf', classId: 'dwarf', name: 'Axtwurf', icon: 'axe',
    desc: 'Hilka schleudert ihre Runenaxt. Sie durchschlägt jeden Feind auf ihrer Bahn, lässt ihn bluten – und kehrt in ihre Hand zurück.',
    cooldown: 9, unlockLevel: 4, clip: 'throw', castTime: 0.5, castPoint: 0.24, range: 14, reach: 8, sfx: 'throw',
    use(p, aim) {
      p.muzzle(v2);
      dir.set(aim.x - v2.x, 0, aim.z - v2.z);
      if (dir.lengthSq() < 0.01) dir.set(Math.sin(aim.yaw), 0, Math.cos(aim.yaw));
      G.projectiles?.spawn({
        kind: 'axe', from: v2, dir, speed: 21, damage: p.stats.atk * 1.3 * (1 + p.mod('axtwurf.damage')), dmgKind: 'phys',
        faction: p.faction, source: p, pierce: 99, returnTo: p, range: 11 + p.mod('axtwurf.range'), stagger: 18, knockback: 2,
        status: { id: 'bleed', dur: 4, power: p.stats.atk * 0.12 }, life: 4, scale: 1.25,
        onExpire: () => p.showWeapon('axe', true),
      });
      p.showWeapon('axe', false);
    },
  },

  // ───────────────────────── Kael ─────────────────────────
  flammenklinge: {
    id: 'flammenklinge', classId: 'human', name: 'Flammenklinge', icon: 'flame',
    desc: 'Kael lässt Feuer über seine Klinge laufen. Für kurze Zeit treffen seine Hiebe härter und setzen Feinde in Brand.',
    cooldown: 18, unlockLevel: 1, clip: 'cast', castTime: 0.35, castPoint: 0.15, range: 0, sfx: 'spell_fire', mobile: true,
    use(p) {
      p.setFlameBlade(10 + p.mod('flammenklinge.dur'), 0.35 + p.mod('flammenklinge.bonus'));
      p.handPos(v2);
      burst('fire', v2.x, v2.y, v2.z, { count: 22 });
      G.fx?.light?.(v2, { color: 0xff7a2a, intensity: 10, dist: 8, dur: 0.5 });
    },
  },

  kettenblitz: {
    id: 'kettenblitz', classId: 'human', name: 'Kettenblitz', icon: 'bolt',
    desc: 'Ein Blitz springt vom ersten Ziel auf bis zu vier weitere Feinde über und lässt sie kurz erstarren.',
    cooldown: 10, unlockLevel: 2, clip: 'cast', castTime: 0.5, castPoint: 0.2, range: 15, needsTarget: true, sfx: 'spell_lightning',
    use(p, aim) {
      const jumps = 5 + Math.floor(p.mod('kettenblitz.jumps'));
      let dmg = p.stats.atk * 1.5 * (1 + p.mod('kettenblitz.damage'));
      const hit = [];
      const from = new THREE.Vector3(), to = new THREE.Vector3();
      p.handPos(from);
      const strike = (t) => {
        if (!t?.alive) return;
        hit.push(t);
        to.set(t.pos.x, t.pos.y + t.height * 0.6, t.pos.z);
        G.fx?.beam?.(from, to, { dur: 0.2, color: 0xcfe2ff, width: 0.14 });
        burst('lightning', to.x, to.y, to.z, { count: 10 });
        G.combat?.damage(p, t, { amount: dmg, kind: 'light', stagger: 22, status: { id: 'stun', dur: 0.5 }, ranged: true, canBlock: false });
        dmg *= 0.85;
        from.copy(to);
        if (hit.length >= jumps) return;
        p.runtime.after(0.09, () => {
          // Jump to the closest enemy near the last victim that was not struck yet.
          const near = G.combat?.targetsInRange(t.pos, 7.5, p.faction) ?? [];
          let next = null, best = Infinity;
          for (const c of near) {
            if (hit.includes(c)) continue;
            const d = c.distanceTo(t);
            if (d < best) { best = d; next = c; }
          }
          strike(next);
        });
      };
      strike(aim.target);
      G.fx?.light?.(from, { color: 0xbcd6ff, intensity: 12, dist: 10, dur: 0.25 });
    },
  },

  feuerring: {
    id: 'feuerring', classId: 'human', name: 'Feuerring', icon: 'light',
    desc: 'Ein Ring aus Flammen bricht um Kael hervor, verbrennt alle Feinde in der Nähe und schleudert sie zurück. Die Hitze fängt kurz Schaden ab.',
    cooldown: 16, unlockLevel: 4, clip: 'cast', castTime: 0.6, castPoint: 0.3, range: 0, sfx: 'spell_fire', armor: true,
    use(p) {
      const r = 5.2 * (1 + p.mod('feuerring.radius'));
      const x = p.pos.x, z = p.pos.z;
      G.combat?.aoe({
        x, z, r, damage: p.stats.atk * 1.4, kind: 'fire', faction: p.faction, source: p, telegraph: false, knockback: 9,
        stagger: 36, heavy: true, status: { id: 'burn', dur: 4, power: p.stats.atk * 0.2 },
      });
      G.fx?.ring?.(p.pos, { r0: 0.6, r1: r, dur: 0.4, color: 0xff7a2a });
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        burst('fire', x + Math.sin(a) * r * 0.7, p.pos.y + 0.5, z + Math.cos(a) * r * 0.7, { count: 9 });
      }
      G.fx?.light?.(v.set(x, p.pos.y + 1, z), { color: 0xff7a2a, intensity: 16, dist: 12, dur: 0.45 });
      sfx('explosion', p.pos);
      G.cam?.shake?.(0.5, 0.3);
      p.statuses.add('shield', { dur: 6, power: p.hpMax * (0.12 + p.mod('feuerring.shield')), source: p });
    },
  },
};

/**
 * Heavy strikes of the melee classes, fired at the hit moment of the heavy action.
 * Signature: (player, heavyDef from CLASSES[..].heavy, yaw) → void
 */
export const HEAVY_STRIKES = {
  /** Hilka: overhead cleave plus a shockwave running along the ground. */
  spaltschlag(p, def, yaw) {
    const mul = 1 + p.mod('heavy.damage');
    const fxn = Math.sin(yaw), fzn = Math.cos(yaw);
    G.combat?.meleeArc(p, { range: def.range, arc: def.arc, damage: p.stats.atk * def.mult * mul, kind: 'phys', knockback: def.knockback, stagger: def.stagger, heavy: true, yaw });
    G.combat?.aoe({
      shape: 'line', x: p.pos.x + fxn * 1.4, z: p.pos.z + fzn * 1.4, yaw, length: def.waveLength, width: def.waveWidth,
      damage: p.stats.atk * def.waveMult * mul, kind: 'phys', faction: p.faction, source: p, delay: 0.1, telegraph: false, knockback: 5, stagger: 40,
    });
    const ox = p.pos.x, oz = p.pos.z, oy = p.pos.y;
    for (let i = 0; i < 5; i++) {
      p.runtime.after(i * 0.04, () => {
        const d = 1.6 + i * (def.waveLength / 5);
        burst(i & 1 ? 'rock_debris' : 'dust', ox + fxn * d, oy + 0.2, oz + fzn * d, { count: 9 });
      });
    }
    sfx('hit_stone', p.pos);
    G.cam?.shake?.(0.55, 0.3);
  },

  /** Kael: lunging thrust that sends a tongue of fire through the enemies behind the target. */
  flammenstoss(p, def, yaw) {
    const mul = 1 + p.mod('heavy.damage');
    const fxn = Math.sin(yaw), fzn = Math.cos(yaw);
    G.combat?.meleeArc(p, { range: def.range, arc: def.arc, damage: p.stats.atk * def.mult * mul, kind: 'phys', knockback: def.knockback, stagger: def.stagger, heavy: true, yaw });
    G.combat?.aoe({
      shape: 'line', x: p.pos.x + fxn * 0.8, z: p.pos.z + fzn * 0.8, yaw, length: def.waveLength, width: def.waveWidth,
      damage: p.stats.atk * def.waveMult * mul, kind: 'fire', faction: p.faction, source: p, telegraph: false, knockback: 2, stagger: 12,
      status: { id: 'burn', dur: 4, power: p.stats.atk * 0.22 },
    });
    for (let i = 0; i < 5; i++) {
      const d = 1 + i * (def.waveLength / 5);
      burst('fire', p.pos.x + fxn * d, p.pos.y + 1, p.pos.z + fzn * d, { count: 8 });
    }
    sfx('spell_fire', p.pos);
    G.cam?.shake?.(0.35, 0.2);
  },
};
