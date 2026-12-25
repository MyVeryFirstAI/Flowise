// Node test runner for the story module:  node tools/dev-story.mjs
// Runs the script-runner suite against the mock game, then the validator checks.
import { runAll } from './dev-story-tests.mjs';
import { validateChapter } from './validate.mjs';
import sandbox from '../src/story/chapters/ch00_sandbox.js';

function assert(cond, msg) { if (!cond) throw new Error(msg); }

const VALIDATOR_TESTS = [
  ['Validator: Sandbox ist fehlerfrei und hat eine plausible Spielzeit', () => {
    const r = validateChapter(sandbox);
    assert(r.errors.length === 0, `errors: ${r.errors.join(' | ')}`);
    assert(r.warnings.length === 0, `warnings: ${r.warnings.join(' | ')}`);
    assert(r.estimateMinutes > 4 && r.estimateMinutes < 12, `estimate ${r.estimateMinutes} min`);
    assert(r.beats === 26, `beat count ${r.beats}`);
  }],
  ['Validator: findet kaputte Kapiteldaten', () => {
    const broken = structuredClone(sandbox);
    broken.music = 'polka';
    broken.terrain.path.push([110, 275], [500, 20]);
    broken.pois.far = [10, 290];
    broken.props.push({ type: 'spaceship', at: 'camp' }, { type: 'lever', id: 'lever1', at: 'camp' });
    broken.script.splice(3, 0,
      { do: 'dance' },
      { do: 'goto', to: 'atlantis', text: 'Geh' },
      { do: 'fight', text: 'Kampf', groups: [{ type: 'dragon', count: 0, at: [900, 5] }] },
      { do: 'say', lines: [{ who: 'stranger', text: '' }, { who: 'hero', text: { elf: 'a', dwarf: 'b' } }] },
      { do: 'puzzle', text: 'Rätsel', kind: 'sequence', objects: ['br1', 'br2'], order: [0, 0, 5] },
      { do: 'boss', id: 'kraken', at: 'arena', text: 'Boss' },
      { do: 'interact', text: 'Hebel', object: 'lever9', prompt: 'Ziehen' },
      { do: 'flee', text: 'Lauf', to: 'exit', time: 8 },
      { do: 'collect', text: 'Sammle', kind: 'gold', items: [] },
      { do: 'defend', text: 'Halte', at: 'arena', duration: 20, task: 'dance', waves: [{ t: 30, groups: [] }] },
      { do: 'checkpoint', id: 'cp1' },
      { do: 'npcMove', id: 'nobody', to: 'camp' },
      { do: 'music', track: 'polka' }, { do: 'sfx', name: 'kazoo' }, { do: 'weather', kind: 'frogs' }, { do: 'env', set: { preset: 'disco' } },
      { do: 'give' }, { do: 'flag', set: { _reserved: 1 } }, { do: 'object', id: 'gate1', set: { lit: true } });
    const r = validateChapter(broken);
    const expect = ['"music" has unknown id "polka"', 'terrain.path: segment 5→6 has zero length', 'terrain.path: point 7 [500,20] is outside',
      'unknown id "spaceship"', 'duplicate object id "lever1"', 'unknown beat type "dance"', 'unknown poi "atlantis"', 'unknown id "dragon"',
      '"count" must be an integer ≥ 1', 'is outside the terrain', 'unknown speaker "stranger"', '"text" is empty', 'lacks the "human" variant',
      '"order" repeats an index', 'order[2] = 5 is not a valid index', 'unknown id "kraken"', 'unknown object "lever9"', 'impossible:',
      'unknown id "gold"', '"items" must be a non-empty array', 'unknown id "dance"', 'duplicate checkpoint id "cp1"', 'moves npc "nobody"',
      'unknown id "kazoo"', 'unknown id "frogs"', 'unknown id "disco"', 'give without xp, gold, item or potions', 'reserved "_" prefix'];
    for (const needle of expect) assert(r.errors.some((e) => e.includes(needle)), `missing error containing: ${needle}\n  got:\n  ${r.errors.join('\n  ')}`);
    for (const needle of ['pois.far: lies outside the corridor', '"set.lit" is not a state of a gate', 'after the beat\'s duration']) {
      assert(r.warnings.some((w) => w.includes(needle)), `missing warning containing: ${needle}\n  got:\n  ${r.warnings.join('\n  ')}`);
    }
  }],
  ['Validator: kommt mit Unsinn zurecht', () => {
    for (const junk of [null, 5, {}, { id: 'x', script: 'nope', terrain: { size: [1, 2], path: 7 }, pois: [], props: {}, npcs: 3, triggers: 'x' }]) {
      const r = validateChapter(junk);
      assert(r.errors.length > 0 && Number.isFinite(r.estimateMinutes), `junk input ${JSON.stringify(junk)}`);
    }
  }],
];

let failed = 0;
const report = (name, ok, error) => {
  console.log(`${ok ? '✔' : '✖'} ${name}`);
  if (!ok) { failed++; console.log(`    ${String(error).split('\n').join('\n    ')}`); }
};

await runAll(report);
for (const [name, fn] of VALIDATOR_TESTS) {
  let error = null;
  try { fn(); } catch (err) { error = err?.stack ?? String(err); }
  report(name, !error, error);
}
console.log(failed ? `\n${failed} Test(s) fehlgeschlagen.` : '\nAlle Tests bestanden.');
process.exit(failed ? 1 : 0);
