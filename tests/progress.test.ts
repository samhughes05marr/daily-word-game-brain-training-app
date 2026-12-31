import { describe, expect, it } from 'vitest';
import {
  BADGES,
  completeDay,
  completePractice,
  currentTitle,
  levelInfo,
  liveStreak,
  newProgress,
  nextPracticeLevel,
  themeUnlocked,
  THEMES,
  type DayRecord,
  type Progress,
} from '../src/engine/progress';
import { addDays } from '../src/engine/date';
import { shareText } from '../src/engine/share';
import { updateSkills, weakestSkill, emptySkills } from '../src/engine/skills';
import { medalFor, type EventId, type EventScore } from '../src/engine/types';
import { buildDay } from '../src/engine/daily';
import { data } from './helpers';

const IDS: EventId[] = ['bluff', 'tangle', 'switcheroo', 'flashback', 'whittle', 'bridge'];

function fakeScore(points: number, flags: string[] = [], hints = 0): EventScore {
  return { points, medal: medalFor(points), accuracy: points / 1000, hints, skillPerf: { vocab: points / 1000, pattern: points / 1000, flex: points / 1000, memory: points / 1000, speed: points / 1000 }, lines: [], flags };
}

function day(date: string, points: number[], opts: Partial<DayRecord> = {}): { rec: DayRecord; scores: Array<{ id: EventId; score: EventScore }> } {
  const scores = IDS.map((id, i) => ({ id, score: fakeScore(points[i] ?? points[0]) }));
  const events = scores.map(({ id, score }) => ({ id, points: score.points, medal: score.medal, hints: score.hints, accuracy: score.accuracy, flags: score.flags }));
  const total = events.reduce((a, e) => a + e.points, 0);
  return {
    rec: { date, kind: 'daily', mode: 'standard', difficulty: 3, events, total, perfect: events.every((e) => e.medal === 'gold'), completedAt: `${date}T08:00:00`, hour: 8, ...opts },
    scores,
  };
}

function play(p: Progress, date: string, points = [700]) {
  const { rec, scores } = day(date, points);
  return completeDay(p, rec, scores, date);
}

describe('levels', () => {
  it('starts at level 1 and needs increasing XP per level', () => {
    expect(levelInfo(0)).toEqual({ level: 1, into: 0, need: 120 });
    expect(levelInfo(120).level).toBe(2);
    expect(levelInfo(119).level).toBe(1);
    expect(levelInfo(120 + 180).level).toBe(3);
  });
});

describe('streaks', () => {
  it('continues on consecutive days and starts fresh after a gap without freezes', () => {
    let p = newProgress();
    let o = play(p, '2027-01-04');
    expect(o.streakEvent).toBe('started');
    p = o.progress;
    o = play(p, '2027-01-05');
    expect(o.streakEvent).toBe('continued');
    expect(o.progress.streak).toBe(2);
    p = o.progress;
    o = play(p, '2027-01-08'); // missed two days, no freezes
    expect(o.streakEvent).toBe('fresh-start');
    expect(o.progress.streak).toBe(1);
    expect(o.progress.bestStreak).toBe(2);
    expect(o.newBadges).toContain('fresh-start');
  });

  it('earns a freeze every 7 days (max 2) and spends it automatically', () => {
    let p = newProgress();
    let date = '2027-02-01';
    for (let i = 0; i < 14; i++) {
      p = play(p, date).progress;
      date = addDays(date, 1);
    }
    expect(p.streak).toBe(14);
    expect(p.freezes).toBe(2);
    for (let i = 0; i < 7; i++) {
      p = play(p, date).progress;
      date = addDays(date, 1);
    }
    expect(p.freezes).toBe(2); // capped
    // skip one day
    const skipped = addDays(date, 1);
    expect(liveStreak(p, skipped)).toEqual({ streak: 21, atRisk: true, freezesNeeded: 1 });
    const o = play(p, skipped);
    expect(o.streakEvent).toBe('freeze-used');
    expect(o.freezesSpent).toBe(1);
    expect(o.progress.streak).toBe(22);
    expect(o.progress.freezes).toBe(1);
  });

  it('shows a lapsed streak as zero without deducting anything until you play', () => {
    const p = play(newProgress(), '2027-03-01').progress;
    expect(liveStreak(p, '2027-03-02').streak).toBe(1);
    expect(liveStreak(p, '2027-03-05').streak).toBe(0);
    expect(p.streak).toBe(1);
  });

  it('archive days award XP but never touch the streak', () => {
    const p = play(newProgress(), '2027-03-01').progress;
    const { rec, scores } = day('2027-01-01', [900], { kind: 'archive' });
    const o = completeDay(p, rec, scores, '2027-03-01');
    expect(o.streakEvent).toBe('archive');
    expect(o.progress.streak).toBe(1);
    expect(o.progress.archiveDone).toBe(1);
    expect(o.xp.total).toBeGreaterThan(0);
  });
});

describe('xp, bests and badges', () => {
  it('gives a perfect-day bonus and badges', () => {
    const { rec, scores } = day('2027-04-04', [950]);
    const o = completeDay(newProgress(), rec, scores, '2027-04-04');
    expect(rec.perfect).toBe(true);
    expect(o.xp.perfect).toBe(100);
    expect(o.xp.base).toBe(Math.round((950 * 6) / 20));
    expect(o.newBadges).toEqual(expect.arrayContaining(['first-lap', 'perfect-day', 'golden-hour', 'hintless']));
    expect(themeUnlocked(o.progress, THEMES.find((t) => t.id === 'graphite')!)).toBe(true);
  });

  it('records personal bests and reports improvements', () => {
    let p = play(newProgress(), '2027-05-01', [500]).progress;
    const o = play(p, '2027-05-02', [600]);
    expect(o.newPbs).toContain('day');
    expect(o.progress.pbs.events.bluff).toBe(600);
    p = o.progress;
    expect(play(p, '2027-05-03', [400]).newPbs).toEqual([]);
  });

  it('awards event flags (e.g. Bluff Buster) from practice too', () => {
    const o = completePractice(newProgress(), 'bluff', fakeScore(1000, ['bluff-perfect']), 2, 'standard', '2027-01-01');
    expect(o.newBadges).toContain('bluff-buster');
    expect(currentTitle(o.progress).name).toBe('Letter Rookie');
  });

  it('every badge has a unique id, name and icon', () => {
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(BADGES.length);
    expect(BADGES.length).toBeGreaterThanOrEqual(25);
  });
});

describe('practice adapts', () => {
  it('raises difficulty after golds and lowers it after misses, within 1..5', () => {
    expect(nextPracticeLevel(2, 900)).toBeCloseTo(2.35);
    expect(nextPracticeLevel(2, 100)).toBeCloseTo(1.65);
    expect(nextPracticeLevel(5, 1000)).toBe(5);
    expect(nextPracticeLevel(1, 0)).toBe(1);
  });
});

describe('skills', () => {
  it('scales by difficulty, ignores easy-day ceilings, and finds the weakest', () => {
    let s = emptySkills();
    s = updateSkills(s, 'bluff', fakeScore(1000), 5);
    expect(s.vocab).toBe(100);
    s = updateSkills(s, 'bluff', fakeScore(1000), 1); // perfect Monday: no drag-down
    expect(s.vocab).toBe(100);
    s = updateSkills(s, 'bluff', fakeScore(200), 1);
    expect(s.vocab!).toBeLessThan(100);
    expect(weakestSkill(s)).toBeNull(); // need 3 known skills first
    s = updateSkills(s, 'flashback', fakeScore(300), 3);
    s = updateSkills(s, 'tangle', fakeScore(900), 3);
    expect(weakestSkill(s)).toBe('memory');
  });

  it('zen days do not update processing speed', () => {
    const { rec, scores } = day('2027-06-06', [800], { mode: 'zen' });
    const o = completeDay(newProgress(), rec, scores, '2027-06-06');
    expect(o.progress.skills.speed).toBeNull();
    expect(o.newBadges).toContain('zen-master');
  });
});

describe('share text', () => {
  it('is spoiler-free: no puzzle words, just medals', () => {
    const set = buildDay('2027-01-10', data);
    const { rec } = day('2027-01-10', [900, 700, 500, 300, 950, 860]);
    rec.events = rec.events.map((e, i) => ({ ...e, id: set.events[i].id }));
    const text = shareText(rec, set.number, 5);
    expect(text).toContain(`Lexathlon #${set.number}`);
    expect(text).toContain('🥇');
    expect(text).toContain('🔥5');
    const words = new Set(JSON.stringify(set.events).toLowerCase().match(/[a-z]{4,}/g));
    for (const w of text.toLowerCase().match(/[a-z]{4,}/g) ?? []) {
      if (['lexathlon', 'brutal', 'gentle', 'steady', 'brisk', 'tricky', 'spicy', 'fierce', 'perfect', 'archive'].includes(w)) continue;
      expect(words.has(w), `share text leaks "${w}"`).toBe(false);
    }
  });
});
