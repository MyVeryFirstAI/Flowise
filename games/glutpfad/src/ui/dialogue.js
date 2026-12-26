// Story presentation: dialogue box with typewriter text, bark subtitles, choice menu, cinematic bars and
// the full-screen fade overlay.
import { G } from '../core/ctx.js';
import { clamp, resolveText } from '../core/util.js';
import { BOSS_SPEAKERS } from '../story/schema.js';
import { el, icon, button, onPress, sfx, setText, cssColor, currentClassId, heroFirstName, ensureState } from './kit.js';
import { getClasses, CLASS_UI } from './fallback.js';

const TYPE_SPEED = 58;          // characters per second
const ADVANCE_DEBOUNCE = 140;   // ms: one physical press may arrive through several channels
const BARK_POOL = 3;
const CINE_SKIP_DELAY = 1.2;    // s before the cutscene skip button is offered

/** Reading time in seconds for a subtitle of the given length. */
export const readingTime = (text) => clamp(1.4 + text.length * 0.055, 2.2, 7.5);

/**
 * Resolve the speaker of a line.
 * @returns {{name:string, kind:'milo'|'hero'|'narrator'|'npc'|'enemy', glyph:string, color:string}}
 */
export function resolveSpeaker(line) {
  const who = line?.who ?? 'narrator';
  if (who === 'narrator') return { name: '', kind: 'narrator', glyph: 'quill', color: '' };
  if (who === 'milo') return { name: 'Milo', kind: 'milo', glyph: 'lantern', color: '' };
  if (who === 'hero') {
    const id = currentClassId();
    return { name: heroFirstName(), kind: 'hero', glyph: CLASS_UI[id]?.icon ?? 'human', color: cssColor(getClasses()[id]?.color, '') };
  }
  const match = (a) => a && (a.id === who || a.npcId === who || a.typeId === who);
  const npc = G.npcs?.find(match) ?? G.chapter?.npcs?.find((n) => n.id === who);
  if (npc) return { name: line.name ?? npc.name ?? who, kind: 'npc', glyph: 'npc', color: '' };
  const foe = G.enemies?.find(match);
  if (foe) return { name: line.name || foe.name || who, kind: 'enemy', glyph: 'skull', color: '' };
  if (BOSS_SPEAKERS[who]) return { name: line.name || BOSS_SPEAKERS[who], kind: 'enemy', glyph: 'skull', color: '' };
  return { name: line.name ?? who.charAt(0).toUpperCase() + who.slice(1), kind: 'npc', glyph: 'npc', color: '' };
}

/** Text of a line with class variants and {hero} resolved. Plain strings are narrator lines. */
export function resolveLine(line) {
  const text = typeof line === 'string' ? line : line?.text;
  return resolveText(text, currentClassId(), heroFirstName());
}

/**
 * Create the dialogue systems.
 * @param {HTMLElement} layer overlay layer for box / choice / bars / fade
 * @param {HTMLElement} barkHost element that stacks the subtitle lines (bottom-centre column of the HUD)
 * @param {HTMLElement} root overlay root (#ui), receives the `is-dialogue` / `is-cinematic` state classes
 */
export function createDialogue(layer, barkHost, root) {
  // ---------------------------------------------------------------- DOM
  const bars = el('div', 'gp-bars', el('i'), el('i'));
  const fadeEl = el('div', 'gp-fade');
  const cineSkip = button('Überspringen', { cls: 'gp-button--ghost gp-cineskip', icon: 'skip', sound: 'ui_back', onClick: skipCutscene });
  cineSkip.hidden = true;

  const portrait = el('div', 'gp-dlg__portrait');
  const nameEl = el('div', 'gp-dlg__name');
  const shown = el('span', 'gp-dlg__shown');
  const rest = el('span', 'gp-dlg__rest');
  const textEl = el('p', 'gp-dlg__text', shown, rest);
  const next = el('i', 'gp-dlg__next', icon('down'));
  const skipBtn = button('Überspringen', { cls: 'gp-button--ghost gp-dlg__skip', icon: 'skip', sound: 'ui_back' });
  const box = el('div', 'gp-dlg__box', portrait, el('div', 'gp-dlg__body', nameEl, textEl), next, skipBtn);
  const dlg = el('div', 'gp-dlg', box);
  dlg.setAttribute('role', 'dialog');
  dlg.setAttribute('aria-live', 'polite');

  const choicePrompt = el('div', 'gp-choice__prompt');
  const choiceList = el('div', 'gp-choice__list');
  const choiceEl = el('div', 'gp-choice', el('div', 'gp-choice__panel', el('div', 'gp-rule', el('i'), icon('ember'), el('i')), choicePrompt, choiceList));
  choiceEl.setAttribute('role', 'dialog');

  // The touch controls (with their pause button) are gone while people talk.
  const pauseBtn = button('', { cls: 'gp-button--icon gp-storypause', icon: 'pause', title: 'Pause', onClick: () => G.game?.pause?.() });

  const barks = el('div', 'gp-barks');
  barks.setAttribute('aria-live', 'polite');
  barkHost.append(barks);
  layer.append(bars, cineSkip, fadeEl, dlg, choiceEl, pauseBtn);

  const barkPool = [];
  let barksHeight = 0;
  for (let i = 0; i < BARK_POOL; i++) {
    const who = el('b', 'gp-bark__who');
    const text = el('span', 'gp-bark__text');
    const node = el('div', 'gp-bark', who, text);
    barks.append(node);
    barkPool.push({ node, who, text, t: 0, resolve: null, small: false });
  }

  function endBark(b) {
    b.t = 0;
    b.node.classList.remove('is-on', 'is-out');
    const r = b.resolve;
    b.resolve = null;
    r?.();
  }

  // ---------------------------------------------------------------- box dialogue state
  const queue = [];
  let session = null;           // {lines, index, resolve, auto, prevState}
  let full = '', chars = 0, typed = 0, complete = false, autoT = 0;
  let lastAdvance = 0;
  let glyphShown = '';
  let choiceResolve = null, choicePrev = null;
  let fadeTimer = 0, fadeResolve = null;
  let cineOn = false, cineAge = 0, skipPulse = 0;

  /** Skip button of the letterbox: asks the script to skip, or taps the `skip` input action for one frame. */
  function skipCutscene() {
    if (G.script?.skip?.()) return;
    if (!G.input?.simulate) return;
    G.input.simulate('skip', true);
    skipPulse = 2;
  }

  function showLine() {
    const line = session.lines[session.index];
    const sp = resolveSpeaker(typeof line === 'string' ? null : line);
    full = resolveLine(line);
    chars = 0; typed = 0; complete = false;
    autoT = (typeof line === 'object' && line?.dur) || readingTime(full);
    box.dataset.kind = sp.kind;
    box.style.setProperty('--speaker', sp.color || '');
    setText(nameEl, sp.name);
    if (glyphShown !== sp.glyph) { glyphShown = sp.glyph; portrait.replaceChildren(icon(sp.glyph)); }
    shown.textContent = '';
    rest.textContent = full;
    box.classList.remove('is-complete');
    if (full.length === 0) finishTyping();
    G.events?.emit?.('dialogue:line', { who: line?.who ?? 'narrator', index: session?.index ?? 0 });
  }

  function finishTyping() {
    complete = true;
    shown.textContent = full;
    rest.textContent = '';
    box.classList.add('is-complete');
  }

  function startSession(s) {
    session = s;
    s.prevState = G.state;
    if (s.prevState === 'playing') ensureState('dialogue');
    dlg.classList.add('is-on');
    root.classList.add('is-dialogue');
    skipBtn.hidden = s.lines.length < 2 && !s.auto;
    showLine();
  }

  function endSession() {
    const s = session;
    session = null;
    if (queue.length > 0) {
      s.resolve();
      startSession(queue.shift());
      return;
    }
    dlg.classList.remove('is-on');
    root.classList.remove('is-dialogue');
    if (s.prevState === 'playing' && G.state === 'dialogue') ensureState('playing');
    s.resolve();
  }

  /** Complete the typewriter or move on to the next line. */
  function advance(force = false) {
    if (!session) return;
    const now = performance.now();
    if (!force && now - lastAdvance < ADVANCE_DEBOUNCE) return;
    lastAdvance = now;
    if (!complete) { finishTyping(); return; }
    sfx('ui_click');
    session.index++;
    if (session.index >= session.lines.length) endSession();
    else showLine();
  }

  function skipAll() {
    if (choiceResolve) closeChoice(0);
    if (!session) return;
    queue.length = 0;
    session.index = session.lines.length;
    endSession();
  }

  dlg.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.gp-dlg__skip')) return;
    e.preventDefault();
    G.audio?.unlock?.();
    advance();
  });
  onPress(skipBtn, skipAll, null);

  // ---------------------------------------------------------------- choice
  function closeChoice(index) {
    const resolve = choiceResolve;
    choiceResolve = null;
    choiceEl.classList.remove('is-on');
    root.classList.remove('is-dialogue');
    if (choicePrev === 'playing' && G.state === 'dialogue') ensureState('playing');
    resolve?.(index);
  }

  // ---------------------------------------------------------------- public
  return {
    /** True while a box dialogue or a choice is on screen. */
    get active() { return !!session || !!choiceResolve; },

    /**
     * Box dialogue. Resolves when the last line was acknowledged or the dialogue was skipped.
     * @param {Array<{who?:string,text:string|object,dur?:number}|string>} lines
     * @param {{auto?:boolean}} [opts] auto: lines advance by themselves after their reading time (cutscenes)
     * @returns {Promise<void>}
     */
    dialogue(lines, opts) {
      const list = Array.isArray(lines) ? lines.filter(Boolean) : lines ? [lines] : [];
      if (list.length === 0) return Promise.resolve();
      return new Promise((resolve) => {
        const s = { lines: list, index: 0, resolve, auto: !!opts?.auto, prevState: null };
        if (session) queue.push(s); else startSession(s);
      });
    },

    /** Skip the running box dialogue (all remaining lines); an open choice resolves with its first option. */
    skip: skipAll,

    /** Advance the running dialogue by one step (same as a tap). */
    advance,

    /**
     * Subtitle line during play. Resolves when it has expired.
     * @param {{who?:string,text:string|object,dur?:number,small?:boolean}|string} line small: a passing remark, dropped
     *   while another line is showing and taken away as soon as the story says something
     * @returns {Promise<void>}
     */
    bark(line) {
      const text = resolveLine(line);
      if (!text) return Promise.resolve();
      const small = line?.small === true;
      if (small && barkPool.some((b) => b.t > 0)) return Promise.resolve();
      if (!small) for (const b of barkPool) if (b.small && b.t > 0) endBark(b);
      const sp = resolveSpeaker(typeof line === 'string' ? null : line);
      let slot = barkPool[0];
      for (let i = 0; i < BARK_POOL; i++) {
        if (barkPool[i].t <= 0) { slot = barkPool[i]; break; }
        if (barkPool[i].t < slot.t) slot = barkPool[i];
      }
      slot.resolve?.();
      slot.small = small;
      barks.append(slot.node);
      slot.node.dataset.kind = sp.kind;
      slot.node.style.setProperty('--speaker', sp.color || '');
      setText(slot.who, sp.name);
      setText(slot.text, text);
      slot.node.classList.remove('is-on', 'is-out');
      void slot.node.offsetWidth;
      slot.node.classList.add('is-on');
      barksHeight = barks.offsetHeight;
      slot.t = (typeof line === 'object' && line?.dur) || readingTime(text);
      return new Promise((resolve) => { slot.resolve = resolve; });
    },

    /** Height in px that the subtitles currently take up at the bottom of the screen (0 without any). */
    get barkHeight() { return barkPool.some((b) => b.t > 0) ? barksHeight : 0; },

    /** Remove all subtitles immediately. */
    clearBarks() {
      for (const b of barkPool) endBark(b);
    },

    /**
     * Choice menu.
     * @param {string|object} prompt @param {Array<string|{text:string|object}>} options
     * @returns {Promise<number>} index of the chosen option
     */
    choice(prompt, options) {
      if (choiceResolve) closeChoice(0);
      const classId = currentClassId(), hero = heroFirstName();
      setText(choicePrompt, resolveText(prompt ?? '', classId, hero));
      choiceList.replaceChildren();
      choiceList.classList.toggle('is-grid', options.length > 3);
      options.forEach((opt, i) => {
        const label = resolveText(typeof opt === 'string' ? opt : opt?.text, classId, hero);
        const b = button(label, { cls: 'gp-choice__opt', sound: 'ui_confirm', onClick: () => closeChoice(i) });
        b.prepend(el('i', 'gp-choice__num', String(i + 1)));
        choiceList.append(b);
      });
      choicePrev = G.state;
      if (choicePrev === 'playing') ensureState('dialogue');
      choiceEl.classList.add('is-on');
      root.classList.add('is-dialogue');
      sfx('ui_open');
      if (!matchMedia('(pointer: coarse)').matches) choiceList.firstElementChild?.focus({ preventScroll: true });
      return new Promise((resolve) => { choiceResolve = resolve; });
    },

    /** Cinematic letterbox bars (with a skip button that appears after a moment). */
    cinematic(on) {
      cineOn = !!on;
      cineAge = 0;
      cineSkip.hidden = true;
      bars.classList.toggle('is-on', cineOn);
      root.classList.toggle('is-cinematic', cineOn);
    },

    /**
     * Fade the whole view to black (out = true) or back in.
     * @param {boolean} out @param {number} [dur=0.8] seconds @returns {Promise<void>}
     */
    fade(out, dur = 0.8) {
      clearTimeout(fadeTimer);
      fadeResolve?.();
      fadeEl.style.transitionDuration = `${Math.max(0, dur)}s`;
      void fadeEl.offsetWidth;
      fadeEl.classList.toggle('is-on', !!out);
      return new Promise((resolve) => {
        fadeResolve = resolve;
        fadeTimer = setTimeout(() => { fadeResolve = null; resolve(); }, Math.max(0, dur) * 1000 + 40);
      });
    },

    /** Per-frame update (typewriter, auto-advance, subtitle timers, `skip` action). Stands still behind the pause menu. */
    update(dt) {
      if (G.state === 'paused') return;
      if (skipPulse > 0 && --skipPulse === 0) G.input?.simulate?.('skip', false);
      if (cineOn && cineSkip.hidden) {
        cineAge += dt;
        if (cineAge > CINE_SKIP_DELAY) cineSkip.hidden = false;
      }
      for (let i = 0; i < BARK_POOL; i++) {
        const b = barkPool[i];
        if (b.t <= 0) continue;
        b.t -= dt;
        if (b.t <= 0) endBark(b); else if (b.t < 0.3) b.node.classList.add('is-out');
      }
      if (!session) return;
      if (G.input?.pressed?.('skip')) advance();
      if (!session) return;
      if (!complete) {
        chars += dt * TYPE_SPEED;
        const n = Math.min(full.length, Math.floor(chars));
        if (n !== typed) {
          typed = n;
          shown.textContent = full.slice(0, n);
          rest.textContent = full.slice(n);
        }
        if (n >= full.length) finishTyping();
      } else if (session.auto) {
        autoT -= dt;
        if (autoT <= 0) advance(true);
      }
    },

    /**
     * Keyboard handling while a dialogue or choice is open.
     * @param {KeyboardEvent} e @returns {boolean} true when the key was consumed
     */
    handleKey(e) {
      if (G.state === 'paused') return false;
      if (choiceResolve) {
        const opts = choiceList.children;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
          const dir = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
          const cur = Array.prototype.indexOf.call(opts, document.activeElement);
          opts[(cur + dir + opts.length) % opts.length]?.focus();
          return true;
        }
        const digit = e.key.length === 1 ? Number(e.key) : NaN;
        if (digit >= 1 && digit <= opts.length) { opts[digit - 1].click(); return true; }
        return e.key === 'Enter' || e.key === ' ';
      }
      if (!session) return false;
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
        if (document.activeElement === skipBtn) return false;
        if (!e.repeat) advance();
        return true;
      }
      return false;
    },
  };
}
