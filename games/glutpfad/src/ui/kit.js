// Shared DOM helpers and the inline SVG icon set of the UI overlay. No side effects at import time.
import { G } from '../core/ctx.js';
import { HERO_NAMES } from '../story/schema.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// 24x24 line icons. Elements with class "f" are filled, everything else is stroked with currentColor.
const ICONS = {
  flame: '<path d="M12 2.8c.6 3.1 4.7 5.2 4.7 10a4.7 4.7 0 0 1-9.4 0c0-2.1 1-3.6 2.2-4.6.2 1.5.8 2.3 1.6 2.7C11 8.3 11.1 5.3 12 2.8z"/><path d="M12 13.6c.9.9 1.5 1.8 1.5 2.7a1.5 1.5 0 0 1-3 0c0-.9.6-1.8 1.5-2.7z"/><path d="M8.5 21h7"/>',
  ember: '<path class="f" d="M12 2.5c.7 3.4 5 5.6 5 10.6a5 5 0 0 1-10 0c0-2.2 1.1-3.8 2.3-4.9.2 1.6.9 2.5 1.7 2.9C10.9 8.4 11 5.2 12 2.5z"/>',
  lantern: '<path d="M10 4.6a2 2 0 0 1 4 0"/><path d="M8.2 7.4h7.6L14.6 4.9H9.4z"/><path d="M8.8 7.4v9.8M15.2 7.4v9.8"/><path d="M7.4 17.2h9.2v2.4H7.4z"/><path class="f" d="M12 9.8c1 1.3 1.6 2.2 1.6 3.2a1.6 1.6 0 0 1-3.2 0c0-1 .6-1.9 1.6-3.2z"/>',
  quill: '<path d="M19.6 3.6c-6.300.6-10.700 4.600-12.200 11l-1.900 5.800 1.300-.400 2.200-4.500c5.600-.600 9.600-5 10.600-11.900z"/><path d="M8.800 15.800c2.400-3.900 5.300-7.300 8.800-9.800"/><path d="M4.200 21h6"/>',
  npc: '<path d="M12 3c-3.100 0-5.200 2.700-5.200 6.100v3.300c0 .9-.700 1.600-1.600 2.100V20.500h13.600v-6c-.900-.500-1.600-1.200-1.600-2.100V9.100C17.200 5.700 15.100 3 12 3z"/><path d="M9.400 9.800a2.600 3 0 0 1 5.200 0v1.800a2.600 2.600 0 0 1-5.200 0z"/>',
  elf: '<path d="M7.500 3c6 2 9 5.400 9 9s-3 7-9 9"/><path d="M7.500 3v18"/><path d="M3 12h17"/><path d="M17.200 9.200 20 12l-2.800 2.800"/>',
  dwarf: '<path d="M12 2.800v18.400"/><path d="M12 5.800c-2.600-2-5.600-2-7.800 0 .9 2.700.9 5.500 0 8.200 2.200 2 5.200 2 7.800 0"/><path d="M12 5.800c2.600-2 5.600-2 7.800 0-.900 2.700-.900 5.500 0 8.200-2.200 2-5.200 2-7.800 0"/>',
  human: '<path d="M12 2.500l2.200 3.300v9.400H9.800V5.800z"/><path d="M7 15.200h10"/><path d="M12 15.200v4.600"/><circle class="f" cx="12" cy="21" r="1.100"/><path d="M12 6.500v6"/>',
  potion: '<path d="M9.800 3h4.400"/><path d="M10.500 3v5.200a6.500 6.500 0 1 0 3 0V3"/><path d="M6.200 14.600c2-1 3.800 1 5.800 0s3.800-1 5.800 0"/>',
  gold: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="5.300"/><path d="M12 9.300l2.200 2.700-2.200 2.700-2.200-2.700z"/>',
  xp: '<path d="M12 3l2.300 6.700L21 12l-6.700 2.300L12 21l-2.300-6.700L3 12l6.700-2.300z"/>',
  spark: '<path d="M12 3l2.300 6.700L21 12l-6.700 2.300L12 21l-2.300-6.700L3 12l6.700-2.300z"/><circle class="f" cx="12" cy="12" r="1.300"/>',
  item: '<path d="M9.200 4h5.600l-1 3h-3.600z"/><path d="M10.200 7C7.200 9 5.200 12.400 5.200 16a4 4 0 0 0 4 4h5.600a4 4 0 0 0 4-4c0-3.600-2-7-5-9"/><path d="M9.500 13.500h5"/>',
  checkpoint: '<path d="M4.500 20.500l15-4M4.500 16.500l15 4"/><path d="M12 4c.5 2.300 3.400 3.800 3.400 7.200a3.400 3.400 0 0 1-6.800 0c0-1.500.7-2.600 1.600-3.300.100 1 .600 1.700 1.200 2C11.300 7.900 11.300 5.800 12 4z"/>',
  key: '<circle cx="8" cy="8" r="4.200"/><path d="M11 11l9 9"/><path d="M16.200 16.200l-2.400 2.400M19 19l-2 2"/>',
  skull: '<path d="M12 3a8 8 0 0 0-5 14.300V20.500h10v-3.200A8 8 0 0 0 12 3z"/><circle cx="9" cy="11.500" r="1.700"/><circle cx="15" cy="11.500" r="1.700"/><path d="M10.500 20.500v-2M13.500 20.500v-2"/>',
  heart: '<path d="M12 20.200S4.500 15.600 4.500 9.900A4.200 4.200 0 0 1 12 7.300a4.200 4.200 0 0 1 7.500 2.600c0 5.700-7.500 10.300-7.500 10.300z"/>',
  shield: '<path d="M12 3l7.500 2.600v5.900c0 4.500-3 8-7.500 9.500-4.500-1.500-7.500-5-7.500-9.500V5.600z"/><path d="M12 7v10"/>',
  sword: '<path d="M20.500 3.500l-1.200 5.200-8.300 8.300-4-4 8.300-8.300z"/><path d="M5.500 11.500l7 7"/><path d="M8.200 15.800l-4.700 4.700"/>',
  bow: '<path d="M6 3.500c7 1.500 12 6 12 8.500s-5 7-12 8.500"/><path d="M6 3.500v17"/><path d="M2.500 12h15"/><path d="M15 9.500l2.500 2.500-2.500 2.500"/>',
  axe: '<path d="M5 20.500L17 5"/><path d="M12.500 4.500c3.300-1.600 6.800-.200 8.500 3-1.700 2.800-4.300 4-7.500 3.300z"/>',
  bolt: '<path d="M13.200 2.500L5.500 13.500h5.300l-1 8 7.700-11.500h-5.300z"/>',
  leaf: '<path d="M5 19C5 10 10 5 19.500 4.500 19 14 14 19 5 19z"/><path d="M5 19l8.500-8.500"/><path d="M9.500 14.500V11M9.500 14.500H13"/>',
  rune: '<path d="M12 2.800l7 9.200-7 9.200-7-9.200z"/><path d="M12 7v10"/><path d="M12 9.500l3 2.500M12 13l-3 2.500"/>',
  wind: '<path d="M3 9h10.500a2.800 2.800 0 1 0-2.800-2.800"/><path d="M3 14.500h14a2.800 2.800 0 1 1-2.800 2.800"/><path d="M3 11.800h6"/>',
  frost: '<path d="M12 3v18M4.200 7.500l15.600 9M4.200 16.500l15.600-9"/><path d="M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500"/>',
  shadow: '<path d="M19.500 14.200A8.300 8.300 0 1 1 9.800 4.500a6.600 6.600 0 0 0 9.700 9.700z"/>',
  light: '<circle cx="12" cy="12" r="3.800"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100"/>',
  target: '<circle cx="12" cy="12" r="6.500"/><path d="M12 2.500v4M12 17.500v4M2.500 12h4M17.500 12h4"/><circle class="f" cx="12" cy="12" r="1.200"/>',
  lock: '<rect x="5.500" y="11" width="13" height="9.500" rx="1.500"/><path d="M8.500 11V8.200a3.500 3.500 0 0 1 7 0V11"/>',
  check: '<path d="M5 12.800l4.500 4.500L19 7.500"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  down: '<path d="M5 9l7 7 7-7"/>',
  up: '<path d="M12 19.500V5.500M6 11l6-6 6 6"/>',
  travel: '<path d="M3.500 12h16"/><path d="M13.500 6l6 6-6 6"/>',
  gear: '<circle cx="12" cy="12" r="3.200"/><circle cx="12" cy="12" r="7"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300L7 7M17 17l1.700 1.700M5.300 18.700L7 17M17 7l1.700-1.700"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  pause: '<path d="M8.500 5v14M15.500 5v14"/>',
  play: '<path d="M7.500 4.500l11 7.500-11 7.500z"/>',
  hourglass: '<path d="M7 3h10M7 21h10"/><path d="M8 3c0 5 8 5 8 9s-8 4-8 9"/><path d="M16 3c0 5-8 5-8 9s8 4 8 9"/>',
  hand: '<circle class="f" cx="12" cy="12" r="2.600"/><circle cx="12" cy="12" r="6.500"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2"/>',
  book: '<path d="M4 5.500c2.600-1 5.500-1 8 .600 2.500-1.600 5.400-1.600 8-.600v13c-2.600-1-5.500-1-8 .600-2.500-1.600-5.400-1.600-8-.600z"/><path d="M12 6.100v13"/>',
  eye: '<path d="M2.500 12s3.500-6 9.500-6 9.500 6 9.500 6-3.500 6-9.500 6-9.500-6-9.500-6z"/><circle cx="12" cy="12" r="2.600"/>',
  scales: '<path d="M12 4v16M7.500 20h9M5 8h14"/><path d="M5 8l-2.500 6a2.600 2.600 0 0 0 5 0zM19 8l-2.500 6a2.600 2.600 0 0 0 5 0z"/>',
  armor: '<path d="M8 4l4 2 4-2 4.200 3.200-2.200 3v8.800l-6 2-6-2v-8.800l-2.200-3z"/><path d="M12 6v15"/>',
  ring: '<circle cx="12" cy="14.500" r="6"/><path d="M12 3l2.600 2.800L12 8.500 9.400 5.800z"/>',
  skip: '<path d="M5 6l6 6-6 6M13 6l6 6-6 6"/>',
  info: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5.500"/><circle class="f" cx="12" cy="7.800" r="1"/>',
  rotate: '<rect x="8" y="2.500" width="8" height="13" rx="1.500" transform="rotate(-35 12 9)"/><path d="M4 16.500c1.500 3 5 4.800 9 4.300"/><path d="M11 18.500l2.300 2.300-2.800 1.700"/>',
  controls: '<rect x="2.500" y="7" width="19" height="10" rx="5"/><path d="M7 10.500v3M5.500 12h3"/><circle class="f" cx="15" cy="13" r="1"/><circle class="f" cx="17.500" cy="11" r="1"/>',
  credits: '<path d="M6 3.500h9l3 3v14H6z"/><path d="M9 9h6M9 12.500h6M9 16h4"/>',
  home: '<path d="M3.500 11.500L12 4l8.500 7.500"/><path d="M6 10v10h12V10"/><path d="M10 20v-5.500h4V20"/>',
  retry: '<path d="M19.500 12a7.500 7.500 0 1 1-2.400-5.500"/><path d="M19.800 3.500v4h-4"/>',
};

// Milo's portrait (48x48): curly-haired halfling in a hooded cloak.
const MILO_PORTRAIT = '<svg viewBox="0 0 48 48" class="gp-portrait-svg" aria-hidden="true">'
  + '<path class="p-cloak" d="M7 46c.800-7.500 6.500-11 17-11s16.200 3.500 17 11z"/>'
  + '<path class="p-face" d="M14.500 21.500c0 8 4.300 13.500 9.500 13.500s9.500-5.500 9.500-13.500c0-5-4.300-8.500-9.500-8.500s-9.500 3.500-9.500 8.500z"/>'
  + '<path class="p-face" d="M14.600 22.500l-3.400-1.300 2.400 5.300zM33.400 22.500l3.400-1.300-2.400 5.300z"/>'
  + '<path class="p-hair" d="M13.600 23c-2.700-2.800-2-7.300 1.200-8.800C15 10.600 18.600 8.300 22 9.300c2.300-2 6.200-1.800 8.200.300 3.200-.600 6.100 2 6 5.300 2.500 1.900 2.700 5.800.200 8.100-.300-3.600-2.300-5.400-5.200-5.900-2.300 1.600-5.600 1.900-8.400.700-3.300.300-7.600 1.300-9.200 5.200z"/>'
  + '<circle class="p-eye" cx="20.300" cy="24.300" r="1.150"/><circle class="p-eye" cx="27.700" cy="24.300" r="1.150"/>'
  + '<path class="p-line" d="M21 29.300c2 1.400 4 1.400 6 0"/>'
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
  svg.innerHTML = ICONS[name] ?? ICONS.spark;
  return svg;
}

/** True when an icon with this name exists. */
export const hasIcon = (name) => typeof name === 'string' && name in ICONS;

/** Parse trusted SVG/HTML markup into a single element. */
export function markup(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

/** Milo's portrait as an SVG element. */
export const miloPortrait = () => markup(MILO_PORTRAIT);

const ICON_HINTS = [
  [/pfeil|arrow|volley|bow|bogen|schuss|shot/i, 'bow'], [/rank|root|thorn|dorn|leaf|nature|natur|wurzel/i, 'leaf'],
  [/wind|dash|step|schritt|haste|blink|sprung/i, 'wind'], [/schild|shield|wall|bulwark|bollwerk|guard/i, 'shield'],
  [/axt|axe|wurf|throw/i, 'axe'], [/rune|slam|quake|beben/i, 'rune'], [/flam|feuer|fire|glut|brand|burn/i, 'flame'],
  [/blitz|lightning|bolt|storm|sturm|chain/i, 'bolt'], [/frost|ice|eis/i, 'frost'], [/schatten|shadow/i, 'shadow'],
  [/licht|light|heal|heil/i, 'light'], [/klinge|sword|blade|schwert|slash/i, 'sword'],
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
  const b = el('button', opts.cls ? `gp-btn ${opts.cls}` : 'gp-btn');
  b.type = 'button';
  if (opts.icon) b.append(icon(opts.icon));
  if (label) b.append(el('span', 'gp-btn__label', label));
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
