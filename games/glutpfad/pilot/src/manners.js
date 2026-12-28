// Who waits for whom on the screen: small rules the realistic chapter adds to the game's own messages, without touching them.
//   installManners()   once, after the engine stands     .calm()   nothing important is going on: a question may be asked     .update()   once per picture of play
// - A scene of the story begins with a clean screen: remarks from elsewhere (the voice behind the door) end, and none comes in between.
// - The card with a hint makes room while a new level is told (kapitel1.css) and while the chief of the foes comes in.
// - A lever whose gate stands open is no longer offered.
import { G } from '../../src/core/ctx.js';

const ENTRANCE = 4.5;                                   // seconds the chief has the picture to himself
/** Levers of the chapter and what they open. */
const OPENS = { hebel_sued: 'tor_sued' };

export function installManners() {
  const { ui, events } = G;
  // ── remarks and scenes
  const bars = document.querySelector('#ui .gp-bars');
  if (bars) document.getElementById('ui').prepend(bars);                                  // under the subtitles, which stand in the lower one
  const bark = ui.bark.bind(ui), ours = (line) => { const lines = G.script?.stage?.lines; return !lines?.length || lines.includes(line); };
  ui.bark = (line, ...rest) => (G.state === 'cutscene' && !ours(line) ? Promise.resolve() : bark(line, ...rest));
  events.on('state:changed', ({ to, from }) => { if (to === 'cutscene' && from === 'playing') ui.clearBarks?.(); });
  // ── hints
  let last = null, held = null;
  const hint = ui.hint.bind(ui), done = ui.hintDone?.bind(ui);
  ui.hint = (spec) => { held = null; last = spec ? { spec, until: G.time + (spec.dur ?? 8) } : null; return hint(spec); };
  if (done) ui.hintDone = (...a) => { last = held = null; return done(...a); };
  events.on('boss:start', () => { if (!last || last.until < G.time) return; held = { spec: last.spec, at: G.time + ENTRANCE }; last = null; hint(null); });
  events.on('chapter:loaded', () => { last = held = null; });
  const calls = () => !!document.querySelector('#ui .gp-bark.is-on, #ui .gp-hint.is-on, #ui .gp-prompt.is-on, #ui .gp-levelup.is-on, #ui .gp-banner.is-on, #ui .gp-alarm.is-on');
  return {
    calm: () => (G.state === 'playing' && !G.game.loading && !G.combat.inCombat && !G.halfling?.downed && G.player?.alive !== false && !calls()) || (G.state === 'title' && !document.querySelector('#ui .k1-screen, #ui .gp-select')),
    update() {
      if (held && G.state === 'playing' && G.time >= held.at) { const { spec } = held; ui.hint(spec); }
      const objects = G.level?.objects;
      if (objects) for (const id in OPENS) { const lever = objects[id]; if (lever?.prompt && objects[OPENS[id]]?.state?.open) lever.prompt = null; }
    },
  };
}
