// The stage: the element (#stage) that holds canvas, UI and loading screen, and the only place that knows how it lies on
// the page. The game is always drawn in landscape. On a touch device whose page stays upright (rotation lock, an app that
// only shows portrait) the whole stage is turned clockwise by 90 degrees, so the player simply holds the device sideways:
//   picture left = page top, picture top = page right.
// When the page itself turns, the stage lies straight again. Very small frames get a stage of the smallest supported size,
// scaled down. Layout sizes (clientWidth, offsetTop, container units in styles.css) are stage pixels and need no care;
// only pointer coordinates and getBoundingClientRect() are page pixels: use toStage() and stageRect() for those.
// Installs itself on import, so that index.html can turn the loading screen before the game modules have arrived.

/** Smallest layout the UI is made for, in stage pixels: width between the side insets, and height. */
const MIN_WIDTH = 470, MIN_HEIGHT = 320;
/** Below this width between the side insets the touch HUD uses its narrow layout (#ui.is-narrow). */
const NARROW_WIDTH = 590;
/** A host app may cover the top right corner of the page with its own buttons; on a turned stage that is the left end of the top edge. */
const HOST_STRIP = 44;

const listeners = new Set();
let probe = null;

/** Current geometry. Treat as read-only. */
export const stage = {
  /** @type {HTMLElement|null} */
  el: null,
  turned: false,
  /** Stage size in stage pixels. */
  w: 1, h: 1,
  /** Page pixels per stage pixel (1, or less in very small frames). */
  scale: 1,
  /** Safe-area insets as seen in the picture, in stage pixels. */
  insets: { t: 0, r: 0, b: 0, l: 0 },
  /** True when the room between the side insets is small. */
  narrow: false,
};

/** True when a finger is the main pointer of this device (?touch=1 / ?touch=0 override it for tests). */
export function isTouchFirst() {
  if (typeof window === 'undefined') return false;
  const forced = new URLSearchParams(window.location.search).get('touch');
  if (forced === '1') return true;
  if (forced === '0') return false;
  if (typeof window.matchMedia === 'function') return window.matchMedia('(pointer: coarse)').matches;
  return (navigator.maxTouchPoints ?? 0) > 0;
}

/**
 * Page coordinates (clientX/Y) → stage pixels.
 * @param {{x:number,y:number}} [out] receives the result
 */
export function toStage(clientX, clientY, out = { x: 0, y: 0 }) {
  if (stage.turned) { out.x = clientY / stage.scale; out.y = (window.innerWidth - clientX) / stage.scale; }
  else { out.x = clientX / stage.scale; out.y = clientY / stage.scale; }
  return out;
}

/** Bounding box of an element in stage pixels: {left, top, right, bottom, width, height}. */
export function stageRect(node) {
  const r = node.getBoundingClientRect();
  const a = toStage(r.left, r.top), b = toStage(r.right, r.bottom);
  const left = Math.min(a.x, b.x), top = Math.min(a.y, b.y), right = Math.max(a.x, b.x), bottom = Math.max(a.y, b.y);
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}

/** Call `fn(stage)` after every change of size, direction or insets. @returns {() => void} unsubscribe */
export function onStageChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function update() {
  const pw = window.innerWidth, ph = window.innerHeight;
  if (!(pw > 0 && ph > 0)) return;                 // a frame that is not shown yet
  const cs = getComputedStyle(probe), px = (side) => parseFloat(cs[`padding${side}`]) || 0;
  const turned = !!stage.el && ph > pw && isTouchFirst();
  let t = px('Top'), r = px('Right'), b = px('Bottom'), l = px('Left');
  if (turned) [t, r, b, l] = [r, b, l, Math.max(t, HOST_STRIP)];
  const w = turned ? ph : pw, h = turned ? pw : ph;
  const s = stage.el ? Math.min(1, (w - l - r) / MIN_WIDTH, h / MIN_HEIGHT) : 1;

  const before = JSON.stringify([stage.turned, stage.w, stage.h, stage.scale, stage.insets]);
  Object.assign(stage, { turned, w: w / s, h: h / s, scale: s, insets: { t: t / s, r: r / s, b: b / s, l: l / s } });
  stage.narrow = (w - l - r) / s < NARROW_WIDTH;
  if (stage.el) {
    const st = stage.el.style;
    for (const side of 'trbl') st.setProperty(`--s${side}`, `${stage.insets[side]}px`);
    const plain = !turned && s === 1;
    st.width = plain ? '' : `${stage.w}px`;
    st.height = plain ? '' : `${stage.h}px`;
    // A matrix instead of rotate(): whole numbers, so every pixel of the picture meets a pixel of the page.
    st.transform = plain ? '' : turned ? `matrix(0,${s},${-s},0,${pw},0)` : `scale(${s})`;
    document.documentElement.classList.toggle('is-turned', turned);
  }
  if (JSON.stringify([turned, stage.w, stage.h, s, stage.insets]) !== before) for (const fn of listeners) fn(stage);
}

function install() {
  stage.el = document.getElementById('stage');
  probe = document.createElement('i');             // resolves the safe-area insets of the page to pixels
  probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;'
    + 'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
  document.body.append(probe);
  window.addEventListener('resize', update);
  window.addEventListener('orientationchange', update);
  window.visualViewport?.addEventListener('resize', update);
  window.matchMedia?.('(pointer: coarse)').addEventListener?.('change', update);
  // The insets may follow a moment after the size.
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(update).observe(probe, { box: 'border-box' });
  update();
}

if (typeof document !== 'undefined' && document.body) install();
