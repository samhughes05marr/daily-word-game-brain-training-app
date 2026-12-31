/**
 * Usage-aware content decks.
 *
 * A pool is permuted once (seeded). Each day deals from the position where the previous days
 * left off, so content only repeats after the whole pool has been used. "Where the previous
 * days left off" depends on how much each weekday consumes: a pool of rare words only used on
 * Sundays should advance on Sundays, not every day.
 */
import { WEEKDAY_DIFFICULTY } from './difficulty';
import { deckSlice } from './rng';

/** EPOCH (2026-01-01) is a Thursday. */
const EPOCH_WEEKDAY = 4;
export const weekdayOfIndex = (i: number) => (((EPOCH_WEEKDAY + i) % 7) + 7) % 7;

/**
 * Position in a deck for a given day, when weekday wd consumes usage(wd) cards.
 * Returns the deal position and today's quota.
 */
export function cadence(dayIndex: number, usage: (weekday: number) => number): { pos: number; quota: number } {
  const w = Array.from({ length: 7 }, (_, rel) => Math.max(0, Math.ceil(usage(weekdayOfIndex(rel)))));
  const perWeek = w.reduce((a, b) => a + b, 0);
  const week = Math.floor(dayIndex / 7);
  const rel = ((dayIndex % 7) + 7) % 7;
  let pos = week * perWeek;
  for (let r = 0; r < rel; r++) pos += w[r];
  return { pos, quota: w[rel] };
}

/** Full rotated deck starting where today begins; today's fresh cards are the first `quota`. */
export function dealFrom<T>(pool: readonly T[], seed: string, pos: number): T[] {
  return deckSlice(pool, seed, pos, 1, pool.length);
}

/** Expected share of draws landing on each value when value = clamp(round(centre + U(-spread, spread))). */
export function roundedUniformShare(centre: number, spread: number, value: number, lo: number, hi: number): number {
  let hits = 0;
  const N = 201;
  for (let k = 0; k < N; k++) {
    const u = -spread + (2 * spread * k) / (N - 1);
    const v = Math.min(hi, Math.max(lo, Math.round(centre + u)));
    if (v === value) hits++;
  }
  return hits / N;
}

export const difficultyOfWeekday = (wd: number) => WEEKDAY_DIFFICULTY[wd];
