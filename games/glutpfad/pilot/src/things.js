// Small things of the story in the realistic look: Veit's felt hat and his wick scissors (pilot/assets/things.glb, pilot/tools/build_dorf_things.py).
//   const things = await installThings()     once, at any time (game.js: with the first files); without the file the old hat stays
//   things.dispose()
// The script of the chapter puts a `thing` of kind `hat` on hands and heads (src/world/things.js); here the same mesh gets the new shape, a place that fits
// the new bodies, and his wick scissors sit behind its band. Veit wears it as long as he is on the scene, so that everybody knows
// it again at the north gate. The voice behind the door stays a voice: his figure is never drawn.
import * as THREE from '../../src/three.js';
import { G } from '../../src/core/ctx.js';
import { loadAsset } from './glb.js';
import { chapterInfo } from './chapters.js';
import { HAT_GRIP } from './motion.js';
import { everyFrame } from './realCharacter.js';

const FILE = 'pilot/assets/things.glb';
/** Place in the socket: metres and turn (rad). The origin of the hat is the middle of its opening, front +Z; of the scissors their grip, blades +Y. */
const SOCKET = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);          // the socket of a hand lies turned by a quarter in it (blades along +Z)
const FIT = {
  'hat:head': { pos: [0, -0.075, -0.012], rot: [-0.16, 0.10, 0.05] },
  'hat:head:villager_elder': { pos: [0, -0.066, -0.020], rot: [-0.34, 0.06, 0.05] },         // pushed back: his eyes stay free
  'hat:head:halfling': { pos: [0, -0.092, -0.004], rot: [-0.20, 0.16, 0.07] },                 // too big: down to the eyebrows and the ears
  'hat:handR': { pos: HAT_GRIP.pos.clone().applyQuaternion(SOCKET).toArray(), turn: SOCKET.clone().multiply(HAT_GRIP.back) },                         // by the brim; the left hand takes the other side (motion.js, brim)
  'scissors:band': { pos: [-0.116, 0.040, 0.000], rot: [0, -Math.PI / 2 + 0.05, 1.38] },          // on the hat itself, pushed behind the band
};
const fit = (mesh, kind, socket, id) => {
  const f = FIT[`${kind}:${socket}:${id}`] ?? FIT[`${kind}:${socket}`];
  if (f) { mesh.position.set(...f.pos); if (f.turn) mesh.quaternion.copy(f.turn); else mesh.rotation.set(...f.rot); }
};

export async function installThings() {
  let shapes = null, own = null;
  for (let n = 1; !shapes; n++) {                                          // on a broken line: again and again, but ever more seldom
    try {
      const { scene } = await loadAsset(FILE), found = {};
      scene.traverse((o) => { if (o.isMesh) found[o.name] = o; });
      if (!found.hat || !found.scissors) throw new Error('hat or scissors are not in it');
      shapes = found;
    } catch (err) { console.warn(`[pilot] no hat yet: ${err?.message ?? err}`); await new Promise((done) => { setTimeout(done, Math.min(30000, 4000 * n)); }); }
  }
  const make = (name) => { const m = new THREE.Mesh(shapes[name].geometry, shapes[name].material); m.name = `pilot:${name}`; m.castShadow = m.receiveShadow = true; return m; };
  /** The scissors behind the band of a hat. */
  const tuck = (hat) => { const m = make('scissors'); fit(m, 'scissors', 'band'); hat.add(m); };
  /** Who on the scene has this socket? @returns {{actor:object, socket:string}|null} */
  const wearer = (parent) => {
    for (const actor of [G.halfling, G.player, ...(G.script?.npcs?.values?.() ?? []), ...(Array.isArray(G.npcs) ? G.npcs : [])]) for (const s of ['head', 'handR']) if (actor?.rig?.sockets?.[s] === parent) return { actor, socket: s };
    return null;
  };
  const put = (mesh, socket) => { if (mesh.parent !== socket) { if (socket) socket.add(mesh); else mesh.removeFromParent(); } };

  const npc = (id) => G.script?.npcs?.get?.(id) ?? (Array.isArray(G.npcs) ? G.npcs.find((n) => n.npcId === id || n.id === id) : null) ?? null;

  function update() {
    const script = G.script;
    for (const id of chapterInfo().voices) { const voice = npc(id); if (voice?.group) voice.group.visible = false; }
    // the hat of the script
    let held = null;
    for (const mesh of script?.things?.byId?.values?.() ?? []) {
      if (mesh.userData.kind !== 'hat') continue;
      if (mesh.geometry !== shapes.hat.geometry) { mesh.geometry = shapes.hat.geometry; mesh.material = shapes.hat.material; mesh.castShadow = mesh.receiveShadow = true; tuck(mesh); }
      const by = wearer(mesh.parent);
      if (by) { fit(mesh, 'hat', by.socket, by.actor.visual?.id); held = by; }
    }
    // his own hat, while he is still here
    const veit = npc('veit'), head = !held && veit?.group?.parent ? veit.rig?.sockets?.head ?? null : null;
    if (head && !own) { own = make('hat'); tuck(own); fit(own, 'hat', 'head', 'villager_elder'); }
    if (own) put(own, head);
  }
  everyFrame.add(update);
  /** One of each, for building the shaders before anybody wears them. */
  const sample = () => { const hat = make('hat'); tuck(hat); return hat; };
  return { update, FIT, sample, dispose() { everyFrame.delete(update); own?.removeFromParent(); own = null; } };
}
