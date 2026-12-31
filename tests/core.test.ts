import { describe, expect, it } from 'vitest';
import { Rng, cyrb128, deckSlice } from '../src/engine/rng';
import { decodeFrontCoded, encodeFrontCoded } from '../src/engine/frontcode';
import { addDays, dayIndex, isoFromIndex, isValidISO, puzzleNumber, weekday } from '../src/engine/date';
import { WEEKDAY_DIFFICULTY, difficultyFor, labelFor } from '../src/engine/difficulty';
import { at, medalFor } from '../src/engine/types';

describe('rng', () => {
  it('is deterministic per seed and differs across seeds', () => {
    const a = new Rng('x');
    const b = new Rng('x');
    const c = new Rng('y');
    const sa = Array.from({ length: 20 }, () => a.nextU32());
    expect(Array.from({ length: 20 }, () => b.nextU32())).toEqual(sa);
    expect(Array.from({ length: 20 }, () => c.nextU32())).not.toEqual(sa);
  });

  it('stays in range and is roughly uniform', () => {
    const r = new Rng('uniform');
    const buckets = new Array(10).fill(0);
    for (let i = 0; i < 20000; i++) {
      const x = r.int(10);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(10);
      buckets[x]++;
    }
    for (const b of buckets) expect(b).toBeGreaterThan(1700);
  });

  it('shuffle is a permutation; fork is independent and stable', () => {
    const r = new Rng('s');
    const arr = Array.from({ length: 50 }, (_, i) => i);
    expect(r.shuffle(arr).sort((a, b) => a - b)).toEqual(arr);
    expect(new Rng('root').fork('a').nextU32()).toBe(new Rng('root').fork('a').nextU32());
    expect(new Rng('root').fork('a').nextU32()).not.toBe(new Rng('root').fork('b').nextU32());
  });

  it('cyrb128 is stable (guards against accidental changes that would reshuffle every day)', () => {
    expect(cyrb128('lexathlon')).toEqual(cyrb128('lexathlon'));
    expect(new Rng('lexathlon-v1|2026-01-01').nextU32()).toMatchInlineSnapshot(`2597540984`);
  });

  it('deckSlice never repeats within one pass of the pool', () => {
    const pool = Array.from({ length: 100 }, (_, i) => i);
    const seen = new Set<number>();
    for (let day = 0; day < 10; day++) for (const x of deckSlice(pool, 'deck', day, 10)) seen.add(x);
    expect(seen.size).toBe(100);
    // full-length decks rotate with the day instead of always starting at the same card
    expect(deckSlice(pool, 'deck', 1, 7, 100)[0]).not.toBe(deckSlice(pool, 'deck', 2, 7, 100)[0]);
  });
});

describe('front coding', () => {
  it('round-trips sorted unique words', () => {
    const words = ['apple', 'applesauce', 'apply', 'banana', 'band', 'bandana', 'a', 'zebra'];
    expect(decodeFrontCoded(encodeFrontCoded(words))).toEqual([...new Set(words)].sort());
    expect(encodeFrontCoded(['abc', 'abd']).length).toBeLessThan('abcabd'.length + 2);
  });
});

describe('dates and difficulty', () => {
  it('numbers puzzles from the epoch and survives DST and leap years', () => {
    expect(dayIndex('2026-01-01')).toBe(0);
    expect(puzzleNumber('2026-12-20')).toBe(354);
    expect(isoFromIndex(dayIndex('2028-02-29'))).toBe('2028-02-29');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(isValidISO('2026-02-30')).toBe(false);
  });

  it('runs gentle Monday to brutal Sunday', () => {
    expect(weekday('2026-12-21')).toBe(1);
    expect(difficultyFor('2026-12-21')).toBe(1);
    expect(difficultyFor('2026-12-27')).toBe(5);
    const monToSun = [1, 2, 3, 4, 5, 6, 0].map((d) => WEEKDAY_DIFFICULTY[d]);
    for (let i = 1; i < monToSun.length; i++) expect(monToSun[i]).toBeGreaterThan(monToSun[i - 1]);
    expect(labelFor(1).name).toBe('Gentle');
    expect(labelFor(5).name).toBe('Brutal');
  });

  it('interpolates and awards medals at fixed thresholds', () => {
    expect(at(1, 10, 20)).toBe(10);
    expect(at(5, 10, 20)).toBe(20);
    expect(at(3, 10, 20)).toBe(15);
    expect(medalFor(850)).toBe('gold');
    expect(medalFor(849)).toBe('silver');
    expect(medalFor(650)).toBe('silver');
    expect(medalFor(400)).toBe('bronze');
    expect(medalFor(399)).toBe('none');
  });
});
