// On-screen touch controls: floating move stick, camera drag, action buttons in a thumb arc, small system
// buttons on top. Builds its own DOM under the given root and injects its own <style> once.
// All touches are tracked per pointer id, so moving, turning the camera and holding buttons work together.
import { G } from '../core/ctx.js';
import { clamp, clamp01, smoothstep } from '../core/util.js';

const STYLE_ID = 'gp-touch-style';

// ------------------------------------------------------------------------------------------------ icons

const svg = (body, cls = 'gp-ico') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const TINT = 'fill="currentColor" fill-opacity=".22"';

/** Hand-drawn 24×24 line icons (dark-brass style: thin warm-gold strokes, faint fills). */
const ICONS = {
  sword: `<path ${TINT} d="M20.6 3.4 19.8 7 10.6 16.2 7.8 13.4 17 4.2Z"/><path d="M5.6 11.6 12.4 18.4"/><path d="M8.4 15.6 5.2 18.8"/><circle cx="4.4" cy="19.6" r="1.3" ${TINT}/>`,
  axe: `<path d="M6.4 21 14.6 4.4"/><path ${TINT} d="M14.1 5.4 19.4 3.8Q22.6 8.2 19.9 12.8L12.3 9.1Z"/>`,
  bow: `<path d="M7 3.2C15.6 6 15.6 18 7 20.8"/><path d="M7 3.2V20.8" stroke-width="1"/><path d="M3.2 12H20.4"/><path d="M17.4 9.2 20.6 12l-3.2 2.8"/><path d="M3.2 12 5 10.4M3.2 12 5 13.6" stroke-width="1.2"/>`,
  shield: `<path ${TINT} d="M12 2.8 19.4 5.4v6c0 4.7-3.1 8.1-7.4 9.9-4.3-1.8-7.4-5.2-7.4-9.9v-6Z"/><path d="M12 6.6v10.8M7.8 10.4h8.4" stroke-width="1.3"/>`,
  aim: `<circle cx="12" cy="12" r="6.6"/><path d="M12 2.6v4M12 17.4v4M2.6 12h4M17.4 12h4"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>`,
  roll: `<path d="M17.2 6.6A7.2 7.2 0 1 1 9.4 5.3"/><path d="M5.6 4.6 9.6 5.2 8.4 9.2"/><path d="M4.5 21.4h15" stroke-width="1.2" stroke-dasharray="1.2 3"/>`,
  flame: `<path ${TINT} d="M12 2.6c.7 3.6 5.6 5.8 5.6 11.2a5.6 5.6 0 0 1-11.2 0c0-2.4 1.3-4 2.4-5.4.4 1.5 1 2.3 2 2.6-.5-3 .1-5.9 1.2-8.4Z"/><path d="M12 13.4c1.2 1.6 2.1 2.6 2.1 3.9a2.1 2.1 0 0 1-4.2 0c0-1.3.9-2.3 2.1-3.9Z"/>`,
  flask: `<path d="M9.8 3.4h4.4"/><path d="M10.7 3.4v4.9a6.6 6.6 0 1 0 2.6 0V3.4"/><path ${TINT} d="M6 13.6c2-1.2 4-1.2 6 0s4 1.2 6 0a6 6 0 0 1-12 0Z"/><circle cx="10.4" cy="16.9" r=".7" fill="currentColor" stroke="none"/><circle cx="13.6" cy="15.6" r=".5" fill="currentColor" stroke="none"/>`,
  hand: `<path ${TINT} d="M8.2 12.6V6.4a1.3 1.3 0 0 1 2.6 0v-1.6a1.3 1.3 0 0 1 2.6 0v1.4a1.3 1.3 0 0 1 2.6 0V8.6a1.3 1.3 0 0 1 2.6 0v6.2c0 3.7-2.6 6.4-6.2 6.4-2.5 0-4.2-1-5.6-3.3l-2.3-3.7c-.7-1.2.8-2.4 1.8-1.4Z"/><path d="M10.8 6.4v5M13.4 6.2v4.8M16 8v3.4" stroke-width="1.2"/>`,
  eye: `<path ${TINT} d="M2.8 12c2.7-4.3 5.8-6.2 9.2-6.2s6.5 1.9 9.2 6.2c-2.7 4.3-5.8 6.2-9.2 6.2S5.5 16.3 2.8 12Z"/><circle cx="12" cy="12" r="2.7"/><circle cx="12" cy="12" r=".8" fill="currentColor" stroke="none"/><path d="M12 2.2v1.9M12 19.9v1.9" stroke-width="1.2"/>`,
  pause: `<path d="M8.6 5.8v12.4M15.4 5.8v12.4" stroke-width="2.8"/>`,
  lantern: `<path d="M9.2 6.2a2.8 2.8 0 0 1 5.6 0"/><path ${TINT} d="M8.2 6.4h7.6l1.2 2.6H7Z"/><path d="M8 9v8.2h8V9"/><path ${TINT} d="M7 17.2h10l-1 2.6H8Z"/><path d="M12 11.2c1 1.2 1.6 1.9 1.6 2.9a1.6 1.6 0 0 1-3.2 0c0-1 .6-1.7 1.6-2.9Z"/>`,
  hide: `<path d="M9.2 6.2a2.8 2.8 0 0 1 5.6 0"/><path d="M8.2 6.4h7.6l1.2 2.6H7Z"/><path d="M8 9v8.2h8V9"/><path d="M7 17.2h10l-1 2.6H8Z"/><path d="M10 11v4.2M12 11v4.2M14 11v4.2" stroke-width="1.2"/><path d="M4 4 20 20.6" stroke-width="1.4"/>`,
  lock: `<path ${TINT} d="M6.6 11h10.8v9.2H6.6Z"/><path d="M8.8 11V8.2a3.2 3.2 0 0 1 6.4 0V11"/><path d="M12 14.4v2.6" stroke-width="2"/>`,
  bolt: `<path ${TINT} d="M13.6 2.6 6 13.4h5.2L10 21.4l8-11.2h-5.4Z"/>`,
  leaf: `<path ${TINT} d="M5 19C5 10 10 5 19.4 4.6 19.4 13 14.4 19 5 19Z"/><path d="M5 19 14.2 9.8M9.4 14.6V11M9.4 14.6H13" stroke-width="1.2"/>`,
  rune: `<path ${TINT} d="M12 2.8 19.4 12 12 21.2 4.6 12Z"/><path d="M12 7.2v9.6M9 10.2l3 3 3-3" stroke-width="1.3"/>`,
  arrows: `<path d="M12 20.4V4.4M9.2 7.2 12 4.4l2.8 2.8"/><path d="M5.8 20.4V9.4M3.8 11.4l2-2 2 2M18.2 20.4V9.4M16.2 11.4l2-2 2 2" stroke-width="1.3"/>`,
  heal: `<path ${TINT} d="M12 20.4C5.2 15.6 3.6 12 3.6 9.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 8.4 1.8c0 2.8-1.6 6.4-8.4 11.2Z"/><path d="M12 9.8v5.2M9.4 12.4h5.2" stroke-width="1.4"/>`,
  frost: `<path d="M12 2.8v18.4M4 7.4l16 9.2M20 7.4 4 16.6"/><path d="M9.8 4.6 12 6.6l2.2-2M9.8 19.4 12 17.4l2.2 2" stroke-width="1.2"/>`,
  light: `<circle cx="12" cy="12" r="3.7" ${TINT}/><path d="M12 2.6v3M12 18.4v3M2.6 12h3M18.4 12h3M5.4 5.4l2.1 2.1M16.5 16.5l2.1 2.1M18.6 5.4l-2.1 2.1M7.5 16.5l-2.1 2.1"/>`,
  shadow: `<path ${TINT} d="M18 15.2A7.8 7.8 0 1 1 9 4.4a6.2 6.2 0 0 0 9 10.8Z"/><circle cx="16.4" cy="6.6" r=".7" fill="currentColor" stroke="none"/>`,
  slam: `<path d="M12 2.8v8M8.6 7.6 12 11l3.4-3.4"/><path d="M5 16c4.4-3 9.6-3 14 0M3 20.4c5.6-4.2 12.4-4.2 18 0" stroke-width="1.4"/>`,
  dash: `<path d="M5.4 6l6 6-6 6M12.4 6l6 6-6 6"/>`,
  whirl: `<path d="M12 12.2a1.8 1.8 0 0 1 1.8-1.8 3.8 3.8 0 0 1 0 7.6A6 6 0 0 1 7.8 12 8.2 8.2 0 0 1 16 3.8"/><path d="M16.6 20.2A8.4 8.4 0 0 0 20.4 12" stroke-width="1.2"/>`,
  ward: `<path d="M12 2.8 19.4 5.4v6c0 4.7-3.1 8.1-7.4 9.9-4.3-1.8-7.4-5.2-7.4-9.9v-6Z"/><path ${TINT} d="M12 7.4 15.4 12 12 16.6 8.6 12Z"/>`,
  star: `<path ${TINT} d="M12 3l1.9 7.1L21 12l-7.1 1.9L12 21l-1.9-7.1L3 12l7.1-1.9Z"/>`,
};

/** Keyword → icon, matched against an ability's icon/id/name (German and English roots). */
const ICON_KEYWORDS = [
  [/feuer|flam|fire|glut|brand|burn|asche/, 'flame'], [/blitz|lightning|bolt|donner|sturm|storm|funke/, 'bolt'],
  [/frost|eis|ice|frozen|kälte/, 'frost'], [/pfeil|arrow|volley|hagel|salve|schuss|shot/, 'arrows'],
  [/heil|heal|regen|balsam/, 'heal'], [/licht|light|sonne|sun|strahl/, 'light'],
  [/schatten|shadow|nacht|night|dunkel/, 'shadow'], [/natur|nature|leaf|laub|blatt|ranke|wurzel|root|dorn|thorn|wald/, 'leaf'],
  [/wirbel|whirl|spin|rundschlag|cleave/, 'whirl'], [/stampf|slam|stomp|beben|quake|erschütter|schmetter|hammer/, 'slam'],
  [/sprung|dash|sprint|step|leap|blink|sturmlauf|schritt/, 'dash'],
  [/schild|shield|ward|wall|bollwerk|guard|haut|skin|schutz/, 'ward'], [/axt|axe|wurf|throw/, 'axe'],
  [/rune|glyph|sigil|siegel/, 'rune'], [/klinge|blade|sword|schwert|hieb/, 'sword'],
];

function abilityIconMarkup(def) {
  const raw = def?.icon;
  if (typeof raw === 'string') {
    if (raw.trimStart().startsWith('<svg')) return raw.replace('<svg', '<svg class="gp-ico"');
    if (ICONS[raw]) return svg(ICONS[raw]);
    if (raw.length > 0 && raw.length <= 2) return `<span class="gp-glyph">${raw}</span>`;
  }
  const hay = `${raw ?? ''} ${def?.id ?? ''} ${def?.name ?? ''}`.toLowerCase();
  for (const [re, name] of ICON_KEYWORDS) if (re.test(hay)) return svg(ICONS[name]);
  return svg(ICONS.star);
}

// ------------------------------------------------------------------------------------------------ styles

const CSS = `
.gp-touch{position:fixed;inset:0;z-index:2;pointer-events:auto;touch-action:none;overflow:hidden;
  user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;
  font-family:Georgia,'Iowan Old Style','Palatino Linotype',Palatino,serif;color:#e9cd98;
  opacity:1;transition:opacity .25s ease}
.gp-touch[hidden]{display:none}
.gp-touch.is-fading{opacity:0}
.gp-touch *{pointer-events:none;box-sizing:border-box}
.gp-touch .gp-btn{pointer-events:auto}
.gp-disc{border-radius:50%;
  background:radial-gradient(circle at 50% 28%,rgba(66,52,36,.60) 0%,rgba(24,19,14,.64) 52%,rgba(8,6,5,.72) 100%);
  border:1.5px solid rgba(208,168,98,.66);
  box-shadow:0 2px 10px rgba(0,0,0,.5),inset 0 0 0 1.5px rgba(0,0,0,.5),inset 0 2px 1px 1px rgba(255,228,170,.09)}
.gp-btn{position:absolute;display:flex;align-items:center;justify-content:center;
  transition:transform .08s ease-out,border-color .12s ease,opacity .2s ease,filter .2s ease}
.gp-btn .gp-ico{width:54%;height:54%;filter:drop-shadow(0 1px 1px rgba(0,0,0,.7))}
.gp-btn .gp-glyph{font-size:24px;line-height:1}
.gp-btn.is-down{transform:scale(.92)}
.gp-btn.gp-disc.is-down,.gp-btn.is-down>.gp-disc{border-color:#f6dc9c;color:#fff0cc;
  background:radial-gradient(circle at 50% 35%,rgba(136,98,46,.78) 0%,rgba(52,36,18,.82) 70%,rgba(20,14,8,.85) 100%)}

.gp-attack{border-width:2px;border-color:rgba(222,182,108,.8)}
.gp-attack .gp-ico{width:50%;height:50%}
.gp-attack::before{content:'';position:absolute;inset:-8px;border-radius:50%;border:1px solid rgba(208,168,98,.26)}
.gp-ring{position:absolute;inset:-9px;width:calc(100% + 18px);height:calc(100% + 18px);transform:rotate(-90deg)}
.gp-ring circle{fill:none;stroke:#ffc76a;stroke-width:2.6;stroke-linecap:round;stroke-dasharray:100;stroke-dashoffset:100;opacity:0}
.gp-attack.is-down .gp-ring circle{opacity:1;animation:gp-hold .35s linear .06s forwards}
.gp-attack.is-charged{border-color:#ffd98a;box-shadow:0 0 16px rgba(255,170,60,.55),0 2px 10px rgba(0,0,0,.5),inset 0 0 12px rgba(255,180,70,.35)}
@keyframes gp-hold{to{stroke-dashoffset:0}}

.gp-ability{border-color:var(--gp-accent,rgba(208,168,98,.66))}
.gp-cd{position:absolute;inset:0;border-radius:50%;opacity:0;
  background:conic-gradient(rgba(6,5,4,0) calc((1 - var(--cd,0))*360deg),rgba(6,5,4,.80) 0)}
.gp-cdt{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;opacity:0;
  font:600 17px/1 Georgia,serif;color:#ffe9bd;text-shadow:0 1px 3px #000,0 0 6px #000}
.gp-ability.is-cooling .gp-cd,.gp-ability.is-cooling .gp-cdt{opacity:1}
.gp-ability.is-cooling .gp-ico,.gp-ability.is-cooling .gp-glyph{opacity:.4}
.gp-ability.is-ready{animation:gp-ready .45s ease-out}
@keyframes gp-ready{0%{box-shadow:0 0 0 0 rgba(255,214,130,.9),0 2px 10px rgba(0,0,0,.5)}100%{box-shadow:0 0 0 14px rgba(255,214,130,0),0 2px 10px rgba(0,0,0,.5)}}
.gp-lock{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:1px;
  font:600 12px/1 Georgia,serif;color:#b9a47c;letter-spacing:.02em}
.gp-lock .gp-ico{width:36%;height:36%}
.gp-ability.is-locked{border-style:dashed;border-color:rgba(160,140,104,.5);filter:saturate(.5)}
.gp-ability.is-locked>.gp-face{display:none}
.gp-ability.is-locked .gp-lock{display:flex}
.gp-face{display:flex;align-items:center;justify-content:center;width:100%;height:100%}

.gp-ember{overflow:visible}
.gp-fill{position:absolute;inset:3px;border-radius:50%;opacity:.9;
  background:linear-gradient(to top,rgba(255,112,24,.92),rgba(255,176,64,.75) 60%,rgba(255,226,150,.6));
  clip-path:inset(calc(100% - var(--fill,0%)) 0 0 0)}
.gp-ember .gp-ico{position:relative;color:#f3d9a6}
.gp-ember.is-full{border-color:#ffe2a0;color:#fff}
.gp-ember.is-full .gp-ico{color:#fff8e4}
.gp-ember::after{content:'';position:absolute;inset:-7px;border-radius:50%;border:2px solid rgba(255,190,90,.9);
  box-shadow:0 0 18px 4px rgba(255,150,50,.65);opacity:0}
.gp-ember.is-full::after{animation:gp-pulse 1.1s ease-in-out infinite}
@keyframes gp-pulse{0%,100%{opacity:.25;transform:scale(.96)}50%{opacity:1;transform:scale(1.08)}}

.gp-badge{position:absolute;right:-3px;bottom:-3px;min-width:22px;height:22px;padding:0 5px;border-radius:11px;
  display:flex;align-items:center;justify-content:center;font:700 13px/1 Georgia,serif;color:#f6e2b4;
  background:rgba(20,15,10,.92);border:1px solid rgba(208,168,98,.75)}
.gp-potion.is-empty{opacity:.45;filter:saturate(.3)}
.gp-potion .gp-ico{color:#e8b6a0}

.gp-mini>.gp-disc{width:76%;height:76%;display:flex;align-items:center;justify-content:center;
  transition:border-color .12s ease}
.gp-mini .gp-ico{width:56%;height:56%}
.gp-mini.is-active>.gp-disc{border-color:#ffdc94;box-shadow:0 0 10px rgba(255,180,80,.5),0 2px 10px rgba(0,0,0,.5)}
.gp-mini.is-active{color:#fff0cc}

.gp-interact{border-radius:999px;border:1.5px solid rgba(222,182,108,.8);padding:0 20px 0 12px;gap:8px;
  justify-content:flex-start;white-space:nowrap;max-width:44vw;font-size:16px;letter-spacing:.01em;color:#f3ddb0;
  background:linear-gradient(to bottom,rgba(58,46,32,.78),rgba(14,11,8,.84));
  box-shadow:0 2px 12px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,228,170,.12);
  opacity:0;visibility:hidden;transform:translateY(8px);
  transition:opacity .16s ease,transform .16s ease,visibility 0s linear .16s}
.gp-interact.is-shown{opacity:1;visibility:visible;transform:none;transition:opacity .16s ease,transform .16s ease}
.gp-interact.is-shown.is-down{transform:scale(.96)}
.gp-interact .gp-ico{width:30px;height:30px;flex:none}
.gp-interact .gp-label{overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 2px rgba(0,0,0,.8)}

.gp-stick{position:absolute;left:0;top:0;border-radius:50%;opacity:.34;transition:opacity .18s ease;
  background:radial-gradient(circle,rgba(10,8,6,.10) 0%,rgba(10,8,6,.34) 70%,rgba(10,8,6,.16) 100%);
  border:1.5px solid rgba(208,168,98,.5);box-shadow:inset 0 0 14px rgba(0,0,0,.4);will-change:transform}
.gp-stick.is-active{opacity:.95}
.gp-stick svg{position:absolute;inset:0;width:100%;height:100%;color:rgba(222,186,118,.75)}
.gp-knob{position:absolute;left:50%;top:50%;will-change:transform;border-color:rgba(226,188,116,.85)}
.gp-stick.is-active .gp-knob{border-color:#f6dc9c}
.gp-hintring{position:absolute;inset:-7px;border-radius:inherit;border:3px solid #ffe2a0;display:none;
  box-shadow:0 0 14px 2px rgba(255,170,70,.75),inset 0 0 10px rgba(255,170,70,.5)}
.gp-disc>.gp-hintring,.gp-stick>.gp-hintring{border-radius:50%}
.is-hinted .gp-hintring{display:block;animation:gp-hint-pulse 1.2s ease-out infinite}
@keyframes gp-hint-pulse{0%{opacity:1;transform:scale(.94)}70%{opacity:.25;transform:scale(1.2)}100%{opacity:0;transform:scale(1.24)}}
@media (prefers-reduced-motion:reduce){.is-hinted .gp-hintring{animation:none}.gp-ember.is-full::after{animation:none;opacity:.9}.gp-ability.is-ready{animation:none}}
`;

function injectStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

// ------------------------------------------------------------------------------------------------ layout data

const R_INNER = 98, R_OUTER = 170;          // arc radii around the attack button (CSS px at scale 1)
const ATTACK = { size: 88, margin: 22, bottom: 20 };
const STICK = { radius: 58, knob: 54, dead: 0.14, restX: 110, restY: 106, zone: 0.46 };
const MINI = { size: 56, gap: 2, top: 46, side: 6 };   // below the strip a host app may cover with its own buttons
const DRAG_LOOK_THRESHOLD = 12;             // px before a held attack/block finger starts turning the camera

/** Buttons on the thumb arcs: `deg` is measured at the attack button from "inward" (0°) up to "above" (90°). */
const ARC_BUTTONS = [
  { id: 'attack', action: 'attack', size: ATTACK.size, r: 0, deg: 0, cls: 'gp-attack', icon: 'sword', label: 'Angriff', dragLook: true },
  { id: 'dodge', action: 'dodge', size: 62, r: R_INNER, deg: 3, cls: '', icon: 'roll', label: 'Ausweichen' },
  { id: 'block', action: 'block', size: 62, r: R_INNER, deg: 47, cls: '', icon: 'shield', label: 'Blocken', dragLook: true },
  { id: 'ember', action: 'ember', size: 60, r: R_INNER, deg: 91, cls: 'gp-ember', icon: 'flame', label: 'Glutstoß' },
  { id: 'potion', action: 'potion', size: 56, r: R_OUTER, deg: 2, cls: 'gp-potion', icon: 'flask', label: 'Heiltrank' },
  { id: 'ability1', action: 'ability1', size: 58, r: R_OUTER, deg: 30, cls: 'gp-ability', icon: 'star', label: 'Fähigkeit 1' },
  { id: 'ability2', action: 'ability2', size: 58, r: R_OUTER, deg: 59, cls: 'gp-ability', icon: 'star', label: 'Fähigkeit 2' },
  { id: 'ability3', action: 'ability3', size: 58, r: R_OUTER, deg: 88, cls: 'gp-ability', icon: 'star', label: 'Fähigkeit 3' },
];
const MINI_BUTTONS = [
  { id: 'pause', action: 'pause', icon: 'pause', label: 'Pause' },
  { id: 'target', action: 'target', icon: 'eye', label: 'Ziel wechseln' },
  { id: 'command', action: 'command', icon: 'lantern', label: 'Milo: folgen oder verstecken' },
];
/** Pictures for hints that point at a gesture instead of a button. */
const GESTURE_ICONS = {
  move: `<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.6" ${TINT}/><path d="M12 5.8v1.4M12 16.8v1.4M5.8 12h1.4M16.8 12h1.4"/>`,
  look: `<path ${TINT} d="M9.4 14.6V9.4a1.5 1.5 0 0 1 3 0v3.2l3.6.7a1.8 1.8 0 0 1 1.4 2l-.7 4.9h-5.6l-3-3.6a1.2 1.2 0 0 1 1.3-2Z"/><path d="M3.4 6.2h17.2M6 3.6 3.4 6.2 6 8.8M18 3.6l2.6 2.6L18 8.8"/>`,
};
const ATTACK_ICON = { elf: 'bow', dwarf: 'axe', human: 'sword' };

function cssColor(c) {
  if (typeof c === 'number') return `#${c.toString(16).padStart(6, '0')}`;
  return typeof c === 'string' && c ? c : null;
}

// ------------------------------------------------------------------------------------------------ controls

/**
 * Build the touch controls under `root` (normally #ui).
 * @param {HTMLElement} root
 * @param {{abilities?: Object}} [opts] optional ABILITIES map (otherwise loaded lazily from combat/abilities.js)
 * @returns {{el:HTMLElement, visible:boolean, update:(dt?:number)=>void, layout:()=>void,
 *            setAbilities:(map:Object)=>void, highlight:(action:string|null)=>void, icon:(action:string)=>string,
 *            releaseAll:()=>void, dispose:()=>void}}
 */
export function createTouchControls(root, opts = {}) {
  injectStyle();

  const layer = document.createElement('div');
  layer.className = 'gp-touch';
  layer.hidden = true;
  layer.setAttribute('data-gp', 'touch');

  const probe = document.createElement('div');   // resolves the safe-area insets to pixels
  probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;' +
    'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
  layer.appendChild(probe);

  // --- stick
  const stickEl = document.createElement('div');
  stickEl.className = 'gp-stick';
  stickEl.innerHTML = svg('<path d="M12 3.3 10.7 4.9h2.6ZM12 20.7l-1.3-1.6h2.6ZM3.3 12l1.6-1.3v2.6ZM20.7 12l-1.6-1.3v2.6Z" fill="currentColor" stroke="none"/>', '') +
    '<div class="gp-knob gp-disc"></div>';
  const knobEl = stickEl.lastElementChild;
  layer.appendChild(stickEl);

  // --- buttons
  /** @type {Map<string, any>} */
  const buttons = new Map();
  const byElement = new Map();

  function addButton(def, html, cls) {
    const el = document.createElement('div');
    el.className = `gp-btn ${cls}`;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', def.label);
    el.dataset.action = def.action;
    el.innerHTML = html;
    layer.appendChild(el);
    const b = { def, el, action: def.action, count: 0, dragLook: !!def.dragLook };
    buttons.set(def.id, b);
    byElement.set(el, b);
    return b;
  }

  for (const def of ARC_BUTTONS) {
    let html = `<span class="gp-face">${svg(ICONS[def.icon])}</span>`;
    if (def.id === 'attack') html += '<svg class="gp-ring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.915" pathLength="100"/></svg>';
    if (def.id === 'ember') html = `<span class="gp-fill"></span>${html}`;
    if (def.id === 'potion') html += '<span class="gp-badge">0</span>';
    if (def.cls === 'gp-ability') {
      html += `<span class="gp-lock">${svg(ICONS.lock)}<span class="gp-lock-text"></span></span><span class="gp-cd"></span><span class="gp-cdt"></span>`;
    }
    const b = addButton(def, html, `gp-disc ${def.cls}`);
    b.face = b.el.querySelector('.gp-face');
  }
  for (const def of MINI_BUTTONS) {
    const b = addButton(def, `<span class="gp-disc">${svg(ICONS[def.icon])}</span>`, 'gp-mini');
    b.face = b.el.firstElementChild;
  }
  const interact = addButton({ id: 'interact', action: 'interact', label: 'Benutzen' },
    `${svg(ICONS.hand)}<span class="gp-label"></span>`, 'gp-interact');
  const interactLabel = interact.el.querySelector('.gp-label');

  const attack = buttons.get('attack');
  const ember = buttons.get('ember');
  const potion = buttons.get('potion');
  const potionBadge = potion.el.querySelector('.gp-badge');
  const emberFill = ember.el.querySelector('.gp-fill');
  const abilityButtons = [1, 2, 3].map((i) => {
    const b = buttons.get(`ability${i}`);
    b.cdEl = b.el.querySelector('.gp-cd');
    b.cdText = b.el.querySelector('.gp-cdt');
    b.lockText = b.el.querySelector('.gp-lock-text');
    b.cdStep = 0; b.cdKey = -1; b.locked = false; b.defRef = undefined;
    return b;
  });
  attack.el.addEventListener('animationend', (e) => {
    if (e.animationName !== 'gp-hold' || attack.count === 0) return;
    attack.el.classList.add('is-charged');
    haptic(14);
  });
  for (const b of abilityButtons) b.el.addEventListener('animationend', () => b.el.classList.remove('is-ready'));

  root.appendChild(layer);

  // --- state
  /** pointerId → {kind:'stick'|'look'|'button', button, x, y, t, startX, startY, dragging} */
  const pointers = new Map();
  const stick = { cx: 0, cy: 0, restX: 0, restY: 0, radius: STICK.radius, pointer: null };
  const view = { w: 0, h: 0, scale: 1, lefty: false, insets: { t: 0, r: 0, b: 0, l: 0 } };
  const cache = { classDef: undefined, level: -1, emberStep: -1, emberFull: false, potions: -1, prompt: undefined,
    mode: undefined, locked: undefined, accent: undefined, attackIcon: 'sword', blockIcon: 'shield', abilitiesMap: undefined };
  let abilities = opts.abilities ?? null;
  let abilitiesRequested = false;
  let visible = false;
  let hideTimer = 0;
  let externallyDriven = false;
  let hinted = null;            // element carrying the pulse ring of a control hint
  let rafId = 0;
  let disposed = false;

  // ---------------------------------------------------------------------------------------------- layout

  function readInsets() {
    const cs = getComputedStyle(probe);
    view.insets.t = parseFloat(cs.paddingTop) || 0;
    view.insets.r = parseFloat(cs.paddingRight) || 0;
    view.insets.b = parseFloat(cs.paddingBottom) || 0;
    view.insets.l = parseFloat(cs.paddingLeft) || 0;
  }

  /** Recompute all positions for the current viewport, safe area and handedness. */
  function layout() {
    const w = window.innerWidth, h = window.innerHeight;
    const s = clamp(Math.min(w / 844, h / 390), 0.86, 1.3);
    const lefty = !!G.settings?.lefty;
    view.w = w; view.h = h; view.scale = s; view.lefty = lefty;
    readInsets();
    const ins = view.insets;
    const sideInset = lefty ? ins.l : ins.r;        // inset on the side that holds the action cluster

    // Action cluster: centres measured from the cluster corner, mirrored for left-handed play.
    const ax = sideInset + (ATTACK.margin + ATTACK.size / 2) * s;
    const ay = ins.b + (ATTACK.bottom + ATTACK.size / 2) * s;
    let clusterEdge = 0;
    for (const def of ARC_BUTTONS) {
      const b = buttons.get(def.id);
      const a = def.deg * Math.PI / 180;
      const size = def.size * s;
      const cx = ax + Math.cos(a) * def.r * s;
      const cy = ay + Math.sin(a) * def.r * s;
      b.el.style.width = b.el.style.height = `${size}px`;
      b.el.style.left = `${(lefty ? cx : w - cx) - size / 2}px`;
      b.el.style.top = `${h - cy - size / 2}px`;
      clusterEdge = Math.max(clusterEdge, cx + size / 2);
    }

    // Interact pill: bottom row, just inward of the cluster.
    const pillH = 56 * Math.min(s, 1.15);
    interact.el.style.height = `${pillH}px`;
    interact.el.style.bottom = `${ins.b + (ATTACK.bottom + 4) * s}px`;
    interact.el.style.left = lefty ? `${clusterEdge + 14 * s}px` : 'auto';
    interact.el.style.right = lefty ? 'auto' : `${clusterEdge + 14 * s}px`;

    // System buttons: always top-right (the hero's bars own the top-left corner).
    const ms = MINI.size * Math.min(s, 1.15);
    MINI_BUTTONS.forEach((def, i) => {
      const b = buttons.get(def.id);
      b.el.style.width = b.el.style.height = `${ms}px`;
      b.el.style.top = `${ins.t + MINI.top}px`;
      b.el.style.left = `${w - ins.r - MINI.side - ms - i * (ms + MINI.gap)}px`;
    });

    // Stick
    stick.radius = STICK.radius * s;
    const base = stick.radius * 2 + 18 * s;
    const knob = STICK.knob * s;
    stickEl.style.width = stickEl.style.height = `${base}px`;
    stickEl.style.marginLeft = stickEl.style.marginTop = `${-base / 2}px`;
    knobEl.style.width = knobEl.style.height = `${knob}px`;
    knobEl.style.marginLeft = knobEl.style.marginTop = `${-knob / 2}px`;
    const restFromEdge = (lefty ? ins.r : ins.l) + STICK.restX * s;
    stick.restX = lefty ? w - restFromEdge : restFromEdge;
    stick.restY = h - ins.b - STICK.restY * s;
    if (stick.pointer === null) placeStick(stick.restX, stick.restY, 0, 0);
  }

  function placeStick(cx, cy, kx, ky) {
    stick.cx = cx; stick.cy = cy;
    stickEl.style.transform = `translate3d(${cx}px,${cy}px,0)`;
    knobEl.style.transform = `translate3d(${kx}px,${ky}px,0)`;
  }

  // ---------------------------------------------------------------------------------------------- pointers

  function haptic(ms) {
    if (G.settings?.vibration === false || typeof navigator.vibrate !== 'function') return;
    try { navigator.vibrate(ms); } catch (err) { /* blocked by the browser: silently skip */ }
  }

  function pressButton(b) {
    if (++b.count > 1) return;
    b.el.classList.add('is-down');
    G.input?.setAction(b.action, true);
    haptic(b === ember ? 22 : 9);
  }

  function releaseButton(b) {
    if (b.count === 0 || --b.count > 0) return;
    b.el.classList.remove('is-down', 'is-charged');
    G.input?.setAction(b.action, false);
  }

  function isStickSide(x) {
    return view.lefty ? x > view.w * (1 - STICK.zone) : x < view.w * STICK.zone;
  }

  function startStick(rec, e) {
    stick.pointer = e.pointerId;
    rec.kind = 'stick';
    const m = stick.radius + 12, ins = view.insets;
    const cx = clamp(e.clientX, ins.l + m, view.w - ins.r - m);
    const cy = clamp(e.clientY, ins.t + m, view.h - ins.b - m);
    stickEl.classList.add('is-active');
    placeStick(cx, cy, 0, 0);
    moveStick(e);
  }

  function moveStick(e) {
    let dx = e.clientX - stick.cx, dy = e.clientY - stick.cy;
    const d = Math.hypot(dx, dy);
    const R = stick.radius;
    if (d > R) {
      // The base trails the thumb, so a wandering thumb never falls off the stick.
      const over = (d - R) / d;
      stick.cx += dx * over; stick.cy += dy * over;
      dx -= dx * over; dy -= dy * over;
    }
    placeStick(stick.cx, stick.cy, dx, dy);
    const mag = Math.min(d, R) / R;
    if (mag <= STICK.dead) { G.input?.setStick(0, 0); return; }
    const out = Math.pow((mag - STICK.dead) / (1 - STICK.dead), 1.15) / Math.min(d, R);
    G.input?.setStick(dx * out, -dy * out);
  }

  function endStick() {
    stick.pointer = null;
    stickEl.classList.remove('is-active');
    placeStick(stick.restX, stick.restY, 0, 0);
    G.input?.setStick(0, 0);
  }

  function feedLook(rec, e) {
    const dx = e.clientX - rec.x, dy = e.clientY - rec.y;
    const dtMs = Math.max(4, e.timeStamp - rec.t);
    rec.x = e.clientX; rec.y = e.clientY; rec.t = e.timeStamp;
    // Slight acceleration: slow drags stay precise, quick flicks turn further.
    const speed = Math.hypot(dx, dy) / dtMs * 1000;
    const gain = 0.85 + 0.6 * smoothstep(250, 1700, speed);
    G.input?.addLookPixels(dx * gain, dy * gain);
  }

  function onPointerDown(e) {
    if (!visible || pointers.has(e.pointerId)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try { layer.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
    const rec = { kind: 'look', button: null, x: e.clientX, y: e.clientY, t: e.timeStamp,
      startX: e.clientX, startY: e.clientY, dragging: false };
    pointers.set(e.pointerId, rec);
    const b = byElement.get(e.target.closest?.('.gp-btn'));
    if (b) {
      rec.kind = 'button'; rec.button = b;
      pressButton(b);
    } else if (stick.pointer === null && isStickSide(e.clientX)) {
      startStick(rec, e);
    }
  }

  function onPointerMove(e) {
    const rec = pointers.get(e.pointerId);
    if (!rec) return;
    if (rec.kind === 'stick') moveStick(e);
    else if (rec.kind === 'look') feedLook(rec, e);
    else if (rec.button.dragLook) {
      // Holding attack (charging) or block (aiming) and sliding the same thumb turns the camera.
      if (!rec.dragging && Math.hypot(e.clientX - rec.startX, e.clientY - rec.startY) > DRAG_LOOK_THRESHOLD) {
        rec.dragging = true; rec.x = e.clientX; rec.y = e.clientY; rec.t = e.timeStamp;
      } else if (rec.dragging) feedLook(rec, e);
    }
  }

  function onPointerEnd(e) {
    const rec = pointers.get(e.pointerId);
    if (!rec) return;
    pointers.delete(e.pointerId);
    if (rec.kind === 'stick') endStick();
    else if (rec.kind === 'button') releaseButton(rec.button);
  }

  /** Release every finger: buttons up, stick centred. */
  function releaseAll() {
    pointers.clear();
    for (const b of buttons.values()) if (b.count > 0) { b.count = 1; releaseButton(b); }
    if (stick.pointer !== null) endStick();
  }

  function preventDefault(e) { if (e.cancelable) e.preventDefault(); }

  layer.addEventListener('pointerdown', onPointerDown);
  layer.addEventListener('pointermove', onPointerMove);
  layer.addEventListener('pointerup', onPointerEnd);
  layer.addEventListener('pointercancel', onPointerEnd);
  layer.addEventListener('lostpointercapture', onPointerEnd);
  layer.addEventListener('contextmenu', preventDefault);
  for (const type of ['touchstart', 'touchmove', 'touchend']) layer.addEventListener(type, preventDefault, { passive: false });

  // ---------------------------------------------------------------------------------------------- visibility

  function shouldShow() {
    return !!G.input?.isTouch && G.input.enabled !== false && G.state === 'playing';
  }

  function setVisible(on) {
    if (on === visible) return;
    visible = on;
    api.visible = on;
    clearTimeout(hideTimer);
    if (on) {
      layer.hidden = false;
      layout();
      void layer.offsetWidth;                 // restart the fade-in transition
      layer.classList.remove('is-fading');
    } else {
      releaseAll();
      layer.classList.add('is-fading');
      hideTimer = setTimeout(() => { if (!visible) layer.hidden = true; }, 260);
    }
  }

  // ---------------------------------------------------------------------------------------------- per-frame refresh

  function setIcon(b, name) { b.face.innerHTML = svg(ICONS[name]); }

  function requestAbilities() {
    if (abilities || abilitiesRequested) return;
    abilitiesRequested = true;
    import('../combat/abilities.js').then((m) => { if (m.ABILITIES && !abilities) abilities = m.ABILITIES; }, () => {});
  }

  function refreshClass(player) {
    const classDef = player?.classDef ?? null;
    const level = G.profile?.level ?? player?.level ?? 1;
    if (classDef === cache.classDef && level === cache.level && abilities === cache.abilitiesMap) return;
    cache.classDef = classDef; cache.level = level; cache.abilitiesMap = abilities;
    if (classDef?.abilities && !abilities) requestAbilities();

    const attackIcon = ATTACK_ICON[classDef?.id] ?? 'sword';
    if (attackIcon !== cache.attackIcon) { cache.attackIcon = attackIcon; setIcon(attack, attackIcon); }
    const block = buttons.get('block');
    const blockIcon = classDef?.id === 'elf' ? 'aim' : 'shield';
    if (blockIcon !== cache.blockIcon) {
      cache.blockIcon = blockIcon;
      setIcon(block, blockIcon);
      block.el.setAttribute('aria-label', blockIcon === 'aim' ? 'Zielen' : 'Blocken');
    }
    const accent = cssColor(classDef?.color);
    if (accent !== cache.accent) {
      cache.accent = accent;
      for (const b of abilityButtons) {
        if (accent) b.el.style.setProperty('--gp-accent', `color-mix(in srgb, ${accent} 55%, rgba(208,168,98,.8))`);
        else b.el.style.removeProperty('--gp-accent');
      }
    }

    abilityButtons.forEach((b, i) => {
      const entry = classDef?.abilities?.[i];
      const def = entry && typeof entry === 'object' ? entry : (abilities?.[entry] ?? null);
      const locked = !!def && (def.unlockLevel ?? 1) > level;
      if (def !== b.defRef) {
        b.defRef = def;
        b.face.innerHTML = def ? abilityIconMarkup(def) : svg(ICONS.star);
        b.el.setAttribute('aria-label', def?.name ?? b.def.label);
      }
      if (locked !== b.locked) { b.locked = locked; b.el.classList.toggle('is-locked', locked); }
      if (locked) b.lockText.textContent = `St. ${def.unlockLevel}`;
    });
  }

  function refreshCooldowns(player) {
    for (let i = 0; i < 3; i++) {
      const b = abilityButtons[i];
      const cd = player?.cooldowns?.[b.action];
      const left = b.locked ? 0 : (cd?.left ?? 0);
      const total = cd?.total ?? 0;
      const step = left > 0 && total > 0 ? Math.max(1, Math.ceil(clamp01(left / total) * 200)) : 0;
      if (step !== b.cdStep) {
        if (step === 0) {
          b.el.classList.remove('is-cooling');
          if (visible) b.el.classList.add('is-ready');
        } else if (b.cdStep === 0) b.el.classList.add('is-cooling');
        b.cdStep = step;
        b.cdEl.style.setProperty('--cd', (step / 200).toFixed(3));
      }
      const key = left <= 0 ? -1 : (left >= 1 ? Math.ceil(left) * 10 : Math.ceil(left * 10));
      if (key !== b.cdKey) {
        b.cdKey = key;
        b.cdText.textContent = key < 0 ? '' : (left >= 1 ? String(Math.ceil(left)) : (key / 10).toFixed(1).replace('.', ','));
      }
    }
  }

  function refresh() {
    const want = shouldShow();
    if (want !== visible) setVisible(want);
    if (!visible) return;
    if (!!G.settings?.lefty !== view.lefty) layout();

    const player = G.player;
    refreshClass(player);
    refreshCooldowns(player);

    const emberValue = clamp(G.halfling?.ember ?? 0, 0, 100);
    const emberStep = Math.round(emberValue);
    if (emberStep !== cache.emberStep) {
      cache.emberStep = emberStep;
      emberFill.style.setProperty('--fill', `${emberStep}%`);
      const full = emberStep >= 100;
      if (full !== cache.emberFull) { cache.emberFull = full; ember.el.classList.toggle('is-full', full); }
    }

    const potions = player?.potions ?? G.profile?.potions ?? 0;
    if (potions !== cache.potions) {
      cache.potions = potions;
      potionBadge.textContent = String(potions);
      potion.el.classList.toggle('is-empty', potions <= 0);
    }

    const prompt = G.ui?.interactPrompt || null;
    if (prompt !== cache.prompt) {
      cache.prompt = prompt;
      if (prompt) { interactLabel.textContent = prompt; interact.el.setAttribute('aria-label', prompt); }
      else if (interact.count > 0) { interact.count = 1; releaseButton(interact); }
      interact.el.classList.toggle('is-shown', !!prompt);
    }

    const mode = G.halfling?.mode;
    if (mode !== cache.mode) {
      cache.mode = mode;
      const command = buttons.get('command');
      setIcon(command, mode === 'hide' ? 'hide' : 'lantern');
      command.el.classList.toggle('is-active', mode === 'hide');
    }

    const locked = !!G.cam?.lockTarget;
    if (locked !== cache.locked) {
      cache.locked = locked;
      buttons.get('target').el.classList.toggle('is-active', locked);
    }
  }

  function tick() {
    if (disposed || externallyDriven) { rafId = 0; return; }
    refresh();
    rafId = requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------------------------------------- wiring

  const unsubscribe = [
    G.events.on('state:changed', () => refresh()),
    G.events.on('settings:changed', () => { if (visible) layout(); }),
    G.events.on('input:device', () => refresh()),
    G.events.on('input:reset', () => releaseAll()),
  ];
  const onResize = () => { if (visible) layout(); };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  window.visualViewport?.addEventListener('resize', onResize);

  const api = {
    /** Root element of the controls. */
    el: layer,
    visible: false,
    /** Refresh visibility and button states. Optional: the controls drive themselves until this is first called. */
    update() { externallyDriven = true; refresh(); },
    layout,
    /** Provide the ABILITIES map (id → {name, icon, unlockLevel}) for icons and lock states. */
    setAbilities(map) { abilities = map ?? null; },
    /** Put a pulse ring around the button of an input action ('move' = the stick); null removes it. */
    highlight(action) {
      hinted?.classList.remove('is-hinted');
      hinted = action === 'move' ? stickEl : buttons.get(action)?.el ?? null;
      if (!hinted) return;
      if (!hinted.querySelector('.gp-hintring')) {
        const ring = document.createElement('i');
        ring.className = 'gp-hintring';
        (hinted.querySelector('.gp-disc:not(.gp-knob)') ?? hinted).appendChild(ring);
      }
      hinted.classList.add('is-hinted');
    },
    /** SVG markup of the picture on the button of an input action, or of the gesture 'move' / 'look'. */
    icon(action) {
      if (GESTURE_ICONS[action]) return svg(GESTURE_ICONS[action]);
      return (buttons.get(action)?.face ?? interact.el).querySelector('svg, .gp-glyph')?.outerHTML ?? '';
    },
    releaseAll,
    /** Remove DOM and listeners. */
    dispose() {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      clearTimeout(hideTimer);
      releaseAll();
      for (const off of unsubscribe) off();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      layer.remove();
    },
  };

  layout();
  rafId = requestAnimationFrame(tick);
  return api;
}
