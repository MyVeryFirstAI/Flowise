import * as THREE from '../src/three.js';
import { G } from '../src/core/ctx.js';
import { buildCharacter } from '../src/entities/characters.js';
import { registerCreatures } from '../src/entities/creatures.js';
import * as RC from '../pilot/src/realCharacter.js';
import { setPilotTier } from '../pilot/src/tier.js';
import * as SP from '../pilot/src/speech.js'; window.SP = SP;
window.THREE = THREE; window.G = G; window.RC = RC;
registerCreatures?.();
const canvas = document.getElementById('c'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9fa8ad);
scene.add(new THREE.HemisphereLight(0xe8f0ff, 0x6b6050, 2.2));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.6); sun.position.set(3, 6, 4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); scene.add(sun, sun.target);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x77806f, roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const grid = new THREE.GridHelper(200, 400, 0x556050, 0x667060); grid.position.y = 0.002; scene.add(grid);
const cam = new THREE.PerspectiveCamera(32, 1, 0.05, 200);
G.scene = scene; G.camera = cam; G.renderer = { quality: 'high' }; G.level = { heightAt: () => 0, normalAt: (x, z, o) => o.set(0, 1, 0) }; G.actors = []; G.npcs = []; G.enemies = [];
G.events ??= { on() { return () => {}; }, emit() {} };
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), Q = new THREE.Quaternion();
const VER = '';
const lab = window.lab = {
  async load(ids, stick) { for (const id of ids) { const t = await RC.prepareCharacter(id, stick && stick.includes(id) ? `lab/stick/${id}.glb` : undefined); if (!t) throw new Error(`no ${id}`); } },
  make(o) {
    const c = buildCharacter(o.id, o.opts ?? {}); scene.add(c.group); const b = RC.dress(c); b.setActive(!o.ghostOnly);
    if (o.rest !== false) for (const n of ['dagger']) c.setWeaponVisible?.(n, false);
    const a = { visual: c, group: c.group, pos: c.group.position, alive: true, faction: o.faction ?? 'hero', height: c.height, body: b, anim: c.anim, id: o.id, typeId: o.id, npcId: o.id };
    c.group.position.set(o.x ?? 0, 0, o.z ?? 0); c.group.rotation.y = o.yaw ?? 0; G.actors.push(a); return a;
  },
  /** o: { who, others, plan, n, every, warm, cam, cols, size, series } */
  async run(o) {
    for (const a of G.actors) { a.body.dispose(); a.group.removeFromParent(); } G.actors.length = 0; let S = 7; Math.random = () => { S = (S * 16807) % 2147483647; return S / 2147483647; };
    setPilotTier(o.tier ?? 'high');
    const list = [o, ...(o.others ?? [])].map((d) => ({ d, a: lab.make({ ...d, id: d.who }), v: [0, 0], w: 0, blend: 0, plan: (d.plan ?? []).map((p) => [...p]) }));
    if (o.hero) G.player = list[0].a; else G.player = list.find((l) => l.d.player)?.a ?? null; G.halfling = list.find((l) => l.d.who === 'halfling')?.a ?? null;
    const [W, H] = o.size ?? [200, 260], n = o.n ?? 10, cols = o.cols ?? 10, rows = Math.ceil(n / cols), every = o.every ?? 0.1;
    if (o.draw !== false) { renderer.setPixelRatio(1); renderer.setSize(W * Math.min(cols, n), H * rows); renderer.setScissorTest(true); }
    let t = -(o.warm ?? 0.6); const dt = 1 / 60, notes = [], series = []; let cost = 0, costN = 0, worst = 0; const speed = 6.5;
    const tick = () => {
      for (const s of list) {
        const { a } = s;
        for (const p of s.plan) if (!p.ok && t >= p[0] - 1e-6) { p.ok = 1; const k = p[1];
          if (k === 'clip') a.anim.play(p[2], { fade: 0.08, restart: true, ...(p[3]?.dur ? { speed: a.anim.duration(p[2]) / p[3].dur } : {}), ...(p[3] ?? {}) });
          else if (k === 'move') { s.v = [p[2], p[3]]; s.blend = p[4]; } else if (k === 'spin') s.w = p[2]; else if (k === 'js') Function('S', 'lab', 'list', p[2])(a, lab, list); else if (k === 'act') a.body.motion.act(p[2], p[3]); else if (k === 'look') a.anim.setLook(p[2], p[3] ?? 0); }
        const g = a.group; g.rotation.y += s.w * dt; const sin = Math.sin(g.rotation.y), cos = Math.cos(g.rotation.y), sp = Math.hypot(...s.v);
        g.position.x += (s.v[0] * cos + s.v[1] * sin) * dt; g.position.z += (s.v[1] * cos - s.v[0] * sin) * dt;
        const top = s.d.top ?? 5.4; a.anim.setMoveBlend(Math.min(1, sp / top), sp); if (sp > 0.3) a.anim.setStrafe(-s.v[0], s.v[1]); else a.anim.setStrafe(0, 1);
        s.onTick?.(t, dt); a.anim.update(dt);
      }
      { const p = list[0].a.group.position; if (!o.freeCam) { cam.position.set(p.x + 5, 1.2, p.z); cam.lookAt(p.x, 1, p.z); cam.fov = 60; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); } }
      scene.updateMatrixWorld(); const t0 = performance.now(); RC.updateBodies(); const c = performance.now() - t0; cost += c; costN++; worst = Math.max(worst, c); t += dt;
      if (o.series && t >= 0) { scene.updateMatrixWorld(true); series.push(lab.probe(list[0].a, t)); }
    };
    while (t < 0) tick();
    for (let i = 0; i < n; i++) {
      if (i) { const to = i * every; while (t < to - 1e-6) tick(); }
      if (o.draw === false) continue;
      const s = list[0].a, c = { angle: 1.57, dist: 3.6, up: 0.25, aim: 0.5, ...(o.cam ?? {}) }, k = c.abs ? 1 : s.height / 1.75, p = c.at ? V3.set(...c.at) : s.group.position, a = (c.world ? 0 : s.group.rotation.y) + c.angle;
      if (c.head) { s.body.bones.head.getWorldPosition(V); cam.position.set(V.x + Math.sin(a) * c.dist, V.y + 0.06 + c.up * 0, V.z + Math.cos(a) * c.dist); cam.lookAt(V.x, V.y + (c.lift ?? 0.07), V.z); }
      else { cam.position.set(p.x + Math.sin(a) * c.dist * k, p.y + s.height * c.aim + c.up, p.z + Math.cos(a) * c.dist * k); cam.lookAt(p.x, p.y + s.height * c.aim, p.z); }
      sun.position.set(p.x + 3, 6, p.z + 4); sun.target.position.copy(p); sun.target.updateMatrixWorld();
      cam.fov = c.fov ?? 34; cam.aspect = W / H; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      const x = (i % cols) * W, y = (rows - 1 - Math.floor(i / cols)) * H; renderer.setViewport(x, y, W, H); renderer.setScissor(x, y, W, H); renderer.render(scene, cam);
      notes.push(`${Math.max(0, t).toFixed(2)} ${s.anim._name}@${s.anim.time01.toFixed(2)}`);
    }
    return { notes, W, H, cols, ms: cost / costN, worst, series, png: o.draw === false ? null : canvas.toDataURL('image/png').split(',')[1] };
  },
  probe(a, t) {
    const b = a.body, m = b.motion, g = a.group, r = { t, clip: a.anim._name, u: a.anim.time01, foot: [], con: m?.feet.map((f) => (f.planted ? 1 : 0)) };
    for (const [n, s] of [['footL', 0], ['footR', 1]]) { const pts = [b.tpl.toe * 0.72, b.tpl.heel].map((z) => { V.set(0, -b.rAnkle, z).applyMatrix4(b.bones[n].matrixWorld); return [V.x, V.y, V.z]; }); r.foot.push(pts); }
    const tipB = b.bones.sock_weaponTip, rig = a.visual.rig, sock = rig.blueprint?.sockets.find((s) => s.name === 'weaponTip');
    if (tipB) { tipB.getWorldPosition(V); r.tip = V.toArray(); }
    if (sock) { const w = rig.bones[sock.bone]; V.set(...sock.pos).sub(V2.set(...rig.blueprint.boneMap[sock.bone].pos)).applyMatrix4(w.matrixWorld); r.dtip = V.toArray(); }
    b.bones.handR.getWorldPosition(V); r.handR = V.toArray(); b.bones.handL.getWorldPosition(V); r.handL = V.toArray(); b.bones.head.getWorldPosition(V); r.head = V.toArray(); b.bones.hips.getWorldPosition(V); r.hips = V.toArray();
    if (b.bones.w_bow_string) { b.bones.w_bow_string.getWorldPosition(V); r.nock = V.toArray(); r.draw = a.anim.draw; if (b.stringHand) { b.stringHand(V2); r.fingers = V2.toArray(); } r.arrow = b.bones.w_bow_arrow.scale.x; Q.setFromRotationMatrix(new THREE.Matrix4().extractRotation(b.bones.w_bow.matrixWorld)); r.aimdir = V.set(0, 0, 1).applyQuaternion(Q).toArray(); rig.bones.w_bow.getWorldQuaternion(Q); r.ddir = V.set(0, 0, 1).applyQuaternion(Q).toArray(); }
    if (m?.voice || b.voice) { const f = b.faces[0]; r.face = {}; for (const [k, i] of Object.entries(f?.morphTargetDictionary ?? {})) r.face[k] = f.morphTargetInfluences[i]; }
    return r;
  },
};
window.ready = true;
