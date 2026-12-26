// Tunables of the game shell: frame clamps, save keys, default profile/settings, URL options and the
// built-in title diorama. Pure data and small pure helpers, no engine imports.

/** Longest simulation step (seconds). */
export const MAX_DT = 0.05;
/** A slow frame may cover this much time (seconds) in two steps, as long as a step takes less than STEP_BUDGET milliseconds. */
export const MAX_FRAME = 0.1;
export const STEP_BUDGET = 9;
/** Touch devices: frames that follow the last one sooner than this (ms) are left out, so 120 Hz screens draw 60 pictures. */
export const MIN_FRAME_MS = 10;
/** Milliseconds between two pictures while a menu covers the game. */
export const MENU_FRAME_MS = 60;
/** Seconds without graphics before the player is offered to reload. */
export const GRAPHICS_WAIT = 5;

/** Fail sequence: world slows to FAIL_TIME_WARP for FAIL_SLOWMO_TIME real seconds before the game-over screen. */
export const FAIL_TIME_WARP = 0.28;
export const FAIL_SLOWMO_TIME = 1.1;
/** Rate (1/s) at which the shell's own time warp eases back to 1. */
export const WARP_RECOVERY = 3.2;

/** Seconds of play between automatic profile saves. */
export const AUTOSAVE_INTERVAL = 30;

/** Checkpoints heal the party to this fraction of max hp and guarantee at least this many potions. */
export const CHECKPOINT_HEAL = 0.6;
export const CHECKPOINT_POTIONS = 1;
export const START_POTIONS = 2;

/** Where Milo stands relative to the hero on spawn / party teleports (metres). */
export const MILO_OFFSET = 1.5;

/** Fade and loading-screen timings (seconds). */
export const FADE_OUT = 0.45;
export const FADE_IN = 0.9;

/** Persistence. */
export const STORAGE_PROFILE = 'glutpfad.profile.v1';
export const STORAGE_SETTINGS = 'glutpfad.settings.v1';
export const CLOUD_DOC = 'glutpfad';             // data/users/<id>/glutpfad
export const CLOUD_WRITE_GAP = 6000;             // ms between two cloud writes
export const CLOUD_RETRY = 12000;                // ms before an unconfirmed cloud read is repeated
export const CLOUD_RETRIES = 5;
export const CLOUD_WAIT = 2500;                  // ms the title screen waits for a first cloud answer
export const HOT_WAIT = 1500;                    // ms the boot waits for the reload snapshot

export const QUALITY_MODES = ['auto', 'low', 'medium', 'high'];
/** 2: `completed`, `parked`, checkpoint `id` and `granted`. Older saves are migrated by sanitizeProfile(). */
export const PROFILE_VERSION = 2;
const CHAPTER_LIMIT = 40, LEVEL_LIMIT = 20, SKILL_RANK_LIMIT = 9;

/** @returns {object} factory-fresh settings (contract §4) */
export function defaultSettings() {
  return { quality: 'auto', music: 0.7, sfx: 0.9, camSens: 1, invertY: false, lefty: false, damageNumbers: true, vibration: true,
    seenControls: false, seenTurnNote: false, autoTier: null };
}

/** @returns {object} factory-fresh profile (contract §4); `classId` stays null until a game was started */
export function defaultProfile() {
  return {
    version: PROFILE_VERSION, saveId: null, classId: null, difficulty: 'normal', level: 1, xp: 0, skillPoints: 0, skills: {},
    equipment: { weapon: null, armor: null, trinket: null }, inventory: [], potions: START_POTIONS, gold: 0,
    chapterIndex: 0, checkpoint: null, completed: [], parked: null, atCamp: false, flags: {},
    stats: { kills: 0, deaths: 0, playTime: 0, secrets: 0 },
  };
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);
const whole = (v, fallback, min = 0, max = 1e9) => Math.min(max, Math.max(min, Math.round(num(v, fallback))));
const strings = (list) => (Array.isArray(list) ? list.filter((v) => typeof v === 'string') : []);

/** A stored checkpoint in the current shape, or null when it cannot be resumed. */
function sanitizeCheckpoint(cp) {
  if (!isObject(cp) || !Number.isInteger(cp.beat) || cp.beat < 0) return null;
  return { id: typeof cp.id === 'string' ? cp.id : null, beat: cp.beat, flags: isObject(cp.flags) ? cp.flags : {},
    potions: whole(cp.potions, 0), found: strings(cp.found), granted: strings(cp.granted) };
}

/** Skill ranks as positive integers; anything else is dropped. */
function sanitizeSkills(raw) {
  const out = {};
  if (isObject(raw)) for (const [id, rank] of Object.entries(raw)) if (rank >= 1 && Number.isFinite(rank)) out[id] = whole(rank, 1, 1, SKILL_RANK_LIMIT);
  return out;
}

/** Story indices of the finished chapters. Saves from before version 2 only know the current chapter. */
function sanitizeCompleted(raw, chapterIndex, finished) {
  if (!Array.isArray(raw.completed)) return Array.from({ length: chapterIndex + (finished ? 1 : 0) }, (_, i) => i);
  return [...new Set(raw.completed.filter((i) => Number.isInteger(i) && i >= 0 && i < CHAPTER_LIMIT))].sort((a, b) => a - b);
}

/**
 * Bring stored settings into the current shape (unknown keys dropped, bad values replaced by defaults).
 * @param {object} raw
 * @returns {object}
 */
export function sanitizeSettings(raw) {
  const d = defaultSettings();
  if (!isObject(raw)) return d;
  return {
    quality: QUALITY_MODES.includes(raw.quality) ? raw.quality : d.quality,
    music: Math.min(1, Math.max(0, num(raw.music, d.music))),
    sfx: Math.min(1, Math.max(0, num(raw.sfx, d.sfx))),
    camSens: Math.min(3, Math.max(0.2, num(raw.camSens, d.camSens))),
    invertY: !!raw.invertY, lefty: !!raw.lefty,
    damageNumbers: raw.damageNumbers !== false, vibration: raw.vibration !== false,
    seenControls: raw.seenControls === true, seenTurnNote: raw.seenTurnNote === true,
    autoTier: raw.autoTier !== 'auto' && QUALITY_MODES.includes(raw.autoTier) ? raw.autoTier : null,      // where 'auto' settled last time
  };
}

/**
 * Bring a stored profile into the current shape. Returns null for anything that is not a started game.
 * @param {object} raw
 * @returns {object|null}
 */
export function sanitizeProfile(raw) {
  if (!isObject(raw) || typeof raw.classId !== 'string' || !['elf', 'dwarf', 'human'].includes(raw.classId)) return null;
  const d = defaultProfile(), flags = isObject(raw.flags) ? raw.flags : {};
  const chapterIndex = whole(raw.chapterIndex, 0, 0, CHAPTER_LIMIT);
  const inventory = [...new Set(strings(raw.inventory))];
  const equipment = { ...d.equipment }, stats = { ...d.stats };
  for (const slot of Object.keys(equipment)) if (inventory.includes(raw.equipment?.[slot])) equipment[slot] = raw.equipment[slot];
  for (const key of Object.keys(stats)) stats[key] = Math.max(0, num(raw.stats?.[key], 0));
  if (Number.isFinite(raw.stats?.startedAt)) stats.startedAt = raw.stats.startedAt;
  const parked = isObject(raw.parked) && Number.isInteger(raw.parked.chapterIndex) && raw.parked.chapterIndex >= 0
    ? { chapterIndex: Math.min(CHAPTER_LIMIT, raw.parked.chapterIndex), checkpoint: sanitizeCheckpoint(raw.parked.checkpoint),
      flags: isObject(raw.parked.flags) ? raw.parked.flags : null } : null;
  return {
    version: PROFILE_VERSION,
    saveId: typeof raw.saveId === 'string' ? raw.saveId : null,
    classId: raw.classId,
    difficulty: ['story', 'normal', 'hard'].includes(raw.difficulty) ? raw.difficulty : d.difficulty,
    level: whole(raw.level, 1, 1, LEVEL_LIMIT),
    xp: Math.max(0, num(raw.xp, 0)),
    skillPoints: whole(raw.skillPoints, 0, 0, LEVEL_LIMIT),
    skills: sanitizeSkills(raw.skills),
    equipment, inventory,
    potions: whole(raw.potions, d.potions),
    gold: whole(raw.gold, 0),
    chapterIndex,
    checkpoint: sanitizeCheckpoint(raw.checkpoint),
    completed: sanitizeCompleted(raw, chapterIndex, flags.finished === true),
    parked, atCamp: raw.atCamp === true, flags, stats,
  };
}

/**
 * Options from the page URL (only meaningful on plain static hosting; an artifact frame passes none).
 * @param {string} [search] location.search
 * @returns {{debug:boolean, classId:string|null, chapter:string|null, quality:string|null, autopilot:boolean, mute:boolean,
 *   god:boolean, difficulty:string|null, checkpoint:boolean}}
 */
export function readUrlOptions(search = globalThis.location?.search ?? '') {
  const q = new URLSearchParams(search);
  const flag = (k) => q.get(k) === '1' || q.get(k) === 'true';
  const cls = q.get('class');
  const quality = q.get('quality');
  return {
    debug: flag('debug'),
    classId: ['elf', 'dwarf', 'human'].includes(cls) ? cls : null,
    chapter: q.get('chapter'),
    quality: QUALITY_MODES.includes(quality) ? quality : null,
    autopilot: flag('autopilot'),
    mute: flag('mute'),
    god: flag('god'),
    difficulty: ['story', 'normal', 'hard'].includes(q.get('difficulty')) ? q.get('difficulty') : null,
    checkpoint: flag('checkpoint'),
  };
}

/**
 * The title backdrop: a tiny night diorama built by the normal level pipeline. Milo's lantern stands on the
 * knoll at `hill`; the camera circles it (see TITLE_ORBIT).
 */
export const TITLE_CHAPTER = {
  id: 'title', index: -1, title: 'Glutpfad', subtitle: '', enemyLevel: 1, music: 'title',
  env: { preset: 'moonlit', weather: 'fireflies', weatherIntensity: 1, fogDensity: 0.009, wind: 0.25, stars: 0.9, clouds: 0.45, ridges: 0.9, exposure: 1.32, sunIntensity: 1.35, ambientIntensity: 0.62, saturation: 0.86, vignette: 0.36, skyTop: 0x0f1930, skyHorizon: 0x5d7396, ridgeColor: 0x27354c },
  terrain: {
    size: [140, 140], cell: 2, seed: 41, biome: 'meadow',
    path: [[70, 22], [64, 46], [70, 70], [78, 94], [70, 118]],
    corridor: { width: 50, wall: 7, roughness: 0.5 },
    clearings: [{ at: 'hill', r: 7, raise: 5 }],
    relief: 4,
  },
  pois: { start: [70, 66], hill: [70, 70] },
  props: [
    { type: 'forest', at: [34, 34], r: 13, density: 0.7, species: 'pine' },
    { type: 'forest', at: [106, 40], r: 13, density: 0.7, species: 'pine' },
    { type: 'forest', at: [108, 102], r: 13, density: 0.7, species: 'oak' },
    { type: 'forest', at: [36, 106], r: 13, density: 0.7, species: 'pine' },
    { type: 'tree', at: [60, 78], species: 'dead', scale: 1.15 },
    { type: 'grassfield', at: [70, 70], r: 22, density: 0.8 },
    { type: 'bushes', at: [81, 66], r: 5, density: 0.5 },
    { type: 'ruin_pillar', at: [62, 62], rot: 0.5 },
    { type: 'ruin_arch', at: [84, 58], rot: 2.2 },
    { type: 'ruin_wall', at: [79, 84], rot: 0.9 },
  ],
  npcs: [], triggers: [], script: [],
};

/** Camera orbit of the title diorama (metres, radians per second). */
export const TITLE_ORBIT = { radius: 3.7, height: 0.95, lookHeight: 1.02, speed: 0.055, bob: 0.12, fov: 46 };
