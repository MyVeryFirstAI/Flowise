// Chapter registry. Chapter files are pure data; this is the only place that lists them.
// To add a chapter: one import line + one entry in CHAPTERS (story order, chapter.index === array position).
import sandbox from './ch00_sandbox.js';
import ch01 from './ch01.js';
import ch02 from './ch02.js';
import ch03 from './ch03.js';
import ch04 from './ch04.js';
import ch05 from './ch05.js';
import ch06 from './ch06.js';
import ch07 from './ch07.js';
import ch08 from './ch08.js';
import ch09 from './ch09.js';
import ch10 from './ch10.js';

/** Story chapters in play order (ch01 … ch10). */
export const CHAPTERS = [ch01, ch02, ch03, ch04, ch05, ch06, ch07, ch08, ch09, ch10];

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
