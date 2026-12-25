// Chapter registry. Chapter files are pure data; this is the only place that lists them.
// To add a chapter: one import line + one entry in CHAPTERS (story order, chapter.index === array position).
import sandbox from './ch00_sandbox.js';

/** Story chapters in play order (ch01 … ch10). */
export const CHAPTERS = [];

/** Chapters outside the story (test fixtures), reachable by id only. */
export const EXTRA_CHAPTERS = [sandbox];

/**
 * Look up a chapter by story index (number or numeric string) or by id ('ch03', 'sandbox').
 * While no story chapter is registered yet, index lookups fall back to the sandbox so the game stays startable.
 * @param {number|string} idOrIndex
 * @returns {object|null} chapter definition
 */
export function getChapter(idOrIndex) {
  const numeric = typeof idOrIndex === 'number' || (typeof idOrIndex === 'string' && /^-?\d+$/.test(idOrIndex.trim()));
  if (numeric) {
    const index = Number(idOrIndex);
    return CHAPTERS[index] ?? (CHAPTERS.length === 0 && index === 0 ? sandbox : null);
  }
  return CHAPTERS.find((c) => c.id === idOrIndex) ?? EXTRA_CHAPTERS.find((c) => c.id === idOrIndex) ?? null;
}
