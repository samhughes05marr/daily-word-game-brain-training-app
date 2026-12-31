/**
 * The wildcard rotation, shared by daily.ts and by generators that need their own history.
 * The wildcard is never the same two days running; it is computed iteratively from the epoch
 * (cached and extended on demand), so every device agrees without a server.
 */
import { dayIndex } from './date';
import { cyrb128 } from './rng';
import { WILDCARDS, type EventId } from './types';

export const SEED_VERSION = 'lexathlon-v1';

const slots: number[] = []; // wildcard slot per day index
const daysOf: number[][] = WILDCARDS.map(() => []); // day indices on which each wildcard ran

function extendTo(n: number) {
  while (slots.length <= n) {
    const i = slots.length;
    let cur: number;
    if (i === 0) cur = cyrb128(`${SEED_VERSION}|wild|0`)[0] % WILDCARDS.length;
    else {
      const step = 1 + (cyrb128(`${SEED_VERSION}|wild|${i}`)[0] % (WILDCARDS.length - 1));
      cur = (slots[i - 1] + step) % WILDCARDS.length;
    }
    slots.push(cur);
    daysOf[cur].push(i);
  }
}

/** Today's wildcard and how many earlier days featured it (drives its content deck). */
export function wildcardAt(index: number): { id: EventId; ordinal: number } {
  const n = Math.max(0, index);
  extendTo(n);
  const slot = slots[n];
  // ordinal = position of n in that wildcard's day list
  const list = daysOf[slot];
  let lo = 0;
  let hi = list.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid] < n) lo = mid + 1;
    else hi = mid;
  }
  return { id: WILDCARDS[slot], ordinal: lo };
}

export function wildcardInfo(iso: string): { id: EventId; ordinal: number } {
  return wildcardAt(dayIndex(iso));
}

/** Day index of a wildcard's k-th appearance (k counted from 0). */
export function wildcardDay(id: EventId, k: number): number {
  const slot = WILDCARDS.indexOf(id);
  while (daysOf[slot].length <= k) extendTo(slots.length + 64);
  return daysOf[slot][k];
}
