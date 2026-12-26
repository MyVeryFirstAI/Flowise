// Automatic quality ('auto'): judges windows of frame times and steps resolution scale and quality tier. Knows nothing of
// WebGL: the renderer passes the time of every frame in and applies what comes out (tools/dev-adaptive.mjs simulates devices).
import { clamp } from '../core/util.js';

export const TIER_ORDER = ['low', 'medium', 'high'];

const WINDOW = 45, WINDOW_SLOW = 24;     // frames judged at once; far from the target a short window has to do
const SLOW_MS = 21;                      // slower than ~48 fps → reduce load
const FAST_MS = 17.6;                    // at display rate → may raise again
const FAR_MS = 28;                       // beyond this one large step replaces several small ones
const AIM_MS = 16;
export const SCALE_MIN = 0.6;
const SCALE_DOWN = 0.12, SCALE_JUMP = 0.3, SCALE_UP = 0.07;
const TIER_SCALE = 0.85;                 // scale a lower tier starts with
const HELPED = 0.94, TIER_HELPED = 0.9;  // frame time must fall below this share for a step to count as useful
const GAP_MS = 400;                      // tab switches and loading stalls say nothing about the picture
const HITCH = 2.5;                       // frames this many times longer than the median of their window are one-off hitches
const UP_WAIT = 6, UP_WAIT_MAX = 48;     // fast windows before raising (doubles after each drop)
const PROOF_MS = 9000;                   // slow again this soon after raising: the raise was a mistake …
const RETRY_MS = 300000, RETRY_MAX = 1800000;      // … and is not repeated for this long (doubles each time)
const SETTLED_MS = 45000;                // a tier that held this long is worth remembering for the next visit
const SETTLE = 30;                       // frames ignored after any change (shader compiles, reallocations)

/**
 * @param {{apply:(tier:string, scale:number)=>void, onSettled?:(tier:string)=>void}} host `apply` switches the picture,
 *   `onSettled` hears about a tier that has held for a while
 * @returns {{tier:string, scale:number, avg:number, capped:boolean, start(tier:string, ceiling:string):void, frame(ms:number):void, skip():void}}
 */
export function createAdaptive({ apply, onSettled }) {
  const ms = new Float32Array(WINDOW), sorted = new Float32Array(WINDOW);
  let count = 0, settle = 0, clock = 0;          // clock: sum of the frame times seen, so nothing depends on real time
  let slow = 0, fast = 0, upWait = UP_WAIT;
  let before = null;                             // {tier, scale, ms} before the first of the drops being checked
  let futile = 0;                                // drops in a row that did not help
  let trial = false;                             // the lower tier is being tried although less resolution did not help
  let raised = null;                             // {tier, scale, at} the setting left by the last raise
  let ban = null, banFor = RETRY_MS;             // {tier, scale, until}: this setting and all above it failed
  let cappedAt = 0, ceiling = 2, changedAt = 0, told = '';

  const index = () => TIER_ORDER.indexOf(A.tier);
  const banned = (tier, scale) => {
    if (ban && clock > ban.until) ban = null;
    if (!ban) return false;
    const d = TIER_ORDER.indexOf(tier) - TIER_ORDER.indexOf(ban.tier);
    return d > 0 || (d === 0 && scale > ban.scale - 0.001);
  };

  function set(tier, scale) {
    A.tier = tier;
    A.scale = clamp(Math.round(scale * 100) / 100, SCALE_MIN, 1);
    count = 0; settle = SETTLE; slow = 0; fast = 0; changedAt = clock;
    apply(A.tier, A.scale);
  }

  function forbid(tier, scale) {
    ban = { tier, scale, until: clock + banFor };
    banFor = Math.min(RETRY_MAX, banFor * 2);
  }

  /** Nothing helped: something else than the picture limits the rate (a cap of the system, the processor). */
  function giveUp(now) {
    const was = before;
    before = null; futile = 0; trial = false;
    cappedAt = now;
    set(was.tier, was.scale);
  }

  /** Did the last reduction help? @returns {boolean} true when the window has been dealt with */
  function review(now) {
    if (!before) return false;
    if (trial) {
      if (now >= before.ms * TIER_HELPED) { giveUp(now); return true; }
      forbid(before.tier, SCALE_MIN);            // the lower tier is what this device needs
      before = null; futile = 0; trial = false;
      if (A.scale >= TIER_SCALE) return false;
      set(A.tier, TIER_SCALE);                   // the resolution given away before was no use
      return true;
    }
    if (now < before.ms * HELPED) { before = null; futile = 0; return false; }
    if (futile < 2) return false;
    if (index() > 0) { trial = true; set(TIER_ORDER[index() - 1], A.scale); } else giveUp(now);
    return true;
  }

  function reduce(now) {
    if (raised && clock - raised.at < PROOF_MS) {        // the last raise was one too many: back, and stay there
      forbid(A.tier, A.scale);
      const back = raised;
      raised = null;
      set(back.tier, back.scale);
      return;
    }
    before ??= { tier: A.tier, scale: A.scale, ms: now };
    const jump = now > FAR_MS;
    if (A.scale > SCALE_MIN + 0.001) {
      futile += jump ? 2 : 1;
      set(A.tier, jump ? Math.max(A.scale - SCALE_JUMP, A.scale * Math.sqrt(AIM_MS / now)) : A.scale - SCALE_DOWN);
    } else if (index() > 0) {
      forbid(A.tier, SCALE_MIN);
      before = null; futile = 0;
      set(TIER_ORDER[index() - 1], TIER_SCALE);
    } else { before = null; futile = 0; }
  }

  function raise() {
    let tier = A.tier, scale = A.scale + SCALE_UP;
    if (A.scale >= 1) { tier = TIER_ORDER[index() + 1]; scale = 1; }
    if (!tier || TIER_ORDER.indexOf(tier) > ceiling || banned(tier, Math.min(1, scale))) return;
    raised = { tier: A.tier, scale: A.scale, at: clock };
    before = null; futile = 0;
    set(tier, scale);
  }

  function judge(now) {
    if (review(now)) return;
    if (cappedAt && (now < SLOW_MS - 1 || now > cappedAt * 1.25)) cappedAt = 0;
    if (now > SLOW_MS && !cappedAt) {
      fast = 0;
      if (now <= FAR_MS && ++slow < 2) return;
      upWait = Math.min(UP_WAIT_MAX, upWait * 2);
      reduce(now);
      return;
    }
    slow = 0;
    if (now <= SLOW_MS && clock - changedAt > SETTLED_MS && told !== A.tier) { told = A.tier; onSettled?.(told); }
    if (now >= FAST_MS) { fast = 0; return; }
    if (++fast >= upWait) { fast = 0; raise(); }
  }

  /** Mean of the window without one-off hitches. Based on the median, so it follows at once when every frame is slow. */
  function windowMs() {
    const part = sorted.subarray(0, count);
    part.set(ms.subarray(0, count));
    part.sort();
    const median = part[count >> 1], limit = median * HITCH;
    let sum = 0, n = 0;
    for (let i = 0; i < count && part[i] <= limit; i++) { sum += part[i]; n++; }
    return sum / n;
  }

  const A = {
    tier: 'medium', scale: 1,
    /** Smoothed frame time in ms, for display. */
    avg: 16.7,
    get capped() { return cappedAt > 0; },

    /** Begin anew with a tier; 'auto' never climbs above `top`. */
    start(tier, top) {
      ceiling = TIER_ORDER.indexOf(top);
      upWait = UP_WAIT; before = null; futile = 0; trial = false; raised = null; ban = null; banFor = RETRY_MS; cappedAt = 0; told = '';
      set(TIER_ORDER[Math.min(ceiling, TIER_ORDER.indexOf(tier))], 1);
    },

    /** One drawn frame took `t` milliseconds. */
    frame(t) {
      if (!(t > 0) || t > GAP_MS) return;
      A.avg += (t - A.avg) * 0.08;
      clock += t;
      if (settle > 0) { settle -= Math.max(1, t / 24); return; }
      ms[count++] = t;
      if (count < WINDOW_SLOW) return;
      if (count < WINDOW) {
        if (count > WINDOW_SLOW) return;
        const early = windowMs();                // far too slow: no need to wait for the full window
        if (early <= FAR_MS) return;
        count = 0; judge(early);
        return;
      }
      const now = windowMs();
      count = 0; judge(now);
    },

    /** The picture was reallocated or not drawn at full rate (menus): forget the running window. */
    skip() { count = 0; settle = Math.max(settle, SETTLE >> 1); },
  };
  return A;
}
