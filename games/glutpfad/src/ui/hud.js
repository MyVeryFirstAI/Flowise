// In-game HUD: party frames, objective + compass, boss bar, channel bar, ability row (desktop), lock-on reticle,
// interact prompt, hit vignette, toasts, chapter banner, level-up flourish, damage numbers and the Milo alarm.
// State is read from G every frame; the DOM is only touched when a displayed value actually changed.
import { G } from '../core/ctx.js';
import { stage } from '../core/stage.js';
import { clamp, clamp01, angleDiff, easeOutCubic } from '../core/util.js';
import {
  el, icon, iconFor, bar, setText, setFill, setFlag, miloPortrait, cssColor, isTouchDevice, currentClassId,
  heroFirstName, markup,
} from './kit.js';
import { getClasses, getAbilities, CLASS_UI, keyLabel } from './fallback.js';
import { worldToScreen } from './markers.js';

const MILO_MODES = { follow: 'Folgt dir', stay: 'Wartet', hide: 'Versteckt', task: 'Beschäftigt' };
const COMPASS_PX_PER_DEG = 2;
const COMPASS_LABELS = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
const RING_LEN = 2 * Math.PI * 15;      // circumference of the countdown ring (r = 15)
const DMG_POOL = 28;
const TOAST_POOL = 4;
const TOASTS_ON_PHONE = 2;       // more would run into the touch stick
const PHONE_HEIGHT = 440;
const HINT_DONE_TIME = 0.9;      // s a followed control hint stays visible with its check mark
const RAD2DEG = 180 / Math.PI;

const _s = { x: 0, y: 0, behind: false };

/**
 * Build the HUD inside `layer`.
 * @param {HTMLElement} layer HUD layer element
 * @param {{active:boolean,x:number,z:number}} markers objective marker (drives the compass pip)
 * @param {HTMLElement} root overlay root (#ui), receives the `is-touch` state class
 */
export function createHud(layer, markers, root) {
  // ---------------------------------------------------------------- party frames (top-left)
  const heroSigil = el('i', 'gp-hero__sigil');
  const heroLevel = el('b', 'gp-hero__level', '1');
  const heroName = el('span', 'gp-hero__name');
  const heroHpText = el('span', 'gp-hero__hp');
  const hp = bar('gp-bar--hp');
  const st = bar('gp-bar--st');
  const xp = bar('gp-bar--xp');
  const potionCount = el('b', '', '0');
  const potionChip = el('div', 'gp-chip gp-chip--potion', icon('potion'), potionCount);
  const hero = el('div', 'gp-hero',
    el('div', 'gp-hero__badge', heroSigil, heroLevel),
    el('div', 'gp-hero__main', el('div', 'gp-hero__top', heroName, heroHpText), hp.root, st.root, xp.root),
    potionChip);

  const miloMode = el('span', 'gp-milo__mode');
  const miloHp = bar('gp-bar--hp gp-bar--thin');
  const ember = bar('gp-bar--ember');
  const milo = el('div', 'gp-milo',
    el('div', 'gp-milo__portrait', miloPortrait()),
    el('div', 'gp-milo__main',
      el('div', 'gp-milo__top', el('span', 'gp-milo__name', 'Milo'), miloMode),
      miloHp.root,
      el('div', 'gp-milo__ember', icon('ember'), ember.root, el('span', 'gp-milo__glut', 'Glut'))));
  const topLeft = el('div', 'gp-hud__tl', hero, milo);

  // ---------------------------------------------------------------- compass + objective (top-centre)
  const compassTrack = el('div', 'gp-compass__track');
  for (let d = -180, i = 4; d <= 540; d += 45, i++) {
    const lab = el('span', i % 2 === 0 ? 'gp-compass__lab is-main' : 'gp-compass__lab', COMPASS_LABELS[i % 8]);
    lab.style.left = `${(d + 180) * COMPASS_PX_PER_DEG}px`;
    compassTrack.append(lab);
  }
  const compassPip = el('i', 'gp-compass__pip', icon('ember'));
  const compass = el('div', 'gp-compass', el('div', 'gp-compass__view', compassTrack), el('i', 'gp-compass__notch'), compassPip);

  const objText = el('div', 'gp-obj__text');
  const objDetail = el('div', 'gp-obj__detail');
  const objBar = bar('gp-bar--obj');
  const objective = el('div', 'gp-obj', objText, objDetail, objBar.root);

  const channelLabel = el('span', 'gp-channel__label');
  const channelPct = el('span', 'gp-channel__pct');
  const channelBar = bar('gp-bar--channel');
  const channel = el('div', 'gp-channel', el('div', 'gp-channel__top', channelLabel, channelPct), channelBar.root);

  const alarmRing = markup('<svg viewBox="0 0 36 36" class="gp-alarm__ring" aria-hidden="true">'
    + '<circle class="r-bg" cx="18" cy="18" r="15"/><circle class="r-fg" cx="18" cy="18" r="15" transform="rotate(-90 18 18)"/></svg>');
  const alarmRingFg = alarmRing.querySelector('.r-fg');
  alarmRingFg.style.strokeDasharray = RING_LEN.toFixed(2);
  const alarmSecs = el('b', 'gp-alarm__secs');
  const alarmHint = el('span', 'gp-alarm__hint');
  const reviveBar = bar('gp-bar--revive');
  const alarm = el('div', 'gp-alarm',
    el('div', 'gp-alarm__clock', alarmRing, alarmSecs),
    el('div', 'gp-alarm__body', el('strong', 'gp-alarm__title', 'Milo ist am Boden!'), alarmHint, reviveBar.root));
  alarm.setAttribute('role', 'alert');
  const bossName = el('span', 'gp-boss__name');
  const bossTitle = el('span', 'gp-boss__title');
  const bossPips = el('span', 'gp-boss__pips');
  const bossBarEl = bar('gp-bar--boss');
  const bossTicks = el('i', 'gp-boss__ticks');
  bossBarEl.root.append(bossTicks);
  const boss = el('div', 'gp-boss', el('div', 'gp-boss__top', bossName, bossPips), bossBarEl.root, bossTitle);
  const hintIcon = el('i', 'gp-hint__icon');
  const hintText = el('span', 'gp-hint__text');
  const hint = el('div', 'gp-hint', hintIcon, hintText);
  hint.setAttribute('role', 'status');
  const topCentre = el('div', 'gp-hud__tc', compass, objective, boss, channel, alarm, hint);

  // ---------------------------------------------------------------- bottom-centre stack
  const promptKey = el('kbd', 'gp-key', 'F');
  const promptText = el('span', 'gp-prompt__text');
  const prompt = el('div', 'gp-prompt', promptKey, promptText);

  const abilityRow = el('div', 'gp-abilities');
  // Lives outside the state-gated HUD root: subtitles (dialogue.js) stack on top of it in every game state.
  const bottomCentre = el('div', 'gp-hud__bc', abilityRow, prompt);

  // ---------------------------------------------------------------- floating elements
  const reticle = markup('<svg viewBox="0 0 48 48" class="gp-reticle" aria-hidden="true">'
    + '<path d="M24 4l6 6M24 4l-6 6M24 44l6-6M24 44l-6-6M4 24l6 6M4 24l6-6M44 24l-6 6M44 24l-6-6"/><circle cx="24" cy="24" r="1.6"/></svg>');
  const floats = el('div', 'gp-floats', reticle);
  const vignette = el('div', 'gp-vignette');
  const lowPulse = el('div', 'gp-lowhp');

  const hudRoot = el('div', 'gp-hud', lowPulse, vignette, floats, topLeft, topCentre);

  // ---------------------------------------------------------------- always-on overlays (not gated by game state)
  const toasts = el('div', 'gp-toasts');
  toasts.setAttribute('aria-live', 'polite');
  const bannerSub = el('div', 'gp-banner__sub');
  const bannerTitle = el('div', 'gp-banner__title');
  const banner = el('div', 'gp-banner', bannerSub, bannerTitle,
    el('div', 'gp-rule', el('i'), icon('ember'), el('i')));
  const lvlNum = el('div', 'gp-levelup__num');
  const levelup = el('div', 'gp-levelup', el('div', 'gp-levelup__rays'), el('div', 'gp-levelup__label', 'Stufe'), lvlNum,
    el('div', 'gp-levelup__sub', 'Neuer Fähigkeitspunkt'));
  layer.append(hudRoot, bottomCentre, toasts, banner, levelup);

  // ---------------------------------------------------------------- pools
  const dmgPool = [];
  for (let i = 0; i < DMG_POOL; i++) {
    const node = el('div', 'gp-dmg');
    floats.append(node);
    dmgPool.push({ node, x: 0, y: 0, z: 0, age: 0, life: 0, ox: 0, base: 1, active: false });
  }
  let dmgCursor = 0;

  const toastPool = [];
  for (let i = 0; i < TOAST_POOL; i++) {
    const ico = el('i', 'gp-toast__icon');
    const text = el('span', 'gp-toast__text');
    const node = el('div', 'gp-toast', ico, text);
    toasts.append(node);
    toastPool.push({ node, ico, text, t: 0, msg: '', iconName: '', out: false });
  }

  // ---------------------------------------------------------------- mutable HUD state
  const slots = [];                 // desktop ability row slots
  let classShown = '';
  let touch = false, touchCheck = 0;
  let hudOn = false;
  let cinematic = false;
  let lastHpInt = -1, lastLevel = -1, lastPotions = -1;
  let lastHeading = 999, lastPipX = 9999;
  let compassHalf = 0;
  let hit = 0, lastHit = -1;
  let bannerT = 0, levelT = 0;
  let bossActor = null, bossThresholds = null, bossPhaseEvent = -1, bossPhaseShown = -1, bossPipCount = 0;
  let alarmOn = false, alarmMax = 20, alarmCountsUp = false, lastRing = -1, lastSecs = -1;
  let reviveOverride = -1;
  let reticleOn = false;
  let promptValue = null;
  let channelWanted = false;
  let hintSpec = null, hintT = 0;      // running control hint: {touch, keys, action}

  // ---------------------------------------------------------------- helpers
  function rebuildClass() {
    const id = currentClassId();
    classShown = id;
    const cls = getClasses()[id];
    heroSigil.replaceChildren(icon(CLASS_UI[id]?.icon ?? 'human'));
    hero.style.setProperty('--class', cssColor(cls?.color, '#c9a45c'));
    rebuildAbilities(cls);
  }

  function rebuildAbilities(cls) {
    slots.length = 0;
    abilityRow.replaceChildren();
    const abilities = getAbilities();
    const ids = G.player?.classDef?.abilities ?? cls?.abilities ?? [];
    const keys = ['Q', 'E', 'R'];
    for (let i = 0; i < 3; i++) {
      const def = abilities[ids[i]] ?? null;
      slots.push(makeSlot(def ? iconFor(def) : icon('lock'), keys[i], def));
    }
    slots.push(makeSlot(icon('ember'), 'X', null, 'gp-slot--ember'));
    slots.push(makeSlot(icon('potion'), 'H', null, 'gp-slot--potion'));
    for (const s of slots) abilityRow.append(s.root);
  }

  function makeSlot(ico, key, def, extra = '') {
    const num = el('b', 'gp-slot__num');
    const root = el('div', extra ? `gp-slot ${extra}` : 'gp-slot', ico, el('i', 'gp-slot__cd'), num, el('kbd', 'gp-slot__key', key));
    if (def?.name) root.title = def.name;
    return { root, num, def, cd: -1 };
  }

  function setSlotCooldown(slot, frac, left) {
    const f = clamp01(frac);
    if (Math.abs(f - slot.cd) > 0.008 || (f === 0) !== (slot.cd === 0)) {
      slot.cd = f;
      slot.root.style.setProperty('--cd', f.toFixed(3));
      setFlag(slot.root, 'is-cooling', f > 0);
    }
    setText(slot.num, left > 0 ? String(Math.ceil(left)) : '');
  }

  function xpRatio(profile) {
    const prog = G.progression;
    if (typeof prog?.xpProgress === 'function') return prog.xpProgress();
    let need;
    if (typeof prog?.xpForLevel === 'function') need = prog.xpForLevel(profile.level);
    else if (typeof prog?.xpToNext === 'function') need = prog.xpToNext(profile.level);
    else need = 80 + 45 * profile.level * profile.level;
    return need > 0 ? profile.xp / need : 0;
  }

  function findBossPhases(actor) {
    return actor?.bossDef?.phases ?? actor?.def?.phases ?? G.bosses?.[actor?.bossId ?? actor?.typeId]?.phases ?? null;
  }

  /** Draw the control hint for the device in use and mark the button it is about. */
  function paintHint() {
    setFlag(hint, 'is-on', !!hintSpec);
    G.touch?.highlight?.(touch ? hintSpec?.action ?? null : null);
    if (!hintSpec) return;
    const { action } = hintSpec;
    setText(hintText, touch ? hintSpec.touch : hintSpec.keys);
    const picture = touch && action ? G.touch?.icon?.(action) : '';
    hintIcon.replaceChildren(picture ? markup(picture) : action && !touch ? el('kbd', 'gp-key', keyLabel(action)) : icon('info'));
  }

  // ---------------------------------------------------------------- per-frame sections
  function updateParty() {
    if (currentClassId() !== classShown) rebuildClass();
    const p = G.player, profile = G.profile;
    setText(heroName, p?.name?.split(' ')[0] ?? heroFirstName());
    const level = profile?.level ?? p?.level ?? 1;
    if (level !== lastLevel) { lastLevel = level; setText(heroLevel, String(level)); }
    if (p) {
      const ratio = p.hpMax > 0 ? p.hp / p.hpMax : 0;
      setFill(hp.fill, ratio); setFill(hp.lag, ratio);
      setFill(st.fill, p.staminaMax > 0 ? p.stamina / p.staminaMax : 0);
      const hpInt = Math.ceil(p.hp);
      if (hpInt !== lastHpInt) { lastHpInt = hpInt; setText(heroHpText, `${Math.max(0, hpInt)} / ${Math.round(p.hpMax)}`); }
      setFlag(lowPulse, 'is-on', p.alive !== false && ratio > 0 && ratio < 0.3);
      setFlag(hero, 'is-low', ratio < 0.3);
    }
    if (profile) setFill(xp.fill, xpRatio(profile));
    const potions = p?.potions ?? profile?.potions ?? 0;
    if (potions !== lastPotions) {
      lastPotions = potions;
      setText(potionCount, String(potions));
      setFlag(potionChip, 'is-empty', potions <= 0);
    }

    const m = G.halfling;
    if (!m) { setFlag(milo, 'is-hidden', true); return; }
    setFlag(milo, 'is-hidden', false);
    const mr = m.hpMax > 0 ? m.hp / m.hpMax : 0;
    setFill(miloHp.fill, mr); setFill(miloHp.lag, mr);
    const e = (m.ember ?? 0) / 100;
    setFill(ember.fill, e);
    setFlag(milo, 'is-full', e >= 1);
    setFlag(milo, 'is-down', !!m.downed);
    setText(miloMode, m.downed ? 'Am Boden' : (MILO_MODES[m.mode] ?? ''));
  }

  function updateAbilities(potions) {
    if (touch || slots.length === 0) return;
    const p = G.player, level = G.profile?.level ?? 1;
    for (let i = 0; i < 3; i++) {
      const s = slots[i];
      const locked = !s.def || level < (s.def.unlockLevel ?? 1);
      setFlag(s.root, 'is-locked', locked);
      const cd = p?.cooldowns?.[i === 0 ? 'ability1' : i === 1 ? 'ability2' : 'ability3'];
      if (cd && cd.total > 0 && cd.left > 0) setSlotCooldown(s, cd.left / cd.total, cd.left);
      else setSlotCooldown(s, 0, 0);
    }
    const e = G.halfling?.ember ?? 0;
    const emberSlot = slots[3];
    setFlag(emberSlot.root, 'is-ready', e >= 100);
    setSlotCooldown(emberSlot, e >= 100 ? 0 : 1 - e / 100, 0);
    const potionSlot = slots[4];
    setText(potionSlot.num, String(potions));
    setFlag(potionSlot.root, 'is-locked', potions <= 0);
  }

  function updateCompass() {
    const cam = G.camera;
    if (!cam) return;
    const e = cam.matrixWorld.elements;
    const yaw = Math.atan2(-e[8], -e[10]);
    let heading = -yaw * RAD2DEG;              // bearings grow clockwise, yaw grows to the left
    if (heading < 0) heading += 360;
    if (Math.abs(heading - lastHeading) > 0.15) {
      lastHeading = heading;
      compassTrack.style.transform = `translate3d(${(compassHalf - (heading + 180) * COMPASS_PX_PER_DEG).toFixed(1)}px,0,0)`;
    }
    setFlag(compassPip, 'is-on', markers.active);
    if (!markers.active) return;
    const p = G.player?.pos;
    const ox = p ? p.x : e[12], oz = p ? p.z : e[14];
    const diff = -angleDiff(yaw, Math.atan2(markers.x - ox, markers.z - oz)) * RAD2DEG;
    const limit = compassHalf - 8;
    const x = clamp(diff * COMPASS_PX_PER_DEG, -limit, limit);
    if (Math.abs(x - lastPipX) > 0.4) {
      lastPipX = x;
      compassPip.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
    }
    setFlag(compassPip, 'is-edge', Math.abs(diff * COMPASS_PX_PER_DEG) > limit);
  }

  function updateBoss() {
    if (!bossActor) return;
    const ratio = bossActor.hpMax > 0 ? clamp01(bossActor.hp / bossActor.hpMax) : 0;
    setFill(bossBarEl.fill, ratio); setFill(bossBarEl.lag, ratio);
    if (bossPipCount < 2) return;
    let phase = 0;
    if (bossThresholds) { for (let i = 0; i < bossThresholds.length; i++) if (ratio <= bossThresholds[i]) phase++; }
    else phase = Math.max(0, bossPhaseEvent);
    if (phase === bossPhaseShown) return;
    bossPhaseShown = phase;
    const pips = bossPips.children;
    for (let i = 0; i < pips.length; i++) {
      pips[i].classList.toggle('is-spent', i < phase);
      pips[i].classList.toggle('is-current', i === phase);
    }
  }

  function updateAlarm() {
    const m = G.halfling;
    const down = !!m?.downed && m.alive !== false && hudOn;
    if (down !== alarmOn) {
      alarmOn = down;
      setFlag(alarm, 'is-on', down);
      setFlag(channel, 'is-on', channelWanted && !down);      // the alarm carries its own revive bar
      if (down) {
        const t0 = m.downedTimer ?? 0;
        alarmCountsUp = t0 < 1;
        alarmMax = alarmCountsUp ? (m.downedMax ?? m.downedDuration ?? 20) : t0;
        lastRing = -1; lastSecs = -1;
        setText(alarmHint, touch ? 'Bleib bei ihm und halte „Benutzen“' : 'Bleib bei ihm und halte F');
      } else {
        reviveOverride = -1;
      }
    }
    if (!down) return;
    const t = m.downedTimer ?? 0;
    if (!alarmCountsUp && t > alarmMax) alarmMax = t;
    const left = clamp(alarmCountsUp ? alarmMax - t : t, 0, alarmMax);
    const frac = alarmMax > 0 ? left / alarmMax : 0;
    if (Math.abs(frac - lastRing) > 0.004) {
      lastRing = frac;
      alarmRingFg.style.strokeDashoffset = (RING_LEN * (1 - frac)).toFixed(2);
    }
    const secs = Math.ceil(left);
    if (secs !== lastSecs) { lastSecs = secs; setText(alarmSecs, String(secs)); setFlag(alarm, 'is-critical', secs <= 5); }
    const revive = reviveOverride >= 0 ? reviveOverride : (G.player?.reviveProgress ?? 0);
    setFill(reviveBar.fill, revive);
    setFlag(reviveBar.root, 'is-on', revive > 0.01);
  }

  function updateReticle(view) {
    const t = G.cam?.lockTarget;
    let on = false;
    if (t && t.alive !== false && t.pos) {
      worldToScreen(t.pos.x, t.pos.y + (t.height ?? 1.6) * 0.6, t.pos.z, view, _s);
      on = !_s.behind;
      if (on) reticle.style.transform = `translate3d(${_s.x.toFixed(1)}px,${_s.y.toFixed(1)}px,0)`;
    }
    if (on !== reticleOn) { reticleOn = on; reticle.classList.toggle('is-on', on); }
  }

  function updateDamageNumbers(dt, view) {
    for (let i = 0; i < DMG_POOL; i++) {
      const d = dmgPool[i];
      if (!d.active) continue;
      d.age += dt;
      const t = d.age / d.life;
      if (t >= 1) { d.active = false; d.node.style.opacity = '0'; continue; }
      worldToScreen(d.x, d.y, d.z, view, _s);
      if (_s.behind) { d.node.style.opacity = '0'; continue; }
      const rise = easeOutCubic(t) * view.h * 0.11;
      const pop = d.age < 0.14 ? 1 + (1 - d.age / 0.14) * 0.7 : 1;
      d.node.style.transform = `translate3d(${(_s.x + d.ox).toFixed(1)}px,${(_s.y - rise).toFixed(1)}px,0) scale(${(d.base * pop).toFixed(2)})`;
      d.node.style.opacity = t > 0.62 ? ((1 - t) / 0.38).toFixed(2) : '1';
    }
  }

  /** Cutscenes and talks have the picture to themselves: messages are hidden and wait. */
  const storyOn = () => cinematic || G.state === 'cutscene' || G.state === 'dialogue';

  function updateTimers(dt) {
    const story = storyOn();
    if (!story && held.length) for (const [text, opts] of held.splice(0)) api.toast(text, opts);
    if (!story && heldLevel !== null) { const level = heldLevel; heldLevel = null; api.levelUp(level); }
    for (let i = 0; i < TOAST_POOL; i++) {
      const t = toastPool[i];
      if (t.t <= 0 || story) continue;
      t.t -= dt;
      if (t.t <= 0) { t.msg = ''; t.out = false; t.node.classList.remove('is-on', 'is-out'); }
      else if (t.t < 0.35 && !t.out) { t.out = true; t.node.classList.add('is-out'); }
    }
    if (hintT > 0 && hudOn) { hintT -= dt; if (hintT <= 0) { hintSpec = null; paintHint(); } }
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) banner.classList.remove('is-on'); }
    if (levelT > 0 && !story) { levelT -= dt; if (levelT <= 0) levelup.classList.remove('is-on'); }
    if (hit > 0) hit = Math.max(0, hit - dt * 1.8);
    if (Math.abs(hit - lastHit) > 0.02 || (hit === 0 && lastHit !== 0)) {
      lastHit = hit;
      vignette.style.opacity = hit.toFixed(2);
    }
  }

  const held = [];              // messages that came up during a cutscene or talk
  let heldLevel = null;

  // ---------------------------------------------------------------- public HUD object
  const api = {
    root: hudRoot,
    /** Bottom-centre column; the subtitle stack is mounted here. */
    bottomStack: bottomCentre,

    /** Re-read class, abilities and input mode (call after profile/settings changes). */
    refresh() {
      touch = isTouchDevice();
      root.classList.toggle('is-touch', touch);
      rebuildClass();
      paintHint();
      compassHalf = compass.clientWidth * 0.5;
      lastHeading = 999; lastPipX = 9999;
    },

    /** Overlay size changed. */
    resize() {
      compassHalf = compass.clientWidth * 0.5;
      lastHeading = 999; lastPipX = 9999;
    },

    /** Cinematic bars hide the HUD. */
    setCinematic(on) { cinematic = !!on; },

    /**
     * Per-frame update.
     * @param {number} dt seconds (UI clock) @param {{w:number,h:number}} view overlay size
     */
    update(dt, view) {
      touchCheck -= dt;
      if (touchCheck <= 0) {
        touchCheck = 1;
        const now = isTouchDevice();
        if (now !== touch) { touch = now; root.classList.toggle('is-touch', touch); paintHint(); }
      }
      const on = G.state === 'playing' && !cinematic;
      if (on !== hudOn) {
        hudOn = on;
        hudRoot.classList.toggle('is-on', on);
        bottomCentre.classList.toggle('is-hud', on);
        if (on && compassHalf === 0) compassHalf = compass.clientWidth * 0.5;
      }
      updateTimers(dt);
      if (!on) { updateAlarm(); return; }
      updateParty();
      updateAbilities(lastPotions);
      updateCompass();
      updateBoss();
      updateAlarm();
      updateReticle(view);
      updateDamageNumbers(dt, view);
    },

    /** Objective text (top-centre). Empty text hides it; progress is optional 0..1. */
    setObjective(text, detail, progress) {
      const has = !!text;
      setFlag(objective, 'is-on', has);
      if (!has) return;
      if (objText.__t !== text) {
        setText(objText, text);
        objective.classList.remove('is-new');
        void objective.offsetWidth;
        objective.classList.add('is-new');
      }
      setText(objDetail, detail ?? '');
      setFlag(objDetail, 'is-on', !!detail);
      const hasBar = typeof progress === 'number';
      setFlag(objBar.root, 'is-on', hasBar);
      if (hasBar) setFill(objBar.fill, progress);
    },

    /**
     * Control hint card under the objective, with the picture of the button (or its key cap) and a pulse ring
     * around the button on the screen. A new hint replaces the running one; null removes it.
     * @param {{touch:string, keys:string, action?:string, dur?:number}|null} spec
     */
    hint(spec) {
      hintSpec = spec ?? null;
      hintT = spec ? spec.dur ?? 8 : 0;
      setFlag(hint, 'is-done', false);
      hint.classList.remove('is-new');
      void hint.offsetWidth;
      hint.classList.add('is-new');
      paintHint();
    },

    /** The hinted action was performed (check mark, then gone) or is no longer needed (gone at once). */
    hintDone(followed) {
      if (!hintSpec) return;
      if (!followed) { this.hint(null); return; }
      hintT = HINT_DONE_TIME;
      G.touch?.highlight?.(null);
      setFlag(hint, 'is-done', true);
      hintIcon.replaceChildren(icon('check'));
    },

    /** Channel/progress bar for timed tasks; null label hides it. opts.percent false leaves out the number. */
    progressBar(label, value, opts) {
      const has = label != null;
      channelWanted = has;
      setFlag(channel, 'is-on', has && !alarmOn);
      if (!has) return;
      setText(channelLabel, label);
      const v = clamp01(value ?? 0);
      setFill(channelBar.fill, v);
      setText(channelPct, opts?.percent === false ? '' : `${Math.round(v * 100)} %`);
    },

    /** Show the boss bar for an actor (null hides it). */
    bossBar(actor, name, title) {
      bossActor = actor ?? null;
      setFlag(boss, 'is-on', !!bossActor);
      setFlag(topCentre, 'has-boss', !!bossActor);
      if (!bossActor) return;
      setText(bossName, name ?? bossActor.name ?? '');
      const sub = title ?? bossActor.title ?? '';
      setText(bossTitle, sub);
      setFlag(bossTitle, 'is-on', !!sub);
      const phases = findBossPhases(bossActor);
      bossThresholds = null;
      bossPipCount = phases?.length ?? bossActor.phaseCount ?? 0;
      bossTicks.replaceChildren();
      if (phases) {
        bossThresholds = [];
        for (const ph of phases) {
          if (ph.hpBelow > 0 && ph.hpBelow < 1) {
            bossThresholds.push(ph.hpBelow);
            const tick = el('i');
            tick.style.left = `${(ph.hpBelow * 100).toFixed(1)}%`;
            bossTicks.append(tick);
          }
        }
        bossPipCount = bossThresholds.length + 1;
      }
      bossPips.replaceChildren();
      if (bossPipCount >= 2) for (let i = 0; i < bossPipCount; i++) bossPips.append(el('i'));
      bossPhaseEvent = -1; bossPhaseShown = -1;
      bossBarEl.fill.__v = undefined; bossBarEl.lag.__v = undefined;
      updateBoss();
    },

    /** Phase index reported by the `boss:phase` event (used when the boss has no hp thresholds). */
    setBossPhase(phase) { bossPhaseEvent = phase | 0; },

    /** Contextual interaction prompt (null hides it). */
    setInteractPrompt(text) {
      promptValue = text || null;
      setFlag(prompt, 'is-on', !!promptValue);
      setFlag(root, 'has-prompt', !!promptValue);
      if (promptValue) setText(promptText, promptValue);
    },
    get interactPrompt() { return promptValue; },

    /** Explicit revive progress 0..1 (otherwise read from G.player.reviveProgress); negative clears the override. */
    setRevive(progress) { reviveOverride = progress; },

    /** Short notification. opts: {icon?: icon name, dur?: seconds}. Re-posting the same text refreshes it. */
    toast(text, opts) {
      const msg = String(text ?? '');
      if (!msg) return;
      if (storyOn()) { if (!held.some((h) => h[0] === msg)) held.push([msg, opts]); return; }
      const dur = opts?.dur ?? 3.2;
      let slot = null;
      for (let i = 0; i < TOAST_POOL; i++) if (toastPool[i].t > 0 && toastPool[i].msg === msg) slot = toastPool[i];
      if (!slot) {
        const room = stage.narrow ? 1 : layer.clientHeight < PHONE_HEIGHT ? TOASTS_ON_PHONE : TOAST_POOL;
        for (let i = 0; i < room; i++) if (toastPool[i].t <= 0) { slot = toastPool[i]; break; }
        if (!slot) { slot = toastPool[0]; for (let i = 1; i < room; i++) if (toastPool[i].t < slot.t) slot = toastPool[i]; }
        toasts.append(slot.node);
        const iconName = opts?.icon ?? 'info';
        if (slot.iconName !== iconName) { slot.iconName = iconName; slot.ico.replaceChildren(iconFor({ icon: iconName })); }
        slot.node.dataset.kind = iconName;
        setText(slot.text, msg);
        slot.msg = msg;
        slot.node.classList.remove('is-out', 'is-on');
        void slot.node.offsetWidth;
        slot.node.classList.add('is-on');
      }
      slot.node.classList.remove('is-out');
      slot.out = false;
      slot.t = dur;
    },

    /** Chapter banner / title card. */
    banner(title, subtitle) {
      setText(bannerTitle, title ?? '');
      setText(bannerSub, subtitle ?? '');
      setFlag(bannerSub, 'is-on', !!subtitle);
      banner.classList.remove('is-on');
      void banner.offsetWidth;
      banner.classList.add('is-on');
      bannerT = 4.2;
    },

    /** Level-up flourish. */
    levelUp(level) {
      if (storyOn()) { heldLevel = level ?? G.profile?.level ?? ''; return; }
      if (levelT > 2.2) return;                       // already showing (event + direct call)
      setText(lvlNum, String(level ?? G.profile?.level ?? ''));
      levelup.classList.remove('is-on');
      void levelup.offsetWidth;
      levelup.classList.add('is-on');
      levelT = 3;
    },

    /** Red hit vignette; strength 0..1. */
    hitFlash(strength = 0.6) { hit = Math.max(hit, clamp01(strength)); },

    /**
     * Floating combat number at a world position.
     * @param {{x:number,y:number,z:number}} pos @param {number} amount
     * @param {{kind?:string, crit?:boolean, heal?:boolean, hero?:boolean, text?:string}} [opts]
     */
    damageNumber(pos, amount, opts) {
      if (G.settings?.damageNumbers === false || !pos) return;
      const d = dmgPool[dmgCursor];
      dmgCursor = (dmgCursor + 1) % DMG_POOL;
      const heal = !!opts?.heal, crit = !!opts?.crit;
      const n = Math.max(1, Math.round(Math.abs(amount || 0)));
      d.node.className = `gp-dmg k-${heal ? 'heal' : opts?.hero ? 'hero' : (opts?.kind ?? 'phys')}${crit ? ' is-crit' : ''}`;
      d.node.textContent = opts?.text ?? (heal ? `+${n}` : crit ? `${n}!` : String(n));
      d.x = pos.x; d.y = (pos.y ?? 0); d.z = pos.z;
      d.age = 0; d.life = crit ? 1.15 : 0.9;
      d.base = crit ? 1.35 : 1;
      d.ox = ((dmgCursor * 37) % 41) - 20;
      d.active = true;
    },

    /** Clear transient state (new chapter / back to title). */
    reset() {
      held.length = 0; heldLevel = null;
      for (const d of dmgPool) { d.active = false; d.node.style.opacity = '0'; }
      for (const t of toastPool) { t.t = 0; t.msg = ''; t.out = false; t.node.classList.remove('is-on', 'is-out'); }
      bannerT = 0; levelT = 0; hit = 0;
      banner.classList.remove('is-on'); levelup.classList.remove('is-on');
      this.bossBar(null); this.progressBar(null); this.setInteractPrompt(null); this.setObjective(''); this.hint(null);
      reviveOverride = -1;
    },
  };
  return api;
}
