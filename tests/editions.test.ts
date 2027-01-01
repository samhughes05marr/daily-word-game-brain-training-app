import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDay, numbersInfo, verify } from '../src/engine/daily';
import { addDays } from '../src/engine/date';
import { EDITION2_START, editionOf } from '../src/engine/edition';
import { CORE_EVENTS, NUMBER_EVENTS, WILDCARDS } from '../src/engine/types';
import { bluffFormatFor, type BluffPuzzle } from '../src/engine/puzzles/bluff';
import type { TanglePuzzle } from '../src/engine/puzzles/tangle';
import type { SwitcherooPuzzle } from '../src/engine/puzzles/switcheroo';
import { ctx, data } from './helpers';

const fixture: Record<string, string> = JSON.parse(readFileSync(new URL('./fixtures/edition1-days.json', import.meta.url), 'utf8'));

describe('editions', () => {
  it('every 2026 day (and 1 Jan 2027) is byte-for-byte the puzzle set it always was', () => {
    const dates = Object.keys(fixture);
    expect(dates.length).toBe(366);
    const changed = dates.filter((d) => createHash('sha256').update(JSON.stringify(buildDay(d, data))).digest('hex').slice(0, 16) !== fixture[d]);
    expect(changed).toEqual([]);
  });

  it('switches edition on EDITION2_START', () => {
    expect(editionOf(addDays(EDITION2_START, -1))).toBe(1);
    expect(editionOf(EDITION2_START)).toBe(2);
    expect(buildDay(addDays(EDITION2_START, -1), data).events).toHaveLength(6);
    const day = buildDay(EDITION2_START, data);
    expect(day.events).toHaveLength(7);
    expect(day.events.map((e) => e.id).slice(0, 5)).toEqual(CORE_EVENTS);
    expect(NUMBER_EVENTS).toContain(day.numbers);
    expect(WILDCARDS).toContain(day.wildcard);
  });

  it('edition 2 days verify, rotate the numbers slot and vary Bluff, Tangle and Switcheroo', () => {
    let prevNum = '';
    const formats = new Set<string>();
    const sets = new Set<string>();
    let triples = 0;
    for (let i = 0; i < 28; i++) {
      const date = addDays(EDITION2_START, i);
      const day = buildDay(date, data);
      const c = ctx(i + 366);
      for (const e of day.events) expect(verify(e.puzzle, c).issues, `${date} ${e.id}`).toEqual([]);
      expect(day.numbers).not.toBe(prevNum);
      prevNum = day.numbers!;
      expect(numbersInfo(date)?.id).toBe(day.numbers);
      const bluff = day.events.find((e) => e.id === 'bluff')!.puzzle as BluffPuzzle;
      formats.add(bluff.format!);
      const sw = day.events.find((e) => e.id === 'switcheroo')!.puzzle as SwitcherooPuzzle;
      sets.add(sw.setId!);
      const tg = day.events.find((e) => e.id === 'tangle')!.puzzle as TanglePuzzle;
      expect(tg.pull).toBe('submit');
      if (tg.items[2].c) triples++;
    }
    expect(formats.size).toBe(4);
    expect(sets.size).toBeGreaterThanOrEqual(14);
    expect(triples).toBeGreaterThanOrEqual(8); // Fri, Sat, Sun
    expect(new Set([0, 1, 2, 3].map(bluffFormatFor)).size).toBe(4);
  });
});
