// Unified input: keyboard + mouse, touch (fed by ui/touch.js), optional gamepad and simulated input for
// tests/autopilot. Everything is folded into one per-frame action state with pressed/held/released edges,
// a move vector and camera look deltas.
//
// Conventions (see docs/ARCHITECTURE.md §5):
//   move.x  strafe right +, move.y forward +, length ≤ 1 (camera-relative movement is the player's job)
//   look.dx turn right +,  look.dy look down + (radians this frame, sensitivity and invertY applied)
import { G } from './ctx.js';
import { ACTIONS } from '../story/schema.js';
import { clamp } from './util.js';

/** Bit per input source, so one source releasing an action never cancels another one holding it. */
const SRC = { key: 1, mouse: 2, touch: 4, pad: 8, sim: 16 };
const USER_SOURCES = SRC.key | SRC.mouse | SRC.touch | SRC.pad;

const ACTION_INDEX = Object.fromEntries(ACTIONS.map((name, i) => [name, i]));

const KEY_ACTIONS = {
  Space: 'dodge', KeyQ: 'ability1', KeyE: 'ability2', KeyR: 'ability3', KeyX: 'ember', KeyH: 'potion',
  KeyF: 'interact', KeyG: 'command', Tab: 'target', Escape: 'pause', KeyP: 'pause', Enter: 'skip',
  NumpadEnter: 'skip', ShiftLeft: 'block', ShiftRight: 'block',
};
const KEY_MOVE = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
const KEY_LOOK = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const MOUSE_ACTIONS = ['attack', 'target', 'block'];   // by MouseEvent.button

/** Standard-mapping gamepad buttons → actions. */
const PAD_BUTTONS = [
  [0, 'dodge'], [1, 'interact'], [2, 'attack'], [3, 'ember'], [4, 'block'], [5, 'ability1'], [6, 'ability2'],
  [7, 'ability3'], [8, 'skip'], [9, 'pause'], [11, 'target'], [12, 'potion'], [13, 'command'],
];

const MOUSE_RAD_PER_PX = 0.0023;
const TOUCH_RAD_PER_PX = 0.0054;
const TOUCH_PITCH_SCALE = 0.72;     // vertical drags are damped: thumbs arc, and pitch needs less travel
const TOUCH_SMOOTHING = 42;         // 1/s, low-pass on touch look that conserves the total rotation
const KEY_LOOK_RATE = 2.3;          // rad/s for arrow keys
const PAD_LOOK_RATE = 2.8;          // rad/s at full stick deflection
const PAD_DEADZONE = 0.18;
const MAX_LOOK_PER_FRAME = 0.7;
const MAX_LOCK_FAILURES = 2;        // unanswered/refused pointer-lock requests before falling back to drag-look
const LOCK_RETRY_MS = 1500;         // browsers refuse to re-lock right after Esc; wait before asking again
const ESC_DEDUPE_MS = 300;          // Esc that leaves pointer lock may or may not also arrive as a key event

function detectTouchDevice() {
  if (typeof window === 'undefined') return false;
  const forced = new URLSearchParams(window.location.search).get('touch');
  if (forced === '1') return true;
  if (forced === '0') return false;
  if (typeof window.matchMedia === 'function') return window.matchMedia('(pointer: coarse)').matches;
  return (navigator.maxTouchPoints ?? 0) > 0;
}

function isTextField(el) {
  if (!el || !el.tagName) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}

/**
 * Create the unified input system.
 * @param {HTMLCanvasElement} canvas game canvas (receives mouse buttons and pointer lock)
 * @returns input object, see the contract §5 plus: heldTime, setAction, setStick, addLookPixels, simulateLook,
 *          pulse, reset, pointerLocked, device, dispose.
 */
export function createInput(canvas) {
  const n = ACTIONS.length;
  const mask = new Uint8Array(n);        // which sources currently hold each action
  const edgeDown = new Uint8Array(n);    // edges collected from DOM events since the last update()
  const edgeUp = new Uint8Array(n);
  const framePressed = new Uint8Array(n);
  const frameHeld = new Uint8Array(n);
  const frameReleased = new Uint8Array(n);
  const holdTime = new Float32Array(n);

  const keysDown = new Set();
  const keyCount = new Uint8Array(n);    // several keys may map to one action (Esc/P, both Shift keys)
  const keyMove = { up: false, down: false, left: false, right: false };
  const keyLook = { up: false, down: false, left: false, right: false };

  const stick = { x: 0, y: 0 };          // analogue touch stick
  const simMove = { x: 0, y: 0 };
  const pad = { connected: false, mx: 0, my: 0, lx: 0, ly: 0 };
  const lookAcc = { x: 0, y: 0 };        // radians, applied in full on the next update()
  const touchLook = { x: 0, y: 0 };      // radians, drained through a low-pass filter

  const forcedTouch = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('touch') : null;
  let enabled = true;
  let sens = 1;
  let invertY = false;
  let mouseButtons = 0;
  let lockFailures = 0;                  // requests since the last successful lock
  let lockRetryAt = 0;                   // performance.now() before which no new request is made
  let lockRefused = false;               // lock never worked here (sandboxed iframe): drag-look for good
  let everLocked = false;
  let releasingLock = false;
  let escKeyAt = -1e9;                   // timestamps to count "Esc leaves pointer lock" as one pause tap only
  let lockPauseAt = -1e9;
  const listeners = [];

  const input = {
    move: { x: 0, y: 0 },
    look: { dx: 0, dy: 0 },
    isTouch: detectTouchDevice(),
    /** 'keyboard' | 'touch' | 'gamepad' — the device used last (for prompts). */
    device: 'keyboard',
    pointerLocked: false,
    enabled: true,

    /** True only in the frame the action went down. */
    pressed(action) { const i = ACTION_INDEX[action]; return i !== undefined && framePressed[i] === 1; },
    /** True while the action is down. */
    held(action) { const i = ACTION_INDEX[action]; return i !== undefined && frameHeld[i] === 1; },
    /** True only in the frame the action went up. */
    released(action) { const i = ACTION_INDEX[action]; return i !== undefined && frameReleased[i] === 1; },
    /** Seconds of the current hold; after release it keeps the length of the last hold until the next press. */
    heldTime(action) { const i = ACTION_INDEX[action]; return i === undefined ? 0 : holdTime[i]; },

    /** Fold everything collected since the last frame into the per-frame state. Call first in the frame. */
    update(dt) {
      const st = G.settings;
      sens = clamp(st?.camSens ?? 1, 0.2, 3);
      invertY = !!st?.invertY;

      if (!enabled) {
        // Deliver pending releases once so nothing stays stuck in a hold state, then stay silent.
        for (let i = 0; i < n; i++) {
          frameReleased[i] = edgeUp[i]; framePressed[i] = 0; frameHeld[i] = 0; edgeUp[i] = 0; edgeDown[i] = 0;
        }
        input.move.x = input.move.y = 0;
        input.look.dx = input.look.dy = 0;
        lookAcc.x = lookAcc.y = touchLook.x = touchLook.y = 0;
        return;
      }

      pollGamepad();

      for (let i = 0; i < n; i++) {
        const p = edgeDown[i], r = edgeUp[i];
        const h = mask[i] !== 0 || p === 1;
        framePressed[i] = p; frameReleased[i] = r; frameHeld[i] = h ? 1 : 0;
        if (p) holdTime[i] = 0;
        if (h) holdTime[i] += dt;
        edgeDown[i] = 0; edgeUp[i] = 0;
      }

      let mx, my;
      if (simMove.x !== 0 || simMove.y !== 0) {
        mx = simMove.x; my = simMove.y;
      } else {
        mx = (keyMove.right ? 1 : 0) - (keyMove.left ? 1 : 0) + stick.x + pad.mx;
        my = (keyMove.up ? 1 : 0) - (keyMove.down ? 1 : 0) + stick.y + pad.my;
      }
      const len = Math.hypot(mx, my);
      if (len > 1) { mx /= len; my /= len; }
      input.move.x = mx; input.move.y = my;

      const k = 1 - Math.exp(-dt * TOUCH_SMOOTHING);
      const tx = touchLook.x * k, ty = touchLook.y * k;
      touchLook.x -= tx; touchLook.y -= ty;
      const keyX = (keyLook.right ? 1 : 0) - (keyLook.left ? 1 : 0);
      const keyY = (keyLook.down ? 1 : 0) - (keyLook.up ? 1 : 0);
      const dx = lookAcc.x + tx + (keyX * KEY_LOOK_RATE + pad.lx * PAD_LOOK_RATE) * sens * dt;
      const dy = lookAcc.y + ty + (keyY * KEY_LOOK_RATE + pad.ly * PAD_LOOK_RATE) * 0.7 * sens * dt;
      lookAcc.x = lookAcc.y = 0;
      input.look.dx = clamp(dx, -MAX_LOOK_PER_FRAME, MAX_LOOK_PER_FRAME);
      input.look.dy = clamp(invertY ? -dy : dy, -MAX_LOOK_PER_FRAME, MAX_LOOK_PER_FRAME);
    },

    /** Clear the one-frame edges and look deltas. Call last in the frame (optional: update() also rebuilds them). */
    endFrame() {
      framePressed.fill(0);
      frameReleased.fill(0);
      input.look.dx = input.look.dy = 0;
    },

    /** Enable/disable all input. Disabling releases everything that is held. */
    setEnabled(on) {
      on = !!on;
      if (on === enabled) return;
      if (!on) { releaseSources(USER_SOURCES | SRC.sim); exitPointerLock(); }
      enabled = on;
      input.enabled = on;
    },

    /** Tests/autopilot: hold or release an action (independent of real devices). */
    simulate(action, down) { setAction(action, down, SRC.sim); },
    /** Tests/autopilot: override the move vector; (0,0) hands control back to the real devices. */
    simulateMove(x, y) {
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      simMove.x = x || 0; simMove.y = y || 0;
    },
    /** Tests/autopilot: add camera rotation in radians (dx turn right +, dy look down +). */
    simulateLook(dx, dy) { if (enabled) { lookAcc.x += dx; lookAcc.y += dy; } },
    /** One-frame tap of an action (pressed and released in the same frame). */
    pulse(action) {
      const i = ACTION_INDEX[action];
      if (i === undefined || !enabled) return;
      edgeDown[i] = 1; edgeUp[i] = 1;
    },

    /** Touch controls: hold or release an action. */
    setAction(action, down) { markDevice('touch'); setAction(action, down, SRC.touch); },
    /** Touch controls: analogue stick, x right +, y forward +, length ≤ 1. */
    setStick(x, y) { stick.x = enabled ? x : 0; stick.y = enabled ? y : 0; },
    /** Touch controls: camera drag in CSS pixels (right +, down +). */
    addLookPixels(dx, dy) {
      if (!enabled) return;
      touchLook.x += dx * TOUCH_RAD_PER_PX * sens;
      touchLook.y += dy * TOUCH_RAD_PER_PX * TOUCH_PITCH_SCALE * sens;
    },

    /** Drop everything the user is holding (blur, hidden tab, state changes). Simulated input is kept. */
    reset() { releaseSources(USER_SOURCES); },

    /** Remove all DOM listeners. */
    dispose() {
      for (const off of listeners) off();
      listeners.length = 0;
      exitPointerLock();
    },
  };

  // ---------------------------------------------------------------------------------------------- state helpers

  function setBit(i, bit, on) {
    const was = mask[i] !== 0;
    if (on) mask[i] |= bit; else mask[i] &= ~bit;
    const now = mask[i] !== 0;
    if (now && !was) edgeDown[i] = 1;
    else if (!now && was) edgeUp[i] = 1;
  }

  function setAction(action, down, bit) {
    const i = ACTION_INDEX[action];
    if (i === undefined) return;
    if (down && !enabled) return;
    setBit(i, bit, !!down);
  }

  function releaseSources(bits) {
    for (let i = 0; i < n; i++) if (mask[i] & bits) setBit(i, mask[i] & bits, false);
    if (bits & SRC.key) {
      keysDown.clear(); keyCount.fill(0);
      keyMove.up = keyMove.down = keyMove.left = keyMove.right = false;
      keyLook.up = keyLook.down = keyLook.left = keyLook.right = false;
    }
    if (bits & SRC.mouse) mouseButtons = 0;
    if (bits & SRC.touch) { stick.x = stick.y = 0; touchLook.x = touchLook.y = 0; }
    if (bits & SRC.pad) pad.mx = pad.my = pad.lx = pad.ly = 0;
    if (bits & SRC.sim) simMove.x = simMove.y = 0;
    lookAcc.x = lookAcc.y = 0;
    G.events.emit('input:reset', { sources: bits });
  }

  function markDevice(device) {
    if (input.device === device) return;
    input.device = device;
    let touch = input.isTouch;
    if (device === 'touch' && forcedTouch !== '0') touch = true;
    else if (device === 'keyboard' && forcedTouch !== '1') touch = false;
    input.isTouch = touch;
    G.events.emit('input:device', { device, isTouch: touch });
  }

  // ---------------------------------------------------------------------------------------------- keyboard

  function onKeyDown(e) {
    if (!enabled || isTextField(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
    const code = e.code;
    const action = KEY_ACTIONS[code];
    const moveDir = KEY_MOVE[code];
    const lookDir = KEY_LOOK[code];
    if (!action && !moveDir && !lookDir) return;
    // Tab would move focus and Space/arrows would scroll while the world is live; menus keep native keys.
    if (G.state === 'playing' || G.state === 'cutscene' || G.state === 'dialogue') e.preventDefault();
    if (e.repeat || keysDown.has(code)) return;
    if (code === 'Escape') {
      const now = performance.now();
      if (now - lockPauseAt < ESC_DEDUPE_MS) return;
      escKeyAt = now;
    }
    keysDown.add(code);
    markDevice('keyboard');
    if (moveDir) keyMove[moveDir] = true;
    else if (lookDir) keyLook[lookDir] = true;
    else {
      const i = ACTION_INDEX[action];
      keyCount[i]++;
      setBit(i, SRC.key, true);
    }
  }

  function onKeyUp(e) {
    const code = e.code;
    if (!keysDown.delete(code)) return;
    const moveDir = KEY_MOVE[code];
    const lookDir = KEY_LOOK[code];
    if (moveDir) keyMove[moveDir] = false;
    else if (lookDir) keyLook[lookDir] = false;
    else {
      const i = ACTION_INDEX[KEY_ACTIONS[code]];
      if (keyCount[i] > 0) keyCount[i]--;
      if (keyCount[i] === 0) setBit(i, SRC.key, false);
    }
  }

  // ---------------------------------------------------------------------------------------------- mouse

  function canRequestLock() {
    return !input.isTouch && !lockRefused && !input.pointerLocked && G.state === 'playing' &&
      typeof canvas.requestPointerLock === 'function' && performance.now() >= lockRetryAt;
  }

  function requestPointerLock() {
    // Every request counts as failed until pointerlockchange confirms it (some sandboxes never answer).
    if (++lockFailures >= MAX_LOCK_FAILURES) {
      lockFailures = 0;
      if (everLocked) lockRetryAt = performance.now() + LOCK_RETRY_MS;
      else lockRefused = true;
    }
    try {
      const result = canvas.requestPointerLock();
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch (err) {
      // Refused synchronously: the drag-look fallback stays active.
    }
  }

  function exitPointerLock() {
    if (typeof document === 'undefined' || document.pointerLockElement !== canvas) return;
    releasingLock = true;
    try { document.exitPointerLock(); } catch (err) { releasingLock = false; }
  }

  function onPointerLockChange() {
    const locked = document.pointerLockElement === canvas;
    const wasLocked = input.pointerLocked;
    input.pointerLocked = locked;
    if (locked) { lockFailures = 0; lockRetryAt = 0; everLocked = true; return; }
    // The browser swallows the Esc key that leaves pointer lock: translate it into a pause tap.
    const now = performance.now();
    if (wasLocked && !releasingLock && enabled && G.state === 'playing' && document.hasFocus() &&
        now - escKeyAt > ESC_DEDUPE_MS) {
      lockPauseAt = now;
      input.pulse('pause');
    }
    releasingLock = false;
  }

  function onMouseDown(e) {
    if (!enabled) return;
    e.preventDefault();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur?.();
    markDevice('keyboard');
    if (canRequestLock()) {
      // The click that captures the mouse is not an attack.
      requestPointerLock();
      return;
    }
    mouseButtons |= 1 << e.button;
    const action = MOUSE_ACTIONS[e.button];
    if (action) setAction(action, true, SRC.mouse);
  }

  function onMouseUp(e) {
    mouseButtons &= ~(1 << e.button);
    const action = MOUSE_ACTIONS[e.button];
    if (action) setAction(action, false, SRC.mouse);
  }

  function onMouseMove(e) {
    if (!enabled) return;
    // Locked: free look. Not locked: drag-look while any mouse button is held on the canvas.
    if (!input.pointerLocked && mouseButtons === 0) return;
    lookAcc.x += (e.movementX || 0) * MOUSE_RAD_PER_PX * sens;
    lookAcc.y += (e.movementY || 0) * MOUSE_RAD_PER_PX * sens;
  }

  // ---------------------------------------------------------------------------------------------- gamepad

  function pollGamepad() {
    if (!pad.connected) return;
    let pads = null;
    try { pads = navigator.getGamepads?.(); } catch (err) { pads = null; }
    let gp = null;
    if (pads) for (let i = 0; i < pads.length; i++) if (pads[i]?.connected && pads[i].mapping === 'standard') { gp = pads[i]; break; }
    if (!gp) {
      if (pad.mx || pad.my || pad.lx || pad.ly) pad.mx = pad.my = pad.lx = pad.ly = 0;
      return;
    }
    const axis = (v) => (Math.abs(v) < PAD_DEADZONE ? 0 : (v - Math.sign(v) * PAD_DEADZONE) / (1 - PAD_DEADZONE));
    pad.mx = axis(gp.axes[0] ?? 0); pad.my = -axis(gp.axes[1] ?? 0);
    pad.lx = axis(gp.axes[2] ?? 0); pad.ly = axis(gp.axes[3] ?? 0);
    let any = pad.mx !== 0 || pad.my !== 0 || pad.lx !== 0 || pad.ly !== 0;
    for (let b = 0; b < PAD_BUTTONS.length; b++) {
      const down = !!gp.buttons[PAD_BUTTONS[b][0]]?.pressed;
      if (down) any = true;
      setBit(ACTION_INDEX[PAD_BUTTONS[b][1]], SRC.pad, down);
    }
    if (any && input.device !== 'gamepad') {
      input.device = 'gamepad';
      G.events.emit('input:device', { device: 'gamepad', isTouch: input.isTouch });
    }
  }

  // ---------------------------------------------------------------------------------------------- wiring

  function listen(target, type, fn, opts) {
    if (!target?.addEventListener) return;
    target.addEventListener(type, fn, opts);
    listeners.push(() => target.removeEventListener(type, fn, opts));
  }

  function preventDefault(e) { if (e.cancelable) e.preventDefault(); }

  function installGestureGuards() {
    // Inline styles only: styles.css belongs to the UI module.
    const cs = canvas.style;
    cs.touchAction = 'none';
    cs.userSelect = 'none';
    cs.webkitUserSelect = 'none';
    cs.webkitTouchCallout = 'none';
    cs.webkitTapHighlightColor = 'transparent';
    cs.outline = 'none';
    for (const el of [document.documentElement, document.body]) {
      if (el) el.style.overscrollBehavior = 'none';               // pull-to-refresh / rubber banding
    }
    listen(canvas, 'contextmenu', preventDefault);
    listen(canvas, 'selectstart', preventDefault);
    listen(canvas, 'dragstart', preventDefault);
    listen(canvas, 'dblclick', preventDefault);
    listen(canvas, 'touchstart', preventDefault, { passive: false });   // no double-tap zoom, no synthetic mouse
    listen(canvas, 'touchmove', preventDefault, { passive: false });
    listen(document, 'gesturestart', preventDefault, { passive: false });   // iOS pinch zoom
  }

  if (canvas && typeof window !== 'undefined') {
    installGestureGuards();
    listen(window, 'keydown', onKeyDown);
    listen(window, 'keyup', onKeyUp);
    listen(canvas, 'mousedown', onMouseDown);
    listen(window, 'mouseup', onMouseUp);
    listen(window, 'mousemove', onMouseMove);
    listen(window, 'touchstart', () => markDevice('touch'), { passive: true, capture: true });
    listen(window, 'blur', () => input.reset());
    listen(document, 'visibilitychange', () => { if (document.hidden) input.reset(); });
    listen(document, 'pointerlockchange', onPointerLockChange);
    listen(window, 'gamepadconnected', () => { pad.connected = true; });
    listen(window, 'gamepaddisconnected', () => { pad.connected = false; releaseSources(SRC.pad); });
    listeners.push(G.events.on('state:changed', ({ to } = {}) => {
      // Menus and choices need a visible cursor; a held attack must not leak into a dialogue.
      if (to !== 'playing') { exitPointerLock(); input.reset(); }
    }));
  }

  return input;
}
