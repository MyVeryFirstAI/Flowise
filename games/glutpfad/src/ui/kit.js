// Shared DOM helpers and the inline SVG icon set of the UI overlay. No side effects at import time.
import { G } from '../core/ctx.js';
import { HERO_NAMES } from '../story/schema.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// 24x24 line icons. Elements with class "f" are filled, everything else is stroked with currentColor.
const ICONS = {
  flame: '<path d="M12 2.8c.6 3.1 4.7 5.2 4.7 10a4.7 4.7 0 0 1-9.4 0c0-2.1 1-3.6 2.2-4.6.2 1.5.8 2.3 1.6 2.7C11 8.3 11.1 5.3 12 2.8z"/><path d="M12 13.6c.9.9 1.5 1.8 1.5 2.7a1.5 1.5 0 0 1-3 0c0-.9.6-1.8 1.5-2.7z"/><path d="M8.5 21h7"/>',
  ember: '<path class="f" d="M12 2.5c.7 3.4 5 5.6 5 10.6a5 5 0 0 1-10 0c0-2.2 1.1-3.8 2.3-4.9.2 1.6.9 2.5 1.7 2.9C10.9 8.4 11 5.2 12 2.5z"/>',
  lantern: '<path d="M10 4.6a2 2 0 0 1 4 0"/><path d="M8.2 7.4h7.6L14.6 4.9H9.4z"/><path d="M8.8 7.4v9.8M15.2 7.4v9.8"/><path d="M7.4 17.2h9.2v2.4H7.4z"/><path class="f" d="M12 9.8c1 1.3 1.6 2.2 1.6 3.2a1.6 1.6 0 0 1-3.2 0c0-1 .6-1.9 1.6-3.2z"/>',
  quill: '<path d="M19.6 3.6c-6.3.6-10.7 4.6-12.2 11l-1.9 5.8 1.3-.4 2.2-4.5c5.6-.6 9.6-5 10.6-11.9z"/><path d="M8.8 15.8c2.4-3.9 5.3-7.3 8.8-9.8"/><path d="M4.2 21h6"/>',
  npc: '<path d="M12 3c-3.1 0-5.2 2.7-5.2 6.1v3.3c0 .9-.7 1.6-1.6 2.1V20.5h13.6v-6c-.9-.5-1.6-1.2-1.6-2.1V9.1C17.2 5.7 15.1 3 12 3z"/><path d="M9.4 9.8a2.6 3 0 0 1 5.2 0v1.8a2.6 2.6 0 0 1-5.2 0z"/>',
  elf: '<path d="M7.5 3c6 2 9 5.4 9 9s-3 7-9 9"/><path d="M7.5 3v18"/><path d="M3 12h17"/><path d="M17.2 9.2 20 12l-2.8 2.8"/>',
  dwarf: '<path d="M12 2.8v18.4"/><path d="M12 5.8c-2.6-2-5.6-2-7.8 0 .9 2.7.9 5.5 0 8.2 2.2 2 5.2 2 7.8 0"/><path d="M12 5.8c2.6-2 5.6-2 7.8 0-.9 2.7-.9 5.5 0 8.2-2.2 2-5.2 2-7.8 0"/>',
  human: '<path d="M12 2.5l2.2 3.3v9.4H9.8V5.8z"/><path d="M7 15.2h10"/><path d="M12 15.2v4.6"/><circle class="f" cx="12" cy="21" r="1.1"/><path d="M12 6.5v6"/>',
  potion: '<path d="M9.8 3h4.4"/><path d="M10.5 3v5.2a6.5 6.5 0 1 0 3 0V3"/><path d="M6.2 14.6c2-1 3.8 1 5.8 0s3.8-1 5.8 0"/>',
  gold: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5.3"/><path d="M12 9.3l2.2 2.7-2.2 2.7-2.2-2.7z"/>',
  xp: '<path d="M12 3l2.3 6.7L21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-2.3z"/>',
  spark: '<path d="M12 3l2.3 6.7L21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-2.3z"/><circle class="f" cx="12" cy="12" r="1.3"/>',
  item: '<path d="M9.2 4h5.6l-1 3h-3.6z"/><path d="M10.2 7C7.2 9 5.2 12.4 5.2 16a4 4 0 0 0 4 4h5.6a4 4 0 0 0 4-4c0-3.6-2-7-5-9"/><path d="M9.5 13.5h5"/>',
  checkpoint: '<path d="M4.5 20.5l15-4M4.5 16.5l15 4"/><path d="M12 4c.5 2.3 3.4 3.8 3.4 7.2a3.4 3.4 0 0 1-6.8 0c0-1.5.7-2.6 1.6-3.3.1 1 .6 1.7 1.2 2C11.3 7.9 11.3 5.8 12 4z"/>',
  key: '<circle cx="8" cy="8" r="4.2"/><path d="M11 11l9 9"/><path d="M16.2 16.2l-2.4 2.4M19 19l-2 2"/>',
  skull: '<path d="M12 3a8 8 0 0 0-5 14.3V20.5h10v-3.2A8 8 0 0 0 12 3z"/><circle cx="9" cy="11.5" r="1.7"/><circle cx="15" cy="11.5" r="1.7"/><path d="M10.5 20.5v-2M13.5 20.5v-2"/>',
  heart: '<path d="M12 20.2S4.5 15.6 4.5 9.9A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.6c0 5.7-7.5 10.3-7.5 10.3z"/>',
  shield: '<path d="M12 3l7.5 2.6v5.9c0 4.5-3 8-7.5 9.5-4.5-1.5-7.5-5-7.5-9.5V5.6z"/><path d="M12 7v10"/>',
  sword: '<path d="M20.5 3.5l-1.2 5.2-8.3 8.3-4-4 8.3-8.3z"/><path d="M5.5 11.5l7 7"/><path d="M8.2 15.8l-4.7 4.7"/>',
  bow: '<path d="M6 3.5c7 1.5 12 6 12 8.5s-5 7-12 8.5"/><path d="M6 3.5v17"/><path d="M2.5 12h15"/><path d="M15 9.5l2.5 2.5-2.5 2.5"/>',
  axe: '<path d="M5 20.5L17 5"/><path d="M12.5 4.5c3.3-1.6 6.8-.2 8.5 3-1.7 2.8-4.3 4-7.5 3.3z"/>',
  bolt: '<path d="M13.2 2.5L5.5 13.5h5.3l-1 8 7.7-11.5h-5.3z"/>',
  leaf: '<path d="M5 19C5 10 10 5 19.5 4.5 19 14 14 19 5 19z"/><path d="M5 19l8.5-8.5"/><path d="M9.5 14.5V11M9.5 14.5H13"/>',
  rune: '<path d="M12 2.8l7 9.2-7 9.2-7-9.2z"/><path d="M12 7v10"/><path d="M12 9.5l3 2.5M12 13l-3 2.5"/>',
  wind: '<path d="M3 9h10.5a2.8 2.8 0 1 0-2.8-2.8"/><path d="M3 14.5h14a2.8 2.8 0 1 1-2.8 2.8"/><path d="M3 11.8h6"/>',
  frost: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>',
  shadow: '<path d="M19.5 14.2A8.3 8.3 0 1 1 9.8 4.5a6.6 6.6 0 0 0 9.7 9.7z"/>',
  light: '<circle cx="12" cy="12" r="3.8"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  target: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/><circle class="f" cx="12" cy="12" r="1.2"/>',
  lock: '<rect x="5.5" y="11" width="13" height="9.5" rx="1.5"/><path d="M8.5 11V8.2a3.5 3.5 0 0 1 7 0V11"/>',
  check: '<path d="M5 12.8l4.5 4.5L19 7.5"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  down: '<path d="M5 9l7 7 7-7"/>',
  up: '<path d="M12 19.5V5.5M6 11l6-6 6 6"/>',
  travel: '<path d="M3.5 12h16"/><path d="M13.5 6l6 6-6 6"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="7"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3L7 7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  pause: '<path d="M8.5 5v14M15.5 5v14"/>',
  play: '<path d="M7.5 4.5l11 7.5-11 7.5z"/>',
  hourglass: '<path d="M7 3h10M7 21h10"/><path d="M8 3c0 5 8 5 8 9s-8 4-8 9"/><path d="M16 3c0 5-8 5-8 9s8 4 8 9"/>',
  hand: '<circle class="f" cx="12" cy="12" r="2.6"/><circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2"/>',
  book: '<path d="M4 5.5c2.6-1 5.5-1 8 .6 2.5-1.6 5.4-1.6 8-.6v13c-2.6-1-5.5-1-8 .6-2.5-1.6-5.4-1.6-8-.6z"/><path d="M12 6.1v13"/>',
  eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.6"/>',
  scales: '<path d="M12 4v16M7.5 20h9M5 8h14"/><path d="M5 8l-2.5 6a2.6 2.6 0 0 0 5 0zM19 8l-2.5 6a2.6 2.6 0 0 0 5 0z"/>',
  armor: '<path d="M8 4l4 2 4-2 4.2 3.2-2.2 3v8.8l-6 2-6-2v-8.8l-2.2-3z"/><path d="M12 6v15"/>',
  ring: '<circle cx="12" cy="14.5" r="6"/><path d="M12 3l2.6 2.8L12 8.5 9.4 5.8z"/>',
  skip: '<path d="M5 6l6 6-6 6M13 6l6 6-6 6"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle class="f" cx="12" cy="7.8" r="1"/>',
  rotate: '<rect x="8" y="2.5" width="8" height="13" rx="1.5" transform="rotate(-35 12 9)"/><path d="M4 16.5c1.5 3 5 4.8 9 4.3"/><path d="M11 18.5l2.3 2.3-2.8 1.7"/>',
  controls: '<rect x="2.5" y="7" width="19" height="10" rx="5"/><path d="M7 10.5v3M5.5 12h3"/><circle class="f" cx="15" cy="13" r="1"/><circle class="f" cx="17.5" cy="11" r="1"/>',
  credits: '<path d="M6 3.5h9l3 3v14H6z"/><path d="M9 9h6M9 12.5h6M9 16h4"/>',
  home: '<path d="M3.5 11.5L12 4l8.5 7.5"/><path d="M6 10v10h12V10"/><path d="M10 20v-5.5h4V20"/>',
  retry: '<path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5"/><path d="M19.8 3.5v4h-4"/>',
  arrows: '<path d="M6 3v11M12 5.5v13M18 3v11"/><path d="M3.8 11.5L6 14l2.2-2.5M9.8 16L12 18.5l2.2-2.5M15.8 11.5L18 14l2.2-2.5"/><path d="M4.5 21h15"/>',
  dew: '<path d="M12 3c2.6 4.2 6 7.6 6 11.6a6 6 0 0 1-12 0C6 10.6 9.4 7.2 12 3z"/><path d="M12 11.5v6M9 14.5h6"/>',
  slam: '<path d="M12 2.5v8"/><path d="M8.5 7.5L12 11l3.5-3.5"/><path d="M3 15.5l3.5-2 2 3.5 3.5-3 3.5 3 2-3.5 3.5 2"/><path d="M5 20.5h14"/>',
  sell: '<path d="M4 13V5h8l8 8-7.5 7.5z"/><circle class="f" cx="8.5" cy="9.5" r="1.3"/>',
  reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4.2 3.5v4h4"/>',
};

// Names other modules use for the same pictures (toast icons, ability icons).
const ICON_ALIASES = {
  levelup: 'up', ability: 'spark', heal: 'dew', flask: 'potion', coin: 'gold', star: 'spark', chest: 'item',
  secret: 'eye', lore: 'book', milo: 'lantern', warning: 'info', objective: 'target', pickup: 'item',
};

// Milo's portrait (48x48): curly-haired halfling in a hooded cloak.
const MILO_PORTRAIT = '<svg viewBox="0 0 48 48" class="gp-portrait-svg" aria-hidden="true">'
  + '<path class="p-cloak" d="M7 46c.8-7.5 6.5-11 17-11s16.2 3.5 17 11z"/>'
  + '<path class="p-face" d="M14.5 21.5c0 8 4.3 13.5 9.5 13.5s9.5-5.5 9.5-13.5c0-5-4.3-8.5-9.5-8.5s-9.5 3.5-9.5 8.5z"/>'
  + '<path class="p-face" d="M14.6 22.5l-3.4-1.3 2.4 5.3zM33.4 22.5l3.4-1.3-2.4 5.3z"/>'
  + '<path class="p-hair" d="M13.6 23c-2.7-2.8-2-7.3 1.2-8.8C15 10.6 18.6 8.3 22 9.3c2.3-2 6.2-1.8 8.2.3 3.2-.6 6.1 2 6 5.3 2.5 1.9 2.7 5.8.2 8.1-.3-3.6-2.3-5.4-5.2-5.9-2.3 1.6-5.6 1.9-8.4.7-3.3.3-7.6 1.3-9.2 5.2z"/>'
  + '<circle class="p-eye" cx="20.3" cy="24.3" r="1.15"/><circle class="p-eye" cx="27.7" cy="24.3" r="1.15"/>'
  + '<path class="p-line" d="M21 29.3c2 1.4 4 1.4 6 0"/>'
  + '</svg>';

/**
 * Create an element. `kids` may be strings, nodes, arrays of those, or null/false (skipped).
 * @param {string} tag @param {string} [cls] @returns {HTMLElement}
 */
export function el(tag, cls = '', ...kids) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  append(node, kids);
  return node;
}

/** Append strings / nodes / nested arrays to a parent; falsy entries are skipped. */
export function append(parent, kids) {
  if (kids == null || kids === false) return parent;
  if (Array.isArray(kids)) { for (const k of kids) append(parent, k); return parent; }
  parent.append(kids instanceof Node ? kids : document.createTextNode(String(kids)));
  return parent;
}

/** Remove all children of a node. */
export function clear(node) { node.replaceChildren(); return node; }

/** Inline SVG icon by name (falls back to a neutral spark). */
export function icon(name, cls = '') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', cls ? `gp-icon ${cls}` : 'gp-icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = ICONS[name] ?? ICONS[ICON_ALIASES[name]] ?? ICONS.spark;
  return svg;
}

/** True when an icon (or an alias of one) with this name exists. */
export const hasIcon = (name) => typeof name === 'string' && (name in ICONS || name in ICON_ALIASES);

/** Parse trusted SVG/HTML markup into a single element. */
export function markup(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

/** Milo's portrait as an SVG element. */
export const miloPortrait = () => markup(MILO_PORTRAIT);

const ICON_HINTS = [
  [/hagel|volley|salve/i, 'arrows'], [/pfeil|arrow|bow|bogen|schuss|shot|durchschlag|sehne/i, 'bow'], [/tau|dew|heil|heal/i, 'dew'],
  [/rank|root|thorn|dorn|leaf|nature|natur|wurzel/i, 'leaf'], [/erdsto|slam|quake|beben/i, 'slam'],
  [/wind|dash|step|schritt|haste|blink|sprung/i, 'wind'], [/schild|shield|wall|bulwark|bollwerk|guard/i, 'shield'],
  [/axt|axe|wurf|throw/i, 'axe'], [/rune/i, 'rune'], [/flam|feuer|fire|glut|brand|burn/i, 'flame'],
  [/blitz|lightning|bolt|storm|sturm|chain/i, 'bolt'], [/frost|ice|eis/i, 'frost'], [/schatten|shadow/i, 'shadow'],
  [/licht|light/i, 'light'], [/klinge|sword|blade|schwert|slash|wucht|hieb|riposte|vergeltung|edge/i, 'sword'],
  [/auge|eye|falke/i, 'eye'], [/haut|harnisch|armor|rüstung/i, 'armor'], [/zäh|zaeh|vigor|leben|herz/i, 'heart'],
  [/atem|ausdauer|breath|reflex/i, 'wind'], [/funke|asche|phönix|phoenix/i, 'flame'], [/wald|segen/i, 'leaf'],
  [/könig|koenig|berg|ward|hüter/i, 'shield'], [/gewitter/i, 'bolt'],
];

/**
 * Resolve an ability/item icon: a known icon name, raw SVG markup, or a best guess from id/name keywords.
 * @param {{icon?:string,id?:string,name?:string}|null} def
 */
export function iconFor(def, cls = '') {
  const raw = def?.icon;
  if (typeof raw === 'string' && raw.trim().startsWith('<svg')) {
    const svg = markup(raw);
    svg.classList.add('gp-icon');
    if (cls) svg.classList.add(...cls.split(' '));
    return svg;
  }
  if (hasIcon(raw)) return icon(raw, cls);
  const hay = `${raw ?? ''} ${def?.id ?? ''} ${def?.name ?? ''}`;
  for (const [re, name] of ICON_HINTS) if (re.test(hay)) return icon(name, cls);
  return icon('spark', cls);
}

/** Play a UI sound if the audio system exists. */
export function sfx(name) { G.audio?.playSfx?.(name); }

/**
 * Real <button> with optional icon. `opts.sound` is the sfx played on activation (default 'ui_click').
 * @param {string} label @param {{cls?:string, icon?:string, onClick?:Function, sound?:string, title?:string}} [opts]
 */
export function button(label, opts = {}) {
  const b = el('button', opts.cls ? `gp-button ${opts.cls}` : 'gp-button');
  b.type = 'button';
  if (opts.icon) b.append(icon(opts.icon));
  if (label) b.append(el('span', 'gp-button__label', label));
  if (opts.title) b.setAttribute('aria-label', opts.title);
  if (opts.onClick) onPress(b, opts.onClick, opts.sound);
  return b;
}

/** Attach a click handler that also unlocks audio and plays a UI sound. */
export function onPress(node, fn, sound = 'ui_click') {
  node.addEventListener('click', (e) => {
    if (node.disabled) return;
    G.audio?.unlock?.();
    if (sound) sfx(sound);
    fn(e);
  });
}

/** Set textContent only when it changed (cached on the node). */
export function setText(node, text) {
  if (node.__t === text) return;
  node.__t = text;
  node.textContent = text;
}

/** Set a 0..1 bar fill (scaleX) only when the change is visible. */
export function setFill(node, v01) {
  const v = v01 < 0 ? 0 : v01 > 1 ? 1 : v01;
  if (node.__v !== undefined && Math.abs(node.__v - v) < 0.002) return;
  node.__v = v;
  node.style.transform = `scaleX(${v.toFixed(3)})`;
}

/** Toggle a class only when the state changed (cached per class name on the node). */
export function setFlag(node, cls, on) {
  const key = `__c_${cls}`;
  const want = !!on;
  if (node[key] === want) return;
  node[key] = want;
  node.classList.toggle(cls, want);
}

/** Bar element: returns {root, fill, lag}. */
export function bar(cls) {
  const lag = el('i', 'gp-bar__lag');
  const fill = el('i', 'gp-bar__fill');
  const root = el('div', `gp-bar ${cls}`, lag, fill);
  return { root, fill, lag };
}

/** Convert a colour given as number (0xrrggbb) or CSS string into a CSS colour. */
export function cssColor(c, fallback = '#e9dfc8') {
  if (typeof c === 'number') return `#${c.toString(16).padStart(6, '0')}`;
  return typeof c === 'string' && c ? c : fallback;
}

/** Seconds → "m:ss". */
export function fmtTime(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Play time in seconds → "2 Std. 05 Min." / "48 Min.". */
export function fmtPlayTime(sec) {
  const min = Math.floor(Math.max(0, sec || 0) / 60), h = Math.floor(min / 60);
  return h > 0 ? `${h} Std. ${String(min % 60).padStart(2, '0')} Min.` : `${min} Min.`;
}

/** Integer formatting with German thousands separator. */
export const fmtInt = (n) => Math.round(n || 0).toLocaleString('de-DE');

/** True on touch-first devices (input module wins, media query as fallback). */
export function isTouchDevice() {
  if (typeof G.input?.isTouch === 'boolean') return G.input.isTouch;
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}

/** Current class id of the protector. */
export const currentClassId = () => G.profile?.classId ?? G.player?.classDef?.id ?? 'human';

/** First name of the protector ("Sylwen"). */
export const heroFirstName = () => HERO_NAMES[currentClassId()] ?? 'Held';

/** Ensure the game state machine is in `state` (no-op when it already is, or without a game). */
export function ensureState(state) {
  if (G.state !== state) G.game?.setState?.(state);
}
