// Persistence of profile and settings (G.save).
// Three layers, each optional: localStorage (fast, per browser), the hosting page's per-user cloud document
// (`window.claude.use('db')`, private under data/users/<id>/) and the page-reload snapshot (`window.claude.hot`).
// The game never waits for any of them and runs with none.
import { G } from './ctx.js';
import {
  STORAGE_PROFILE, STORAGE_SETTINGS, CLOUD_DOC, CLOUD_WRITE_GAP, CLOUD_RETRY, CLOUD_RETRIES, CLOUD_WAIT, HOT_WAIT,
  defaultProfile, defaultSettings, sanitizeProfile, sanitizeSettings,
} from './config.js';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clone = (v) => JSON.parse(JSON.stringify(v));

function readLocal(key) {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function writeLocal(key, value) {
  try {
    if (value === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}

/** A stored game: {savedAt, playTime, saveId, profile}. Null when `raw` holds no started game. */
function toRecord(raw) {
  if (!isObject(raw)) return null;
  const profile = sanitizeProfile(raw.profile);
  if (!profile) return null;
  return { savedAt: Number.isFinite(raw.savedAt) ? raw.savedAt : 0, playTime: profile.stats.playTime ?? 0, saveId: profile.saveId, profile };
}

/** Whether two records belong to the same journey (saves from before journeys had an id count as the same). */
const sameJourney = (a, b) => !a || !b || !a.saveId || !b.saveId || a.saveId === b.saveId;

/**
 * Which of two records is further on. Within one journey the play time decides, because it only ever grows and no clock is
 * involved; the time of saving settles a tie. Two different journeys can only be told apart by the time of saving.
 */
function isNewer(a, b) {
  if (!b) return !!a;
  if (!a) return false;
  if (sameJourney(a, b) && a.playTime !== b.playTime) return a.playTime > b.playTime;
  if (a.savedAt !== b.savedAt) return a.savedAt > b.savedAt;
  return a.playTime > b.playTime;
}

/**
 * Create the save system.
 * @param {{namespace?:string}} [options] a namespace keeps test runs apart from the real save: its own storage keys
 *   and no cloud
 * @returns {object} G.save: loadProfile, saveProfile, loadSettings, saveSettings, hasSave, clear (contract §4) plus
 *   init, restoreHot, flush, adoptPending, status
 */
export function createSave(options = {}) {
  const ns = options.namespace ? `.${options.namespace}` : '';
  const KEY_PROFILE = STORAGE_PROFILE + ns, KEY_SETTINGS = STORAGE_SETTINGS + ns;
  const cloudAllowed = !ns;
  let local = null;                 // record last written to / read from localStorage
  let sessionStart = Date.now();    // a save id created after this moment belongs to this visit
  const cloud = {
    asked: false, doc: null, ready: false, answered: false, tries: 0,
    writing: false, timer: 0, lastWrite: 0, lastBody: '', dirty: false, dead: false,
    pending: null,                  // a stored game found too late to load it; while it waits, nothing is written
    hold: false,                    // … and it belongs to another journey than the one being played
    told: 0,                        // savedAt of the pending game the player was told about
  };
  let firstAnswer = null;           // resolves once the cloud answered (or cannot answer)
  let resolveFirst = null;
  let announce = null;

  const live = () => (G.profile?.classId ? G.profile : null);

  function currentRecord(stamp) {
    const profile = live();
    if (!profile) return null;
    return { savedAt: stamp, playTime: profile.stats?.playTime ?? 0, saveId: profile.saveId ?? null, profile };
  }

  /** When the active profile reached its present state: now, or the time of the last save if nothing changed since. */
  const stampOf = (profile) => (local && JSON.stringify(profile) === JSON.stringify(local.profile) ? local.savedAt : Date.now());

  /** Keep a stored game for the title screen and say so. */
  function holdBack(remote, otherJourney) {
    cloud.pending = remote;
    cloud.hold = otherJourney;
    if (cloud.told === remote.savedAt) return;
    cloud.told = remote.savedAt;
    announce?.('Ein gespeicherter Spielstand wurde gefunden. Er steht im Titelmenü unter „Fortsetzen“ bereit.');
  }

  /** Make `record` the active game: it replaces G.profile and the local copy. */
  function adopt(record) {
    local = { savedAt: record.savedAt, playTime: record.playTime, saveId: record.saveId, profile: clone(record.profile) };
    G.profile = clone(record.profile);
    G.flags = G.profile.flags;
    writeLocal(KEY_PROFILE, { v: 1, savedAt: local.savedAt, profile: local.profile });
    G.events.emit('save:adopted', { profile: G.profile });
  }

  // ───────────────────────────── cloud ─────────────────────────────

  async function openCloud() {
    const use = globalThis.window?.claude?.use;
    if (typeof use !== 'function') return null;
    const [db, user] = await Promise.all([
      Promise.resolve(use.call(window.claude, 'db')).catch(() => null),
      Promise.resolve(use.call(window.claude, 'user')).catch(() => null),
    ]);
    if (!db || !user) return null;
    const id = await user.id();
    if (!id) return null;
    return db.doc(`data/users/${id}/${CLOUD_DOC}`);
  }

  /** Decide between the cloud's game and the one in this browser once the store has answered for real. */
  function mergeCloud(remote, remoteSettings) {
    if (remoteSettings && !readLocal(KEY_SETTINGS)) {
      Object.assign(G.settings, sanitizeSettings(remoteSettings));
      writeLocal(KEY_SETTINGS, G.settings);
      G.events.emit('settings:changed', { settings: G.settings });
    }
    const mine = currentRecord(local?.savedAt ?? 0) ?? local;
    if (!remote) { cloud.dirty ||= !!mine; return; }          // nothing stored yet: this browser's game goes up
    cloud.pending = null; cloud.hold = false;                 // an earlier answer from the store's cache is outdated now
    const idle = G.state === 'boot' || G.state === 'title';
    if (sameJourney(mine, remote)) {
      if (!isNewer(remote, mine)) { cloud.dirty ||= isNewer(mine, remote); return; }
      if (idle) adopt(remote); else holdBack(remote, false);
      return;
    }
    // Two different journeys. One begun in this visit, before the cloud could answer, never silently replaces a
    // longer one stored for this person: the stored one is offered again at the title instead.
    const startedBlind = (mine.profile?.stats?.startedAt ?? 0) >= sessionStart;
    if (startedBlind && remote.playTime > mine.playTime) {
      holdBack(remote, true);
    } else if (isNewer(remote, mine)) {
      if (idle) adopt(remote); else holdBack(remote, true);
    } else {
      cloud.dirty = true;
    }
  }

  async function readCloud() {
    try {
      cloud.doc ??= await openCloud();
      if (!cloud.doc) { cloud.dead = true; return true; }
      const snap = await cloud.doc.get();
      const confirmed = snap?.metadata?.fromCache !== true;
      const data = snap?.exists ? snap.data() : null;
      if (!confirmed && !data) return false;          // an unconfirmed "nothing" says nothing about what is stored
      mergeCloud(toRecord(data), isObject(data?.settings) ? data.settings : null);
      if (confirmed) {
        cloud.ready = true;
        scheduleCloud();
      }
      return confirmed || !!data;
    } catch {
      return false;
    }
  }

  async function startCloud() {
    for (cloud.tries = 0; cloud.tries <= CLOUD_RETRIES && !cloud.ready && !cloud.dead; cloud.tries++) {
      if (await readCloud()) markAnswered();
      if (cloud.ready || cloud.dead) break;
      await sleep(CLOUD_RETRY);
    }
    markAnswered();
  }

  function markAnswered() {
    cloud.answered = true;
    resolveFirst?.();
    resolveFirst = null;
  }

  /** The document as it should be stored: the game of this browser (if one was started) and the settings. */
  function cloudBody() {
    const rec = local, settings = { ...G.settings, autoTier: null };        // what this device can draw says nothing about others
    if (!rec) return { v: 1, savedAt: Date.now(), settings };
    return { v: 1, savedAt: rec.savedAt, playTime: rec.playTime, saveId: rec.saveId, profile: rec.profile, settings };
  }

  /** Body text without the clock, to tell real changes from a mere re-save. */
  const fingerprint = (body) => JSON.stringify({ ...body, savedAt: 0 });

  function scheduleCloud() {
    if (!cloud.ready || cloud.pending || cloud.dead || cloud.timer || cloud.writing || !cloud.dirty) return;
    const wait = Math.max(0, cloud.lastWrite + CLOUD_WRITE_GAP - Date.now());
    cloud.timer = setTimeout(() => { cloud.timer = 0; writeCloud(); }, wait);
  }

  async function writeCloud() {
    if (!cloud.ready || cloud.pending || cloud.dead || cloud.writing || !cloud.dirty) return;
    const body = cloudBody();
    const text = fingerprint(body);
    cloud.dirty = false;
    if (text === cloud.lastBody) return;                 // nothing but the clock changed
    cloud.writing = true;
    try {
      await cloud.doc.set(body);
      cloud.lastBody = text;
    } catch (err) {
      const code = err?.code;
      if (code && code !== 'unavailable' && code !== 'resource_exhausted') cloud.dead = true;   // cannot succeed in this visit
      else cloud.dirty = true;
    } finally {
      cloud.writing = false;
      cloud.lastWrite = Date.now();
    }
    scheduleCloud();                                     // whatever changed while this write was under way
  }

  // ───────────────────────────── public API ─────────────────────────────

  const save = {
    /**
     * Read settings and profile from this browser into G and start the cloud lookup in the background.
     * @param {{toast?:(text:string)=>void}} [opts] `toast` announces a cloud save found too late to load directly
     */
    init(opts) {
      announce = opts?.toast ?? null;
      sessionStart = Date.now();
      save.loadSettings();
      save.loadProfile();
      if (cloud.asked) return;
      cloud.asked = true;
      if (!cloudAllowed || typeof globalThis.window?.claude?.use !== 'function') { cloud.dead = true; cloud.answered = true; return; }
      firstAnswer = new Promise((resolve) => { resolveFirst = resolve; });
      startCloud().catch(markAnswered);
    },

    /**
     * Take over the state kept across a page reload (republish) and register the snapshot callback.
     * Resolves quickly even when the host never answers.
     * @returns {Promise<void>}
     */
    restoreHot() {
      const hot = globalThis.window?.claude?.hot;
      if (!hot) return Promise.resolve();
      const apply = (data) => {
        if (!isObject(data)) return;
        if (isObject(data.settings)) {
          Object.assign(G.settings, sanitizeSettings(data.settings));
          writeLocal(KEY_SETTINGS, G.settings);
          G.events.emit('settings:changed', { settings: G.settings });
        }
        const rec = toRecord(data);
        if (rec && (G.state === 'boot' || G.state === 'title') && isNewer(rec, currentRecord(local?.savedAt ?? 0) ?? local)) adopt(rec);
      };
      try {
        hot.snapshot?.(() => {
          const profile = live();
          return { savedAt: profile ? stampOf(profile) : Date.now(), settings: { ...G.settings }, profile: profile ? clone(profile) : null };
        });
      } catch { /* snapshots are optional */ }
      if (typeof hot.ready !== 'function') { apply(hot.data ?? {}); return Promise.resolve(); }
      return Promise.race([
        new Promise((resolve) => {
          try { hot.ready((data) => { apply(data ?? {}); resolve(); }); } catch { resolve(); }
        }),
        sleep(HOT_WAIT),
      ]);
    },

    /** Load the stored profile into G.profile (a fresh default profile when nothing is stored). */
    loadProfile() {
      const raw = readLocal(KEY_PROFILE);
      local = toRecord(raw);
      G.profile = local ? clone(local.profile) : defaultProfile();
      G.flags = G.profile.flags;
      return G.profile;
    },

    /**
     * Persist G.profile (no-op before a game was started). The time of saving moves on only when something changed, so
     * an old save that was merely looked at never passes for new progress on another device.
     */
    saveProfile() {
      const profile = live();
      if (!profile) return false;
      const rec = currentRecord(stampOf(profile));
      local = { savedAt: rec.savedAt, playTime: rec.playTime, saveId: rec.saveId, profile: clone(rec.profile) };
      const ok = writeLocal(KEY_PROFILE, { v: 1, savedAt: local.savedAt, profile: local.profile });
      cloud.dirty = true;
      scheduleCloud();
      return ok;
    },

    /** Load settings into G.settings (defaults when nothing is stored). */
    loadSettings() {
      G.settings = sanitizeSettings(readLocal(KEY_SETTINGS) ?? defaultSettings());
      return G.settings;
    },

    /** Persist G.settings. */
    saveSettings() {
      if (!G.settings) return false;
      const ok = writeLocal(KEY_SETTINGS, G.settings);
      cloud.dirty = true;
      scheduleCloud();
      return ok;
    },

    /**
     * Whether a game can be continued. Waits briefly for a first cloud answer when this browser holds none.
     * @returns {Promise<boolean>}
     */
    async hasSave() {
      if (live() || local || cloud.pending) return true;
      if (firstAnswer && !cloud.answered) await Promise.race([firstAnswer, sleep(CLOUD_WAIT)]);
      return !!(live() || local || cloud.pending);
    },

    /**
     * A game found in the cloud after this visit had already moved on. Call at the title screen: it becomes the
     * active profile — unless the one in this browser has meanwhile been played longer; then that one stays and is
     * stored instead.
     * @returns {boolean} true when a profile was taken over
     */
    adoptPending() {
      const rec = cloud.pending;
      if (!rec) return false;
      const mine = currentRecord(local?.savedAt ?? 0);
      const keepMine = !!mine && (cloud.hold ? mine.playTime >= rec.playTime : !isNewer(rec, mine));
      cloud.pending = null; cloud.hold = false;
      if (keepMine) { cloud.dirty = true; scheduleCloud(); return false; }
      adopt(rec);
      return true;
    },

    /** Forget the stored game (a new game is about to start). Settings stay. */
    clear() {
      local = null;
      cloud.pending = null; cloud.hold = false;
      writeLocal(KEY_PROFILE, null);
      G.profile = defaultProfile();
      G.flags = G.profile.flags;
    },

    /** Mark the profile as a journey begun now (used by newGame). */
    stampNewGame(profile) {
      profile.saveId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      profile.stats.startedAt = Date.now();
    },

    /** Write the profile now (page is being hidden). */
    flush() {
      save.saveProfile();
      if (cloud.timer && Date.now() - cloud.lastWrite >= CLOUD_WRITE_GAP) { clearTimeout(cloud.timer); cloud.timer = 0; writeCloud(); }
    },

    /** Diagnostic snapshot for the debug overlay. */
    get status() {
      return { local: !!local, cloud: cloud.dead ? 'off' : cloud.ready ? 'ready' : cloud.asked ? 'waiting' : 'idle', pending: !!cloud.pending, hold: cloud.hold };
    },
  };
  return save;
}
