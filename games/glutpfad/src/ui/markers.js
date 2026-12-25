// Objective marker: a diamond with distance, projected to the screen and clamped to the screen edge
// (with a direction arrow) while the target is off-screen. Also exports the shared world→screen projection.
import { Vector3 } from '../three.js';
import { G } from '../core/ctx.js';
import { clamp } from '../core/util.js';
import { el, icon, setText, setFlag } from './kit.js';

const _v = new Vector3();
const _s = { x: 0, y: 0, behind: false };

/**
 * Project a world position into overlay pixels using G.camera.
 * @param {{w:number,h:number}} view overlay size in CSS px
 * @param {{x:number,y:number,behind:boolean}} out receives the result (behind = point is behind the camera;
 *        x/y then point in the mirrored, i.e. correct, screen direction)
 */
export function worldToScreen(x, y, z, view, out) {
  const cam = G.camera;
  if (!cam) { out.x = view.w * 0.5; out.y = view.h * 0.5; out.behind = true; return out; }
  _v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
  const behind = _v.z > -0.05;
  _v.applyMatrix4(cam.projectionMatrix);
  const sign = behind ? -1 : 1;
  out.x = (sign * _v.x * 0.5 + 0.5) * view.w;
  out.y = (-sign * _v.y * 0.5 + 0.5) * view.h;
  out.behind = behind;
  return out;
}

const HIDE_DIST = 3.5;       // m: marker fades out when the player has arrived
const LIFT = 2.2;            // m above the ground position

/**
 * Create the objective marker inside `layer`.
 * @returns {{set:(pos:object|Array|null,label?:string)=>void, update:(view:object,visible:boolean)=>void,
 *            active:boolean, x:number, z:number}}
 */
export function createMarkers(layer) {
  const arrow = el('i', 'gp-marker__arrow', icon('right'));
  const gem = el('i', 'gp-marker__gem');
  const dist = el('span', 'gp-marker__dist');
  const label = el('span', 'gp-marker__label');
  const root = el('div', 'gp-marker', arrow, gem, el('div', 'gp-marker__text', dist, label));
  layer.append(root);

  let lastX = -1, lastY = -1, lastRot = 999, lastMeters = -1;

  const api = {
    active: false, x: 0, y: 0, z: 0,

    /** Set (or clear with null) the marker target. Accepts {x,y?,z}, a Vector3 or [x,z]; the position is copied. */
    set(pos, text) {
      if (!pos) {
        api.active = false;
        setFlag(root, 'is-on', false);
        return;
      }
      const x = Array.isArray(pos) ? pos[0] : pos.x;
      const z = Array.isArray(pos) ? pos[1] : pos.z;
      let y = Array.isArray(pos) ? undefined : pos.y;
      if (typeof y !== 'number') y = G.level?.heightAt?.(x, z) ?? 0;
      api.x = x; api.y = y; api.z = z;
      api.active = true;
      const t = text ?? '';
      setText(label, t);
      setFlag(label, 'is-on', !!t);
    },

    /**
     * Reposition the marker; `visible` is false while the HUD is hidden.
     * @param {{w:number,h:number,padL?:number,padR?:number,barks?:number}} view overlay size, optional side insets (touch
     *   controls) and height of the subtitles at the bottom
     */
    update(view, visible) {
      const show = api.active && visible && !!G.camera;
      setFlag(root, 'is-on', show);
      if (!show) return;

      const p = G.player?.pos;
      const meters = p ? Math.hypot(p.x - api.x, p.z - api.z) : 0;
      worldToScreen(api.x, api.y + LIFT, api.z, view, _s);

      // clamp to an inset rectangle (keeps clear of the objective text on top and the controls at the sides/below)
      const padL = view.padL ?? Math.min(64, view.w * 0.08), padR = view.padR ?? padL;
      const padTop = Math.min(96, view.h * 0.24), padBottom = Math.min(86, view.h * 0.2) + (view.barks ? Math.max(0, view.barks - 24) : 0);
      const cx = (padL + view.w - padR) * 0.5, cy = (padTop + view.h - padBottom) * 0.5;
      const hx = (view.w - padL - padR) * 0.5, hy = (view.h - padTop - padBottom) * 0.5;
      let dx = _s.x - cx, dy = _s.y - cy;
      if (_s.behind && Math.abs(dx) < 1 && Math.abs(dy) < 1) dy = 1;
      const scale = Math.min(hx / Math.max(Math.abs(dx), 1e-3), hy / Math.max(Math.abs(dy), 1e-3));
      // Seen by the camera: stay in its column and row as far as the frame allows. Outside: where the way there leaves it.
      const inView = !_s.behind && _s.x >= 0 && _s.x <= view.w && _s.y >= 0 && _s.y <= view.h;
      const off = !inView && (_s.behind || scale < 1);
      let x = _s.x, y = _s.y;
      if (off) { x = cx + dx * scale; y = cy + dy * scale; }
      else { x = clamp(x, cx - hx, cx + hx); y = clamp(y, cy - hy, cy + hy); }

      if (Math.abs(x - lastX) > 0.4 || Math.abs(y - lastY) > 0.4) {
        lastX = x; lastY = y;
        root.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
      }
      setFlag(root, 'is-off', off);
      if (off) {
        const rot = Math.atan2(dy, dx);
        if (Math.abs(rot - lastRot) > 0.02) {
          lastRot = rot;
          arrow.style.transform = `rotate(${rot.toFixed(2)}rad) translateX(1.5em)`;
        }
      }
      setFlag(root, 'is-near', !off && meters < HIDE_DIST);
      const m = Math.round(meters);
      if (m !== lastMeters) { lastMeters = m; setText(dist, `${m} m`); }
    },
  };
  return api;
}
