// Milo Distelkamm: the halfling the player protects. Follows, hides, performs story tasks, walks escort paths,
// goes down instead of dying, fills the ember meter and releases the Glutstoß. His lantern is the game's warm light.
import * as THREE from '../three.js';
import { G } from '../core/ctx.js';
import { clamp, clamp01, damp, dampAngle, angleDiff, yawOf, resolveText } from '../core/util.js';
import { HERO_NAMES } from '../story/schema.js';
import { Actor } from './actor.js';
import { Navigator, burstAt, ageThreats, threatAt } from './enemy.js';
import { hazardAt, beamAt } from './bosses.js';
import { LEVEL_SCALE } from './enemyTypes.js';

const BASE_HP = 70;
const RUN_SPEED = 5.8, WALK_SPEED = 3.4;
const FOLLOW_BACK = -0.9, FOLLOW_SIDE = 1.5;      // anchor beside and a step ahead of the hero: in view of the follow
                                                  // camera and clear of the touch buttons in the lower screen corners
const TELEPORT_DIST = 35;            // m to the hero at which he catches up in a puff of embers
const LOST_TIME = 6;                 // s without a way forward after which he does the same
const HIDE_RANGE = 28;               // m the hero may walk away before a Milo sent into cover comes after him
const THREAT_RADIUS = 14, COWER_RADIUS = 7, FLEE_RADIUS = 4.5;
const TASK_REACH = 1.9;
const DOWN_TIME = { story: 25, normal: 18, hard: 12 };
const REVIVE_HP = 0.5, REVIVE_IFRAMES = 2.5;
const REGEN_DELAY = 8, REGEN_RATE = 0.03;
const GLUT_RADIUS = 12, GLUT_HEAL = 0.35, GLUT_SLOWMO = 0.3, GLUT_SLOWMO_TIME = 0.45;
const EMBER_PER_KILL = 5, EMBER_PER_ELITE = 10, EMBER_PER_BOSS = 30, EMBER_DAMAGE = 9, EMBER_BOSS_DAMAGE = 60;
const LIGHT_COLOR = 0xffb060, LIGHT_INTENSITY = 20, LIGHT_RANGE = 18, LIGHT_DECAY = 1.05;
const DARK_BOOST = 1.9;             // the lantern carries further where little else shines
const SCENE_LIGHT = 0.5;             // calmer lantern while people talk: the camera is close and faces must not burn out
const BARK_GAP = 12;                 // s between two lines; only answers and warnings may cut in
const GRAZE = 0.35;                  // share of the damage Milo takes from blows that were meant for somebody else
const TASK_CLIPS = { ignite: 'interact', unlock: 'interact', read: 'talk', pray: 'revive', repair: 'interact' };
const DARK_PRESETS = { night: true, twilight: true, cave: true, gloom: true, blizzard: true, storm: true };

/** Is it a dark place or weather (the script may change the mood within a chapter)? */
const inTheDark = () => DARK_PRESETS[(G.script?.env ?? G.chapter?.env)?.preset] === true;

/** Announced circular attack over a point (lanes and cones are left by running, not by choosing another spot). */
function circleThreat(x, z) {
  const t = threatAt(x, z, 0.8);
  return t && t.shape === 'circle' ? t : null;
}

/** Milo's lines. Entries are strings or {elf, dwarf, human, any} variants; {hero} is the protector's first name. */
const BARKS = {
  idle: [
    'Weißt du, was ich vermisse? Kartoffelkrapfen. Mit Schnittlauch.',
    'Glühchen, du bist heute aber gesprächig.',
    'Meine Füße sagen, wir sind schon dreimal um die Welt gelaufen.',
    'Wenn das hier vorbei ist, schlafe ich eine Woche. Mindestens.',
    'Veit hat immer gesagt: Wer die Lampe trägt, trägt auch den Weg.',
    'Riechst du das? Nein? Eben. Kein einziger Herdrauch.',
    'Ich zähle Schritte, das beruhigt. Ich bin bei … ach, verzählt.',
    'Zu Hause wäre jetzt Teezeit.',
    'Die Laterne ist warm. Das ist doch schon mal etwas.',
    'Sag Bescheid, wenn ich zu viel rede. Oder lieber nicht.',
    'Mir geht ein Rezept für Brombeermus nicht aus dem Kopf.',
    'So weit war ich noch nie von der Mühle weg.',
    { elf: 'Wie alt bist du eigentlich, {hero}? Nein, sag es nicht.', dwarf: 'Erzähl noch einen Witz, {hero}. Einen kurzen.',
      human: 'Du schaust wieder so ernst, {hero}. Das macht Falten.' },
  ],
  dark: [
    'Ganz schön finster hier. Bleib bitte in der Nähe, ja?',
    'Im Dunkeln klingt alles, als hätte es Zähne.',
    'Keine Sorge, Glühchen. Ich fürchte mich für uns beide.',
    'Da hinten hat sich etwas bewegt. Oder ich. Hoffentlich ich.',
    'Solange sie brennt, sehen wir wenigstens, wovor wir weglaufen.',
  ],
  fightStart: [
    'Da kommen sie! Ich … ich halte die Laterne!',
    'Oh nein. Oh nein, oh nein.',
    'Ich bleibe hinter dir. Weit hinter dir!',
    'Pass auf dich auf, {hero}!',
    'Nicht schon wieder …',
  ],
  afterFight: [
    'Sind … sind alle weg? Gut. Sehr gut.',
    'Ich habe kaum gezittert. Fast gar nicht.',
    'Du warst großartig. Ich war … anwesend.',
    'Puh. Mein Herz klopft bis in die Zehen.',
    'Weiter, bevor noch mehr von denen kommen.',
    'Die Glut ist noch da. Wir auch. Das zählt.',
  ],
  praise: [
    { elf: 'Dieser Schuss! Ich habe ihn kaum gesehen.', dwarf: 'Das hat gescheppert bis nach Distelgrund!', human: 'Feuer, das gehorcht. Das gefällt Glühchen.' },
    { elf: 'Du triffst, bevor ich überhaupt erschrecke, {hero}.', dwarf: 'Dein Schild ist mein neuer Lieblingsplatz.', human: 'Eine saubere Klinge, {hero}. Sehr sauber.' },
    { elf: 'So leise und schon vorbei. Unheimlich. Gut unheimlich.', dwarf: 'Bei Amboss und … wie sagst du immer, {hero}?',
      human: 'Blitz und Stahl – ich bleibe trotzdem hier hinten.' },
    'Gut gemacht!',
    'Den sind wir los.',
    'Einer weniger. Ich zähle mit.',
    'So macht man das!',
  ],
  lowHp: [
    'Au! Das war mein guter Arm!',
    'Hilfe! Die meinen mich!',
    'Ich kann nicht mehr lange …',
    '{hero}! Hierher, bitte!',
  ],
  heroLow: [
    'Du blutest! Trink etwas, schnell!',
    'Halt durch, {hero}. Bitte halt durch.',
    'Nimm einen Trank, ich passe auf. Irgendwie.',
    'Nicht umfallen. Wer trägt mich sonst nach Hause?',
  ],
  downed: [
    'Die Laterne … lass sie nicht ausgehen …',
    'Mir ist … so kalt …',
    '{hero} … ich kann nicht …',
  ],
  revived: [
    'Danke. Ich dachte schon, das war es.',
    'Ich stehe. Ich stehe wieder. Glühchen auch.',
    'Uff. Nie wieder. Bis zum nächsten Mal.',
  ],
  emberFull: [
    'Die Glut! Sie will hinaus – sag, wann!',
    'Glühchen brennt lichterloh. Jetzt wäre gut!',
    'Ich spüre sie bis in die Fingerspitzen. Sag das Wort!',
  ],
  glut: [
    'Zurück ins Dunkel mit euch!',
    'Jetzt, Glühchen! Leuchte!',
    'Für Distelgrund!',
  ],
  hide: [
    'Ich mache mich klein. Darin bin ich gut.',
    'Verstecken? Endlich etwas, das ich kann.',
    'Ich bin gar nicht da.',
  ],
  follow: [
    'Ich komme! Warte auf mich.',
    'Dicht hinter dir.',
    'Schon unterwegs.',
  ],
  busy: ['Gleich! Ich bin noch nicht fertig.', 'Einen Augenblick noch!'],
  task_ignite: ['Gib mir einen Moment. Altes Holz will überredet werden.', 'Komm schon, Glühchen. Nur ein Funke.'],
  task_unlock: ['Ein Schloss. Veit hat mir das eine oder andere gezeigt.'],
  task_read: ['Die Schrift ist alt. Ich brauche etwas Zeit.'],
  task_pray: ['Pst. Ich muss erst freundlich fragen.'],
  task_repair: ['Das kriege ich hin. Halt sie mir bloß vom Leib!'],
  taskDone: [
    'Geschafft!',
    'Fertig. Und alle Finger sind noch dran.',
    'Na also. Geht doch.',
  ],
  taskHit: ['Au! So kann ich nicht arbeiten!', 'Halt sie fern, bitte!'],
  warnBehind: ['Hinter dir!', 'Pass auf, dein Rücken!', 'Achtung, von hinten!'],
  pebble: ['He, du da! Hier drüben!', 'Nimm das, du Scheusal!', 'Lass {hero} in Ruhe!'],
  catchUp: [
    'Warte! Meine Beine sind kürzer als deine.',
    'Nicht so schnell! Ich trage hier das Wichtigste.',
    'Da bin ich wieder. Lauf nicht ohne mich.',
  ],
  escortWait: [
    'Da vorne sind welche. Ich gehe keinen Schritt weiter.',
    'Erst wenn die weg sind!',
    'Ich warte hier. Ganz klein und ganz still.',
  ],
  light: ['Zu mir! Ins Licht!', 'Hierher, {hero}! Bei der Laterne bist du sicher!'],
  boss: ['Das schaffen wir. Sag mir, dass wir das schaffen.', 'Nicht hinsehen, Glühchen. Ich sehe auch nicht hin.'],
  seen_wicht: ['Fahlwichte! Klein, aber sie beißen.'],
  seen_wicht_speer: ['Der da wirft Speere – duck dich!'],
  seen_wicht_schamane: ['Der mit den Knochen ruft die anderen. Den zuerst!'],
  seen_fahlwolf: ['Wölfe … die Augen leuchten ganz falsch.'],
  seen_moorkriecher: ['Etwas kriecht da aus dem Schlamm!'],
  seen_schrat: ['Ist das ein Baum? Bäume schlagen nicht zu!'],
  seen_irrlicht: ['Geh den Lichtern nicht nach. Die platzen!'],
  seen_raeuber: ['Das sind ja Menschen. Hungrige Menschen.'],
  seen_raeuber_schuetze: ['Armbrüste! Bleib in Bewegung!'],
  seen_raeuber_schlaeger: ['Der hat Arme wie Mühlbalken.'],
  seen_russling: ['Die glühen ja! Fass die bloß nicht an.'],
  seen_steinling: ['Der Fels hat sich bewegt. Der Fels hat Fäuste!'],
  seen_harpyie: ['Über uns! Sie kommen von oben!'],
  seen_frostgaenger: ['Mir friert der Atem, wenn der mich ansieht.'],
  seen_eisbrut: ['Kleine Eisbiester. Sie knirschen beim Laufen.'],
  seen_aschenritter: ['Die Rüstung ist leer. Und trotzdem läuft sie.'],
  seen_aschenschuetze: ['Asche auf der Sehne – in Deckung!'],
  seen_aschenmagier: ['Der wirft mit Feuer, das nicht wärmt.'],
  seen_schattenalb: ['Da war eben noch jemand. Wo ist er hin?'],
  seen_daemmergarde: ['Vhars Garde. Die weichen nicht.'],
};

/** Number of distinct bark lines (for tests). */
export const BARK_COUNT = Object.values(BARKS).reduce((n, list) => n + list.length, 0);

const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
const glutOpts = { amount: 0, kind: 'light', knockback: 7, stagger: 0, canBlock: false, raw: true };
const pebbleOpts = { kind: 'rock', from: null, dir: null, target: null, speed: 17, gravity: 7, damage: 1, faction: 'hero', source: null,
  scale: 0.35, radius: 0.22, lead: 0.7, stagger: 4, onHit: null };

/** Milo. Create through createHalfling(x, z). */
export class Halfling extends Actor {
  /** @param {number} x @param {number} z @param {{yaw?:number, visual?:object}} [o] */
  constructor(x, z, o = {}) {
    super({
      id: 'milo', typeId: 'halfling', name: 'Milo Distelkamm', faction: 'hero', isHalfling: true, model: o.visual ? undefined : 'halfling',
      visual: o.visual, x, z, yaw: o.yaw, hp: BASE_HP, stats: { atk: 4, def: 4, speed: RUN_SPEED, poise: 14 }, mass: 0.05,
      autoRemove: false, hitSfx: 'hit_flesh',
    });
    this.deathless = true;                 // he goes down instead of dying
    /** 'follow' | 'stay' | 'hide' | 'task' */
    this.mode = 'follow';
    /** True while he lies on the ground and waits for help. */
    this.downed = false;
    /** Seconds left until the chapter fails while downed. */
    this.downedTimer = 0;
    this.downedMax = DOWN_TIME.normal;
    /** Ember meter 0..100. */
    this.ember = 0;
    /** Script-controlled brightness of the lantern (1 = normal, lower in the Fahle Öde). */
    this.lightLevel = 1;
    /** This object handles the `command` input action (toggle follow / hide) itself. */
    this.handlesCommand = true;

    this.nav = new Navigator(this);
    this.job = null;                       // {kind:'channel'|'walk', …}
    this.hold = { x, z };                  // where 'stay' keeps him
    this.cover = null; this._coverT = 0; this._settled = false;
    this.threat = { n: 0, near: null, nearD: Infinity, cx: 0, cz: 0 };
    this.wx = 0; this.wz = 0; this.mvx = 0; this.mvz = 0;
    this.side = 1; this._sideT = 0; this._followYaw = this.yaw; this._moving = false; this._cower = false;
    this._lostT = 0; this._lastHeroD = 0;
    this._sentToHide = false;              // hides on the player's order (not the story's)
    this._scanT = 0; this._clock = 0; this._hurtT = 99; this._hitT = 0; this._regenT = 0; this._actT = 0;
    this._idleT = 30 + Math.random() * 20; this._calmT = 0;
    this._pebbleT = 6; this._throw = { t: 0, target: null };
    this._slow = 0; this._failed = false; this._clip = null; this._lightK = 1; this._sceneK = 0; this._emberInt = 0; this._darkK = inTheDark() ? DARK_BOOST : 1;
    this._barkAt = {}; this._barkLast = {}; this._barkFree = 0; this._seen = new Set();
    this._prev = this.pos.clone();
    this._onPebbleHit = (t) => t.distract?.(this, 1.3);

    /** The lantern: the signature warm light of the game. */
    this.light = new THREE.PointLight(LIGHT_COLOR, LIGHT_INTENSITY, LIGHT_RANGE, LIGHT_DECAY);
    this.light.castShadow = false;
    const socket = this.sockets?.lantern;
    if (socket) socket.add(this.light);
    else { this.light.position.set(0.25, 0.75, 0.2); this.group.add(this.light); }

    this.refreshLevel();
    const ev = G.events;
    this._offs = [
      ev.on('actor:damaged', (e) => this._onAnyDamage(e)),
      ev.on('actor:died', (e) => this._onAnyDeath(e)),
      ev.on('combat:start', () => { this._calmT = 0; this._bark('fightStart', 30); }),
      ev.on('combat:end', () => { if (!this.downed) this._bark((G.player?.hp01 ?? 1) < 0.35 ? 'heroLow' : 'afterFight', 22); }),
      ev.on('chapter:loaded', () => this.refreshLevel()),
      ev.on('boss:start', () => this._bark('boss', 60)),
    ];
  }

  /** True while he crouches in cover: enemies ignore him unless they stand next to him. */
  get hidden() { return this.mode === 'hide' && this._settled && !this.downed; }

  /** Radius (m) of the circle around Milo that counts as "in the lantern's light". */
  get lightRadius() { return this.downed ? 0 : (5.5 + 2.5 * this.ember / 100) * clamp01(this.lightLevel); }

  /** Scale his hit points to the chapter's enemy level (called on creation and on chapter:loaded). */
  refreshLevel() {
    const lvl = Math.max(1, G.chapter?.enemyLevel ?? 1);
    const max = Math.round(BASE_HP * Math.pow(LEVEL_SCALE.hp, lvl - 1));
    const ratio = this.hpMax > 0 ? this.hp / this.hpMax : 1;
    this.level = lvl;
    this.hpMax = max;
    if (!this.downed) this.hp = Math.max(1, max * ratio);
  }

  // ───────────────────────────── orders ─────────────────────────────

  /**
   * Change what Milo does. Cancels a running task or escort walk (their promises resolve false).
   * @param {'follow'|'stay'|'hide'} mode @param {{x:number,z:number}} [pos] where to stay / around which spot to hide
   */
  setMode(mode, pos) {
    if (mode !== 'follow' && mode !== 'stay' && mode !== 'hide') return;
    this._endJob(false);
    this.mode = mode;
    this._settled = false; this.cover = null; this._moving = false; this._cower = false; this._sentToHide = false;
    if (mode === 'stay') { this.hold.x = pos?.x ?? this.pos.x; this.hold.z = pos?.z ?? this.pos.z; }
    if (mode === 'hide') this._pickCover(pos ?? this.pos);
  }

  /**
   * Walk to a spot and work there (ignite, unlock, read, pray, repair). Hits interrupt the work briefly.
   * Emits halfling:channel {task, progress} while working.
   * @param {string} task one of MILO_TASKS @param {{x:number,z:number}} pos @param {number} duration seconds of work
   * @returns {Promise<boolean>} true when finished, false when cancelled (setMode, cancelTask, downed)
   */
  startTask(task, pos, duration) {
    this._endJob(false);
    if (this.downed) return Promise.resolve(false);
    this.mode = 'task';
    this._settled = false; this._cower = false;
    return new Promise((resolve) => {
      this.job = { kind: 'channel', task, x: pos?.x ?? this.pos.x, z: pos?.z ?? this.pos.z, dur: Math.max(0.1, duration ?? 5), t: 0,
        arrived: false, emitT: 0, fxT: 0, best: Infinity, stallT: 0, resolve };
    });
  }

  /** Abort the running task or escort walk. Milo stays where he is. */
  cancelTask() {
    if (!this.job) return;
    this._endJob(false);
    this._stayHere();
  }

  /**
   * Walk along points on his own (escort). He stops and cowers while enemies are within 7 m.
   * @param {{x:number,z:number}[]} points @param {number} [speed=1.7] m/s
   * @returns {Promise<boolean>} true at the last point, false when cancelled
   */
  walkPath(points, speed = 1.7) {
    this._endJob(false);
    if (this.downed || !points?.length) return Promise.resolve(false);
    this.mode = 'task';
    this._settled = false;
    return new Promise((resolve) => {
      this.job = { kind: 'walk', pts: points.map((p) => ({ x: p.x, z: p.z })), i: 0, speed: clamp(speed, 0.5, RUN_SPEED), best: Infinity,
        stallT: 0, resolve };
    });
  }

  _stayHere() {
    this.mode = 'stay';
    this.hold.x = this.pos.x; this.hold.z = this.pos.z;
  }

  _endJob(ok) {
    const j = this.job;
    if (!j) return;
    this.job = null;
    this._cower = false;
    j.resolve(ok);
  }

  // Player command: toggle between following and hiding (not while the story keeps him busy).
  _toggleCommand() {
    if (this.downed) return;
    if (this.mode === 'task') { this._bark('busy', 4, true); return; }
    if (this.mode === 'hide') { this.setMode('follow'); this._bark('follow', 2, true); }
    else { this.setMode('hide'); this._sentToHide = true; this._bark('hide', 2, true); }
    G.audio?.playSfx?.('ui_click', { vol: 0.5 });
  }

  // ───────────────────────────── barks ─────────────────────────────

  /**
   * Say a line right now (subtitle bark). Dialogue and cutscenes are never talked over.
   * @param {string|object} text @param {boolean} [small] a passing remark that gives way to lines of the story
   */
  say(text, small = false) {
    if (G.state === 'dialogue' || G.state === 'cutscene') return;
    const cls = G.profile?.classId ?? G.player?.classId;
    G.ui?.bark?.({ who: 'milo', text: resolveText(text, cls, HERO_NAMES[cls] ?? ''), small });
    this._barkFree = this._clock + BARK_GAP;
  }

  /** A boss darkens the arena: Milo calls his protector into the lantern's light. @returns {boolean} whether he spoke */
  callToLight() { return this._bark('light', 6, true); }

  // A line of a category, at most every `cooldown` seconds, never two barks close together unless forced.
  _bark(cat, cooldown = 15, force = false) {
    const list = BARKS[cat];
    if (!list || G.state === 'dialogue' || G.state === 'cutscene') return false;
    if (this._clock < (this._barkAt[cat] ?? 0) || (!force && this._clock < this._barkFree)) return false;
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === this._barkLast[cat]) i = (i + 1) % list.length;
    this._barkLast[cat] = i;
    this._barkAt[cat] = this._clock + cooldown;
    this.say(list[i], !force);
    return true;
  }

  // ───────────────────────────── ember and Glutstoß ─────────────────────────────

  /** Fill (or drain) the ember meter. Emits ember:changed when the whole number changes. */
  addEmber(n) {
    const before = this.ember;
    this.ember = clamp(before + n, 0, 100);
    const whole = Math.floor(this.ember);
    if (whole === this._emberInt) return;
    this._emberInt = whole;
    G.events.emit('ember:changed', { value: this.ember });
    if (before < 100 && this.ember >= 100) {
      this._bark('emberFull', 8, true);
      G.audio?.playSfx?.('beacon_ignite', { pos: this.pos, vol: 0.5 });
    }
  }

  /**
   * Glutstoß: a nova of hearth-light around Milo. Hurts and staggers every enemy in reach (Fahle most of all),
   * heals the party, slows time for a beat and empties the meter.
   * @returns {boolean} false when the meter is not full or Milo is down
   */
  glutstoss() {
    if (this.ember < 100 || this.downed || !this.alive) return false;
    const combat = G.combat;
    const base = 30 * Math.pow(LEVEL_SCALE.hp, this.level - 1);
    const foes = combat?.targetsInRange(this.pos, GLUT_RADIUS, 'hero') ?? [];
    for (let i = 0; i < foes.length; i++) {
      const t = foes[i];
      const share = t.isBoss ? 0.1 : t.def?.fahl === false ? 0.25 : 0.45;
      glutOpts.amount = Math.max(base, t.hpMax * share);
      glutOpts.stagger = t.isBoss ? t.stats.poise * 0.7 : 0;
      combat.damage(this, t, glutOpts);
      if (t.alive && !t.isBoss) t.stagger(1.4);
    }
    const hero = G.player;
    if (hero?.alive) hero.heal(hero.hpMax * GLUT_HEAL);
    this.heal(this.hpMax * GLUT_HEAL);
    this.ember = 0;
    this.addEmber(0);

    const fx = G.fx;
    tmpA.set(this.pos.x, this.pos.y + 0.15, this.pos.z);
    fx?.ring?.(tmpA, { r0: 0.6, r1: GLUT_RADIUS, dur: 0.6, color: 0xffc46a });
    fx?.ring?.(tmpA, { r0: 0.3, r1: GLUT_RADIUS * 0.6, dur: 0.85, color: 0xfff0c0 });
    tmpA.y = this.pos.y + 0.9;
    fx?.burst?.('ember', tmpA, { count: 60, scale: 2.4 });
    fx?.burst?.('light', tmpA, { count: 30, scale: 2 });
    fx?.light?.(tmpA, { color: 0xffc070, intensity: 60, dist: 30, dur: 0.9 });
    fx?.flash?.(0xffd9a0, 0.35);
    G.audio?.playSfx?.('ember_burst', { pos: this.pos });
    G.cam?.shake?.(0.5, 0.5);
    if (G.timeScale >= 0.5) { G.timeScale = GLUT_SLOWMO; this._slow = GLUT_SLOWMO_TIME; }
    this.anim?.play('cheer', { fade: 0.1, loop: false, restart: true, speed: 1.5 });
    this._actT = 1; this._clip = null;
    this._bark('glut', 5);
    return true;
  }

  _onAnyDamage(e) {
    const t = e.target;
    if (!t || e.dot || !(e.amount > 0) || this.downed) return;
    if (e.source === G.player && t.faction === 'enemy') {
      const gain = G.player?.derived?.emberGain ?? 1;
      this.addEmber((e.amount / Math.max(1, t.hpMax)) * (t.isBoss ? EMBER_BOSS_DAMAGE : EMBER_DAMAGE) * gain);
    }
  }

  _onAnyDeath(e) {
    const a = e.actor;
    if (!a || a.faction !== 'enemy' || a.dissolved || this.downed) return;
    const byHero = e.killer === G.player;
    if (!byHero && this.distanceTo(a) > 20) return;
    const gain = G.player?.derived?.emberGain ?? 1;
    this.addEmber((a.isBoss ? EMBER_PER_BOSS : a.elite ? EMBER_PER_ELITE : a.noReward ? 2 : EMBER_PER_KILL) * gain);
    if (byHero && Math.random() < 0.3) this._bark('praise', 28);
  }

  // ───────────────────────────── downed / revive ─────────────────────────────

  /** Shock waves, pools and stray blows of an enemy that fights somebody else only graze Milo. */
  modifyIncoming(info, source) {
    if (source?.faction === 'enemy' && (source.act?.target ?? source.target) !== this) info.amount *= GRAZE;
  }

  onDamaged(info, dealt) {
    if (dealt <= 0) return;
    this._hurtT = 0;
    if (this.hp <= 1.001 && !this.downed) { this._goDown(); return; }
    if (!info.dot) {
      this._hitT = 1.2;
      if (this.job?.kind === 'channel' && this.job.arrived) this._bark('taskHit', 10);
      else if (this.hp < this.hpMax * 0.4) this._bark('lowHp', 18);
    }
  }

  _goDown() {
    this.downed = true;
    this.downedMax = DOWN_TIME[G.profile?.difficulty] ?? DOWN_TIME.normal;
    this.downedTimer = this.downedMax;
    this.invulnerable = true;
    this.superArmor = true;                // nothing may stagger him out of the downed pose
    this.state = 'down';
    this.statuses.clear();
    this.staggerT = 0;
    this._failed = false;
    this._endJob(false);
    this.wx = 0; this.wz = 0; this.mvx = 0; this.mvz = 0;
    this.anim?.play('down', { fade: 0.25, loop: true });
    this._clip = 'down';
    burstAt(this, 'ember', 14, 1);
    G.events.emit('halfling:downed', { actor: this, timer: this.downedTimer });
    this._bark('downed', 3, true);
  }

  /** Help Milo up: half his hit points, a moment of invulnerability. Emits halfling:revived. */
  revive() {
    if (!this.downed) return;
    this.downed = false;
    this.invulnerable = false;
    this.superArmor = false;
    this.hp = Math.max(this.hp, this.hpMax * REVIVE_HP);
    this.setIFrames(REVIVE_IFRAMES);
    this.state = 'idle';
    this._hurtT = 0; this._clip = null; this._failed = false;
    G.events.emit('halfling:revived', { actor: this });
    this._bark('revived', 3, true);
  }

  // ───────────────────────────── frame ─────────────────────────────

  update(dt) {
    this._clock += dt;
    this._tickSlowMo(dt);
    // The story may place Milo directly (teleports, anti-softlock): forget paths and cloth motion.
    if (this._prev.distanceToSquared(this.pos) > 9) { this.nav.reset(); this.rig?.resetMotion?.(); this._moving = false; this.cover = null; this._settled = false; }

    ageThreats(dt);
    if (this.downed) {
      if (G.state === 'playing') this.downedTimer -= dt;          // nobody can help him up during a cutscene
      if (this.downedTimer <= 0 && !this._failed) { this._failed = true; this.downedTimer = 0; G.game?.failChapter?.('milo'); }
    } else {
      if (G.state === 'playing' && G.input?.pressed?.('command')) this._toggleCommand();
      this._scan(dt);
      this._timers(dt);
      if (!this.canAct) { this.wx = 0; this.wz = 0; }
      else if (this._evade(dt)) { /* running out of an announced attack */ }
      else if (this.job) this._updateJob(dt);
      else if (this.mode === 'follow') this._updateFollow(dt);
      else if (this.mode === 'hide') this._updateHide(dt);
      else this._updateStay(dt);
      this._help(dt);
      this._move(dt);
      this._musings(dt);
    }
    this._animate();
    this._updateLantern(dt);
    super.update(dt);
    this._prev.copy(this.pos);
  }

  _tickSlowMo(dt) {
    if (this._slow <= 0) return;
    this._slow -= dt / (G.timeScale > 1e-3 ? G.timeScale : 1);
    if (this._slow <= 0 && G.timeScale === GLUT_SLOWMO) G.timeScale = 1;
  }

  _timers(dt) {
    this._hurtT += dt;
    if (this._hitT > 0) this._hitT -= dt;
    if (this._actT > 0) this._actT -= dt;
    if (this._coverT > 0) this._coverT -= dt;
    if (this._hurtT > REGEN_DELAY && this.hp < this.hpMax) {
      this._regenT += dt;
      if (this._regenT >= 0.5) { this._regenT = 0; this.heal(this.hpMax * REGEN_RATE * 0.5); }
    }
    const th = this._throw;
    if (th.t > 0 && (th.t -= dt) <= 0) this._releasePebble();
  }

  // Who threatens Milo: count, nearest enemy and the centre of the hunting enemies around him.
  _scan(dt) {
    this._scanT -= dt;
    if (this._scanT > 0) return;
    this._scanT = 0.2;
    const th = this.threat, list = G.enemies, p = this.pos;
    let n = 0, near = null, nearD = Infinity, cx = 0, cz = 0, w = 0;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.faction !== 'enemy') continue;
      const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
      if (d > THREAT_RADIUS || (e.aggro === 'idle' && d > 6)) continue;
      n++;
      const k = 1 / (1 + d);
      cx += e.pos.x * k; cz += e.pos.z * k; w += k;
      if (d < nearD) { nearD = d; near = e; }
    }
    th.n = n; th.near = near; th.nearD = nearD;
    if (w > 0) { th.cx = cx / w; th.cz = cz / w; }
    if (near && !this._seen.has(near.typeId)) {
      this._seen.add(near.typeId);
      if (!near.isBoss) this._bark(`seen_${near.typeId}`, 9999);
    }
    const hero = G.player;
    if (hero?.alive && hero.hp < hero.hpMax * 0.3 && n > 0) this._bark('heroLow', 30);
  }

  // ───────────────────────────── behaviours ─────────────────────────────

  _go(x, z, speed, dt) {
    const d = this.nav.steer(x, z, dt);
    this.wx = this.nav.dx * speed; this.wz = this.nav.dz * speed;
    return d;
  }

  _halt() { this.wx = 0; this.wz = 0; }

  // Get out of an area an enemy has marked for its next attack (not while he works on a task: that is the player's job).
  _evade(dt) {
    if (this.job?.kind === 'channel' && this.job.arrived) return false;
    const p = this.pos, th = threatAt(p.x, p.z, this.radius + 0.5), beam = th ? null : beamAt(p.x, p.z, 1.2);
    if (!th && !beam) return false;
    let ex, ez;
    if (beam) { ex = beam.nx; ez = beam.nz; } else if (th.shape === 'line') {                             // sideways out of the lane
      const fx = Math.sin(th.yaw), fz = Math.cos(th.yaw), side = (p.x - th.x) * fz - (p.z - th.z) * fx >= 0 ? 1 : -1;
      ex = fz * side; ez = -fx * side;
    } else {
      ex = p.x - th.x; ez = p.z - th.z;
      const l = Math.hypot(ex, ez);
      if (l > 0.2) { ex /= l; ez /= l; } else { ex = Math.sin(this.yaw + 2.2); ez = Math.cos(this.yaw + 2.2); }
    }
    const L = G.level;
    const free = (x, z) => !L?.isWalkable || L.isWalkable(p.x + x * 1.5, p.z + z * 1.5, this.radius);
    if (!free(ex, ez)) {                                   // a wall in the way: along it, or back through
      if (free(ez, -ex)) [ex, ez] = [ez, -ex]; else if (free(-ez, ex)) [ex, ez] = [-ez, ex]; else { ex = -ex; ez = -ez; }
    }
    this.wx = ex * RUN_SPEED; this.wz = ez * RUN_SPEED;
    this._moving = true; this._settled = false;
    return true;
  }

  // Follow: a spot behind and beside the hero. In a fight: the far side of the hero, away from the enemies.
  _updateFollow(dt) {
    const hero = G.player;
    if (!hero) { this._halt(); return; }
    const hp = hero.pos, th = this.threat, p = this.pos;
    const dHero = this.distanceTo(hero);
    const lost = dHero > 3 && (this.nav.blocked || (dHero > 9 && dHero >= this._lastHeroD - 0.01));
    if (lost) this._lostT += dt; else this._lostT = Math.max(0, this._lostT - 2 * dt);
    this._lastHeroD = dHero;
    if (dHero > TELEPORT_DIST || this._lostT > LOST_TIME) { this._catchUp(hero); return; }

    const heroSpeed = Math.hypot(hero.vel.x, hero.vel.z);
    let ax, az;
    const fight = th.n > 0;
    if (fight) {
      let dx = hp.x - th.cx, dz = hp.z - th.cz;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      ax = hp.x + dx * 3.4; az = hp.z + dz * 3.4;
      if (th.near && th.nearD < FLEE_RADIUS) {            // something is too close: back away from it
        const fx = p.x - th.near.pos.x, fz = p.z - th.near.pos.z, fl = Math.hypot(fx, fz) || 1;
        ax = ax * 0.5 + (p.x + (fx / fl) * 4) * 0.5; az = az * 0.5 + (p.z + (fz / fl) * 4) * 0.5;
      }
    } else {
      if (heroSpeed > 1) this._followYaw = dampAngle(this._followYaw, hero.yaw, 2.5, dt);
      const fx = Math.sin(this._followYaw), fz = Math.cos(this._followYaw);
      const rx = -fz, rz = fx;
      if ((this._sideT -= dt) <= 0) {
        this._sideT = 2.5;
        const s = (p.x - hp.x) * rx + (p.z - hp.z) * rz;
        if (Math.abs(s) > 0.5) this.side = s > 0 ? 1 : -1;
      }
      ax = hp.x - fx * FOLLOW_BACK + rx * this.side * FOLLOW_SIDE; az = hp.z - fz * FOLLOW_BACK + rz * this.side * FOLLOW_SIDE;
      if (!this._besideHero(ax, az)) {                      // narrow path, gate, bridge: other side, else single file
        ax = hp.x - fx * FOLLOW_BACK - rx * this.side * FOLLOW_SIDE; az = hp.z - fz * FOLLOW_BACK - rz * this.side * FOLLOW_SIDE;
        if (!this._besideHero(ax, az)) { ax = hp.x - fx * 1.5; az = hp.z - fz * 1.5; }
      }
    }
    const pool = hazardAt(ax, az, 0.8) ?? circleThreat(ax, az);
    if (pool) {                                           // never wait inside a pool or under an announced blow
      let ox = ax - pool.x, oz = az - pool.z, ol = Math.hypot(ox, oz);
      if (ol < 0.1) { ox = p.x - hp.x; oz = p.z - hp.z; ol = Math.hypot(ox, oz); }
      if (ol < 0.1) { ox = 1; oz = 0; ol = 1; }
      ax = pool.x + (ox / ol) * (pool.r + 1.2); az = pool.z + (oz / ol) * (pool.r + 1.2);
    }
    const d = Math.hypot(ax - p.x, az - p.z);
    if (this._moving) { if (d < 0.45) this._moving = false; } else if (d > (fight ? 1 : 1.4)) this._moving = true;
    if (this._moving) {
      const top = d > 5 || fight ? Math.max(RUN_SPEED, heroSpeed * 1.08) : Math.max(WALK_SPEED, heroSpeed);
      this._go(ax, az, clamp(d * 1.7 + 0.6, 1.2, top), dt);
    } else this._halt();

    // Never in the way: when the hero walks into him, step aside.
    if (!fight && dHero < 1.3 && heroSpeed > 0.8) {
      const tx = p.x - hp.x, tz = p.z - hp.z;
      if (hero.vel.x * tx + hero.vel.z * tz > 0) {
        const l = heroSpeed, sx = -hero.vel.z / l, sz = hero.vel.x / l;
        const sgn = sx * tx + sz * tz >= 0 ? 1 : -1;
        this.wx = sx * sgn * 4; this.wz = sz * sgn * 4;
      }
    }
  }

  // Can he stand there, on the hero's side of every wall and railing?
  _besideHero(x, z) {
    const L = G.level;
    return (!L?.isWalkable || L.isWalkable(x, z, this.radius)) && (!L?.walkableLine || L.walkableLine(G.player.pos, { x, z }));
  }

  // Left far behind (or stuck): reappear next to the hero in a puff of embers.
  _catchUp(hero) {
    const hp = hero.pos;
    let x = hp.x, z = hp.z;
    for (let i = 0; i < 8; i++) {
      const ang = hero.yaw + Math.PI + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.7;
      const cx = hp.x + Math.sin(ang) * 2.6, cz = hp.z + Math.cos(ang) * 2.6;
      if (this._besideHero(cx, cz)) { x = cx; z = cz; break; }
    }
    this._puffTo(x, z, hero.yaw);
    this._bark('catchUp', 25);
  }

  _puffTo(x, z, yaw) {
    burstAt(this, 'ember', 16, 1.2);
    this.teleport(x, z, yaw);
    this._prev.copy(this.pos);
    this.nav.reset(); this.rig?.resetMotion?.();
    this._lostT = 0; this._moving = false; this.mvx = 0; this.mvz = 0;
    burstAt(this, 'ember', 16, 1.2);
    G.audio?.playSfx?.('spell_cast', { pos: this.pos, vol: 0.4 });
  }

  // On an errand: true once he has not come closer to the spot for LOST_TIME; he then steps there in a puff.
  _stuckOnWay(job, x, z, d, dt) {
    if (d < job.best - 0.05) { job.best = d; job.stallT = 0; } else job.stallT += dt;
    if (job.stallT < LOST_TIME) return false;
    const spot = G.level?.nearestWalkable?.(x, z, 6);
    job.stallT = 0; job.best = Infinity;
    if (spot) this._puffTo(spot.x, spot.z);
    return true;
  }

  _updateStay(dt) {
    const d = Math.hypot(this.hold.x - this.pos.x, this.hold.z - this.pos.z);
    if (d > 0.8) this._go(this.hold.x, this.hold.z, d > 8 ? RUN_SPEED : WALK_SPEED, dt); else this._halt();
  }

  // Hide: run to the best cover, crouch there; move on when an enemy comes too close.
  _updateHide(dt) {
    const th = this.threat;
    if (this._sentToHide && G.player && this.distanceTo(G.player) > HIDE_RANGE) { this.setMode('follow'); this._bark('follow', 2); return; }
    if (!this.cover || (th.near && th.nearD < 3 && this._coverT <= 0)) this._pickCover(this.pos);
    const d = Math.hypot(this.cover.x - this.pos.x, this.cover.z - this.pos.z);
    if (d > 0.6) { this._settled = false; this._go(this.cover.x, this.cover.z, RUN_SPEED, dt); }
    else { this._settled = true; this._halt(); }
  }

  // Cover: a walkable spot away from every enemy, preferably out of their sight and not far to run.
  _pickCover(around) {
    const L = G.level, list = G.enemies, hero = G.player;
    let best = null, bestS = -Infinity;
    const cx = around.x, cz = around.z;
    this._coverT = 4;
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2 + this._clock, rad = i === 0 ? 0 : 4 + (i % 4) * 2.5;
      const x = cx + Math.sin(ang) * rad, z = cz + Math.cos(ang) * rad;
      if (L?.isWalkable && !L.isWalkable(x, z, this.radius + 0.2)) continue;
      let nearD = 30, near = null;
      for (let k = 0; k < list.length; k++) {
        const e = list[k];
        if (!e.alive) continue;
        const d = Math.hypot(e.pos.x - x, e.pos.z - z);
        if (d < nearD) { nearD = d; near = e; }
      }
      let s = Math.min(nearD, 16) * 2 - Math.hypot(x - this.pos.x, z - this.pos.z) * 0.4;
      if (near && L?.hasLineOfSight) { tmpB.set(x, NaN, z); if (!L.hasLineOfSight(near.pos, tmpB)) s += 8; }
      if (hero && Math.hypot(hero.pos.x - x, hero.pos.z - z) > 22) s -= 10;
      if (s > bestS) { bestS = s; best = this._coverSpot ??= { x: 0, z: 0 }; best.x = x; best.z = z; }
    }
    this.cover = best ?? { x: this.pos.x, z: this.pos.z };
    this._settled = false;
  }

  _updateJob(dt) {
    const j = this.job, p = this.pos;
    if (j.kind === 'walk') {
      const th = this.threat;
      if (th.near && th.nearD < COWER_RADIUS) {          // not one step further while they are that close
        this._cower = true;
        this._halt();
        this._bark('escortWait', 14);
        return;
      }
      this._cower = false;
      const pt = j.pts[j.i];
      const d = this._go(pt.x, pt.z, j.speed, dt);
      if (d < 0.7) {
        j.best = Infinity; j.stallT = 0;
        if (++j.i >= j.pts.length) { this._halt(); this._endJob(true); this._stayHere(); }
      } else this._stuckOnWay(j, pt.x, pt.z, d, dt);
      return;
    }
    const d = Math.hypot(j.x - p.x, j.z - p.z);
    if (!j.arrived) {
      // The object itself may stand on the spot: close enough also counts when he cannot get any nearer.
      if (this._stuckOnWay(j, j.x, j.z, d, dt)) return;
      if (d > TASK_REACH && !(j.stallT > 1.2 && d < 5)) { this._go(j.x, j.z, d > 8 ? RUN_SPEED : WALK_SPEED + 0.6, dt); return; }
      j.arrived = true;
      this._bark(`task_${j.task}`, 20);
    } else if (d > Math.max(TASK_REACH, j.best) + 1.6) { j.arrived = false; j.best = Infinity; j.stallT = 0; return; }
    this._halt();
    this.faceTowards(j.x, j.z, dt, 8);
    if (this._hitT > 0) return;
    j.t += dt;
    j.emitT -= dt; j.fxT -= dt;
    if (j.fxT <= 0) { j.fxT = 0.7; burstAt(this, 'ember', 3, 0.6); }
    if (j.emitT <= 0 || j.t >= j.dur) {
      j.emitT = 0.2;
      G.events.emit('halfling:channel', { task: j.task, progress: clamp01(j.t / j.dur) });
    }
    if (j.t >= j.dur) {
      this._endJob(true);
      this._stayHere();
      this._bark('taskDone', 10);
    }
  }

  // Small helpful deeds: a pebble at whoever sneaks up behind the hero, a warning shout.
  _help(dt) {
    this._pebbleT -= dt;
    if (this._pebbleT > 0 || this.threat.n === 0 || this._actT > 0 || (this.job?.kind === 'channel' && this.job.arrived)) return;
    this._pebbleT = 0.8;
    const hero = G.player;
    if (!hero?.alive) return;
    const list = G.enemies;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.isBoss || e.target !== hero) continue;
      const dx = e.pos.x - hero.pos.x, dz = e.pos.z - hero.pos.z;
      if (Math.hypot(dx, dz) > 5.5 || Math.abs(angleDiff(hero.yaw, yawOf(dx, dz))) < 2) continue;
      const d = this.distanceTo(e);
      if (d < 2.5 || d > 14) continue;
      if (G.level?.hasLineOfSight && !G.level.hasLineOfSight(this.pos, e.pos)) continue;
      this._pebbleT = 10 + Math.random() * 6;
      this._throw.t = 0.3; this._throw.target = e;
      this.faceTowards(e.pos.x, e.pos.z);
      this.anim?.play('throw', { fade: 0.08, loop: false, restart: true, speed: 1.3 });
      this._actT = 0.6; this._clip = null;
      if (!this._bark('warnBehind', 14)) this._bark('pebble', 14);
      return;
    }
  }

  _releasePebble() {
    const t = this._throw.target;
    this._throw.target = null;
    if (!t?.alive || this.downed) return;
    const o = pebbleOpts;
    o.from = tmpA.set(this.pos.x, this.pos.y + this.height * 0.8, this.pos.z);
    o.target = t; o.source = this; o.damage = 1 + this.level; o.onHit = this._onPebbleHit;
    G.projectiles?.spawn(o);
    G.audio?.playSfx?.('throw', { pos: this.pos, vol: 0.6 });
  }

  // Quiet moments: a musing now and then (fearful ones in dark places).
  _musings(dt) {
    if (this.threat.n > 0 || G.combat?.inCombat) { this._calmT = 0; return; }
    this._calmT += dt;
    if (this.mode !== 'follow' || this._calmT < 12) return;
    this._idleT -= dt;
    if (this._idleT > 0) return;
    this._idleT = 45 + Math.random() * 35;
    const dark = inTheDark();
    this._bark(dark && Math.random() < 0.5 ? 'dark' : 'idle', 40);
  }

  _move(dt) {
    this.mvx = damp(this.mvx, this.wx, 10, dt); this.mvz = damp(this.mvz, this.wz, 10, dt);
    const speed = Math.hypot(this.mvx, this.mvz);
    if (speed < 0.05 || !this.canMove) return;
    this.moveBy(this.mvx * dt, this.mvz * dt);
    this.nav.wanted += speed * dt;
    if (speed > 0.3) this.yaw = dampAngle(this.yaw, yawOf(this.mvx, this.mvz), 10, dt);
  }

  // ───────────────────────────── presentation ─────────────────────────────

  _animate() {
    const anim = this.anim;
    if (!anim || this.downed || this._actT > 0 || this.staggerT > 0) return;
    const speed = Math.hypot(this.mvx, this.mvz);
    const s01 = clamp01(speed / RUN_SPEED);
    anim.setMoveBlend?.(s01, speed);
    const j = this.job;
    let clip;
    if (j?.kind === 'channel' && j.arrived && this._hitT <= 0) clip = TASK_CLIPS[j.task] ?? 'interact';
    else {
      const crouch = this._settled || this._cower || (this.threat.n > 0 && this.threat.nearD < 9 && speed < 2.2);
      clip = crouch ? (s01 > 0.06 ? 'crouch_walk' : 'crouch') : s01 > 0.62 ? 'run' : s01 > 0.06 ? 'walk' : 'idle';
    }
    if (clip !== this._clip) { this._clip = clip; anim.play(clip, { fade: 0.2, loop: true, speed: clip === 'interact' ? 0.7 : 1 }); }
  }

  // Flicker, growth with the ember meter, dimming while downed.
  _updateLantern(dt) {
    const e01 = this.ember / 100, t = this._clock;
    this._lightK = damp(this._lightK, this.downed ? 0.2 : clamp(this.lightLevel, 0, 1.5), 3, dt);
    const flick = 1 + Math.sin(t * 11.3) * 0.035 + Math.sin(t * 23.7 + 1.3) * 0.025 + Math.sin(t * 5.1 + 0.4) * 0.03;
    const full = e01 >= 1 ? 0.25 + 0.2 * Math.sin(t * 6) : 0;
    const k = this._lightK;
    this._darkK = damp(this._darkK, inTheDark() ? DARK_BOOST : 1, 1, dt);
    this._sceneK = damp(this._sceneK, G.state === 'cutscene' || G.state === 'dialogue' ? 1 : 0, 6, dt);
    const calm = 1 - this._sceneK, boost = this._darkK * (1 + 0.7 * e01 + full);
    this.light.intensity = LIGHT_INTENSITY * (boost * calm + SCENE_LIGHT * this._darkK * this._sceneK) * k * flick;
    this.light.distance = (LIGHT_RANGE + 6 * e01) * (0.55 + 0.45 * k);
    this.visual?.setGlow?.((0.9 + 1.3 * e01 + full * 2) * k * flick);
  }

  onStagger() { this._clip = null; this.mvx = 0; this.mvz = 0; }

  dispose() {
    for (const off of this._offs) off();
    this._offs.length = 0;
    this._endJob(false);
    if (this._slow > 0 && G.timeScale === GLUT_SLOWMO) G.timeScale = 1;
    this.light.parent?.remove(this.light);
    this.light.dispose?.();
    super.dispose();
  }
}

/**
 * Create Milo. The caller adds him to the game (G.game.addActor) and assigns G.halfling.
 * @param {number} x @param {number} z @param {{yaw?:number, visual?:object}} [opts]
 * @returns {Halfling}
 */
export function createHalfling(x, z, opts) {
  return new Halfling(x, z, opts);
}
