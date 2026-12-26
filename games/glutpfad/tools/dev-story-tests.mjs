// Story runner test suite (environment-agnostic: used by tools/dev-story.mjs in Node and dev/story.html in the browser).
import { G } from '../src/core/ctx.js';
import { BEAT_TYPES } from '../src/story/schema.js';
import { CHAPTERS, getChapter } from '../src/story/chapters/index.js';
import sandbox from '../src/story/chapters/ch00_sandbox.js';
import { installMock, traceHandlers } from './dev-story-mock.mjs';

function assert(cond, msg) { if (!cond) throw new Error(msg); }
function equal(actual, expected, msg) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${msg}: expected ${e}, got ${a}`);
}

/** A chapter on the sandbox map with a different script (and optional triggers). */
function variant(id, script, triggers = []) { return { ...sandbox, id, script, triggers }; }

const indexOfBeat = (type, nth = 0) => sandbox.script.map((b, i) => (b.do === type ? i : -1)).filter((i) => i >= 0)[nth];

/** Start a mock run and collect the handler trace. */
function begin(chapter, opts = {}, startOpts = {}, prepare = null) {
  const mock = installMock(chapter, opts);
  prepare?.(mock);
  const trace = [];
  const untrace = traceHandlers((event, b) => trace.push({ event, path: b.path, type: b.type }));
  mock.script.start(chapter, startOpts);
  const done = () => mock.completed > 0 || mock.failed.length > 0;
  return { mock, trace, untrace, done, script: mock.script };
}

/** Temporarily capture console.warn / console.error (expected diagnostics of robustness tests). */
function captureConsole() {
  const saved = { warn: console.warn, error: console.error }, out = { warn: [], error: [] };
  console.warn = (...args) => out.warn.push(args.map(String).join(' '));
  console.error = (...args) => out.error.push(args.map(String).join(' '));
  out.restore = () => { console.warn = saved.warn; console.error = saved.error; };
  return out;
}

const EXTRA_SCRIPT = [
  { do: 'title', async: true },
  { do: 'npc', id: 'scout', model: 'ranger', name: 'Späherin Veda', at: [112, 40] },
  { do: 'npcMove', id: 'scout', to: 'camp', speed: 6 },
  { do: 'say', mode: 'bark', lines: [{ who: 'scout', text: 'Hier entlang, {hero}.' }, { who: 'milo', text: 'Ich komme!', dur: 1 }] },
  { do: 'weather', kind: 'rain', intensity: 0.5 },
  { do: 'music', track: 'sorrow' },
  { do: 'sfx', name: 'thunder' },
  { do: 'milo', mode: 'hide', at: 'camp' },
  { do: 'flag', set: { metScout: true } },
  { do: 'if', flag: 'metScout', then: [{ do: 'wait', t: 0.5 }, { do: 'give', gold: 5 }], else: [{ do: 'give', gold: 999 }] },
  { do: 'if', flag: 'unset', equals: 3, then: [{ do: 'give', gold: 999 }], else: [{ do: 'flag', set: { branch: 'else' } }] },
  { do: 'object', id: 'gate1', set: { open: true } },
  { do: 'fade', out: true, dur: 0.3 },
  { do: 'teleport', to: 'arena' },
  { do: 'fade', out: false, dur: 0.3 },
  { do: 'survive', text: 'Haltet durch', duration: 6, waves: [{ t: 1, groups: [{ type: 'wicht', count: 3, at: 'arena', spread: 8 }] }] },
  { do: 'milo', mode: 'follow' },
  { do: 'npc', id: 'scout', remove: true },
  { do: 'thing', id: 'hut', kind: 'hat', at: [112, 1, 40] },
  { do: 'thing', id: 'schale', kind: 'bowl', at: [113, 1, 40] },
  { do: 'thing', id: 'schale', remove: true },
  { do: 'checkpoint', id: 'x1', at: 'gate' },
  { do: 'env', set: { fogDensity: 0.05 }, dur: 1 },
  { do: 'hint', text: { touch: 'Tippe', keys: 'Drücke' }, action: 'dodge', dur: 1 },
  { do: 'ember', value: 60 },
  { do: 'milo', light: 1.2 },
  { do: 'give', item: 'ring_test' },
];

const BROKEN_BEATS = [
  { do: 'bogus' },
  { do: 'goto', to: 'nowhere', text: 'x' },
  { do: 'interact', object: 'missing', text: 'x', prompt: 'y' },
  { do: 'object', id: '__throw__', set: { open: true } },
  { do: 'puzzle', text: 'x', kind: 'sequence', objects: ['br1', 'nope'], order: [0, 1] },
  { do: 'boss', id: 'haeuptling', at: 'nowhere', text: 'x' },
  { do: 'say', lines: [{ who: 'milo', text: '' }] },
  { do: 'fight', text: 'x', groups: [{ type: 'wicht', count: 2, at: 'nowhere' }] },
  { do: 'defend', text: 'x', at: 'nowhere', duration: 5, task: 'ignite', waves: [] },
  { do: 'escort', text: 'x', path: ['nowhere'] },
  { do: 'choice', prompt: 'x', options: [] },
  { do: 'cutscene', shots: [] },
  { do: 'npcMove', id: 'ghost', to: 'camp' },
  { do: 'flag', set: { survivedBrokenBeats: true } },
];

export const TESTS = [
  ['Kapitelregister liefert die Sandbox', async () => {
    assert(Array.isArray(CHAPTERS), 'CHAPTERS must be an array');
    assert(getChapter('sandbox') === sandbox, "getChapter('sandbox')");
    assert(getChapter('does-not-exist') === null, 'unknown id must give null');
    CHAPTERS.forEach((c, i) => { assert(getChapter(i) === c && getChapter(c.id) === c, `lookup of chapter ${i}`); });
    if (!CHAPTERS.length) assert(getChapter(0) === sandbox, 'index 0 falls back to the sandbox while the story is empty');
  }],

  ['Sandbox läuft mit Bot von Anfang bis Ende (alle Beats in Reihenfolge, Trigger genau einmal)', async (ctx) => {
    const { mock, trace, untrace, done, script } = begin(sandbox, { classId: 'elf' });
    try {
      const collect = indexOfBeat('collect');
      const secret = sandbox.pois.secret, arena = sandbox.pois.arena;
      // Up to the collect beat, then make an excursion into the trigger area – twice.
      await mock.step(4000, () => script.beatIndex === collect || done());
      assert(script.beatIndex === collect, `did not reach the collect beat: ${script.describe()}`);
      mock.botHold = true;
      for (const visit of [1, 2]) {
        mock.player.pos.x = secret[0]; mock.player.pos.z = secret[1];
        await mock.step(400, () => visit === 1 && script.threads.length === 1 && trace.some((t) => t.path === 'trigger:secretAmbush.1' && t.event === 'exit'));
        mock.player.pos.x = arena[0]; mock.player.pos.z = arena[1];
        await mock.step(10);
      }
      mock.botHold = false;
      const finished = await mock.step(12000, done);
      assert(finished && mock.completed === 1 && !mock.failed.length, `chapter did not complete: ${script.describe()}`);

      // Order: every top-level beat entered once, in order, and left before the next one starts.
      const main = trace.filter((t) => /^\d+$/.test(t.path));
      const expected = sandbox.script.flatMap((b, i) => [`enter ${i} ${b.do}`, `exit ${i} ${b.do}`]);
      equal(main.map((t) => `${t.event} ${t.path} ${t.type}`), expected, 'top-level beat order');
      for (const path of ['trigger:secretAmbush.0', 'trigger:secretAmbush.1']) {
        equal(trace.filter((t) => t.path === path).map((t) => t.event), ['enter', 'exit'], `trigger beat ${path}`);
      }
      assert(G.flags['_t:sandbox:secretAmbush'] === true, 'trigger fired flag');
      ctx.types = new Set(trace.filter((t) => t.event === 'exit').map((t) => t.type));
      ctx.checkpoints = mock.checkpoints;
      ctx.finalObjects = mock.objectStates();

      // Dialogue: speaker names, {hero} and class variants are resolved.
      const first = mock.all('ui:dialogue')[0].lines;
      equal(first.map((l) => l.name), ['Waffenmeisterin Irla', 'Sylwen', 'Milo'], 'speaker names');
      assert(first[0].text === 'Willkommen, Sylwen. Zeig mir, was du kannst.', `{hero} not resolved: ${first[0].text}`);
      assert(first[1].text === 'Mein Bogen ist bereit.', `class variant not resolved: ${first[1].text}`);
      equal(mock.count('ui:dialogue'), 3, 'dialogue boxes (2 says + boss intro)');
      equal(mock.count('ui:choice'), 1, 'choices');
      equal(mock.all('state').map((s) => s.to).filter((s) => s !== 'playing'), ['cutscene', 'dialogue', 'dialogue', 'dialogue', 'dialogue'], 'state changes');
      assert(G.state === 'playing', 'state must be back to playing');

      // Presentation.
      equal(mock.all('ui:banner')[0].title, 'Übungsplatz', 'title banner');
      equal(mock.all('ui:cinematic').map((c) => c.on), [true, false], 'cinematic bars');
      const shot = mock.all('cam:cinematic')[0].shot;
      equal([shot.from, shot.lookAt, shot.to, shot.dur], [[110, 10, 6], [106, 1.3, 62], [116, 5, 30], 4], 'camera shot');
      assert(mock.all('ui:bark').some((b) => b.line.text === 'Ein stiller Abend auf dem Übungsplatz.'), 'cutscene line');
      assert(mock.all('ui:bark').some((b) => b.line.text.startsWith('Die mittlere zuerst')), 'puzzle hint bark');
      const bars = mock.all('ui:bossBar');
      assert(bars.length === 2 && bars[0].id && bars[1].id === null, 'boss bar shown and cleared');
      const music = mock.all('music').map((m) => m.track);
      equal(music, ['village', 'hope', 'boss', 'hope'], 'music switches (a lit beacon brings the hope theme)');
      assert(mock.last('ui:progressBar').label === null, 'progress bar must be cleared');
      assert(mock.all('ui:progressBar').some((p) => p.label === 'Milo entfacht das Feuer' && p.value > 0.5), 'defend progress bar');
      assert(mock.all('ui:progressBar').some((p) => /^Zeit · \d:\d\d$/.test(p.label ?? '')), 'flee timer bar');
      equal(mock.last('ui:objective').text, '', 'objective cleared at the end');
      equal(mock.last('ui:marker').pos, null, 'marker cleared at the end');
      assert(mock.all('env').some((e) => e.env.preset === 'twilight' && e.dur === 5), 'env beat');
      assert(mock.all('ui:toast').filter((t) => t.text === 'Rastpunkt erreicht').length === 2, 'checkpoint toasts');

      // Rewards, checkpoints, world state.
      equal(mock.all('grant').map((g) => g.reward), [{ xp: 60, gold: 15, potions: 0, item: null }, { xp: 0, gold: 0, potions: 1, item: null }], 'rewards');
      assert(mock.all('ui:toast').some((t) => t.text === '+60 EP · +15 Gold') && mock.all('ui:toast').some((t) => t.text === '+1 Heiltrank'), 'reward toasts');
      equal(mock.checkpoints.map((c) => [c.id, c.beat]), [['cp1', indexOfBeat('checkpoint', 0)], ['cp2', indexOfBeat('checkpoint', 1)]], 'checkpoints');
      equal(ctx.finalObjects, { fire1: {}, chest1: {}, lore1: {}, gate1: { open: true }, lever1: { on: true }, beacon1: { lit: true },
        br1: { lit: true }, br2: { lit: true }, br3: { lit: true }, bridge1: {} }, 'object states');
      assert(mock.objects.lever1.prompt === null && mock.objects.lever1.onInteract === null, 'lever hook released');
      assert(['br1', 'br2', 'br3'].every((id) => mock.objects[id].onInteract === null), 'puzzle hooks released');

      // Fights: 4 + (2+2) arena, 3 ambush, 2 penalty, 4 + 3 defend, 3 escort, boss.
      const spawns = mock.all('spawn');
      equal(spawns.filter((s) => s.typeId === 'irrlicht').length, 2, 'penalty spawns after the wrong brazier');
      equal(spawns.length, 4 + 4 + 3 + 2 + 7 + 3 + 1, 'total spawns');
      assert(spawns.every((s) => s.boss || (s.opts.aggro === 'hunt' && s.opts.level === 1)), 'spawn options');
      assert(mock.all('ui:toast').some((t) => t.text.startsWith('Falsche Reihenfolge')), 'wrong order toast');
      assert(!G.enemies.length, 'no enemies may be left');
      assert(mock.count('ui:skipDialogue') === 0, 'nothing was skipped');
      assert(script.running === false && script.describe() === '[script] idle', 'runner must be idle after the chapter');
    } finally { untrace(); }
  }],

  ['Rastpunkt-Wiedereinstieg stellt Objektzustände her und setzt am richtigen Beat fort', async (ctx) => {
    assert(ctx.checkpoints?.length === 2, 'needs the checkpoints of the sandbox run');
    for (const cp of ctx.checkpoints) {
      const { mock, trace, untrace, done, script } = begin(sandbox, { classId: 'dwarf', checkpoint: { beat: cp.beat, flags: structuredClone(cp.flags) } }, { fromCheckpoint: true });
      try {
        equal(mock.objectStates(), cp.objects, `object states after replay to ${cp.id}`);
        equal(script.beatIndex, cp.beat, `beat index after replay to ${cp.id}`);
        equal(trace.length, 0, 'replay must not enter any beat');
        const tp = mock.last('teleport');
        assert(tp && Math.abs(tp.x - cp.hero.x) < 0.11 && Math.abs(tp.z - cp.hero.z) < 0.11, `party placed at the checkpoint (${JSON.stringify(tp)} vs ${JSON.stringify(cp.hero)})`);
        equal(mock.count('ui:dialogue') + mock.count('spawn') + mock.count('grant') + mock.count('pickup'), 0, 'replay must not talk, spawn or reward');
        if (cp.id === 'cp2') assert(mock.all('env').some((e) => e.env.preset === 'twilight' && e.dur === 0), 'env replayed instantly');

        await mock.step(3);
        const entered = trace.filter((t) => t.event === 'enter').map((t) => `${t.path} ${t.type}`);
        equal(entered.slice(0, 2), [`${cp.beat} checkpoint`, `${cp.beat + 1} ${sandbox.script[cp.beat + 1].do}`], 'first beats after resume');
        equal(mock.count('checkpoint'), 0, 'resuming on a checkpoint must not save again');
        equal(mock.all('ui:toast').filter((t) => t.text === 'Rastpunkt erreicht').length, 0, 'no checkpoint toast on resume');

        // A trigger that fired before the checkpoint stays spent, one that fired after it is armed again.
        const firedBefore = cp.flags['_t:sandbox:secretAmbush'] === true;
        mock.botHold = true;
        mock.player.pos.x = sandbox.pois.secret[0]; mock.player.pos.z = sandbox.pois.secret[1];
        await mock.step(5);
        equal(trace.some((t) => t.path === 'trigger:secretAmbush.0'), !firedBefore, `trigger re-fire after ${cp.id}`);
        mock.botHold = false;

        const finished = await mock.step(12000, done);
        assert(finished && mock.completed === 1, `resumed run did not complete: ${script.describe()}`);
        equal(mock.objectStates(), ctx.finalObjects, 'final object states of the resumed run');
        assert(mock.all('ui:dialogue').at(-1).lines[0].text.startsWith('Gut gemacht'), 'final dialogue');
      } finally { untrace(); }
    }
  }],

  ['Alle übrigen Beat-Typen, Verzweigungen und Wiedereinstieg mit NPCs, Wetter, Musik, Flags', async (ctx) => {
    const chapter = variant('extras', EXTRA_SCRIPT);
    const { mock, trace, untrace, done, script } = begin(chapter, { classId: 'human', enemyLife: Infinity });
    try {
      const finished = await mock.step(3000, done);
      assert(finished && mock.completed === 1, `extras chapter did not complete: ${script.describe()}`);
      const exited = trace.filter((t) => t.event === 'exit').map((t) => t.type);
      const all = new Set([...(ctx.types ?? []), ...exited]);
      equal(BEAT_TYPES.filter((t) => !all.has(t)), [], 'beat types never executed');
      equal(trace.filter((t) => t.event === 'enter').map((t) => t.path).filter((p) => p.includes('.')), ['9.then.0', '9.then.1', '10.else.0'], 'branch beats');
      equal(mock.all('grant').map((g) => g.reward.gold), [5, 0], 'only the taken branch rewards');
      assert(G.flags.metScout === true && G.flags.branch === 'else' && G.profile.flags.branch === 'else', 'flags set (and mirrored to the profile)');
      assert(mock.all('ui:toast').some((t) => t.text === 'Erhalten: Gegenstand ring_test'), 'item toast');
      equal(mock.all('npc').map((n) => [n.npcId, n.opts.name, n.opts.model]), [['trainer', 'Waffenmeisterin Irla', 'ranger'], ['scout', 'Späherin Veda', 'ranger']], 'npc spawns');
      assert(!G.npcs.some((n) => n.npcId === 'scout') && G.npcs.some((n) => n.npcId === 'trainer'), 'scout removed, trainer still there');
      const barks = mock.all('ui:bark');
      equal(barks.map((b) => [b.line.name, b.line.text]), [['Späherin Veda', 'Hier entlang, Kael.'], ['Milo', 'Ich komme!']], 'barks');
      assert(barks[1].t - barks[0].t >= 2.2, `barks must be sequential in sim time (gap ${(barks[1].t - barks[0].t).toFixed(2)} s)`);
      equal(mock.all('weather').map((w) => [w.weather, w.intensity]), [['rain', 0.5]], 'weather');
      equal(mock.all('music').map((m) => m.track), ['village', 'sorrow'], 'music');
      assert(mock.all('sfx').some((s) => s.name === 'thunder'), 'sfx beat');
      equal(mock.all('milo:mode').map((m) => m.mode), ['hide', 'follow'], 'milo modes');
      equal(mock.all('ui:fade').map((f) => f.out), [true, true, false, false], 'fades (fade, teleport out/in, fade)');
      equal(mock.all('teleport').map((t) => [t.x, t.z]), [sandbox.pois.arena], 'teleport');
      assert(mock.all('ui:progressBar').some((p) => /^Haltet durch · 0:0\d$/.test(p.label ?? '')), 'survive timer');
      equal(mock.count('spawn'), 3, 'survive wave');
      assert(!G.enemies.length && mock.all('died').every((d) => d.killer === null), 'survivors dissolve when the timer ends');
      const env = mock.last('env').env;
      assert(env.preset === 'dusk' && env.fogDensity === 0.05, 'env patch merges into the chapter env');

      // Resume at the checkpoint: world state from replay, npc gone, base music restored, party at checkpoint.at.
      const cp = mock.checkpoints[0];
      const resumed = begin(chapter, { classId: 'human', checkpoint: { beat: cp.beat, flags: structuredClone(cp.flags) } }, { fromCheckpoint: true });
      equal([...resumed.script.things.byId.keys()], ['hut'], 'things after resuming: one put down, one taken away');
      try {
        const m = resumed.mock;
        equal(m.objectStates().gate1, { open: true }, 'gate state after replay');
        assert(!G.npcs.some((n) => n.npcId === 'scout'), 'removed npc must stay removed after replay');
        equal(m.all('music').map((x) => x.track).at(-1), 'sorrow', 'base music after replay');
        equal(m.all('weather').length, 1, 'weather replayed');
        equal(m.last('milo:mode').mode, 'follow', 'milo mode replayed');
        equal([m.last('teleport').x, m.last('teleport').z], sandbox.pois.gate, 'party at checkpoint.at');
        assert(G.flags.metScout === true && G.flags.branch === 'else', 'flags restored');
        equal(m.count('grant') + m.count('spawn') + m.count('ui:bark'), 0, 'replay stays silent');
        assert(await m.step(200, resumed.done) && m.completed === 1, 'resumed extras run completes');
      } finally { resumed.untrace(); }
    } finally { untrace(); }
  }],

  ['Steuerungshinweis wartet auf die Eingabe oder 20 s; Glut und Laternenlicht stehen nach dem Wiedereinstieg', async () => {
    const wait = { do: 'hint', text: { touch: 'Tippe', keys: 'Drücke' }, action: 'dodge', wait: true };
    const chapter = variant('hints', [{ do: 'ember', value: 70 }, { do: 'milo', light: 0.4 }, wait, wait,
      { do: 'checkpoint', id: 'h1', at: 'gate' }, { do: 'wait', t: 1 }]);
    const { mock, untrace, done, script } = begin(chapter);
    try {
      await mock.step(20);
      equal([mock.milo.ember, mock.milo.lightLevel, script.beatIndex], [70, 0.4, 2], 'ember and light set, waiting at the hint');
      equal(mock.last('ui:hint').touch, 'Tippe', 'touch text');
      let press = true;
      G.input.pressed = (action) => action === 'dodge' && press;
      await mock.step(1);
      press = false;
      await mock.step(1);
      equal([script.beatIndex, mock.last('ui:hintDone').followed], [3, true], 'performing the action completes the hint');
      await mock.step(380);
      equal(script.beatIndex, 3, 'the second hint still waits after 19 s');
      await mock.step(30);
      equal([script.beatIndex > 3, mock.last('ui:hintDone').followed], [true, false], 'after 20 s the story goes on');
      assert(await mock.step(200, done), 'chapter completes');
    } finally { untrace(); }
    const again = begin(chapter, { checkpoint: { beat: 4, flags: {} } }, { fromCheckpoint: true });
    try {
      await again.mock.step(2);
      equal([again.mock.milo.ember, again.mock.milo.lightLevel, again.mock.count('ui:hint')], [70, 0.4, 0], 'replay sets ember and light, shows no hint');
    } finally { again.untrace(); }
  }],

  ['Robust: unbekannte Beats und kaputte Verweise werden protokolliert und übersprungen', async () => {
    const out = captureConsole();
    try {
      const { mock, untrace, done, script } = begin(variant('broken', BROKEN_BEATS), {});
      try {
        const finished = await mock.step(200, done);
        assert(finished && mock.completed === 1, `broken chapter dead-locked: ${script.describe()}`);
        assert(G.flags.survivedBrokenBeats === true, 'beats after the broken ones still run');
        equal(mock.count('spawn') + mock.count('ui:dialogue') + mock.count('ui:choice'), 0, 'broken beats must not act');
      } finally { untrace(); }
    } finally { out.restore(); }
    // A checkpoint that was saved in a different chapter must not be resumed here.
    const stale = captureConsole();
    try {
      const run = begin(sandbox, { checkpoint: { beat: 9, flags: { '_cp:ch07': [5, 5], old: true } } }, { fromCheckpoint: true });
      run.untrace();
      equal([run.script.beatIndex, run.mock.count('teleport'), G.flags.old], [0, 0, undefined], 'stale checkpoint ignored');
      run.script.stop();
    } finally { stale.restore(); }
    assert(stale.warn.length === 1 && stale.warn[0].includes('checkpoint belongs to another chapter'), 'stale checkpoint warning');
    assert(out.warn.length >= 10, `expected a warning per broken beat, got ${out.warn.length}`);
    assert(out.warn.every((w) => w.startsWith('[script] broken beat ')), 'warnings carry chapter id and beat index');
    assert(out.warn.some((w) => w.includes('beat 0: unknown beat type "bogus"')), 'unknown type warning');
    equal(out.error.length, 1, 'exactly one handler fault');
    assert(out.error[0].startsWith('[script] broken beat 3 (object) failed and was skipped'), `fault message: ${out.error[0]}`);
  }],

  ['stop() mitten im Beat räumt auf und hinterlässt keine späten Zugriffe', async () => {
    // During a dialogue box.
    let run = begin(sandbox, {});
    try {
      await run.mock.step(400, () => G.state === 'dialogue');
      assert(G.state === 'dialogue', 'did not reach the dialogue');
      run.script.stop();
      const calls = run.mock.log.length;
      run.mock.modals.splice(0).forEach((m) => m.resolve(undefined));
      await run.mock.step(20);
      equal(G.state, 'dialogue', 'a stopped script must not touch the game state');
      equal(run.mock.log.length, calls, 'no calls after stop()');
      assert(!run.script.running && run.script.threads.length === 0, 'runner stopped');
    } finally { run.untrace(); }

    // During a cutscene.
    run = begin(sandbox, {});
    try {
      await run.mock.step(400, () => G.state === 'cutscene');
      run.script.stop();
      equal(run.mock.all('ui:cinematic').map((c) => c.on), [true, false], 'cinematic bars removed on stop');
      equal(run.mock.count('cam:end'), 1, 'cinematic camera released on stop');
    } finally { run.untrace(); }

    // While an object is hooked and while Milo channels with enemies around.
    for (const type of ['interact', 'puzzle', 'defend']) {
      run = begin(sandbox, {});
      try {
        const index = indexOfBeat(type);
        await run.mock.step(8000, () => {
          if (run.script.beatIndex !== index) return false;
          if (type === 'defend') run.mock.enemyLife = Infinity;
          return type !== 'defend' || G.enemies.length > 0;
        });
        equal(run.script.beatIndex, index, `did not reach ${type}`);
        if (type === 'defend') assert(run.mock.last('ui:progressBar')?.label, 'progress bar visible before stop');
        run.script.stop();
        run.mock.level.dispose();
        const calls = run.mock.log.length, foes = G.enemies.length;
        assert(Object.values(run.mock.objects).every((o) => o.onInteract === null && o.prompt === null), `object hooks released after stop in ${type}`);
        if (type === 'defend') equal(run.mock.last('ui:progressBar').label, null, 'progress bar cleared on stop');
        run.mock.milo.endOrder(true);
        G.events.emit('actor:died', { actor: G.enemies[0] ?? {}, killer: null });
        G.state = 'playing';
        await run.mock.step(40);
        equal(run.mock.log.length - calls, G.enemies.length === foes ? 0 : foes - G.enemies.length, `no script activity after stop in ${type}`);
        equal(run.trace.at(-1).event, 'abort', 'current beat was aborted');
      } finally { run.untrace(); }
    }
  }],

  ['Flucht: Zeitablauf meldet failChapter("time") genau einmal', async () => {
    const chapter = variant('flee', [{ do: 'flee', text: 'Lauf!', to: 'exit', r: 6, time: 6, hazard: 'collapse',
      waves: [{ t: 1, groups: [{ type: 'wicht', count: 2, at: 'start', spread: 6 }] }] }, { do: 'give', gold: 1 }]);
    const { mock, untrace, done, script } = begin(chapter, { bot: false, enemyLife: Infinity });
    try {
      await mock.step(62);
      const bar = mock.last('ui:progressBar');
      assert(bar.label === 'Zeit · 0:03' && bar.value < 0.55 && bar.value > 0.45, `timer bar drains (${JSON.stringify(bar)})`);
      assert(mock.count('fx') > 2, 'hazard effects');
      assert(await mock.step(400, done), 'flee never failed');
      await mock.step(50);
      equal(mock.failed, ['time'], 'failChapter calls');
      equal(mock.completed + mock.count('grant'), 0, 'nothing after the failure');
      assert(!script.running, 'runner stops after failure');
      equal(mock.last('ui:progressBar').label, null, 'timer bar cleared');
    } finally { untrace(); }
  }],

  ['Verteidigung: Fortschritt pausiert, solange Milo getroffen wird oder am Boden liegt', async () => {
    const chapter = variant('defend', [{ do: 'defend', text: 'Beschütze Milo', at: 'beaconHill', duration: 8, task: 'ignite', object: 'beacon1',
      waves: [{ t: 0.5, groups: [{ type: 'wicht', count: 3, at: 'gate', spread: 4 }] }] }]);
    const { mock, untrace, done, script } = begin(chapter, { enemyLife: Infinity });
    try {
      mock.player.pos.x = 100; mock.player.pos.z = 168; mock.milo.pos.x = 100; mock.milo.pos.z = 169;
      const progress = () => script.main.cur.prog;
      await mock.step(40);                                   // 2 s of undisturbed channelling
      const p0 = progress();
      assert(p0 > 1.5 && p0 <= 2.01, `progress after 2 s: ${p0}`);
      for (let i = 0; i < 4; i++) {                           // 4 s under attack: one hit per second
        G.events.emit('actor:damaged', { target: mock.milo, source: G.enemies[0], amount: 3, kind: 'phys' });
        await mock.step(20);
      }
      const p1 = progress();
      assert(p1 - p0 < 0.06, `progress must pause while Milo is hit (${p0} → ${p1})`);
      assert(mock.last('ui:progressBar').label === 'Milo wird bedrängt!', 'paused label');
      mock.milo.downed = true;
      await mock.step(60);                                    // 3 s downed (the last hit's 1.5 s pause runs out meanwhile)
      assert(progress() - p1 < 0.06, `progress must pause while Milo is downed (${p1} → ${progress()})`);
      mock.milo.downed = false;
      assert(await mock.step(400, done), `defend never finished: ${script.describe()}`);
      assert(mock.time >= 8 + 4 + 3 - 0.2, `beat took ${mock.time.toFixed(1)} s, pauses were not respected`);
      assert(mock.count('milo:task') >= 2, 'the task is re-issued for the remaining time');
      equal(mock.objectStates().beacon1, { lit: true }, 'task result applied to the object');
      assert(!G.enemies.length && mock.all('died').every((d) => d.killer === null), 'leftover attackers dissolve');
      equal(mock.last('milo:mode').mode, 'follow', 'Milo follows again');
    } finally { untrace(); }
  }],

  ['skip() beendet Zwischensequenz und Dialog; die Eingabe "skip" wirkt nur in Zwischensequenzen', async () => {
    const chapter = variant('skip', [
      { do: 'cutscene', shots: [{ from: [110, 10, 6], lookAt: 'camp', dur: 30 }, { from: 'camp', lookAt: 'milo', dur: 30 }] },
      { do: 'say', lines: [{ who: 'narrator', text: 'Eine sehr lange Rede.' }] },
      { do: 'cutscene', shots: [{ from: 'arena', lookAt: 'hero', dur: 30, say: [{ who: 'milo', text: 'Schau!' }] }] },
      { do: 'boss', id: 'haeuptling', at: 'bossArena', text: 'Besiege ihn', intro: [{ who: 'milo', text: 'Oh nein.' }] },
    ]);
    const { mock, untrace, done, script } = begin(chapter, { modalSteps: 1e9 });
    try {
      await mock.step(20);
      assert(G.state === 'cutscene' && script.describe().includes('cutscene (shot 1/2)'), script.describe());
      assert(script.skip() === true, 'skip() during a cutscene');
      await mock.step(2);
      assert(G.state === 'dialogue' && mock.time < 1.3, 'cutscene skipped, dialogue open');
      equal(mock.all('ui:cinematic').map((c) => c.on), [true, false], 'bars after skip');
      assert(script.skip() === true, 'skip() during a dialogue');
      equal(mock.count('ui:skipDialogue'), 1, 'UI told to close the box');
      await mock.step(4);
      assert(G.state === 'cutscene', `second cutscene expected, state is ${G.state}`);
      await mock.step(10);
      mock.skipPressed = true;                               // input action 'skip'
      await mock.step(2);
      mock.skipPressed = false;
      assert(G.state === 'dialogue' && script.describe().includes('boss (haeuptling: intro)'), script.describe());
      assert(script.skip() === true, 'skip() during the boss intro');
      assert(G.state === 'playing' && script.describe().includes('boss (haeuptling: fight)'), script.describe());
      assert(script.skip() === false, 'nothing to skip during the fight');
      assert(await mock.step(400, done) && mock.completed === 1, 'chapter completes');
    } finally { untrace(); }
  }],

  ['Überspringen nimmt die direkt folgenden Zwischensequenzen mit, hält aber vor Dialog, Warten und Spiel', async () => {
    const shot = { from: [110, 10, 6], lookAt: 'camp', dur: 30 };
    const chapter = variant('skipchain', [
      { do: 'cutscene', shots: [shot] },
      { do: 'music', track: 'sorrow' }, { do: 'if', flag: 'unset', then: [], else: [{ do: 'cutscene', shots: [shot] }] },
      { do: 'milo', mode: 'stay' }, { do: 'cutscene', shots: [shot] },
      { do: 'flag', set: { passed: true } },
      { do: 'say', lines: [{ who: 'narrator', text: 'Hier wird angehalten.' }] },
      { do: 'cutscene', shots: [shot] },
      { do: 'wait', t: 0.4 },
      { do: 'cutscene', shots: [shot] },
    ]);
    const { mock, untrace, done, script } = begin(chapter, { modalSteps: 1e9 });
    try {
      await mock.step(20);
      assert(script.skip() === true, 'skip() during the first cutscene');
      await mock.step(4);
      assert(G.state === 'dialogue' && G.flags.passed === true, `dialogue expected: ${script.describe()}`);
      equal(mock.all('ui:cinematic').map((c) => c.on), [true, false], 'the other two cutscenes never opened');
      script.skip();
      await mock.step(4);
      assert(G.state === 'cutscene', 'the cutscene after the talk plays');
      script.skip();
      await mock.step(30);
      assert(G.state === 'cutscene', 'a wait ends the skipping');
      script.skip();
      assert(await mock.step(60, done) && mock.completed === 1, 'chapter completes');
    } finally { untrace(); }
  }],

  ['debugCompleteBeat() führt ohne Bot durch die ganze Sandbox', async (ctx) => {
    const { mock, trace, untrace, done, script } = begin(sandbox, { bot: false, enemyLife: Infinity, bossLife: Infinity, modalSteps: 1e9 });
    try {
      const seen = [];
      for (let i = 0; i < 80 && !done(); i++) {
        await mock.step(3);
        if (done()) break;
        const type = script.debugCompleteBeat();
        if (type) seen.push(type);
      }
      assert(mock.completed === 1, `not completed: ${script.describe()}`);
      equal(mock.objectStates(), ctx.finalObjects ?? mock.objectStates(), 'object states after forced completion');
      equal(trace.filter((t) => /^\d+$/.test(t.path) && t.event === 'exit').length, sandbox.script.length, 'every top-level beat exited');
      assert(seen.includes('fight') && seen.includes('boss') && seen.includes('defend'), `forced beats: ${seen.join(',')}`);
      assert(!G.enemies.length, 'forced fights leave no enemies behind');
      assert(G.state === 'playing', 'state is playing');
    } finally { untrace(); }
  }],

  ['Trigger mit once:false feuert erneut nach Verlassen des Bereichs; Auswahl-Zweige und describe()', async () => {
    const chapter = variant('trig', [
      { do: 'choice', prompt: 'Wohin, {hero}?', options: [
        { text: 'Links', set: { way: 'left' }, run: [{ do: 'give', gold: 1 }] },
        { text: 'Rechts', set: { way: 'right' }, run: [{ do: 'give', gold: 2 }, { do: 'checkpoint', id: 'nested' }] },
      ] },
      { do: 'goto', to: 'exit', text: 'Geh zum Ausgang' },
    ], [{ id: 'echo', at: 'camp', r: 5, once: false, run: [{ do: 'flag', set: { echo: true } }, { do: 'wait', t: 0.2 }, { do: 'give', xp: 1 }] }]);
    const { mock, trace, untrace, script } = begin(chapter, { bot: false, choiceIndex: 1, classId: 'dwarf' });
    try {
      await mock.step(10);
      const asked = mock.all('ui:choice')[0];
      equal([asked.prompt, asked.options], ['Wohin, Hilka?', ['Links', 'Rechts']], 'choice call');
      assert(G.flags.way === 'right' && G.flags['_c:trig:0'] === 1, 'choice flags');
      equal(mock.all('grant').map((g) => g.reward.gold), [2], 'chosen branch ran');
      equal(mock.checkpoints.map((c) => [c.id, c.beat]), [['nested', 0]], 'nested checkpoint resumes at its top-level beat');
      assert(/^\[trig\] t=\d+\.\d state=playing \| main 1\/2 goto \(r=6\) \| objective="Geh zum Ausgang"$/.test(script.describe()), script.describe());
      const xp = () => mock.all('grant').filter((g) => g.reward.xp === 1).length;
      const camp = sandbox.pois.camp;
      for (const expected of [1, 2]) {
        mock.player.pos.x = camp[0]; mock.player.pos.z = camp[1];
        await mock.step(30);
        equal(xp(), expected, `trigger runs while standing inside (visit ${expected})`);
        mock.player.pos.x = 110; mock.player.pos.z = 200;
        await mock.step(5);
      }
      equal(trace.filter((t) => t.path === 'trigger:echo.0' && t.event === 'enter').length, 2, 'trigger entered twice');
      assert(script.fireTrigger('echo') === true && script.fireTrigger('nope') === false, 'fireTrigger()');
      await mock.step(30);
      equal(xp(), 3, 'fireTrigger ran the trigger');
    } finally { untrace(); }
  }],

  ['Ziele: paralleler Trigger überlagert das Hauptziel und gibt es danach zurück; Milo wird nachgeholt', async () => {
    const chapter = variant('obj', [{ do: 'goto', to: 'arena', r: 6, text: 'Geh zur Arena' }, { do: 'wait', t: 0.2 }],
      [{ id: 'side', at: 'camp', r: 6, once: true, run: [{ do: 'fight', text: 'Hinterhalt!', groups: [{ type: 'wicht', count: 2, at: 'camp', spread: 6 }] }] }]);
    const { mock, untrace, done, script } = begin(chapter, { bot: false, enemyLife: 1 });
    const events = [];
    G.events.on('objective:changed', (o) => events.push(o.text + (o.detail ? ` [${o.detail}]` : '')));
    try {
      await mock.step(2);
      equal(script.objective, { text: 'Geh zur Arena', detail: '' }, 'main objective');
      mock.player.pos.x = sandbox.pois.camp[0]; mock.player.pos.z = sandbox.pois.camp[1];
      await mock.step(10);
      assert(script.objective.text === 'Hinterhalt!' && script.objective.detail === '0/2', `trigger objective on top: ${JSON.stringify(script.objective)}`);
      await mock.step(60);
      equal(script.objective.text, 'Geh zur Arena', 'main objective restored');
      equal(mock.last('ui:marker').pos, { x: sandbox.pois.arena[0], z: sandbox.pois.arena[1] }, 'marker restored');
      // Hero walks on alone; Milo is told to stay behind and must be fetched by the script.
      mock.milo.setMode('stay');
      mock.player.pos.x = sandbox.pois.arena[0]; mock.player.pos.z = sandbox.pois.arena[1];
      mock.milo.pos.x = 110; mock.milo.pos.z = 30;
      await mock.step(3);
      equal(script.objective.detail, 'Warte auf Milo', 'waiting hint');
      equal(mock.milo.mode, 'follow', 'Milo is called along');
      assert(await mock.step(400, done) && mock.completed === 1, `goto never finished: ${script.describe()}`);
      equal(events, ['Geh zur Arena', 'Hinterhalt! [0/2]', 'Hinterhalt! [1/2]', 'Geh zur Arena', 'Geh zur Arena [Warte auf Milo]', ''], 'objective:changed events');
    } finally { untrace(); }
  }],
];

TESTS.push(
  ['Rückfälle: läuft ohne grant/saveCheckpoint/teleportParty/spawnPickup/setState und ohne Audio, FX, Kamera, Renderer', async (ctx) => {
    const strip = () => {
      for (const fn of ['grant', 'saveCheckpoint', 'teleportParty', 'spawnPickup', 'setState']) delete G.game[fn];
      Object.assign(G, { audio: null, fx: null, cam: null, renderer: null, sky: null, weather: null, input: null, combat: null });
    };
    const { mock, untrace, done, script } = begin(sandbox, { classId: 'human' }, {}, strip);
    const saved = [];
    G.events.on('checkpoint', (e) => saved.push([e.id, G.profile.checkpoint.beat, Object.keys(G.profile.checkpoint.flags).sort()]));
    try {
      mock.player.hp = 20; mock.player.potions = 0; G.profile.potions = 0;
      const finished = await mock.step(12000, done);
      assert(finished && mock.completed === 1, `fallback run did not complete: ${script.describe()}`);
      equal(saved, [['cp1', indexOfBeat('checkpoint', 0), ['_cp:sandbox']], ['cp2', indexOfBeat('checkpoint', 1), ['_cp:sandbox']]], 'fallback checkpoints');
      assert(mock.player.hp === 60 && mock.player.potions === 1 && G.profile.potions >= 1, 'fallback checkpoint heals to 60 % and refills a potion');
      equal([G.profile.gold, mock.all('xp').map((x) => x.n)], [15, [60]], 'fallback rewards');
      equal(mock.objectStates(), ctx.finalObjects ?? mock.objectStates(), 'object states');
      assert(G.state === 'playing', 'state handled without G.game.setState');
    } finally { untrace(); }

    // Resume through the fallback placement (no G.game.teleportParty).
    const cp = { beat: indexOfBeat('checkpoint', 1), flags: { '_cp:sandbox': [101, 171] } };
    const resumed = begin(sandbox, { checkpoint: cp }, { fromCheckpoint: true }, strip);
    try {
      equal([resumed.mock.player.pos.x, resumed.mock.player.pos.z], [101, 171], 'hero placed by the fallback');
      assert(Math.hypot(resumed.mock.milo.pos.x - 101, resumed.mock.milo.pos.z - 171) < 2, 'Milo placed next to the hero');
    } finally { resumed.untrace(); }
  }],

  ['Ohne UI und ohne Milo: jeder Beat lässt sich abschließen, nichts wirft', async () => {
    const out = captureConsole();
    try {
      const { mock, untrace, done, script } = begin(sandbox, { bot: false, enemyLife: Infinity, bossLife: Infinity }, {},
        () => { G.ui = null; G.halfling = null; });
      try {
        for (let i = 0; i < 80 && !done(); i++) {
          await mock.step(3);
          if (!done()) script.debugCompleteBeat();
        }
        assert(mock.completed === 1, `not completed: ${script.describe()}`);
      } finally { untrace(); }
    } finally { out.restore(); }
    equal(out.error, [], 'no handler faults');
  }],
);

/**
 * Run every test. `report(name, ok, error)` is called after each one.
 * @returns {Promise<{name: string, ok: boolean, error: string|null}[]>}
 */
export async function runAll(report = () => {}) {
  const ctx = {}, results = [];
  for (const [name, fn] of TESTS) {
    let error = null;
    try { await fn(ctx); } catch (err) { error = err?.stack ?? String(err); }
    results.push({ name, ok: !error, error });
    report(name, !error, error);
  }
  return results;
}
