// The place as it was when it was built: after a defeat, or for another journey, the doors close again, the fires go out and
// the carts roll back – instead of building the whole land a second time.
//   const back = remember(level)      right after building        back()   → true, or false when something cannot be undone
import { G } from '../../src/core/ctx.js';

/** The part of the level that owns objects and flames (props.js hands out only its functions). */
export const propsOf = (level) => Object.values(level?.objects ?? {})[0]?.ctx ?? null;

const REST = { lit: false, open: false, on: false, broken: false, read: false, down: false };

export function remember(level) {
  const ctx = propsOf(level), first = Object.values(level.objects).map((o) => ({ o, state: { ...o.state }, prompt: o.prompt, use: o.onInteract, radius: o.interactRadius, loot: o.loot, x: o.x, z: o.z, yaw: o.yaw }));
  const known = new Set(first.map((e) => e.o));
  return () => {
    if (level.objects && Object.values(level.objects).some((o) => known.has(o) && o.type === 'pickup' && o.state.taken)) return false;
    for (const o of Object.values(level.objects)) if (!known.has(o)) o.dispose?.();                       // picked or dropped on the way
    if (ctx) { ctx.time = 0; ctx.animating.clear(); }                                                     // the replay of a checkpoint sets everything at once in the first moments
    for (const e of first) {
      const { o } = e;
      if (o.type === 'cart' && (o.x !== e.x || o.z !== e.z || o.yaw !== e.yaw)) { o.setState({ at: [e.x, e.z], rot: e.yaw }, { instant: true }); delete o.state.at; delete o.state.rot; }
      for (const key of Object.keys(o.state)) {
        const was = e.state[key] ?? REST[key];
        if (was !== undefined && o.state[key] !== was) o.setState({ [key]: was }, { instant: true });
        if (!(key in e.state) && was === undefined) delete o.state[key];
      }
      for (const ch of o._channels ?? []) if (ch.v !== ch.target) { ch.v = ch.target; ch.apply(ch.v); }
      o.prompt = e.prompt; o.onInteract = e.use; o.interactRadius = e.radius; o.loot = e.loot;
    }
    G.events?.emit?.('level:rewound', { level });
    return true;
  };
}
