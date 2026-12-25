// Minimal event bus. on() returns an unsubscribe function.
export function createBus() {
  const map = new Map();
  const bus = {
    on(name, fn) {
      let set = map.get(name);
      if (!set) { set = new Set(); map.set(name, set); }
      set.add(fn);
      return () => set.delete(fn);
    },
    once(name, fn) {
      const off = bus.on(name, (p) => { off(); fn(p); });
      return off;
    },
    off(name, fn) { map.get(name)?.delete(fn); },
    emit(name, payload) {
      const set = map.get(name);
      if (!set) return;
      for (const fn of [...set]) {
        try { fn(payload); } catch (err) { console.error(`[events] handler for "${name}" failed`, err); }
      }
    },
    clear() { map.clear(); },
  };
  return bus;
}
