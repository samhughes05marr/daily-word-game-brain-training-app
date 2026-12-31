import { describe, expect, it } from 'vitest';
import { cardInsights, dayInsight, eventInsight, eventPlays, ordinal, rowDelta, type History } from '../src/engine/insights';
import type { DayRecord } from '../src/engine/progress';
import type { EventId } from '../src/engine/types';
import { joinSave, mergeSaves, splitSave, stableJSON } from '../src/state/merge';
import { freshState, migrate, type DayPlay, type SaveState } from '../src/state/store';

const EV: EventId[] = ['bluff', 'tangle', 'switcheroo', 'flashback', 'whittle', 'bridge'];

function day(date: string, pts: number[], completedAt = `${date}T20:00:00.000Z`): DayPlay {
  const events = EV.map((id, i) => ({ id, points: pts[i], medal: pts[i] >= 850 ? ('gold' as const) : ('none' as const), hints: 0, accuracy: 1, flags: [] }));
  const record: DayRecord = { date, kind: 'daily', mode: 'standard', difficulty: 2, events, total: pts.reduce((a, b) => a + b, 0), perfect: false, completedAt, hour: 20 };
  const results = Object.fromEntries(EV.map((id, i) => [id, { result: {} as never, score: { points: pts[i] } as never, at: completedAt }]));
  return { date, kind: 'daily', mode: 'standard', results, startedAt: `${date}T19:00:00.000Z`, record };
}

const save = (days: DayPlay[], extra: Partial<SaveState> = {}): SaveState => ({ ...freshState(), days: Object.fromEntries(days.map((d) => [d.date, d])), ...extra });

describe('merging saves', () => {
  it('keeps completed days from both sides', () => {
    const a = save([day('2026-12-01', [500, 500, 500, 500, 500, 500])]);
    const b = save([day('2026-12-02', [600, 600, 600, 600, 600, 600])]);
    const m = mergeSaves(a, b);
    expect(Object.keys(m.days).sort()).toEqual(['2026-12-01', '2026-12-02']);
  });

  it('a completed day beats a partial one, and partial days combine event by event', () => {
    const done = day('2026-12-03', [700, 700, 700, 700, 700, 700]);
    const partial: DayPlay = { ...done, record: undefined, results: { bluff: done.results.bluff } };
    expect(mergeSaves(save([partial]), save([done])).days['2026-12-03'].record).toBeTruthy();
    const p2: DayPlay = { ...done, record: undefined, results: { tangle: done.results.tangle } };
    expect(Object.keys(mergeSaves(save([partial]), save([p2])).days['2026-12-03'].results).sort()).toEqual(['bluff', 'tangle']);
  });

  it('a fresh device never wipes cloud progress', () => {
    const cloud = save([day('2026-12-01', [900, 900, 900, 900, 900, 900])]);
    cloud.progress = { ...cloud.progress, xp: 800, dailiesDone: 1, streak: 1 };
    cloud.settings = { ...cloud.settings, onboarded: true, theme: 'ink' };
    cloud.settingsAt = 5;
    const m = mergeSaves(freshState(), cloud);
    expect(m.progress.xp).toBe(800);
    expect(m.settings.onboarded).toBe(true);
    expect(m.settings.theme).toBe('ink');
    expect(Object.keys(m.days)).toEqual(['2026-12-01']);
  });

  it('a reset wins over older history but keeps what came after it', () => {
    const old = save([day('2026-12-01', [500, 500, 500, 500, 500, 500])]);
    old.progress = { ...old.progress, xp: 900, dailiesDone: 1 };
    const reset = save([], { resetAt: Date.parse('2026-12-05T00:00:00Z') });
    const m = mergeSaves(old, reset);
    expect(Object.keys(m.days)).toEqual([]);
    expect(m.progress.xp).toBe(0);
    const later = save([day('2026-12-06', [500, 500, 500, 500, 500, 500])]);
    expect(Object.keys(mergeSaves(reset, later).days)).toEqual(['2026-12-06']);
  });

  it('documents round-trip and compare by content', () => {
    const s = save([day('2026-12-01', [500, 600, 700, 800, 900, 1000])], { log: [{ at: '2026-12-01T10:00:00Z', id: 'bluff', points: 700, d: 2 }] });
    const docs = splitSave(s);
    expect(Object.keys(docs).sort()).toEqual(['day-2026-12-01', 'profile']);
    const back = migrate(joinSave(JSON.parse(JSON.stringify(docs))));
    expect(stableJSON(back)).toBe(stableJSON(s));
    expect(stableJSON({ b: 1, a: [1, { d: 2, c: 3 }] })).toBe(stableJSON({ a: [1, { c: 3, d: 2 }], b: 1 }));
    for (const body of Object.values(docs)) expect(JSON.stringify(body).length).toBeLessThan(256 * 1024);
  });
});

describe('history-aware feedback', () => {
  const hist: History = {
    days: {
      '2026-12-01': day('2026-12-01', [500, 600, 700, 800, 400, 600]),
      '2026-12-02': day('2026-12-02', [600, 650, 700, 820, 420, 600]),
      '2026-12-03': day('2026-12-03', [700, 700, 720, 840, 410, 650]),
    },
    log: [{ at: '2026-12-02T09:00:00.000Z', id: 'bluff', points: 550, d: 2 }],
  };

  it('collects plays in time order, practice included', () => {
    expect(eventPlays(hist, 'bluff').map((p) => p.points)).toEqual([500, 550, 600, 700]);
    expect(eventPlays(hist, 'bluff', '2026-12-03').map((p) => p.points)).toEqual([500, 550, 600]);
  });

  it('names a first play, a personal best, a dip and steady form', () => {
    expect(eventInsight([], 500, 2, 'bluff').tone).toBe('first');
    const prior = eventPlays(hist, 'bluff');
    const pb = eventInsight(prior, 820, 2, 'bluff');
    expect(pb.tone).toBe('best');
    expect(pb.headline).toContain('120 above your old 700');
    const dip = eventInsight(prior, 380, 2, 'bluff');
    expect(dip.tone).toBe('down');
    expect(dip.detail).toContain('700');
    const hard = eventInsight(prior, 380, 4.5, 'bluff');
    expect(hard.headline).toContain('tougher');
    expect(eventInsight(prior, 590, 2, 'bluff').tone).toBe('steady');
    expect(pb.stats.find((s) => s.label === 'Rank')?.value).toBe('1st of 5');
    expect(pb.spark.at(-1)).toBe(820);
  });

  it('reads a whole day against previous days, weekdays and each event', () => {
    const rec = day('2026-12-08', [900, 900, 900, 900, 400, 900]).record!; // a Tuesday, like 12-01
    const d = dayInsight(hist, rec);
    expect(d.tone).toBe('best');
    expect(d.lines.join(' ')).toMatch(/best Tuesday/);
    expect(d.standout?.id).toBeDefined();
    expect(d.spark.at(-1)?.total).toBe(rec.total);
    expect(dayInsight({ days: {} }, rec).tone).toBe('first');
  });

  it('gives the day card a reason to play and a row tag', () => {
    const lines = cardInsights(hist, '2026-12-08', EV);
    expect(lines[0]).toMatch(/^Last Tuesday you scored/);
    expect(lines).toContain('Each of your last three days beat the one before.');
    expect(rowDelta(hist, 'bluff', '2026-12-08', 900)?.best).toBe(true);
    expect(rowDelta(hist, 'whittle', '2026-12-08', 300)?.dir).toBe('down');
    expect(cardInsights({ days: {} }, '2026-12-08', EV)).toEqual([]);
  });

  it('ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st']);
  });
});
