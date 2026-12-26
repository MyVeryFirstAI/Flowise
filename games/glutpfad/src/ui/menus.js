// Full-screen menus: title, chapter select, class select, controls overview, loading, pause, settings,
// game over, chapter summary, camp (recap / skills / equipment / merchant), credits. Every control is a real <button>/<input>, so touch,
// mouse and keyboard all work; arrow keys move the focus spatially, Escape goes back.
import { heroPortrait } from '../render/portraits.js';
import { G } from '../core/ctx.js';
import { CLASS_IDS, HERO_NAMES } from '../story/schema.js';
import { CHAPTERS } from '../story/chapters/index.js';
import { stage, toStage, stageRect } from '../core/stage.js';
import { clamp01, resolveText } from '../core/util.js';
import {
  el, clear, icon, iconFor, button, onPress, sfx, markup, cssColor, fmtTime, fmtPlayTime, fmtInt, isTouchDevice, currentClassId,
  heroFirstName, ensureState,
} from './kit.js';
import {
  getClasses, getAbilities, getItems, CLASS_UI, STAT_LABELS, DIFFICULTY_UI, SLOT_UI, RARITY_UI, modLabel, modSign,
  POTION_MAX, potionPrice, SELL_RATE, LORE_TIPS, CONTROLS_UI, BEACON_CHAPTERS, GAME_OVER_REASONS, EPILOGUE, CREDITS,
} from './fallback.js';

const DEFAULT_SETTINGS = { quality: 'auto', music: 0.7, sfx: 0.9, camSens: 1, invertY: false, lefty: false, damageNumbers: true, vibration: true, seenControls: false };
const BLANK_PROFILE = { classId: 'human', level: 1, xp: 0, skillPoints: 0, skills: {}, equipment: { weapon: null, armor: null, trinket: null },
  inventory: [], potions: 0, gold: 0, chapterIndex: 0, completed: [], checkpoint: null, parked: null, flags: {}, stats: { kills: 0, deaths: 0, playTime: 0, secrets: 0 } };
const QUALITY_UI = [{ id: 'auto', name: 'Automatisch' }, { id: 'low', name: 'Niedrig' }, { id: 'medium', name: 'Mittel' }, { id: 'high', name: 'Hoch' }];
const FIRST_CONTROLS = 9;      // controls explained before the first journey; the rest is found in the pause menu
const CREDITS_SPEED = 30;      // px per second
const SLIDER_THUMB = 22;       // px, .gp-slider in styles.css

let flameId = 0;

/** The game's wordmark: ember flame, "GLUTPFAD", ruled subtitle. `size` is 'lg' | 'md' | 'sm'. */
function logo(size = 'lg') {
  const id = `gpFlame${++flameId}`;
  const flame = markup(`<svg viewBox="0 0 64 80" class="gp-logo__flame" aria-hidden="true"><defs>`
    + `<linearGradient id="${id}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#a82a0c"/><stop offset=".5" stop-color="#ff8f38"/><stop offset="1" stop-color="#ffe6a8"/></linearGradient></defs>`
    + `<path fill="url(#${id})" d="M32 3c3 14 20 22.5 20 44.5a20 20 0 0 1-40 0c0-9.2 4.6-15.8 9.6-20.3.5 6.6 3.5 10.2 7 11.7C26.4 27 27.5 14 32 3z"/>`
    + `<path fill="#fff4d6" opacity=".9" d="M32 43c4 4.6 7.2 9.2 7.2 13.8a7.2 7.2 0 0 1-14.4 0c0-4.6 3.2-9.2 7.2-13.8z"/></svg>`);
  return el('div', `gp-logo gp-logo--${size}`,
    flame,
    el('div', 'gp-logo__word', 'GLUTPFAD'),
    el('div', 'gp-logo__sub', el('i'), el('span', '', 'Die letzte Flamme'), el('i')));
}

/** Ornamental rule with a centred ember. */
const rule = () => el('div', 'gp-rule', el('i'), icon('ember'), el('i'));

const profileOf = () => G.profile ?? BLANK_PROFILE;
const rarityOf = (item) => RARITY_UI[item?.rarity] ?? RARITY_UI.common;
const priceOf = (item) => item?.price ?? rarityOf(item).price;

function fmtMod(key, v) {
  const [label, pct] = modLabel(key);
  const abs = Math.abs(v);
  const num = pct ? `${Math.round(abs * 100)} %` : String(Math.round(abs * 10) / 10).replace('.', ',');
  return `${v < 0 ? '−' : '+'}${num} ${label}`;
}

/**
 * Mod list of an item as coloured chips. With `other` (the item it would replace) every line is tinted by
 * whether it is an improvement, and mods that would be lost are listed too.
 */
function modChips(item, other) {
  const root = el('span', 'gp-mods');
  const chip = (key, value, delta) => {
    const sign = other ? modSign(key, delta) : 0;
    root.append(el('span', sign > 0 ? 'gp-mod is-up' : sign < 0 ? 'gp-mod is-down' : 'gp-mod', fmtMod(key, value)));
  };
  for (const [k, v] of Object.entries(item.mods ?? {})) chip(k, v, v - (other?.mods?.[k] ?? 0));
  if (other) for (const [k, v] of Object.entries(other.mods ?? {})) if (item.mods?.[k] == null) chip(k, -v, -v);
  return root;
}

function requirementsOf(node) {
  const r = node.requires;
  if (!r) return [];
  return (Array.isArray(r) ? r : [r]).map((x) => (typeof x === 'string' ? { id: x, rank: 1 } : { id: x.id, rank: x.rank ?? 1 }));
}

/**
 * Create the menu system inside `layer`.
 * @param {HTMLElement} layer menu layer element
 * @param {HTMLElement} root overlay root (#ui), receives the `has-menu` state class
 */
export function createMenus(layer, root) {
  const portraits = new Map();        // class id → canvas, drawn once per visit
  const stack = [];
  let loadingEl = null, loadingText = null, loadingFill = null, loadingTip = null, tipTimer = 0, tipIndex = -1;
  let pauseScreen = null, pauseResolve = null;

  // ================================================================ screen stack
  function makeScreen(cls, ...kids) {
    const root = el('section', `gp-screen ${cls}`, kids);
    return { root, onBack: null, focus: null };
  }

  function open(s, sound = 'ui_open') {
    stack.at(-1)?.root.classList.add('is-under');
    stack.push(s);
    layer.append(s.root);
    root.classList.add('has-menu');
    if (sound) sfx(sound);
    focusDefault(s);
    return s;
  }

  /** Give keyboard users a starting point; touch devices get no focus ring. */
  function focusDefault(s) {
    if (isTouchDevice()) { document.activeElement?.blur?.(); return; }
    (s.focus ?? s.root.querySelector('button:not([disabled]):not([hidden])'))?.focus({ preventScroll: true });
  }

  function close(s) {
    const i = stack.indexOf(s);
    if (i < 0) return;
    stack.splice(i, 1);
    s.root.remove();
    const top = stack.at(-1);
    top?.root.classList.remove('is-under');
    if (!top) root.classList.remove('has-menu');
    else focusDefault(top);
  }

  function focusables() {
    const top = stack.at(-1);
    if (!top) return [];
    return [...top.root.querySelectorAll('button:not([disabled]), input:not([disabled])')].filter((n) => n.offsetParent !== null);
  }

  /** Move the focus to the nearest control in the direction (dx, dy). */
  function moveFocus(dx, dy) {
    const list = focusables();
    if (list.length === 0) return;
    const cur = document.activeElement;
    if (!list.includes(cur)) { list[0].focus(); return; }
    const a = stageRect(cur);
    const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bestScore = Infinity;
    for (const n of list) {
      if (n === cur) continue;
      const b = stageRect(n);
      const ox = b.left + b.width / 2 - ax, oy = b.top + b.height / 2 - ay;
      const along = ox * dx + oy * dy - (dx ? a.width + b.width : a.height + b.height) / 2;
      if (along < -4) continue;             // beside it, not in that direction
      const offset = Math.abs(ox * dy) + Math.abs(oy * dx);
      const gap = Math.max(0, offset - (dx ? a.height + b.height : a.width + b.width) / 2);     // 0 = side by side
      const score = along + gap * 2.5 + offset * 0.1;
      if (score < bestScore - 1) { bestScore = score; best = n; }          // the first of equally good ones
    }
    best?.focus();
    best?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  // ================================================================ small form controls
  function segmented(options, value, onChange, label) {
    const root = el('div', 'gp-seg');
    root.setAttribute('role', 'group');
    if (label) root.setAttribute('aria-label', label);
    const buttons = options.map((o) => {
      const b = button(o.name, { cls: 'gp-seg__opt', onClick: () => { select(o.id); onChange(o.id); } });
      root.append(b);
      return b;
    });
    function select(id) {
      options.forEach((o, i) => buttons[i].setAttribute('aria-pressed', String(o.id === id)));
    }
    select(value);
    return root;
  }

  function slider(label, min, max, step, value, fmt, onInput, onCommit) {
    const out = el('output', 'gp-row__value', fmt(value));
    const input = el('input', 'gp-slider');
    input.type = 'range'; input.min = min; input.max = max; input.step = step; input.value = value;
    input.setAttribute('aria-label', label);
    const paint = () => input.style.setProperty('--fill', `${((input.value - min) / (max - min)) * 100}%`);
    paint();
    input.addEventListener('input', () => { paint(); out.textContent = fmt(Number(input.value)); onInput(Number(input.value)); });
    input.addEventListener('change', () => onCommit());
    dragOnTurnedStage(input);
    return el('label', 'gp-row gp-row--slider', el('span', 'gp-row__label', label), input, out);
  }

  /** Browsers disagree on dragging a range input that lies turned, so there the finger is followed here. */
  function dragOnTurnedStage(input) {
    const at = { x: 0, y: 0 };
    let start = null;             // value at pointerdown while a finger is on the slider
    const follow = (e) => {
      const r = stageRect(input);
      toStage(e.clientX, e.clientY, at);
      const share = clamp01((at.x - r.left - SLIDER_THUMB / 2) / (r.width - SLIDER_THUMB)), was = input.value;
      input.value = String(Number(input.min) + share * (input.max - input.min));       // the input rounds to its step
      if (input.value !== was) input.dispatchEvent(new Event('input'));
    };
    input.addEventListener('touchstart', (e) => { if (stage.turned) e.preventDefault(); }, { passive: false });
    input.addEventListener('pointerdown', (e) => {
      if (!stage.turned || start !== null) return;
      e.preventDefault();
      input.setPointerCapture(e.pointerId);
      start = input.value;
      follow(e);
    });
    input.addEventListener('pointermove', (e) => { if (start !== null) follow(e); });
    input.addEventListener('lostpointercapture', () => {
      if (start !== null && input.value !== start) input.dispatchEvent(new Event('change'));
      start = null;
    });
  }

  function toggle(label, value, onChange) {
    const b = el('button', 'gp-row gp-row--toggle', el('span', 'gp-row__label', label), el('i', 'gp-switch', el('i')));
    b.type = 'button';
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', String(!!value));
    onPress(b, () => {
      const next = b.getAttribute('aria-checked') !== 'true';
      b.setAttribute('aria-checked', String(next));
      onChange(next);
    });
    return b;
  }

  /** Modal yes/no question. Resolves true for the confirming answer. */
  function confirmDialog(text, yesLabel, noLabel = 'Abbrechen') {
    return new Promise((resolve) => {
      const done = (v) => { close(s); resolve(v); };
      const no = button(noLabel, { sound: 'ui_back', onClick: () => done(false) });
      const yes = button(yesLabel, { cls: 'gp-button--primary', sound: 'ui_confirm', onClick: () => done(true) });
      const s = makeScreen('gp-modal', el('div', 'gp-panel gp-modal__panel', rule(), el('p', 'gp-modal__text', text), el('div', 'gp-modal__actions', no, yes)));
      s.onBack = () => done(false);
      s.focus = no;
      open(s);
    });
  }

  // ================================================================ title
  /**
   * Title screen. "Fortsetzen" needs a journey that is still under way, "Kapitelauswahl" at least one finished chapter.
   * Resolves with {action:'new'|'continue'} or {action:'chapter', index}.
   */
  function showTitle() {
    ensureState('title');
    return new Promise((resolve) => {
      const finish = (action, index) => { offAdopted?.(); close(s); resolve({ action, index }); };
      let hasSave = false;
      const cont = button('Fortsetzen', { cls: 'gp-button--primary gp-button--lg', sound: 'ui_confirm', onClick: () => finish('continue') });
      cont.hidden = true;
      const chapters = button('Kapitelauswahl', { cls: 'gp-button--lg', icon: 'book', onClick: async () => {
        const index = await showChapterSelect();
        if (index !== null) finish('chapter', index);
      } });
      chapters.hidden = true;
      const fresh = button('Neues Spiel', { cls: 'gp-button--primary gp-button--lg', sound: 'ui_confirm', onClick: async () => {
        if (hasSave && !(await confirmDialog('Ein neues Spiel überschreibt den gespeicherten Fortschritt. Wirklich neu beginnen?', 'Neu beginnen'))) return;
        finish('new');
      } });
      const settings = button('Einstellungen', { cls: 'gp-button--ghost', icon: 'gear', onClick: () => showSettings() });
      const credits = button('Mitwirkende', { cls: 'gp-button--ghost', icon: 'credits', onClick: () => showCredits({ ending: false }) });
      const s = makeScreen('gp-title',
        el('div', 'gp-title__inner', logo('lg'),
          el('nav', 'gp-title__menu', cont, chapters, fresh),
          el('nav', 'gp-title__minor', settings, credits)),
        el('p', 'gp-title__hint', 'Am besten quer gehalten und mit Ton'));
      s.focus = fresh;
      open(s, null);
      const checkSave = () => Promise.resolve(G.save?.hasSave?.()).then((v) => {
        hasSave = !!v;
        if (!hasSave) return;
        const p = profileOf(), finished = !!p.flags?.finished && !p.checkpoint && !p.parked;
        cont.hidden = finished;
        chapters.hidden = !p.completed?.length;
        chapters.classList.toggle('gp-button--primary', finished && !chapters.hidden);
        fresh.classList.remove('gp-button--primary');
        s.focus = finished ? chapters : cont;
        if (stack.at(-1) === s) focusDefault(s);
      }).catch(() => {});
      checkSave();
      const offAdopted = G.events?.on?.('save:adopted', checkSave);     // a cloud save can arrive while the title is open
    });
  }

  /**
   * Chapter selection: every finished chapter plus the place reached in the story.
   * @returns {Promise<number|null>} story index, null when the player goes back
   */
  function showChapterSelect() {
    return new Promise((resolve) => {
      const profile = profileOf();
      const reached = profile.flags?.finished ? null : profile.parked?.chapterIndex ?? profile.chapterIndex;
      const done = (index) => { close(s); resolve(index); };
      const back = button('', { cls: 'gp-button--icon', icon: 'left', title: 'Zurück', sound: 'ui_back', onClick: () => done(null) });
      const list = el('div', 'gp-chapters');
      CHAPTERS.forEach((chapter, i) => {
        const current = i === reached;
        if (!current && !profile.completed.includes(i)) return;
        const b = el('button', current ? 'gp-node is-open' : 'gp-node is-learned',
          el('i', 'gp-node__icon', icon(current ? 'travel' : BEACON_CHAPTERS.includes(i) ? 'flame' : 'check')),
          el('span', 'gp-node__text', el('span', 'gp-node__name', chapter.title),
            el('span', 'gp-node__sub', `${chapter.subtitle ?? `Kapitel ${i + 1}`} · ${current ? 'hier geht die Reise weiter' : 'abgeschlossen'}`)));
        b.type = 'button';
        onPress(b, () => done(i), 'ui_confirm');
        list.append(b);
      });
      const s = makeScreen('gp-sheet', el('div', 'gp-panel gp-sheet__panel',
        el('header', 'gp-sheet__head', back, el('h2', 'gp-h2', 'Kapitelauswahl')),
        el('div', 'gp-sheet__body', el('p', 'gp-sub gp-chapters__note', 'Stufe, Fähigkeiten und Gepäck nimmst du mit. Dein Platz in der Geschichte bleibt erhalten. Entscheidest du dich diesmal anders, gilt das, sobald das Kapitel geschafft ist.'), list)));
      s.onBack = () => done(null);
      open(s);
    });
  }

  // ================================================================ class select
  function ratingsOf(cls) {
    return cls.ratings ?? CLASS_UI[cls.id]?.ratings ?? { attack: 3, defense: 3, speed: 3, magic: 3 };
  }

  function classCard(cls) {
    const abilities = getAbilities();
    const card = el('button', 'gp-class');
    card.type = 'button';
    card.style.setProperty('--class', cssColor(cls.color, '#c9a45c'));
    const stats = el('span', 'gp-class__stats');
    const ratings = ratingsOf(cls);
    for (const [key, label] of STAT_LABELS) {
      const pips = el('span', 'gp-pips');
      const v = Math.round(ratings[key] ?? 3);
      for (let i = 0; i < 5; i++) pips.append(el('i', i < v ? 'is-on' : ''));
      pips.setAttribute('aria-label', `${v} von 5`);
      stats.append(el('span', 'gp-class__stat', el('span', '', label), pips));
    }
    // first sentence = tagline (always shown), the rest only where there is room
    const [, lead = '', more = ''] = /^(.*?[.!?])\s+(.*)$/s.exec(cls.desc ?? '') ?? [null, cls.desc ?? ''];
    const abil = el('span', 'gp-class__abilities');
    for (const id of cls.abilities ?? []) {
      const a = abilities[id];
      if (a) abil.append(el('span', 'gp-class__ability', iconFor(a), el('span', '', a.name)));
    }
    card.append(
      el('span', 'gp-class__head',
        el('i', 'gp-class__sigil', icon(CLASS_UI[cls.id]?.icon ?? 'spark')),
        el('span', 'gp-class__id', el('span', 'gp-class__name', cls.name), el('span', 'gp-class__role', `${cls.folk} · ${cls.title}`))),
      el('span', 'gp-class__desc', el('span', 'gp-class__lead', lead), more ? el('span', 'gp-class__more', ` ${more}`) : null),
      stats, abil,
      el('i', 'gp-class__check', icon('check')));
    return card;
  }

  /**
   * Class and difficulty selection, followed once by the controls overview. Resolves with {classId, difficulty}; with opts.allowBack a back button is
   * shown and the promise resolves with null when it is used.
   */
  function showClassSelect(opts) {
    ensureState('menu');
    return new Promise((resolve) => {
      const classes = getClasses();
      const ids = CLASS_IDS.filter((id) => classes[id]);
      let classId = ids.includes(G.profile?.classId) ? G.profile.classId : ids[0];
      let difficulty = G.profile?.difficulty ?? 'normal';
      const cards = {};
      const diffDesc = el('p', 'gp-select__diffdesc');
      const confirm = button('Aufbrechen', { cls: 'gp-button--primary', icon: 'travel', sound: 'ui_confirm', onClick: async () => {
        close(s);
        if (!settingsObject().seenControls) await showControls({ first: true });
        resolve({ classId, difficulty });
      } });
      const paint = () => {
        for (const id of ids) cards[id].setAttribute('aria-pressed', String(id === classId));
        cards[classId].scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
        diffDesc.textContent = DIFFICULTY_UI.find((d) => d.id === difficulty)?.desc ?? '';
        confirm.querySelector('.gp-button__label').textContent = `Mit ${HERO_NAMES[classId] ?? 'ihr'} aufbrechen`;
      };
      const row = el('div', 'gp-select__cards');
      for (const id of ids) {
        cards[id] = classCard(classes[id]);
        onPress(cards[id], () => { classId = id; paint(); });
        row.append(cards[id]);
      }
      const seg = segmented(DIFFICULTY_UI, difficulty, (id) => { difficulty = id; paint(); }, 'Schwierigkeit');
      const back = opts?.allowBack ? button('', { cls: 'gp-button--icon', icon: 'left', title: 'Zurück', sound: 'ui_back', onClick: () => { close(s); resolve(null); } }) : null;
      const s = makeScreen('gp-select',
        el('header', 'gp-select__head', back, el('div', '', el('h2', 'gp-h2', 'Wer beschützt Milo?'), el('p', 'gp-sub', 'Deine Wahl gilt für die ganze Reise.'))),
        row,
        el('footer', 'gp-select__foot', el('div', 'gp-select__diff', seg, diffDesc), confirm));
      if (back) s.onBack = () => back.click();
      s.focus = cards[classId];
      paint();
      open(s);
      showPortraits(ids, cards);
    });
  }

  /** Put the picture of each protector on its card, one after the other so that the screen stays responsive. */
  function showPortraits(ids, cards) {
    const next = (i) => {
      const id = ids[i];
      if (!id || !cards[id].isConnected) return;
      const picture = portraits.get(id) ?? heroPortrait(id, { width: 420, height: 380, turn: -0.45, zoom: 0.9 });
      if (picture) {
        portraits.set(id, picture);
        picture.className = 'gp-class__portrait';
        picture.setAttribute('aria-hidden', 'true');
        cards[id].prepend(picture);
      }
      setTimeout(next, 60, i + 1);
    };
    setTimeout(next, 250, 0);
  }

  // ================================================================ loading
  function nextTip() {
    tipIndex = (tipIndex + 1 + (tipIndex < 0 ? Math.floor(Math.random() * LORE_TIPS.length) : 0)) % LORE_TIPS.length;
    loadingTip.classList.remove('is-in');
    void loadingTip.offsetWidth;
    loadingTip.textContent = LORE_TIPS[tipIndex];
    loadingTip.classList.add('is-in');
  }

  /** Show / update the loading screen. */
  function showLoading(text, progress01) {
    if (!loadingEl) {
      loadingText = el('div', 'gp-loading__text');
      const fill = el('i', 'gp-bar__fill');
      loadingFill = fill;
      loadingTip = el('p', 'gp-loading__tip');
      loadingEl = el('section', 'gp-screen gp-loading',
        el('div', 'gp-loading__mid', logo('sm'), loadingText, el('div', 'gp-bar gp-bar--load', fill)),
        el('div', 'gp-loading__foot', el('span', 'gp-kicker', 'Aus den Chroniken von Aldermark'), loadingTip));
      loadingEl.setAttribute('role', 'status');
    }
    if (!loadingEl.isConnected) {
      layer.append(loadingEl);
      nextTip();
      tipTimer = setInterval(nextTip, 6500);
    }
    loadingText.textContent = text ?? 'Lade …';
    loadingFill.style.transform = `scaleX(${clamp01(progress01 ?? 0).toFixed(3)})`;
  }

  /** Hide the loading screen. */
  function hideLoading() {
    if (!loadingEl?.isConnected) return;
    clearInterval(tipTimer);
    loadingEl.remove();
  }

  // ================================================================ settings
  function settingsObject() {
    if (!G.settings) G.settings = { ...DEFAULT_SETTINGS };
    return G.settings;
  }

  /** One tile per control: button picture or key cap, name, one line of help. */
  function controlTiles(touch, count = CONTROLS_UI.length) {
    return el('div', 'gp-controls', CONTROLS_UI.slice(0, count).map((c) => {
      const picture = touch ? G.touch?.icon?.(c.action) : '';
      return el('div', 'gp-control',
        el('i', touch ? 'gp-control__pic' : 'gp-control__key', touch ? (picture ? markup(picture) : icon('controls')) : el('kbd', 'gp-key', c.key)),
        el('span', 'gp-control__text', el('b', '', c.name), touch ? c.touch : c.keys));
    }));
  }

  /**
   * Controls overview for the device in use. `first` is the one-time version before the first journey: it fits one
   * screen and has a single button. Otherwise the other device follows further down.
   * @param {{first?:boolean}} [opts] @returns {Promise<void>} resolves when it is closed
   */
  function showControls({ first = false } = {}) {
    return new Promise((resolve) => {
      const touch = isTouchDevice();
      const done = () => {
        if (first) { settingsObject().seenControls = true; G.save?.saveSettings?.(); }
        close(s);
        resolve();
      };
      const heading = (t) => el('h3', 'gp-h3', t ? 'Berührung' : 'Tastatur und Maus');
      const go = first
        ? button('Verstanden', { cls: 'gp-button--primary gp-sheet__go', icon: 'check', sound: 'ui_confirm', onClick: done })
        : button('', { cls: 'gp-button--icon', icon: 'left', title: 'Zurück', sound: 'ui_back', onClick: done });
      const head = el('header', 'gp-sheet__head', first ? null : go,
        el('div', 'gp-sheet__title', el('h2', 'gp-h2', first ? 'So spielst du' : 'Steuerung'),
          first ? el('p', 'gp-sub', 'Jederzeit nachzulesen: Pause → Steuerung') : null));
      const s = makeScreen(first ? 'gp-sheet gp-sheet--first' : 'gp-sheet',
        el('div', 'gp-panel gp-sheet__panel', head,
          el('div', 'gp-sheet__body', first ? controlTiles(touch, FIRST_CONTROLS) : [heading(touch), controlTiles(touch), heading(!touch), controlTiles(!touch)]),
          first ? go : null));
      s.onBack = done;
      s.focus = go;
      open(s);
    });
  }

  /** Settings screen (on top of whatever is open). Resolves when it is closed. */
  function showSettings() {
    return new Promise((resolve) => {
      const st = settingsObject();
      const apply = (save) => {
        G.audio?.setVolumes?.({ music: st.music, sfx: st.sfx });
        G.events.emit('settings:changed', { settings: st });
        if (save) G.save?.saveSettings?.();
      };
      const set = (key, value, save = true) => { st[key] = value; apply(save); };
      const pct = (v) => `${Math.round(v * 100)} %`;
      const done = () => { close(s); resolve(); };
      const back = button('', { cls: 'gp-button--icon', icon: 'left', title: 'Zurück', sound: 'ui_back', onClick: done });
      const quality = el('div', 'gp-row gp-row--seg', el('span', 'gp-row__label', 'Grafik'),
        segmented(QUALITY_UI, st.quality ?? 'auto', (id) => set('quality', id), 'Grafik'));
      const colA = el('div', 'gp-settings__col',
        el('h3', 'gp-h3', 'Bild und Ton'),
        quality,
        slider('Musik', 0, 1, 0.05, st.music ?? 0.7, pct, (v) => set('music', v, false), () => apply(true)),
        slider('Effekte', 0, 1, 0.05, st.sfx ?? 0.9, pct, (v) => set('sfx', v, false), () => { apply(true); sfx('ui_click'); }),
        isTouchDevice() ? el('p', 'gp-sub gp-settings__note', 'Kein Ton? Prüfe den Stummschalter und die Lautstärke des Geräts.') : null,
        button('Steuerungsübersicht', { cls: 'gp-button--wide', icon: 'controls', onClick: () => showControls() }),
      );
      const colB = el('div', 'gp-settings__col',
        el('h3', 'gp-h3', 'Steuerung'),
        slider('Kamera-Empfindlichkeit', 0.4, 2, 0.1, st.camSens ?? 1, (v) => `${v.toFixed(1).replace('.', ',')}×`, (v) => set('camSens', v, false), () => apply(true)),
        toggle('Y-Achse invertieren', st.invertY, (v) => set('invertY', v)),
        toggle('Linkshänder-Modus', st.lefty, (v) => set('lefty', v)),
        toggle('Schadenszahlen', st.damageNumbers !== false, (v) => set('damageNumbers', v)),
        toggle('Vibration', st.vibration !== false, (v) => { set('vibration', v); if (v) navigator.vibrate?.(30); }),
        document.fullscreenEnabled ? toggle('Vollbild', !!document.fullscreenElement, (v) => G.game?.toggleFullscreen?.(v)) : null,
      );
      const s = makeScreen('gp-sheet',
        el('div', 'gp-panel gp-sheet__panel',
          el('header', 'gp-sheet__head', back, el('h2', 'gp-h2', 'Einstellungen')),
          el('div', 'gp-sheet__body gp-settings', colA, colB)));
      s.onBack = done;
      s.focus = back;
      open(s);
    });
  }

  // ================================================================ pause
  function closePause(result) {
    if (!pauseScreen) return;
    while (stack.length && stack.at(-1) !== pauseScreen) close(stack.at(-1));
    close(pauseScreen);
    pauseScreen = null;
    const resolve = pauseResolve;
    pauseResolve = null;
    resolve?.(result);
  }

  /**
   * Pause menu. Resolves with 'resume' or 'title'. "Weiter" calls G.game.resume(); "Zum Titel" calls
   * G.game.toTitle() when present and always emits `ui:quit`.
   */
  function showPause() {
    if (pauseScreen) return new Promise((resolve) => { const prev = pauseResolve; pauseResolve = (v) => { prev?.(v); resolve(v); }; });
    ensureState('paused');
    const profile = profileOf();
    const resume = () => {
      closePause('resume');
      if (typeof G.game?.resume === 'function') G.game.resume();
      else ensureState('playing');
    };
    const quit = async () => {
      if (!(await confirmDialog('Zurück zum Titel? Der Fortschritt seit dem letzten Rastpunkt geht verloren.', 'Zum Titel'))) return;
      closePause('title');
      G.events.emit('ui:quit', {});
      G.game?.toTitle?.();
    };
    const resumeBtn = button('Weiter', { cls: 'gp-button--primary', icon: 'play', sound: 'ui_back', onClick: resume });
    const chapter = G.chapter;
    const obj = G.script?.objective?.text ?? G.ui?.objective?.text ?? '';
    const facts = el('dl', 'gp-facts');
    const fact = (k, v) => facts.append(el('dt', '', k), el('dd', '', v));
    fact('Beschützer', `${getClasses()[profile.classId]?.name ?? heroFirstName()} · Stufe ${profile.level}`);
    fact('Gold', fmtInt(profile.gold));
    fact('Heiltränke', String(G.player?.potions ?? profile.potions ?? 0));
    fact('Spielzeit', fmtPlayTime(profile.stats?.playTime));
    const s = makeScreen('gp-pause',
      el('div', 'gp-panel gp-pause__rail',
        el('header', 'gp-pause__head', el('h2', 'gp-h2', 'Pause'), rule()),
        el('nav', 'gp-pause__menu', resumeBtn,
          button('Fähigkeiten', { icon: 'rune', onClick: () => openCharacter({ mode: 'pause', tab: 'skills' }) }),
          button('Ausrüstung', { icon: 'armor', onClick: () => openCharacter({ mode: 'pause', tab: 'equip' }) }),
          button('Steuerung', { icon: 'controls', onClick: () => showControls() }),
          button('Einstellungen', { icon: 'gear', onClick: () => showSettings() }),
          button('Zum Titel', { cls: 'gp-button--quiet', icon: 'home', onClick: quit }))),
      el('div', 'gp-pause__info',
        chapter ? el('div', 'gp-kicker', chapter.subtitle ?? '') : null,
        chapter ? el('h3', 'gp-pause__chapter', chapter.title ?? '') : null,
        obj ? el('p', 'gp-pause__obj', el('span', 'gp-kicker', 'Aktuelles Ziel'), obj) : null,
        facts));
    s.onBack = resume;
    s.focus = resumeBtn;
    pauseScreen = s;
    open(s);
    return new Promise((resolve) => { pauseResolve = resolve; });
  }

  // ================================================================ game over
  function reasonText(reason) {
    const r = String(reason ?? 'hero');
    const hero = heroFirstName();
    if (/\s/.test(r)) return resolveText(r, currentClassId(), hero);
    const key = /milo|halfling|ember|glut/i.test(r) ? 'milo' : /time|zeit|flee|flucht/i.test(r) ? 'time' : 'hero';
    return resolveText(GAME_OVER_REASONS[key], currentClassId(), hero);
  }

  /** Game over screen. Resolves with 'retry' or 'title'. */
  function showGameOver(reason) {
    ensureState('dead');
    return new Promise((resolve) => {
      const finish = (v) => { close(s); resolve(v); };
      const retry = button('Erneut versuchen', { cls: 'gp-button--primary gp-button--lg', icon: 'retry', sound: 'ui_confirm', onClick: () => finish('retry') });
      const s = makeScreen('gp-over',
        el('div', 'gp-over__inner',
          el('i', 'gp-over__flame', icon('ember')),
          el('h1', 'gp-over__title', 'Die Flamme ist erloschen'),
          rule(),
          el('p', 'gp-over__reason', reasonText(reason)),
          el('p', 'gp-sub', 'Du kehrst zum letzten Rastpunkt zurück.'),
          el('nav', 'gp-over__actions', retry,
            button('Zum Titel', { cls: 'gp-button--ghost', icon: 'home', onClick: () => finish('title') }))));
      s.focus = retry;
      open(s, null);
    });
  }

  // ================================================================ chapter complete
  /**
   * Chapter summary. stats: {time, kills, secrets, secretsTotal?, xp, gold, items?|loot?, deaths?}.
   * Resolves when the player continues.
   */
  function showChapterComplete(stats = {}) {
    ensureState('chapterEnd');
    return new Promise((resolve) => {
      const chapter = G.chapter;
      const items = getItems();
      const grid = el('dl', 'gp-stats');
      const stat = (ico, k, v) => grid.append(el('div', 'gp-stat', icon(ico), el('dt', '', k), el('dd', '', v)));
      stat('hourglass', 'Zeit', fmtTime(stats.time ?? stats.duration ?? 0));
      stat('sword', 'Besiegte Gegner', fmtInt(stats.kills));
      stat('eye', 'Geheimnisse', stats.secretsTotal != null ? `${stats.secrets ?? 0} / ${stats.secretsTotal}` : fmtInt(stats.secrets));
      stat('xp', 'Erfahrung', `+${fmtInt(stats.xp)}`);
      stat('gold', 'Gold', `+${fmtInt(stats.gold)}`);
      const loot = (stats.items ?? stats.loot ?? []).map((x) => (typeof x === 'string' ? items[x] ?? { name: x } : x)).filter(Boolean);
      const lootRow = loot.length ? el('div', 'gp-loot', el('span', 'gp-kicker', 'Beute'),
        el('div', 'gp-loot__list', loot.map((it) => {
          const chip = el('span', 'gp-lootchip', iconFor({ icon: SLOT_UI.find((sl) => sl.id === it.slot)?.icon ?? 'item' }), it.name ?? '');
          chip.dataset.rarity = it.rarity ?? 'common';
          return chip;
        }))) : null;
      const go = button('Weiter', { cls: 'gp-button--primary gp-button--lg', icon: 'travel', sound: 'ui_confirm', onClick: () => { close(s); resolve(); } });
      const s = makeScreen('gp-done',
        el('div', 'gp-panel gp-done__panel',
          el('div', 'gp-kicker', `${chapter?.subtitle ?? 'Kapitel'} abgeschlossen`),
          el('h1', 'gp-done__title', chapter?.title ?? stats.title ?? ''),
          rule(), grid, lootRow, go));
      s.focus = go;
      open(s, null);
      sfx('victory');
    });
  }

  // ================================================================ camp / character screens
  function learnSkill(node) {
    const profile = profileOf();
    if (typeof G.progression?.spendSkill === 'function') return G.progression.spendSkill(node.id) !== false;
    if (profile.skillPoints <= 0) return false;
    profile.skills ??= {};
    profile.skills[node.id] = (profile.skills[node.id] ?? 0) + 1;
    profile.skillPoints--;
    return true;
  }

  function resetSkills() {
    const profile = profileOf();
    if (typeof G.progression?.respec === 'function') { G.progression.respec(); return; }
    let spent = 0;
    for (const id in profile.skills ?? {}) spent += profile.skills[id];
    profile.skills = {};
    profile.skillPoints = (profile.skillPoints ?? 0) + spent;
  }

  function setEquipped(item, on) {
    const profile = profileOf();
    const api = G.progression;
    if (on && typeof api?.equip === 'function') api.equip(item.id);
    else if (!on && typeof api?.unequip === 'function') api.unequip(item.slot);
    else { profile.equipment ??= {}; profile.equipment[item.slot] = on ? item.id : null; }
    G.events.emit('equipment:changed', { slot: item.slot, id: on ? item.id : null });
  }

  /** Sell an owned, unequipped item. @returns {number} gold received */
  function sellItem(item) {
    const profile = profileOf();
    if (typeof G.progression?.sellItem === 'function') return G.progression.sellItem(item.id) || 0;
    const i = profile.inventory?.indexOf(item.id) ?? -1;
    if (i < 0) return 0;
    profile.inventory.splice(i, 1);
    const gold = Math.round(priceOf(item) * SELL_RATE);
    profile.gold = (profile.gold ?? 0) + gold;
    return gold;
  }

  /** Buy an item id or 'potion'. @returns {boolean} success */
  function buy(id, price) {
    const profile = profileOf();
    if (typeof G.progression?.buyItem === 'function') return G.progression.buyItem(id) !== false;
    if ((profile.gold ?? 0) < price) return false;
    if (id === 'potion') {
      if ((profile.potions ?? 0) >= POTION_MAX) return false;
      profile.potions = (profile.potions ?? 0) + 1;
    } else {
      profile.inventory ??= [];
      if (profile.inventory.includes(id)) return false;
      profile.inventory.push(id);
    }
    profile.gold -= price;
    return true;
  }

  /** Merchant offer as [{id, kind:'item'|'potion', price, owned}], potion first. */
  function merchantOffer() {
    const profile = profileOf();
    const items = getItems();
    let stock = G.progression?.merchantStock?.();
    if (!Array.isArray(stock)) {
      const owned = new Set([...(profile.inventory ?? []), ...Object.values(profile.equipment ?? {})]);
      stock = (G.chapter?.shop ?? Object.keys(items)).map((id) => items[id])
        .filter((it) => it && it.shop !== false && !owned.has(it.id) && (!it.classes || it.classes.includes(profile.classId)))
        .sort((a, b) => priceOf(a) - priceOf(b)).slice(0, 7)
        .map((it) => ({ id: it.id, kind: 'item', price: priceOf(it), owned: false }));
    }
    const potion = stock.find((e) => e.kind === 'potion') ?? { id: 'potion', kind: 'potion', price: potionPrice(), owned: false };
    const goods = stock.filter((e) => e.kind !== 'potion' && items[e.id]);
    return [potion, ...goods.filter((e) => !e.owned), ...goods.filter((e) => e.owned)];
  }

  /** Shared detail strip under the skill / equipment / merchant panes. */
  function detailStrip() {
    const ico = el('i', 'gp-detail__icon');
    const title = el('div', 'gp-detail__title');
    const meta = el('div', 'gp-detail__meta');
    const desc = el('p', 'gp-detail__desc');
    const action = el('div', 'gp-detail__action');
    const root = el('div', 'gp-detail', ico, el('div', 'gp-detail__body', el('div', 'gp-detail__top', title, meta), desc), action);
    return {
      root,
      show({ iconNode, name, sub, text, rarity, actions }) {
        ico.replaceChildren(iconNode ?? icon('info'));
        title.textContent = name ?? '';
        title.dataset.rarity = rarity ?? '';
        meta.textContent = sub ?? '';
        clear(desc).append(...(Array.isArray(text) ? text : [text ?? '']));
        clear(action).append(...(actions ?? []).filter(Boolean));
      },
    };
  }

  function skillsPane(refreshHeader, camp) {
    const detail = detailStrip();
    const scroll = el('div', 'gp-skills__scroll');
    const root = el('div', 'gp-pane gp-skills', scroll, detail.root);
    let selected = null;        // {type:'skill'|'ability', id}
    let lines = null, tree = null, nodes = {}, layoutObserver = null;

    function drawLines(cls, profile) {
      if (!lines || !tree.isConnected) return;
      const w = tree.scrollWidth, h = tree.scrollHeight;
      lines.setAttribute('viewBox', `0 0 ${w} ${h}`);
      lines.style.width = `${w}px`; lines.style.height = `${h}px`;
      let d = '', dOn = '';
      for (const node of cls.skillTree ?? []) {
        for (const req of requirementsOf(node)) {
          const a = nodes[req.id], b = nodes[node.id];
          if (!a || !b) continue;
          const x1 = a.offsetLeft + a.offsetWidth, y1 = a.offsetTop + a.offsetHeight / 2;
          const x2 = b.offsetLeft, y2 = b.offsetTop + b.offsetHeight / 2;
          const mid = (x1 + x2) / 2;
          const seg = `M${x1} ${y1}C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`;
          if ((profile.skills?.[req.id] ?? 0) >= req.rank) dOn += seg; else d += seg;
        }
      }
      lines.innerHTML = `<path class="l-off" d="${d}"/><path class="l-on" d="${dOn}"/>`;
    }

    function render() {
      const profile = profileOf();
      const cls = getClasses()[profile.classId] ?? {};
      const abilities = getAbilities();
      const skills = cls.skillTree ?? [];
      const rankOf = (id) => profile.skills?.[id] ?? 0;
      const levelMet = (node) => !node.minLevel || profile.level >= node.minLevel;
      const reqsMet = (node) => levelMet(node) && requirementsOf(node).every((r) => rankOf(r.id) >= r.rank);
      const spent = Object.values(profile.skills ?? {}).reduce((n, r) => n + r, 0);
      clear(scroll);
      nodes = {};

      // active abilities column
      const col = el('div', 'gp-skills__col', el('h3', 'gp-h3', 'Aktive Fähigkeiten'));
      for (const id of cls.abilities ?? []) {
        const a = abilities[id];
        if (!a) continue;
        const locked = profile.level < (a.unlockLevel ?? 1);
        const b = el('button', 'gp-node gp-node--ability', el('i', 'gp-node__icon', iconFor(a)),
          el('span', 'gp-node__text', el('span', 'gp-node__name', a.name), el('span', 'gp-node__sub', locked ? `Ab Stufe ${a.unlockLevel}` : `Abklingzeit ${a.cooldown ?? 0}\u00a0s`)));
        b.type = 'button';
        b.classList.toggle('is-locked', locked);
        b.setAttribute('aria-pressed', String(selected?.type === 'ability' && selected.id === id));
        onPress(b, () => { selected = { type: 'ability', id }; render(); });
        col.append(b);
      }

      // talent tree: column = dependency depth, row follows the parent
      const depth = {};
      const depthOf = (node, guard = 0) => {
        if (depth[node.id] != null) return depth[node.id];
        const reqs = requirementsOf(node).map((r) => skills.find((n) => n.id === r.id)).filter(Boolean);
        depth[node.id] = reqs.length && guard < 12 ? 1 + Math.max(...reqs.map((r) => depthOf(r, guard + 1))) : 0;
        return depth[node.id];
      };
      const rows = {}, used = new Set();
      const ordered = [...skills].sort((a, b) => depthOf(a) - depthOf(b));
      let nextRoot = 0;
      for (const node of ordered) {
        const col2 = depthOf(node);
        const parent = requirementsOf(node)[0];
        let row = col2 === 0 || !parent || rows[parent.id] == null ? nextRoot : rows[parent.id];
        while (used.has(`${col2}:${row}`)) row++;
        used.add(`${col2}:${row}`);
        rows[node.id] = row;
        if (col2 === 0) nextRoot = row + 1;
      }
      tree = el('div', 'gp-tree');
      lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      lines.setAttribute('class', 'gp-tree__lines');
      tree.append(lines);
      for (const node of skills) {
        const rank = rankOf(node.id), max = node.maxRank ?? 1;
        const pips = el('span', 'gp-node__pips');
        for (let i = 0; i < max; i++) pips.append(el('i', i < rank ? 'is-on' : ''));
        const b = el('button', 'gp-node', el('i', 'gp-node__icon', iconFor(node)),
          el('span', 'gp-node__text', el('span', 'gp-node__name', node.name), pips));
        b.type = 'button';
        b.style.gridColumn = String(depthOf(node) + 1);
        b.style.gridRow = String(rows[node.id] + 1);
        const met = reqsMet(node);
        b.classList.toggle('is-locked', !met);
        b.classList.toggle('is-max', rank >= max);
        b.classList.toggle('is-open', met && rank < max && profile.skillPoints > 0);
        b.classList.toggle('is-learned', rank > 0);
        b.setAttribute('aria-pressed', String(selected?.type === 'skill' && selected.id === node.id));
        onPress(b, () => { selected = { type: 'skill', id: node.id }; render(); });
        nodes[node.id] = b;
        tree.append(b);
      }
      const reset = camp && spent > 0 ? button('Neu verteilen', { cls: 'gp-button--ghost gp-skills__reset', icon: 'reset', onClick: async () => {
        if (!(await confirmDialog(`Alle ${spent} verteilten Punkte zurücknehmen und neu vergeben?`, 'Neu verteilen'))) return;
        resetSkills();
        G.save?.saveProfile?.();
        refreshHeader();
        render();
      } }) : null;
      scroll.append(col, el('div', 'gp-skills__talents',
        el('div', 'gp-skills__bar',
          el('h3', 'gp-h3', 'Talente', el('span', 'gp-points', `${profile.skillPoints} ${profile.skillPoints === 1 ? 'Punkt' : 'Punkte'} frei`)), reset),
        tree));

      // detail strip
      if (!selected) selected = skills[0] ? { type: 'skill', id: skills[0].id } : cls.abilities?.[0] ? { type: 'ability', id: cls.abilities[0] } : null;
      if (selected?.type === 'ability') {
        const a = abilities[selected.id];
        const locked = profile.level < (a?.unlockLevel ?? 1);
        detail.show({ iconNode: iconFor(a), name: a?.name,
          sub: `Aktive Fähigkeit · ${locked ? `ab Stufe ${a.unlockLevel}` : `Abklingzeit ${a?.cooldown ?? 0}\u00a0s`}`, text: a?.desc });
      } else if (selected) {
        const node = skills.find((n) => n.id === selected.id);
        if (node) {
          const rank = rankOf(node.id), max = node.maxRank ?? 1, met = reqsMet(node);
          const missing = requirementsOf(node).filter((r) => rankOf(r.id) < r.rank).map((r) => skills.find((n) => n.id === r.id)?.name ?? r.id);
          if (!levelMet(node)) missing.push(`Stufe ${node.minLevel}`);
          const can = typeof G.progression?.canSpend === 'function' ? G.progression.canSpend(node.id) : met && rank < max && profile.skillPoints > 0;
          const label = rank >= max ? 'Gemeistert' : !met ? 'Gesperrt' : profile.skillPoints > 0 ? 'Erlernen' : 'Kein Punkt frei';
          const learn = button(label, { cls: 'gp-button--primary', icon: rank >= max ? 'check' : !met ? 'lock' : 'up', sound: 'ui_confirm', onClick: () => {
            if (!learnSkill(node)) return;
            G.save?.saveProfile?.();
            sfx('levelup');
            refreshHeader();
            render();
            scroll.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
          } });
          learn.disabled = !can;
          detail.show({ iconNode: iconFor(node), name: node.name, sub: `Rang ${rank} / ${max}`,
            text: missing.length ? [node.desc ?? '', el('span', 'gp-detail__warn', ` Benötigt: ${missing.join(', ')}.`)] : node.desc, actions: [learn] });
        }
      }
      layoutObserver?.disconnect();
      layoutObserver = new ResizeObserver(() => drawLines(cls, profile));
      layoutObserver.observe(tree);
    }
    return { root, render };
  }

  function equipPane(refreshHeader, camp) {
    const detail = detailStrip();
    const slotsEl = el('div', 'gp-equip__slots');
    const listEl = el('div', 'gp-equip__list');
    const root = el('div', 'gp-pane gp-equip', el('div', 'gp-equip__top', slotsEl, listEl), detail.root);
    let filter = null, selected = null;

    function render() {
      const profile = profileOf();
      const items = getItems();
      const equipment = profile.equipment ?? {};
      const owned = [...new Set([...(profile.inventory ?? []), ...Object.values(equipment).filter(Boolean)])]
        .map((id) => items[id]).filter(Boolean);
      clear(slotsEl); clear(listEl);
      for (const slot of SLOT_UI) {
        const it = items[equipment[slot.id]];
        const b = el('button', 'gp-slotbtn', el('i', 'gp-node__icon', icon(slot.icon)),
          el('span', 'gp-node__text', el('span', 'gp-node__sub', slot.name), el('span', 'gp-node__name', it?.name ?? 'Leer')));
        b.type = 'button';
        if (it) b.dataset.rarity = it.rarity ?? 'common';
        b.setAttribute('aria-pressed', String(filter === slot.id));
        onPress(b, () => { filter = filter === slot.id ? null : slot.id; if (it) selected = it.id; render(); });
        slotsEl.append(b);
      }
      const visible = owned.filter((it) => !filter || it.slot === filter)
        .sort((a, b) => SLOT_UI.findIndex((s) => s.id === a.slot) - SLOT_UI.findIndex((s) => s.id === b.slot) || priceOf(b) - priceOf(a));
      if (visible.length === 0) listEl.append(el('p', 'gp-empty', filter ? 'Kein passender Gegenstand im Gepäck.' : 'Dein Gepäck ist leer. Truhen und Händler füllen es.'));
      if (!visible.some((it) => it.id === selected)) selected = visible[0]?.id ?? null;
      for (const it of visible) {
        const slot = SLOT_UI.find((s) => s.id === it.slot);
        const worn = equipment[it.slot] === it.id;
        const b = el('button', 'gp-item', el('i', 'gp-node__icon', icon(slot?.icon ?? 'item')),
          el('span', 'gp-node__text', el('span', 'gp-node__name', it.name), el('span', 'gp-node__sub', worn ? 'Angelegt' : slot?.name ?? '')));
        b.type = 'button';
        b.dataset.rarity = it.rarity ?? 'common';
        b.classList.toggle('is-worn', worn);
        b.setAttribute('aria-pressed', String(selected === it.id));
        onPress(b, () => { selected = it.id; render(); });
        listEl.append(b);
      }
      const it = items[selected];
      if (!it) { detail.show({ iconNode: icon('armor'), name: 'Ausrüstung', text: 'Wähle einen Gegenstand, um ihn zu vergleichen und anzulegen.' }); return; }
      const worn = equipment[it.slot] === it.id;
      const usable = !it.classes || it.classes.includes(profile.classId);
      const other = worn ? null : items[equipment[it.slot]];
      const refocus = () => listEl.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
      const act = button(worn ? 'Ablegen' : 'Anlegen', { cls: worn ? '' : 'gp-button--primary', icon: worn ? 'close' : 'check', sound: 'ui_confirm', onClick: () => {
        setEquipped(it, !worn);
        G.save?.saveProfile?.();
        render();
        refocus();
      } });
      act.disabled = !usable;
      const sell = camp && !worn ? button(`Verkaufen · ${Math.round(priceOf(it) * SELL_RATE)}`, { cls: 'gp-button--quiet', icon: 'gold', sound: 'gold', onClick: () => {
        const gold = sellItem(it);
        if (gold <= 0) return;
        G.save?.saveProfile?.();
        G.ui?.toast?.(`${it.name} verkauft · +${gold} Gold`, { icon: 'gold' });
        refreshHeader();
        render();
        refocus();
      } }) : null;
      const slot = SLOT_UI.find((s) => s.id === it.slot);
      detail.show({ iconNode: icon(slot?.icon ?? 'item'), name: it.name, rarity: it.rarity ?? 'common',
        sub: `${rarityOf(it).name} · ${slot?.name ?? ''}${usable ? '' : ' · nicht für deine Klasse'}`,
        text: [modChips(it, other), it.desc ? el('span', 'gp-detail__flavor', it.desc) : null, other ? el('span', 'gp-detail__cmp', `Verglichen mit: ${other.name}`) : null].filter(Boolean),
        actions: [sell, act] });
    }
    return { root, render };
  }

  function shopPane(refreshHeader) {
    const detail = detailStrip();
    const listEl = el('div', 'gp-shop__list');
    const root = el('div', 'gp-pane gp-shop', listEl, detail.root);
    let selected = 'potion';

    function render() {
      const profile = profileOf();
      const items = getItems();
      const offer = merchantOffer();
      const potions = profile.potions ?? 0;
      const gold = profile.gold ?? 0;
      clear(listEl);
      if (!offer.some((e) => e.id === selected)) selected = 'potion';
      for (const e of offer) {
        const it = items[e.id];
        const slot = it ? SLOT_UI.find((s) => s.id === it.slot) : null;
        const sub = e.kind === 'potion' ? `Im Gepäck: ${potions} / ${POTION_MAX}` : e.owned ? 'Bereits im Besitz' : `${rarityOf(it).name} · ${slot?.name ?? ''}`;
        const b = el('button', 'gp-item gp-item--shop', el('i', 'gp-node__icon', icon(e.kind === 'potion' ? 'potion' : slot?.icon ?? 'item')),
          el('span', 'gp-node__text', el('span', 'gp-node__name', it?.name ?? 'Heiltrank'), el('span', 'gp-node__sub', sub)),
          e.owned ? el('span', 'gp-price is-owned', icon('check')) : el('span', 'gp-price', icon('gold'), String(e.price)));
        b.type = 'button';
        if (it) b.dataset.rarity = it.rarity ?? 'common';
        b.classList.toggle('is-poor', !e.owned && e.price > gold);
        b.classList.toggle('is-owned', !!e.owned);
        b.setAttribute('aria-pressed', String(selected === e.id));
        onPress(b, () => { selected = e.id; render(); });
        listEl.append(b);
      }
      const entry = offer.find((e) => e.id === selected);
      const blocked = entry.owned ? 'Im Besitz' : entry.kind === 'potion' && potions >= POTION_MAX ? 'Gepäck voll' : entry.price > gold ? 'Zu wenig Gold' : null;
      const buyBtn = button(blocked ?? 'Kaufen', { cls: 'gp-button--primary', icon: entry.owned ? 'check' : 'gold', sound: 'gold', onClick: () => {
        if (!buy(entry.id, entry.price)) return;
        G.save?.saveProfile?.();
        refreshHeader();
        render();
        listEl.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
      } });
      buyBtn.disabled = !!blocked;
      if (entry.kind === 'potion') {
        detail.show({ iconNode: icon('potion'), name: 'Heiltrank', sub: `${entry.price} Gold`,
          text: 'Ein bitterer Sud aus Glutmoos. Stellt im Kampf einen guten Teil deiner Lebenspunkte wieder her.', actions: [buyBtn] });
        return;
      }
      const it = items[entry.id];
      const slot = SLOT_UI.find((s) => s.id === it.slot);
      const worn = items[profile.equipment?.[it.slot]];
      const other = worn && worn.id !== it.id ? worn : null;
      detail.show({ iconNode: icon(slot?.icon ?? 'item'), name: it.name, rarity: it.rarity ?? 'common',
        sub: `${rarityOf(it).name} · ${slot?.name ?? ''} · ${entry.price} Gold`,
        text: [modChips(it, other), it.desc ? el('span', 'gp-detail__flavor', it.desc) : null, other ? el('span', 'gp-detail__cmp', `Angelegt: ${other.name}`) : null].filter(Boolean),
        actions: [buyBtn] });
    }
    return { root, render };
  }

  /** Journey so far: beacons lit (one flame each), play time, foes. */
  function overview(profile) {
    const lit = BEACON_CHAPTERS.filter((i) => profile.completed?.includes(i)).length;
    const facts = el('dl', 'gp-facts');
    const fact = (k, v) => facts.append(el('dt', '', k), el('dd', '', v));
    fact('Wachfeuer', `${lit} von ${BEACON_CHAPTERS.length}`);
    fact('Spielzeit', fmtPlayTime(profile.stats?.playTime));
    fact('Besiegt', `${fmtInt(profile.stats?.kills)} Gegner`);
    fact('Geheimnisse', fmtInt(profile.stats?.secrets));
    const flames = el('div', 'gp-beacons', BEACON_CHAPTERS.map((_, i) => el('i', i < lit ? 'is-lit' : '', icon('flame'))));
    flames.setAttribute('aria-hidden', 'true');
    return el('div', 'gp-rest__stats', flames, facts);
  }

  function restPane(next) {
    const profile = profileOf();
    const cls = getClasses()[profile.classId];
    const hero = heroFirstName();
    const recap = resolveText(next?.recap ?? 'Das Feuer knistert leise. Für einen Augenblick ist die Dämmerung fern.', profile.classId, hero);
    const hints = [];
    if (profile.skillPoints > 0) hints.push(el('li', '', icon('rune'), `${profile.skillPoints} ${profile.skillPoints === 1 ? 'Fähigkeitspunkt wartet' : 'Fähigkeitspunkte warten'} darauf, verteilt zu werden.`));
    if ((profile.potions ?? 0) < 2) hints.push(el('li', '', icon('potion'), 'Deine Heiltränke gehen zur Neige. Der Händler hat Nachschub.'));
    const root = el('div', 'gp-pane gp-rest',
      el('div', 'gp-rest__text',
        el('div', 'gp-kicker', next?.subtitle ? `Als Nächstes · ${next.subtitle}` : 'Am Lagerfeuer'),
        el('h3', 'gp-rest__title', next?.title ?? 'Rast'),
        rule(),
        el('p', 'gp-rest__recap', recap),
        hints.length ? el('ul', 'gp-rest__hints', hints) : null),
      el('aside', 'gp-rest__party',
        el('h3', 'gp-h3', 'Übersicht'),
        el('div', 'gp-rest__who', el('i', 'gp-class__sigil', icon(CLASS_UI[profile.classId]?.icon ?? 'human')),
          el('span', '', el('b', '', cls?.name ?? hero), el('small', '', `Stufe ${profile.level} · ${cls?.title ?? ''}`))),
        el('div', 'gp-rest__who', el('i', 'gp-class__sigil gp-class__sigil--milo', icon('lantern')),
          el('span', '', el('b', '', 'Milo Distelkamm'), el('small', '', 'Träger der Herdglut'))),
        overview(profile)));
    root.firstElementChild.style.setProperty('--class', cssColor(cls?.color, '#c9a45c'));
    return { root, render() {} };
  }

  /**
   * Camp (between chapters) or character screen (from pause).
   * @param {{mode:'camp'|'pause', tab?:string, next?:object, onDone?:Function}} opts
   */
  function openCharacter(opts) {
    const camp = opts.mode === 'camp';
    const gold = el('b');
    const points = el('b');
    const refreshHeader = () => {
      const p = profileOf();
      gold.textContent = fmtInt(p.gold);
      points.textContent = String(p.skillPoints ?? 0);
      points.parentElement.classList.toggle('is-hot', (p.skillPoints ?? 0) > 0);
    };
    const panes = {
      rest: camp ? restPane(opts.next) : null,
      skills: skillsPane(refreshHeader, camp),
      equip: equipPane(refreshHeader, camp),
      shop: camp ? shopPane(refreshHeader) : null,
    };
    const tabsDef = [
      camp && { id: 'rest', name: 'Lagerfeuer', icon: 'checkpoint' },
      { id: 'skills', name: 'Fähigkeiten', icon: 'rune' },
      { id: 'equip', name: 'Ausrüstung', icon: 'armor' },
      camp && { id: 'shop', name: 'Händler', icon: 'scales' },
    ].filter(Boolean);
    const body = el('div', 'gp-camp__body');
    const tabButtons = {};
    const select = (id) => {
      for (const t of tabsDef) tabButtons[t.id].setAttribute('aria-selected', String(t.id === id));
      body.replaceChildren(panes[id].root);
      panes[id].render();
    };
    const tabs = el('div', 'gp-camp__tabs');
    tabs.setAttribute('role', 'tablist');
    for (const t of tabsDef) {
      const b = button(t.name, { cls: 'gp-tab', icon: t.icon, onClick: () => select(t.id) });
      b.setAttribute('role', 'tab');
      tabButtons[t.id] = b;
      tabs.append(b);
    }
    const done = () => { close(s); opts.onDone?.(); };
    const exit = camp
      ? button('Weiterreisen', { cls: 'gp-button--primary', icon: 'travel', sound: 'ui_confirm', onClick: done })
      : button('Zurück', { icon: 'left', sound: 'ui_back', onClick: done });
    const s = makeScreen('gp-camp',
      el('div', 'gp-panel gp-camp__rail',
        el('header', 'gp-camp__head', el('h2', 'gp-h2', camp ? 'Nachtlager' : 'Beschützer'),
          el('div', 'gp-camp__purse', el('span', 'gp-chip', icon('gold'), gold), el('span', 'gp-chip gp-chip--points', icon('rune'), points))),
        tabs, exit),
      el('div', 'gp-panel gp-camp__main', body));
    if (!camp) s.onBack = done;
    s.focus = tabButtons[opts.tab ?? tabsDef[0].id];
    refreshHeader();
    open(s);
    select(opts.tab ?? tabsDef[0].id);
    return s;
  }

  /**
   * Camp between chapters. `next` is the upcoming chapter definition ({title, subtitle, recap}); defaults to
   * G.nextChapter, then G.chapter. Resolves when the player travels on.
   */
  function showCamp(next) {
    ensureState('menu');
    return new Promise((resolve) => {
      openCharacter({ mode: 'camp', next: next ?? G.nextChapter ?? G.chapter, onDone: () => { G.save?.saveProfile?.(); resolve(); } });
    });
  }

  // ================================================================ credits
  /**
   * Credits scroll with its own music. opts.ending (default true) prepends the epilogue; without it (from the title
   * menu) the title music returns afterwards. Resolves at the end or when closed.
   */
  function showCredits(opts) {
    const ending = opts?.ending !== false;
    if (G.state !== 'title') ensureState('menu');
    const music = G.audio?.music;
    G.audio?.setMusic?.('credits', { fade: 2 });
    return new Promise((resolve) => {
      const hero = heroFirstName();
      const roll = el('div', 'gp-credits__roll', logo('md'));
      if (ending) {
        roll.append(el('div', 'gp-credits__epilogue', EPILOGUE.map((p) => el('p', '', resolveText(p, currentClassId(), hero)))));
        roll.append(rule());
      }
      for (const block of CREDITS.slice(ending ? 1 : 0)) {
        roll.append(el('div', 'gp-credits__block', el('h3', 'gp-kicker', block.head), block.lines.map((l) => el('p', '', l))));
      }
      roll.append(el('div', 'gp-credits__end', icon('ember'), el('span', '', 'Ende')));
      const done = () => {
        close(s);
        if (!ending) G.audio?.setMusic?.(music, { fade: 2 });
        resolve();
      };
      const skip = button(ending ? 'Überspringen' : 'Zurück', { cls: 'gp-button--ghost gp-credits__skip', icon: ending ? 'skip' : 'left', sound: 'ui_back', onClick: done });
      const view = el('div', 'gp-credits__view', roll);
      const s = makeScreen('gp-credits', view, skip);
      s.onBack = done;
      s.focus = skip;
      open(s, null);
      const distance = roll.offsetHeight + view.clientHeight;
      roll.style.setProperty('--from', `${view.clientHeight}px`);
      roll.style.setProperty('--to', `${-roll.offsetHeight}px`);
      roll.style.animationDuration = `${(distance / CREDITS_SPEED).toFixed(1)}s`;
      roll.classList.add('is-rolling');
      roll.addEventListener('animationend', (e) => { if (e.target === roll && stack.includes(s)) done(); });
    });
  }

  // ================================================================ public
  return {
    showTitle, showClassSelect, showLoading, hideLoading, showSettings, showPause, showGameOver,
    showChapterComplete, showCamp, showCredits,

    /** Close the pause menu from outside (game resumed by key). */
    hidePause() { closePause('resume'); },

    /** True while any menu screen is open. */
    get open() { return stack.length > 0; },

    /** Close every open menu screen (does not resolve pending promises except pause). */
    closeAll() {
      if (pauseScreen) closePause('resume');
      while (stack.length) close(stack.at(-1));
    },

    /**
     * Keyboard handling while a menu is open.
     * @returns {0|1|2} 0 = not handled, 1 = handled (prevent default), 2 = swallow but keep the default action
     */
    handleKey(e) {
      const top = stack.at(-1);
      if (!top) return 0;
      if (e.key === 'Escape') {
        if (top.onBack) { sfx('ui_back'); top.onBack(); }
        return 1;
      }
      const range = document.activeElement?.type === 'range';
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        if (range) return 2;
        moveFocus(e.key === 'ArrowRight' ? 1 : -1, 0);
        return 1;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        moveFocus(0, e.key === 'ArrowDown' ? 1 : -1);
        return 1;
      }
      return 2;
    },
  };
}
