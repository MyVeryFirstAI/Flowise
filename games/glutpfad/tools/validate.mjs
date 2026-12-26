// Static chapter validator (Node, no browser):  node tools/validate.mjs [chapterId …]
// Checks every chapter definition against the contract (docs/ARCHITECTURE.md §12) and the id registry
// (src/story/schema.js), estimates the playtime per chapter and exits non-zero when errors were found.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as S from '../src/story/schema.js';

/** Assumed travel speed (m/s) and reading speed (characters/s) for the playtime estimate. */
const TRAVEL_SPEED = 5;
const READ_CPS = 15;
const LINE_PAUSE = 0.9;
/** Longest control hint that still fits its card on a phone in two lines. */
const HINT_CHARS = 90;

/** Rough seconds a player needs per enemy, by type (unknown types count 9 s). */
const ENEMY_SECONDS = {
  wicht: 5, russling: 5, eisbrut: 5, irrlicht: 4, wicht_speer: 7, fahlwolf: 8, moorkriecher: 8, wicht_schamane: 10,
  raeuber: 9, raeuber_schuetze: 8, harpyie: 9, frostgaenger: 10, aschenschuetze: 9, aschenmagier: 11, schattenalb: 12,
  schrat: 18, raeuber_schlaeger: 16, steinling: 18, aschenritter: 16, daemmergarde: 20,
};
const BOSS_SECONDS = { haeuptling: 100, vhar: 330 };
const BOSS_SECONDS_DEFAULT = 160;

/** Valid state keys per interactive object type. */
const OBJECT_STATE = {
  beacon: ['lit'], gate: ['open'], bridge: ['down'], chest: ['open'], lever: ['on'], brazier: ['lit'], shrine: ['active'],
  lorestone: ['read'], barricade: ['broken'], campfire: ['lit'], pickup: ['taken'], cart: ['at', 'rot'], door: ['open'],
};
/** Every field the engine reads; anything else is a typo or stands in the wrong place (for example `water` beside `terrain`). */
const CHAPTER_KEYS = ['id', 'index', 'title', 'subtitle', 'recap', 'enemyLevel', 'music', 'ambience', 'shop', 'env', 'terrain', 'pois', 'props', 'npcs',
  'triggers', 'script'];
const TERRAIN_KEYS = ['size', 'cell', 'seed', 'biome', 'path', 'rise', 'relief', 'corridor', 'clearings', 'branches', 'water', 'ceilingHeight'];
const FIXED_SPEAKERS = ['milo', 'hero', 'narrator'];
const CAMERA_ACTORS = ['hero', 'milo'];
const NPC_ROLES = ['soldier', 'archer'];
const NPC_ORDERS = ['hold', 'follow', 'guard'];

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const newEstimate = () => ({ talk: 0, travel: 0, combat: 0, other: 0 });
const totalOf = (e) => e.talk + e.travel + e.combat + e.other;
const addInto = (a, b) => { a.talk += b.talk; a.travel += b.travel; a.combat += b.combat; a.other += b.other; return a; };

// ───────────────────────────────────────────── field checks ─────────────────────────────────────────────

function err(c, where, msg) { c.errors.push(`${where}: ${msg}`); }
function warn(c, where, msg) { c.warnings.push(`${where}: ${msg}`); }

function inBounds(c, x, z) { return x >= 0 && z >= 0 && x <= c.size[0] && z <= c.size[1]; }

/** Resolve a position reference (poi name or [x,z]); reports and returns null when invalid. */
function position(c, where, ref, field, required = true) {
  if (ref === undefined || ref === null) {
    if (required) err(c, where, `missing "${field}"`);
    return null;
  }
  let xz = ref;
  if (typeof ref === 'string') {
    xz = c.pois[ref];
    if (!xz) { err(c, where, `"${field}" references unknown poi "${ref}"`); return null; }
  }
  if (Array.isArray(xz) && xz.length === 3 && isNum(xz[1])) xz = [xz[0], xz[2]];       // [x, height above ground, z]
  if (!Array.isArray(xz) || xz.length !== 2 || !isNum(xz[0]) || !isNum(xz[1])) {
    err(c, where, `"${field}" must be a poi name, [x,z] or [x,height,z]`);
    return null;
  }
  if (!inBounds(c, xz[0], xz[1])) { err(c, where, `"${field}" [${xz[0]},${xz[1]}] is outside the terrain ${c.size.join('×')}`); return null; }
  return { x: xz[0], z: xz[1] };
}

/** Optional thing to look at: npc or boss id, 'milo', poi name or [x,z]. */
function lookTarget(c, where, ref, field) {
  if (ref === undefined || (typeof ref === 'string' && (ref === 'milo' || S.BOSS_SPEAKERS[ref] || c.speakers.has(ref)))) return;
  position(c, where, ref, field);
}

/** Camera point: [x, heightAboveGround, z], poi name, or 'hero' / 'milo'. */
function cameraPoint(c, where, ref, field, required) {
  if (ref === undefined || ref === null) {
    if (required) err(c, where, `missing "${field}"`);
    return;
  }
  if (typeof ref === 'string') {
    if (!c.pois[ref] && !CAMERA_ACTORS.includes(ref)) err(c, where, `"${field}" references unknown poi "${ref}"`);
    return;
  }
  if (!Array.isArray(ref) || ref.length !== 3 || !ref.every(isNum)) { err(c, where, `"${field}" must be a poi name or [x,y,z]`); return; }
  if (!inBounds(c, ref[0], ref[2])) err(c, where, `"${field}" [${ref.join(',')}] is outside the terrain`);
  if (ref[1] < -5 || ref[1] > 120) warn(c, where, `"${field}" height ${ref[1]} m above ground looks wrong`);
}

/** Validate a text (string or {elf,dwarf,human,any}); returns its (longest) length in characters. */
function text(c, where, value, field, required = true) {
  if (value === undefined || value === null) {
    if (required) err(c, where, `missing "${field}"`);
    return 0;
  }
  const variants = [];
  if (typeof value === 'string') variants.push(value);
  else if (isObj(value)) {
    for (const key of Object.keys(value)) {
      if (key !== 'any' && !S.CLASS_IDS.includes(key)) err(c, where, `"${field}" has unknown variant "${key}"`);
      variants.push(value[key]);
    }
    if (value.any === undefined) for (const id of S.CLASS_IDS) if (value[id] === undefined) err(c, where, `"${field}" lacks the "${id}" variant (or "any")`);
  } else { err(c, where, `"${field}" must be a string or a class-variant object`); return 0; }
  let longest = 0;
  for (const v of variants) {
    if (!isStr(v)) { err(c, where, `"${field}" is empty`); continue; }
    longest = Math.max(longest, v.length);
    for (const m of v.matchAll(/\{([^}]*)\}/g)) if (m[1] !== 'hero') warn(c, where, `"${field}" contains unknown placeholder {${m[1]}}`);
  }
  return longest;
}

function oneOf(c, where, value, list, field, required = true) {
  if (value === undefined || value === null) {
    if (required) err(c, where, `missing "${field}"`);
    return false;
  }
  if (!list.includes(value)) { err(c, where, `"${field}" has unknown id "${value}"`); return false; }
  return true;
}

/** Warn about fields nobody reads. */
function knownKeys(c, where, obj, known) {
  for (const key of Object.keys(obj)) if (!known.includes(key)) warn(c, where, `unknown field "${key}" is ignored by the game (known: ${known.join(', ')})`);
}

function number(c, where, value, field, { min = -Infinity, max = Infinity, required = true, integer = false } = {}) {
  if (value === undefined || value === null) {
    if (required) err(c, where, `missing "${field}"`);
    return false;
  }
  if (!isNum(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    err(c, where, `"${field}" must be ${integer ? 'an integer' : 'a number'}${min > -Infinity ? ` ≥ ${min}` : ''}${max < Infinity ? ` ≤ ${max}` : ''} (got ${JSON.stringify(value)})`);
    return false;
  }
  return true;
}

/** Dialogue lines; returns the reading time in seconds. */
function lines(c, where, list, field, required = true) {
  if (list === undefined) {
    if (required) err(c, where, `missing "${field}"`);
    return 0;
  }
  if (!Array.isArray(list) || !list.length) { err(c, where, `"${field}" must be a non-empty array of lines`); return 0; }
  let seconds = 0;
  list.forEach((line, i) => {
    const at = `${where} ${field}[${i}]`;
    if (!isObj(line)) { err(c, at, 'line must be an object {who, text}'); return; }
    if (!isStr(line.who)) err(c, at, 'missing "who"');
    else if (!FIXED_SPEAKERS.includes(line.who) && !S.BOSS_SPEAKERS[line.who] && !c.speakers.has(line.who)) {
      err(c, at, `unknown speaker "${line.who}" (not 'milo', 'hero', 'narrator', a boss id, a chapter npc or an npc spawned earlier)`);
    }
    const chars = text(c, at, line.text, 'text');
    if (line.dur !== undefined) number(c, at, line.dur, 'dur', { min: 0.3 });
    for (const key of ['portrait', 'emotion']) if (line[key] !== undefined && !isStr(line[key])) err(c, at, `"${key}" must be a string`);
    seconds += (line.dur ?? chars / READ_CPS) + LINE_PAUSE;
  });
  return seconds;
}

/** Spawn groups; returns the estimated fight time in seconds. */
function groups(c, where, list, field, required = true) {
  if (list === undefined || list === null) {
    if (required) err(c, where, `missing "${field}"`);
    return 0;
  }
  if (!Array.isArray(list)) { err(c, where, `"${field}" must be an array of spawn groups`); return 0; }
  let seconds = 0;
  list.forEach((g, i) => {
    const at = `${where} ${field}[${i}]`;
    if (!isObj(g)) { err(c, at, 'group must be an object {type, count, at}'); return; }
    oneOf(c, at, g.type, S.ENEMY_IDS, 'type');
    const countOk = number(c, at, g.count, 'count', { min: 1, max: 12, integer: true });
    position(c, at, g.at, 'at');
    number(c, at, g.spread, 'spread', { min: 0, max: 40, required: false });
    number(c, at, g.level, 'level', { min: 1, max: 30, required: false, integer: true });
    if (countOk) seconds += g.count * (ENEMY_SECONDS[g.type] ?? 9) * (g.elite ? 2 : 1);
  });
  return seconds;
}

/** Behaviour of an npc: strolling villagers, fighting allies and their standing order. */
function npcOptions(c, where, n) {
  if (n.wander !== undefined && typeof n.wander !== 'boolean') number(c, where, n.wander, 'wander', { min: 0, max: 20 });
  if (n.ally !== undefined && typeof n.ally !== 'boolean') oneOf(c, where, n.ally, NPC_ROLES, 'ally');
  oneOf(c, where, n.order, NPC_ORDERS, 'order', false);
  if (n.pose !== undefined && n.pose !== null) oneOf(c, where, n.pose, S.NPC_POSES, 'pose');
  number(c, where, n.spirit, 'spirit', { min: 0.05, max: 1, required: false });
  number(c, where, n.glow, 'glow', { min: 0, max: 4, required: false });
  if (n.aura !== undefined && n.aura !== null) number(c, where, n.aura, 'aura', { min: 0, max: 0xffffff, integer: true });
  if (n.look !== undefined && !isObj(n.look)) err(c, where, '"look" must be an object (options of buildCharacter)');
}

/** Interactive object reference; returns its prop definition or null. */
function objectRef(c, where, id, field, required = true) {
  if (id === undefined || id === null) {
    if (required) err(c, where, `missing "${field}"`);
    return null;
  }
  const prop = c.objects.get(id);
  if (!prop) { err(c, where, `"${field}" references unknown object "${id}" (no prop with that id)`); return null; }
  return prop;
}

function statePatch(c, where, set, prop, field = 'set') {
  if (!isObj(set)) { err(c, where, `"${field}" must be an object`); return; }
  const keys = OBJECT_STATE[prop?.type];
  if (!keys) return;
  for (const key of Object.keys(set)) if (!keys.includes(key)) warn(c, where, `"${field}.${key}" is not a state of a ${prop.type} (${keys.join(', ') || 'no state'})`);
}

function flagPatch(c, where, set, field = 'set', required = true) {
  if (set === undefined) {
    if (required) err(c, where, `missing "${field}"`);
    return;
  }
  if (!isObj(set) || !Object.keys(set).length) err(c, where, `"${field}" must be a non-empty object`);
  else for (const key of Object.keys(set)) if (key.startsWith('_')) err(c, where, `flag "${key}" uses the reserved "_" prefix`);
}

function envPatch(c, where, env, requirePreset) {
  if (!isObj(env)) { err(c, where, 'env must be an object'); return; }
  oneOf(c, where, env.preset, S.ENV_PRESETS, 'preset', requirePreset);
  oneOf(c, where, env.weather, S.WEATHER, 'weather', false);
  for (const key of ['sunIntensity', 'ambientIntensity', 'fogDensity', 'exposure', 'weatherIntensity']) number(c, where, env[key], key, { min: 0, required: false });
  for (const key of ['stars', 'wind']) number(c, where, env[key], key, { min: 0, max: 1, required: false });
}

// ───────────────────────────────────────────── travel estimate ─────────────────────────────────────────────

/** Arc length along the main path at the point closest to p, plus the distance from the path. */
function arcPosition(points, p) {
  let best = { s: 0, off: Infinity }, s = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1];
    const vx = bx - ax, vz = bz - az, len = Math.hypot(vx, vz);
    const t = len > 0 ? Math.min(1, Math.max(0, ((p.x - ax) * vx + (p.z - az) * vz) / (len * len))) : 0;
    const off = Math.hypot(p.x - (ax + vx * t), p.z - (az + vz * t));
    if (off < best.off) best = { s: s + len * t, off };
    s += len;
  }
  return best;
}

/** Walking distance between two points: along the main path where that is longer than the straight line. */
function walkDistance(c, a, b) {
  const straight = Math.hypot(a.x - b.x, a.z - b.z);
  if (c.path.length < 2) return straight;
  const pa = arcPosition(c.path, a), pb = arcPosition(c.path, b);
  return Math.max(straight, Math.abs(pa.s - pb.s) + (pa.off + pb.off) * 0.5);
}

/** Seconds to walk from the current story position to `to`; moves the current position there. */
function travel(c, to) {
  if (!to) return 0;
  const seconds = c.cur ? walkDistance(c, c.cur, to) / TRAVEL_SPEED : 0;
  c.cur = to;
  return seconds;
}

// ───────────────────────────────────────────── beats ─────────────────────────────────────────────

function timedWaves(c, where, waves, { required, limit }) {
  if (waves === undefined) {
    if (required) err(c, where, 'missing "waves"');
    return 0;
  }
  if (!Array.isArray(waves)) { err(c, where, '"waves" must be an array of {t, groups}'); return 0; }
  let seconds = 0;
  waves.forEach((w, i) => {
    const at = `${where} waves[${i}]`;
    if (!isObj(w)) { err(c, at, 'wave must be an object {t, groups}'); return; }
    if (number(c, at, w.t, 't', { min: 0 }) && limit !== undefined && w.t >= limit) warn(c, at, `starts at t=${w.t}, after the beat's duration of ${limit} s`);
    seconds += groups(c, at, w.groups, 'groups');
  });
  return seconds;
}

/** One validator per beat type: (beat, context, where, nesting) -> estimate {talk, travel, combat, other}. */
const BEATS = {
  title(b, c) { c.sawTitle = true; return { ...newEstimate(), other: b.async ? 0 : (b.dur ?? 3) }; },

  say(b, c, where) {
    oneOf(c, where, b.mode, ['box', 'bark'], 'mode', false);
    const seconds = lines(c, where, b.lines, 'lines');
    lookTarget(c, where, b.lookAt, 'lookAt');
    if (b.lookAt !== undefined && b.mode === 'bark') warn(c, where, '"lookAt" only works in dialogue boxes, not in barks');
    return { ...newEstimate(), talk: b.mode === 'bark' && b.async ? 0 : seconds };
  },

  cutscene(b, c, where) {
    const e = newEstimate();
    if (!Array.isArray(b.shots) || !b.shots.length) { err(c, where, '"shots" must be a non-empty array'); return e; }
    b.shots.forEach((shot, i) => {
      const at = `${where} shots[${i}]`;
      if (!isObj(shot)) { err(c, at, 'shot must be an object'); return; }
      cameraPoint(c, at, shot.from, 'from', true);
      cameraPoint(c, at, shot.lookAt, 'lookAt', true);
      cameraPoint(c, at, shot.to, 'to', false);
      cameraPoint(c, at, shot.lookAtTo, 'lookAtTo', false);
      if (number(c, at, shot.dur, 'dur', { min: 0.3, max: 60 })) e.talk += shot.dur;
      if (shot.say !== undefined) {
        const reading = lines(c, at, shot.say, 'say');
        if (isNum(shot.dur) && reading > shot.dur * 1.5 + 2) warn(c, at, `lines need ~${reading.toFixed(0)} s to read but the shot lasts ${shot.dur} s`);
      }
    });
    return e;
  },

  goto(b, c, where) {
    text(c, where, b.text, 'text');
    number(c, where, b.r, 'r', { min: 1, max: 60, required: false });
    return { ...newEstimate(), travel: travel(c, position(c, where, b.to, 'to')) };
  },

  fight(b, c, where) {
    text(c, where, b.text, 'text');
    oneOf(c, where, b.music, S.MUSIC, 'music', false);
    const e = newEstimate();
    e.combat += groups(c, where, b.groups, 'groups', b.waves === undefined);
    let enemies = Array.isArray(b.groups) ? b.groups.length : 0;
    if (b.waves !== undefined) {
      if (!Array.isArray(b.waves)) err(c, where, '"waves" must be an array of group arrays');
      else b.waves.forEach((w, i) => { e.combat += groups(c, `${where} waves[${i}]`, w, 'groups') + 4; enemies += Array.isArray(w) ? w.length : 0; });
    }
    if (!enemies) err(c, where, 'fight spawns no enemies');
    const first = b.groups?.[0]?.at ?? b.waves?.[0]?.[0]?.at;
    if (first !== undefined) e.travel += travel(c, position(c, where, first, 'groups[0].at')) * 0.5;
    return e;
  },

  defend(b, c, where) {
    text(c, where, b.text, 'text');
    oneOf(c, where, b.task, S.MILO_TASKS, 'task');
    if (b.label !== undefined) text(c, where, b.label, 'label');
    const prop = objectRef(c, where, b.object, 'object', false);
    if (b.set !== undefined) statePatch(c, where, b.set, prop);
    const e = newEstimate();
    e.travel += travel(c, position(c, where, b.at, 'at'));
    const ok = number(c, where, b.duration, 'duration', { min: 5, max: 300 });
    const fight = timedWaves(c, where, b.waves, { required: true, limit: ok ? b.duration : undefined });
    if (ok) e.combat += Math.max(b.duration * 1.25 + 5, fight * 0.6);
    return e;
  },

  survive(b, c, where) {
    text(c, where, b.text, 'text');
    const e = newEstimate();
    const ok = number(c, where, b.duration, 'duration', { min: 5, max: 300 });
    timedWaves(c, where, b.waves, { required: true, limit: ok ? b.duration : undefined });
    if (ok) e.combat += b.duration;
    return e;
  },

  collect(b, c, where) {
    text(c, where, b.text, 'text');
    oneOf(c, where, b.kind, S.PICKUP_KINDS, 'kind');
    const e = newEstimate();
    if (!Array.isArray(b.items) || !b.items.length) { err(c, where, '"items" must be a non-empty array of {at}'); return e; }
    const spots = b.items.map((it, i) => position(c, `${where} items[${i}]`, it?.at, 'at')).filter(Boolean);
    number(c, where, b.count, 'count', { min: 1, max: b.items.length, required: false, integer: true });
    // Nearest-neighbour tour over the pickups.
    const open = [...spots];
    for (let n = Math.min(b.count ?? spots.length, spots.length); n > 0 && open.length; n--) {
      const from = c.cur ?? open[0];
      open.sort((p, q) => Math.hypot(p.x - from.x, p.z - from.z) - Math.hypot(q.x - from.x, q.z - from.z));
      e.travel += travel(c, open.shift()) + 2;
    }
    return e;
  },

  interact(b, c, where) {
    text(c, where, b.text, 'text');
    text(c, where, b.prompt, 'prompt');
    const prop = objectRef(c, where, b.object, 'object');
    if (b.set !== undefined) statePatch(c, where, b.set, prop);
    const e = newEstimate();
    if (prop) e.travel += travel(c, c.objectPos.get(prop.id));
    e.other += 3;
    return e;
  },

  puzzle(b, c, where) {
    text(c, where, b.text, 'text');
    if (b.kind !== 'sequence') err(c, where, `"kind" must be 'sequence' (got ${JSON.stringify(b.kind)})`);
    const e = newEstimate();
    const ids = Array.isArray(b.objects) ? b.objects : null;
    if (!ids || ids.length < 2) err(c, where, '"objects" must list at least 2 object ids');
    else {
      const props = ids.map((id, i) => objectRef(c, `${where} objects[${i}]`, id, 'object'));
      if (new Set(ids).size !== ids.length) err(c, where, '"objects" contains duplicates');
      const first = props.find(Boolean);
      if (first) e.travel += travel(c, c.objectPos.get(first.id));
    }
    if (!Array.isArray(b.order) || !b.order.length) err(c, where, '"order" must be a non-empty array of object indices');
    else {
      b.order.forEach((i, k) => {
        if (!Number.isInteger(i) || i < 0 || (ids && i >= ids.length)) err(c, where, `order[${k}] = ${JSON.stringify(i)} is not a valid index into "objects"`);
      });
      if (new Set(b.order).size !== b.order.length) err(c, where, '"order" repeats an index (an activated object cannot be used twice)');
      e.other += 15 + b.order.length * 5;
    }
    if (b.hint !== undefined) lines(c, where, b.hint, 'hint');
    else warn(c, where, 'puzzle without "hint" – the player has no clue about the order');
    if (b.penalty !== undefined) {
      if (Array.isArray(b.penalty) && b.penalty[0]?.do) addInto(e, scale(beatList(c, b.penalty, `${where}.penalty.`, true), 0.3));
      else e.combat += groups(c, where, b.penalty, 'penalty') * 0.5;
    }
    return e;
  },

  escort(b, c, where) {
    text(c, where, b.text, 'text');
    number(c, where, b.speed, 'speed', { min: 0.5, max: 6, required: false });
    const e = newEstimate();
    if (!Array.isArray(b.path) || b.path.length < 2) { err(c, where, '"path" must list at least 2 positions'); return e; }
    const pts = b.path.map((ref, i) => position(c, `${where} path[${i}]`, ref, 'point')).filter(Boolean);
    const speed = isNum(b.speed) && b.speed > 0 ? b.speed : 1.7;
    if (pts.length) e.travel += travel(c, pts[0]);
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      if (d < 1) warn(c, where, `path[${i}] is less than 1 m from the previous point`);
      e.travel += (d * 1.2) / speed;
    }
    if (pts.length) c.cur = pts[pts.length - 1];
    if (b.waves !== undefined) {
      if (!Array.isArray(b.waves)) err(c, where, '"waves" must be an array of {atPoint, groups}');
      else b.waves.forEach((w, i) => {
        const at = `${where} waves[${i}]`;
        if (!isObj(w)) { err(c, at, 'wave must be an object {atPoint, groups}'); return; }
        number(c, at, w.atPoint, 'atPoint', { min: 0, max: b.path.length - 1, integer: true });
        e.combat += groups(c, at, w.groups, 'groups');
      });
    }
    return e;
  },

  flee(b, c, where) {
    text(c, where, b.text, 'text');
    oneOf(c, where, b.hazard, S.FLEE_HAZARDS, 'hazard', false);
    number(c, where, b.r, 'r', { min: 1, max: 60, required: false });
    const e = newEstimate();
    const from = c.cur, to = position(c, where, b.to, 'to');
    const seconds = travel(c, to);
    if (number(c, where, b.time, 'time', { min: 5, max: 600 })) {
      e.travel += Math.min(b.time, seconds);
      const need = from && to ? walkDistance(c, from, to) / TRAVEL_SPEED : 0;
      if (need > b.time) err(c, where, `impossible: ~${need.toFixed(0)} s of running needed but only ${b.time} s allowed`);
      else if (need * 1.35 > b.time) warn(c, where, `very tight: ~${need.toFixed(0)} s of running for a ${b.time} s limit`);
    }
    if (b.waves !== undefined) timedWaves(c, where, b.waves, { required: false, limit: b.time });
    return e;
  },

  boss(b, c, where) {
    text(c, where, b.text, 'text');
    oneOf(c, where, b.id, S.BOSS_IDS, 'id');
    oneOf(c, where, b.music, S.MUSIC, 'music', false);
    const e = newEstimate();
    e.travel += travel(c, position(c, where, b.at, 'at')) * 0.5;
    if (b.intro !== undefined) e.talk += lines(c, where, b.intro, 'intro');
    e.combat += BOSS_SECONDS[b.id] ?? BOSS_SECONDS_DEFAULT;
    return e;
  },

  choice(b, c, where) {
    const e = newEstimate();
    e.talk += text(c, where, b.prompt, 'prompt') / READ_CPS + 4;
    if (!Array.isArray(b.options) || b.options.length < 2) { err(c, where, '"options" must list at least 2 options'); return e; }
    const start = c.cur;
    let longest = newEstimate(), end = c.cur;
    const before = new Set(c.present), after = [];        // who is there: each option starts from the same scene
    b.options.forEach((o, i) => {
      const at = `${where} options[${i}]`;
      if (!isObj(o)) { err(c, at, 'option must be an object {text}'); return; }
      text(c, at, o.text, 'text');
      if (o.set !== undefined) flagPatch(c, at, o.set);
      if (o.run === undefined) { after.push(before); return; }
      c.cur = start;
      c.present = new Set(before);
      const sub = beatList(c, o.run, `${where}.o${i}.`, true);
      after.push(c.present);
      if (totalOf(sub) >= totalOf(longest)) { longest = sub; end = c.cur; }
    });
    c.present = new Set(after.flatMap((set) => [...set]));
    c.cur = end;
    return addInto(e, longest);
  },

  give(b, c, where) {
    const keys = ['xp', 'gold', 'potions'].filter((k) => b[k] !== undefined);
    for (const k of keys) number(c, where, b[k], k, { min: 1, integer: true });
    if (b.item !== undefined) {
      if (!isStr(b.item)) err(c, where, '"item" must be an item id');
      else if (c.itemIds && !c.itemIds.has(b.item)) err(c, where, `unknown item "${b.item}"`);
    }
    if (!keys.length && b.item === undefined) err(c, where, 'give without xp, gold, item or potions');
    return newEstimate();
  },

  npc(b, c, where) {
    if (!isStr(b.id)) { err(c, where, 'missing "id"'); return newEstimate(); }
    if (b.remove) {
      if (!c.present.has(b.id)) err(c, where, `removes npc "${b.id}" that is not present`);
      c.present.delete(b.id);
      return newEstimate();
    }
    const here = c.present.has(b.id);            // somebody who is there already only changes what the beat names
    if (!here || b.model !== undefined) oneOf(c, where, b.model, S.STORY_MODELS, 'model');
    if (!here || b.name !== undefined) text(c, where, b.name, 'name');
    if (!here || b.at !== undefined) position(c, where, b.at, 'at');
    number(c, where, b.yaw, 'yaw', { required: false });
    npcOptions(c, where, b);
    c.present.add(b.id); c.speakers.add(b.id);
    return newEstimate();
  },

  thing(b, c, where) {
    if (!isStr(b.id)) err(c, where, 'missing "id"');
    c.things ??= new Set();
    if (b.remove) { if (!c.things.has(b.id)) err(c, where, `removes thing "${b.id}" that does not exist`); c.things.delete(b.id); return newEstimate(); }
    oneOf(c, where, b.kind, S.THINGS, 'kind', !c.things.has(b.id));
    if (b.on !== undefined) {
      if (b.on !== 'hero' && b.on !== 'milo' && !c.present.has(b.on)) err(c, where, `"on": npc "${b.on}" is not present`);
      oneOf(c, where, b.socket, S.THING_SOCKETS, 'socket', false);
    } else if (!Array.isArray(b.at) || b.at.length !== 3 || !b.at.every(Number.isFinite)) err(c, where, '"at" must be [x, height above ground, z] (or give "on")');
    number(c, where, b.scale, 'scale', { min: 0.2, max: 4, required: false });
    number(c, where, b.rot, 'rot', { required: false });
    c.things.add(b.id);
    return newEstimate();
  },

  npcMove(b, c, where) {
    if (!isStr(b.id)) err(c, where, 'missing "id"');
    else if (!c.present.has(b.id)) err(c, where, `moves npc "${b.id}" that is not present`);
    number(c, where, b.speed, 'speed', { min: 0.3, max: 8, required: false });
    position(c, where, b.to, 'to');
    return { ...newEstimate(), other: b.async ? 0 : 4 };
  },

  object(b, c, where) {
    const prop = objectRef(c, where, b.id, 'id');
    if (b.set === undefined) err(c, where, 'missing "set"'); else statePatch(c, where, b.set, prop);
    return newEstimate();
  },

  env(b, c, where) {
    if (b.set === undefined) err(c, where, 'missing "set"'); else envPatch(c, where, b.set, false);
    number(c, where, b.dur, 'dur', { min: 0, max: 120, required: false });
    return newEstimate();
  },

  weather(b, c, where) {
    oneOf(c, where, b.kind, S.WEATHER, 'kind');
    number(c, where, b.intensity, 'intensity', { min: 0, max: 3, required: false });
    return newEstimate();
  },

  music(b, c, where) { oneOf(c, where, b.track, S.MUSIC, 'track'); return newEstimate(); },

  sfx(b, c, where) { oneOf(c, where, b.name, S.SFX, 'name'); return newEstimate(); },

  milo(b, c, where) {
    oneOf(c, where, b.mode, S.MILO_MODES, 'mode', b.light === undefined);
    number(c, where, b.light, 'light', { min: 0, max: 1.5, required: false });
    position(c, where, b.at, 'at', false);
    return newEstimate();
  },

  teleport(b, c, where) {
    const to = position(c, where, b.to, 'to');
    if (to) c.cur = to;
    number(c, where, b.yaw, 'yaw', { required: false });
    lookTarget(c, where, b.face, 'face');
    if (b.yaw !== undefined && b.face !== undefined) warn(c, where, 'both "yaw" and "face" given – "yaw" wins');
    return { ...newEstimate(), other: 1 };
  },

  fade(b, c, where) {
    if (typeof b.out !== 'boolean') err(c, where, '"out" must be true or false');
    number(c, where, b.dur, 'dur', { min: 0, max: 20, required: false });
    return { ...newEstimate(), other: b.dur ?? 0.8 };
  },

  wait(b, c, where) {
    const ok = number(c, where, b.t, 't', { min: 0, max: 120 });
    return { ...newEstimate(), other: ok ? b.t : 0 };
  },

  flag(b, c, where) { flagPatch(c, where, b.set); return newEstimate(); },

  if(b, c, where) {
    if (!isStr(b.flag)) err(c, where, 'missing "flag"');
    if (!Array.isArray(b.then)) { err(c, where, '"then" must be a beat list'); return newEstimate(); }
    const start = c.cur, before = new Set(c.present);
    const yes = beatList(c, b.then, `${where}.then.`, true), afterYes = c.cur, there = c.present;
    c.cur = start;
    c.present = before;
    const no = b.else === undefined ? newEstimate() : beatList(c, b.else, `${where}.else.`, true);
    c.present = new Set([...there, ...c.present]);
    if (totalOf(yes) >= totalOf(no)) { c.cur = afterYes; return yes; }
    return no;
  },

  checkpoint(b, c, where, nested) {
    if (!isStr(b.id)) err(c, where, 'missing "id"');
    else if (c.checkpoints.has(b.id)) err(c, where, `duplicate checkpoint id "${b.id}"`);
    else c.checkpoints.add(b.id);
    position(c, where, b.at, 'at', false);
    if (nested) warn(c, where, 'checkpoint inside a trigger / branch: a retry resumes at the enclosing top-level beat');
    return newEstimate();
  },

  end() { return newEstimate(); },

  hint(b, c, where) {
    const split = isObj(b.text) && ('touch' in b.text || 'keys' in b.text);
    if (split) {
      for (const key of Object.keys(b.text)) if (key !== 'touch' && key !== 'keys') err(c, where, `"text" has unknown variant "${key}"`);
    }
    for (const [value, field] of split ? [[b.text.touch, 'text.touch'], [b.text.keys, 'text.keys']] : [[b.text, 'text']]) {
      const chars = text(c, where, value, field);
      if (chars > HINT_CHARS) warn(c, where, `"${field}" is ${chars} characters long – hints should stay below ${HINT_CHARS}`);
    }
    oneOf(c, where, b.action, S.HINT_ACTIONS, 'action', !!b.wait);
    number(c, where, b.dur, 'dur', { min: 2, max: 30, required: false });
    if (b.wait !== undefined && typeof b.wait !== 'boolean') err(c, where, '"wait" must be true or false');
    return { ...newEstimate(), other: b.wait ? 4 : 0 };
  },

  ember(b, c, where) { number(c, where, b.value, 'value', { min: 0, max: 100 }); return newEstimate(); },
};

function scale(e, f) { e.talk *= f; e.travel *= f; e.combat *= f; e.other *= f; return e; }

/** Validate a beat list; returns its estimate. `prefix` is the path prefix used in messages ('' for the main script). */
function beatList(c, beats, prefix, nested) {
  const e = newEstimate();
  if (!Array.isArray(beats)) { err(c, prefix || 'script', 'beat list must be an array'); return e; }
  beats.forEach((b, i) => {
    const where = `beat ${prefix}${i}${isObj(b) && typeof b.do === 'string' ? ` (${b.do})` : ''}`;
    c.beats++;
    if (!isObj(b)) { err(c, where, 'beat must be an object {do: …}'); return; }
    if (!S.BEAT_TYPES.includes(b.do) || !BEATS[b.do]) { err(c, where, `unknown beat type ${JSON.stringify(b.do)}`); return; }
    if (b.do === 'end' && i < beats.length - 1 && !nested) warn(c, where, 'beats after "end" are never executed');
    addInto(e, BEATS[b.do](b, c, where, nested));
  });
  return e;
}

// ───────────────────────────────────────────── chapter ─────────────────────────────────────────────

function checkPolyline(c, where, pts, cell) {
  if (!Array.isArray(pts) || pts.length < 2) { err(c, where, 'must be a polyline of at least 2 [x,z] points'); return false; }
  let ok = true;
  pts.forEach((p, i) => {
    if (!Array.isArray(p) || p.length < 2 || !isNum(p[0]) || !isNum(p[1])) { err(c, where, `point ${i} must be [x,z]`); ok = false; return; }
    if (!inBounds(c, p[0], p[1])) { err(c, where, `point ${i} [${p[0]},${p[1]}] is outside the terrain`); ok = false; return; }
    if (i === 0) return;
    const q = pts[i - 1];
    if (!Array.isArray(q) || !isNum(q[0]) || !isNum(q[1])) return;
    const len = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (len <= 0) { err(c, where, `segment ${i - 1}→${i} has zero length`); ok = false; } else if (len < cell * 2) warn(c, where, `segment ${i - 1}→${i} is only ${len.toFixed(1)} m long`);
  });
  return ok;
}

const validSize = (size) => Array.isArray(size) && size.length === 2 && size.every((v) => isNum(v) && v >= 40 && v <= 2000);

function checkTerrain(c, def) {
  const t = def.terrain;
  if (!isObj(t)) { err(c, 'terrain', 'missing terrain definition'); return; }
  knownKeys(c, 'terrain', t, TERRAIN_KEYS);
  if (!validSize(t.size)) err(c, 'terrain', '"size" must be [width, depth] in metres (40 … 2000)');
  number(c, 'terrain', t.cell, 'cell', { min: 0.5, max: 8 });
  number(c, 'terrain', t.seed, 'seed');
  oneOf(c, 'terrain', t.biome, S.BIOMES, 'biome');
  number(c, 'terrain', t.relief, 'relief', { min: 0, max: 40, required: false });
  const cell = isNum(t.cell) ? t.cell : 2;
  if (checkPolyline(c, 'terrain.path', t.path, cell)) {
    c.path = t.path;
    const margin = isNum(t.corridor?.width) ? t.corridor.width * 0.4 : 8;
    t.path.forEach((p, i) => {
      if (p[0] < margin || p[1] < margin || p[0] > c.size[0] - margin || p[1] > c.size[1] - margin) warn(c, 'terrain.path', `point ${i} is closer than ${margin.toFixed(0)} m to the terrain edge`);
    });
  }
  if (!isObj(t.corridor)) err(c, 'terrain', 'missing "corridor"');
  else {
    number(c, 'terrain.corridor', t.corridor.width, 'width', { min: 6, max: 120 });
    number(c, 'terrain.corridor', t.corridor.wall, 'wall', { min: 4, max: 120 });
    number(c, 'terrain.corridor', t.corridor.roughness, 'roughness', { min: 0, max: 1, required: false });
  }
  for (const [i, branch] of (Array.isArray(t.branches) ? t.branches : []).entries()) checkPolyline(c, `terrain.branches[${i}]`, branch, cell);
  if (t.branches !== undefined && !Array.isArray(t.branches)) err(c, 'terrain', '"branches" must be an array of polylines');
  if (t.clearings !== undefined && !Array.isArray(t.clearings)) err(c, 'terrain', '"clearings" must be an array');
  for (const [i, cl] of (Array.isArray(t.clearings) ? t.clearings : []).entries()) {
    position(c, `terrain.clearings[${i}]`, cl?.at, 'at');
    number(c, `terrain.clearings[${i}]`, cl?.r, 'r', { min: 3, max: 120 });
  }
  if (t.water !== undefined) {
    if (!isObj(t.water)) err(c, 'terrain', '"water" must be an object');
    else {
      number(c, 'terrain.water', t.water.level, 'level');
      for (const [i, pool] of (Array.isArray(t.water.pools) ? t.water.pools : []).entries()) {
        position(c, `terrain.water.pools[${i}]`, pool?.at, 'at');
        number(c, `terrain.water.pools[${i}]`, pool?.r, 'r', { min: 1, max: 200 });
      }
    }
  }
}

function checkPois(c, def) {
  if (!isObj(def.pois)) { err(c, 'pois', 'missing pois'); return; }
  for (const [name, xz] of Object.entries(def.pois)) {
    if (!Array.isArray(xz) || xz.length < 2 || !isNum(xz[0]) || !isNum(xz[1])) { err(c, `pois.${name}`, 'must be [x,z]'); continue; }
    if (!inBounds(c, xz[0], xz[1])) { err(c, `pois.${name}`, `[${xz[0]},${xz[1]}] is outside the terrain`); continue; }
    c.pois[name] = xz;
    if (CAMERA_ACTORS.includes(name)) warn(c, `pois.${name}`, 'shadows the cutscene camera target of the same name');
  }
  if (!c.pois.start) err(c, 'pois', 'missing "start" (party spawn position)');
}

/** True when a point lies on walkable ground by construction: near the path, a branch or inside a clearing. */
function reachable(c, def, p) {
  const width = def.terrain?.corridor?.width ?? 20;
  const lanes = [c.path, ...(Array.isArray(def.terrain?.branches) ? def.terrain.branches : [])];
  for (const lane of lanes) if (Array.isArray(lane) && lane.length > 1 && arcPosition(lane, p).off <= width) return true;
  for (const cl of Array.isArray(def.terrain?.clearings) ? def.terrain.clearings : []) {
    const at = typeof cl?.at === 'string' ? c.pois[cl.at] : cl?.at;
    if (Array.isArray(at) && Math.hypot(at[0] - p.x, at[1] - p.z) <= (cl.r ?? 0)) return true;
  }
  return false;
}

function checkProps(c, def) {
  if (!Array.isArray(def.props)) { err(c, 'props', 'missing props array'); return; }
  def.props.forEach((p, i) => {
    const where = `props[${i}]${isObj(p) && p.type ? ` (${p.type}${p.id ? ` ${p.id}` : ''})` : ''}`;
    if (!isObj(p)) { err(c, where, 'prop must be an object'); return; }
    if (!oneOf(c, where, p.type, S.PROP_TYPES, 'type')) return;
    if (S.LINE_PROPS.includes(p.type)) {
      const a = position(c, where, p.from, 'from'), b = position(c, where, p.to, 'to');
      if (a && b && Math.hypot(a.x - b.x, a.z - b.z) <= 0) err(c, where, '"from" and "to" are identical');
      number(c, where, p.height, 'height', { min: 0.2, max: 60, required: false });
      return;
    }
    const at = position(c, where, p.at, 'at');
    if (S.SCATTER_TYPES.includes(p.type)) {
      number(c, where, p.r, 'r', { min: 1, max: 400 });
      number(c, where, p.density, 'density', { min: 0, max: 2, required: false });
      oneOf(c, where, p.species, S.TREE_SPECIES, 'species', false);
      return;
    }
    number(c, where, p.rot, 'rot', { required: false });
    number(c, where, p.scale, 'scale', { min: 0.1, max: 10, required: false });
    for (const key of ['lit', 'landmark']) if (p[key] !== undefined && typeof p[key] !== 'boolean') err(c, where, `"${key}" must be true or false`);
    if (p.type === 'tree') oneOf(c, where, p.species, S.TREE_SPECIES, 'species', false);
    if (!S.OBJECT_TYPES.includes(p.type)) return;
    if (!isStr(p.id)) { warn(c, where, 'interactive object without "id" cannot be referenced by beats'); return; }
    if (c.objects.has(p.id)) { err(c, where, `duplicate object id "${p.id}"`); return; }
    c.objects.set(p.id, p);
    if (at) {
      c.objectPos.set(p.id, at);
      if (!reachable(c, def, at)) warn(c, where, 'lies outside the corridor, branches and clearings – probably unreachable');
    }
    if (p.loot !== undefined) {
      if (!isObj(p.loot)) err(c, where, '"loot" must be an object {gold?, item?, potions?}');
      else {
        number(c, where, p.loot.gold, 'loot.gold', { min: 1, required: false, integer: true });
        number(c, where, p.loot.potions, 'loot.potions', { min: 1, required: false, integer: true });
        if (p.loot.item !== undefined && (!isStr(p.loot.item) || (c.itemIds && !c.itemIds.has(p.loot.item)))) err(c, where, `unknown loot item ${JSON.stringify(p.loot.item)}`);
      }
    }
    if (p.type === 'lorestone') text(c, where, p.text, 'text');
  });
}

function checkNpcs(c, def) {
  if (def.npcs === undefined) return;
  if (!Array.isArray(def.npcs)) { err(c, 'npcs', 'must be an array'); return; }
  def.npcs.forEach((n, i) => {
    const where = `npcs[${i}]`;
    if (!isObj(n) || !isStr(n.id)) { err(c, where, 'npc needs an "id"'); return; }
    if (FIXED_SPEAKERS.includes(n.id)) err(c, where, `id "${n.id}" is a reserved speaker`);
    if (c.present.has(n.id)) err(c, where, `duplicate npc id "${n.id}"`);
    c.present.add(n.id); c.speakers.add(n.id);
    oneOf(c, where, n.model, S.STORY_MODELS, 'model');
    text(c, where, n.name, 'name');
    position(c, where, n.at, 'at');
    number(c, where, n.yaw, 'yaw', { required: false });
    npcOptions(c, where, n);
  });
}

/** Ids of npcs spawned anywhere in a beat list (triggers may run at any time, so they see all of them). */
function spawnedNpcIds(beats, out) {
  for (const b of Array.isArray(beats) ? beats : []) {
    if (!isObj(b)) continue;
    if (b.do === 'npc' && !b.remove && isStr(b.id)) out.add(b.id);
    spawnedNpcIds(b.then, out); spawnedNpcIds(b.else, out);
    for (const o of Array.isArray(b.options) ? b.options : []) spawnedNpcIds(o?.run, out);
  }
  return out;
}

/**
 * Validate one chapter definition.
 * @param {object} def chapter definition (default export of a chapter file)
 * @param {{itemIds?: Set<string>}} [options] known item ids (enables item reference checks)
 * @returns {{errors: string[], warnings: string[], estimateMinutes: number, breakdown: object, beats: number}}
 */
export function validateChapter(def, options = {}) {
  const c = {
    errors: [], warnings: [], size: [Infinity, Infinity], path: [], pois: {}, objects: new Map(), objectPos: new Map(),
    present: new Set(), speakers: new Set(), checkpoints: new Set(), itemIds: options.itemIds ?? null,
    cur: null, beats: 0, sawTitle: false,
  };
  const result = (est) => ({
    errors: c.errors, warnings: c.warnings, beats: c.beats,
    estimateMinutes: Math.round((totalOf(est) / 60) * 10) / 10,
    breakdown: { talk: est.talk / 60, travel: est.travel / 60, combat: est.combat / 60, other: est.other / 60 },
  });
  if (!isObj(def)) { err(c, 'chapter', 'definition must be an object'); return result(newEstimate()); }

  knownKeys(c, 'chapter', def, CHAPTER_KEYS);
  if (!isStr(def.id)) err(c, 'chapter', 'missing "id"');
  number(c, 'chapter', def.index, 'index', { min: -1, integer: true });
  text(c, 'chapter', def.title, 'title');
  text(c, 'chapter', def.subtitle, 'subtitle');
  text(c, 'chapter', def.recap, 'recap');
  number(c, 'chapter', def.enemyLevel, 'enemyLevel', { min: 1, max: 30, integer: true });
  oneOf(c, 'chapter', def.music, S.MUSIC, 'music');
  if (def.env === undefined) err(c, 'chapter', 'missing "env"'); else envPatch(c, 'env', def.env, true);

  if (validSize(def.terrain?.size)) c.size = def.terrain.size;
  checkPois(c, def);
  checkTerrain(c, def);
  checkProps(c, def);
  checkNpcs(c, def);
  for (const [name, xz] of Object.entries(c.pois)) {
    if (!reachable(c, def, { x: xz[0], z: xz[1] })) warn(c, `pois.${name}`, 'lies outside the corridor, branches and clearings – probably unreachable');
  }

  // Main script.
  c.cur = c.pois.start ? { x: c.pois.start[0], z: c.pois.start[1] } : null;
  const story = Array.isArray(def.script) ? beatList(c, def.script, '', false) : newEstimate();
  if (!Array.isArray(def.script) || !def.script.length) err(c, 'script', 'missing or empty script');
  else {
    if (!c.sawTitle) warn(c, 'script', 'no "title" beat');
    if (def.script[def.script.length - 1]?.do !== 'end') warn(c, 'script', 'does not finish with an "end" beat (implicit end is used)');
  }
  const mainMinutes = totalOf(story) / 60;
  if (mainMinutes > 6 && !c.checkpoints.size) warn(c, 'script', `~${mainMinutes.toFixed(0)} min without any checkpoint`);

  // Triggers are optional content that can fire at any time: they may address every npc of the chapter.
  const everyNpc = spawnedNpcIds(def.script, new Set());
  const est = addInto(newEstimate(), story);
  if (def.triggers !== undefined && !Array.isArray(def.triggers)) err(c, 'triggers', 'must be an array');
  const triggerIds = new Set();
  for (const [i, t] of (Array.isArray(def.triggers) ? def.triggers : []).entries()) {
    const where = `triggers[${i}]`;
    if (!isObj(t) || !isStr(t.id)) { err(c, where, 'trigger needs an "id"'); continue; }
    if (triggerIds.has(t.id)) err(c, where, `duplicate trigger id "${t.id}"`);
    triggerIds.add(t.id);
    const at = position(c, where, t.at, 'at');
    number(c, where, t.r, 'r', { min: 1, max: 80, required: false });
    if (t.once !== undefined && typeof t.once !== 'boolean') err(c, where, '"once" must be true or false');
    if (!Array.isArray(t.run) || !t.run.length) { err(c, where, '"run" must be a non-empty beat list'); continue; }
    for (const id of everyNpc) { c.speakers.add(id); c.present.add(id); }
    c.cur = at;
    addInto(est, scale(beatList(c, t.run, `trigger:${t.id}.`, true), 0.5));
  }
  return result(est);
}

/**
 * Validate a list of chapters as a story (unique ids, index === position) plus each chapter on its own.
 * @returns {{id: string, title: string, result: object}[]}
 */
export function validateChapters(story, extras = [], options = {}) {
  const seen = new Set();
  const rows = [];
  const check = (def, expectedIndex) => {
    const result = validateChapter(def, options);
    const id = isObj(def) && isStr(def.id) ? def.id : '?';
    if (seen.has(id)) result.errors.push(`chapter: duplicate chapter id "${id}"`);
    seen.add(id);
    if (expectedIndex !== null && isObj(def) && def.index !== expectedIndex) result.errors.push(`chapter: index is ${def.index} but the chapter is at position ${expectedIndex} in CHAPTERS`);
    rows.push({ id, title: isObj(def) && typeof def.title === 'string' ? def.title : '', result });
  };
  story.forEach((def, i) => check(def, i));
  extras.forEach((def) => check(def, null));
  return rows;
}

// ───────────────────────────────────────────── command line ─────────────────────────────────────────────

async function loadItemIds(root) {
  const file = path.join(root, 'src/combat/items.js');
  if (!fs.existsSync(file)) return null;
  try {
    const mod = await import(pathToFileURL(file).href);
    return mod.ITEMS && Object.keys(mod.ITEMS).length ? new Set(Object.keys(mod.ITEMS)) : null;
  } catch { return null; }      // module needs a browser: item references stay unchecked
}

function printTable(rows) {
  const head = ['Kapitel', 'Titel', 'Beats', 'Fehler', 'Warn.', 'Reden', 'Wege', 'Kampf', 'Sonst.', '≈ Min'];
  const body = rows.map(({ id, title, result: r }) => [id, title, r.beats, r.errors.length, r.warnings.length,
    r.breakdown.talk.toFixed(1), r.breakdown.travel.toFixed(1), r.breakdown.combat.toFixed(1), r.breakdown.other.toFixed(1), r.estimateMinutes.toFixed(1)].map(String));
  const widths = head.map((h, i) => Math.max(h.length, ...body.map((row) => row[i].length)));
  const line = (cells) => cells.map((cell, i) => (i < 2 ? cell.padEnd(widths[i]) : cell.padStart(widths[i]))).join('  ');
  console.log(line(head));
  console.log(widths.map((w) => '─'.repeat(w)).join('  '));
  for (const row of body) console.log(line(row));
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dir = path.join(root, 'src/story/chapters');
  const { CHAPTERS, EXTRA_CHAPTERS = [] } = await import(pathToFileURL(path.join(dir, 'index.js')).href);
  const itemIds = await loadItemIds(root);
  const filter = process.argv.slice(2).filter((a) => !a.startsWith('-'));

  // Chapter files that exist on disk but are not registered are validated too (and reported).
  const extras = [...EXTRA_CHAPTERS];
  const registered = new Set([...CHAPTERS, ...EXTRA_CHAPTERS]);
  const unregistered = [];
  for (const file of fs.readdirSync(dir).filter((f) => /^ch\d+.*\.js$/.test(f)).sort()) {
    const def = (await import(pathToFileURL(path.join(dir, file)).href)).default;
    if (!registered.has(def)) { extras.push(def); unregistered.push(file); }
  }

  let rows = validateChapters(CHAPTERS, extras, { itemIds });
  if (filter.length) rows = rows.filter((r) => filter.includes(r.id));
  if (!rows.length) { console.error('No chapters to validate.'); process.exit(1); }

  printTable(rows);
  const storyMinutes = rows.filter((r) => CHAPTERS.some((c) => c.id === r.id)).reduce((sum, r) => sum + r.result.estimateMinutes, 0);
  console.log(`\nStory: ${CHAPTERS.length} Kapitel, geschätzte Spielzeit ≈ ${storyMinutes.toFixed(0)} min (Ziel ≈ 120 min).`);
  if (!itemIds) console.log('Hinweis: src/combat/items.js nicht ladbar – Gegenstands-Ids wurden nicht geprüft.');
  for (const file of unregistered) console.log(`Hinweis: ${file} ist nicht in src/story/chapters/index.js eingetragen.`);

  let errors = 0;
  for (const { id, result } of rows) {
    for (const e of result.errors) console.log(`✖ ${id}  ${e}`);
    for (const w of result.warnings) console.log(`⚠ ${id}  ${w}`);
    errors += result.errors.length;
  }
  console.log(errors ? `\n${errors} Fehler gefunden.` : '\nKeine Fehler.');
  const preload = spawnSync(process.execPath, [fileURLToPath(new URL('./preload.mjs', import.meta.url)), '--check'], { encoding: 'utf8' });
  if (preload.status) console.log(preload.stdout.trim());
  process.exit(errors || preload.status ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await main();
