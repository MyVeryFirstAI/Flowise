// Light over the way through a chapter: when it changes. How it looks at every place is the affair of world.js (MOODS, WAY); this
// asks for it while somebody walks, at every cut of a film, on the title, and when the story lights the great fire.
//   const mood = createMood({ world });  mood.place(chapter);  mood.at('title'|'start', seconds?);  mood.cut();  mood.update(dt, camera) per picture
import { G } from '../../src/core/ctx.js';
import { chapterInfo } from './chapters.js';

let current = null;
/** The air of one shot (values of world.setMood, e.g. { fogDensity, mist }), or null: the air of the place again. For director.js. */
export function airOfShot(values) { current?.air(values); }

const STEP = 14, PAUSE = 7, BLEND = 6;           // metres on the way before the light is asked for again, seconds between two times, seconds it takes

export function createMood({ world }) {
  const R = G.renderer, plain = R.applyEnv.bind(R), sky = G.sky.applyEnv.bind(G.sky);
  let title = false, story = null, asked = null, wait = 0, cut = false, extra = null, fade = 0;

  function send(seconds, p = G.player?.pos) {
    const w = world();
    if (!w) return;
    asked = p ? { x: p.x, z: p.z } : null; wait = PAUSE;
    w.setMood(title ? 'title' : extra ? { ...(typeof story === 'string' ? w.moods?.[story] : story), ...extra } : story ?? {}, seconds);
    mood.name = title ? 'title' : typeof story === 'string' ? story : `z${Math.round(p?.z ?? 0)}`;
  }
  // The game's own changes (chapter start, way back to a checkpoint, the step after the great fire) mean the painted world.
  const listen = (inner) => (env, dur = 0) => {
    if (!world() || typeof env !== 'object' || env.sunDir) { inner(env, dur); return; }
    if (env.weather !== undefined) G.weather?.set?.(env.weather, env.weatherIntensity ?? 1);
    story = chapterInfo().story(env); fade = story && typeof story === 'object' ? dur : 0;          // fade: seconds the story's own change still takes; no cut shortens it
    send(dur);
  };
  R.applyEnv = listen(plain);
  G.sky.applyEnv = listen(sky);

  const mood = {
    name: '',
    place() { story = null; asked = null; },
    /** 'title', or 'start' for a chapter that begins (the way decides from there on). */
    at(name, seconds = 0) { title = name === 'title'; if (!title) story = null; send(seconds); },
    update(dt, camera) {
      if (title || !world()) return;
      wait -= dt; if (fade > 0) fade -= dt;
      const p = G.cam.mode === 'cinematic' ? camera.position : G.player?.pos, jump = cut;
      cut = false;
      if (!p || (typeof story === 'string' && asked)) return;                // a light of the story (the great fire, the moon) is the same wherever one stands
      const far = asked ? Math.hypot(p.x - asked.x, p.z - asked.z) : Infinity;
      if (jump ? far > 6 : far > STEP && wait <= 0) send(jump || !asked ? Math.max(0, fade) : Math.max(BLEND, fade), p);
    },
    air(values) { if (!values === !extra && (!values || JSON.stringify(values) === JSON.stringify(extra))) return; extra = values ?? null; send(0, asked ?? undefined); },
    /** Another shot begins, or everybody stands somewhere else: the light of the place is there at once. */
    cut() { cut = true; },
  };
  current = mood;
  return mood;
}
