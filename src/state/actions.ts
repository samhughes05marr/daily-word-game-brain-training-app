/** State transitions triggered by play. All reward maths lives in the engine (pure, tested). */
import type { DaySet, PuzzleResult } from '../engine/daily';
import { completeDay, completePractice, type DayRecord, type PracticeOutcome } from '../engine/progress';
import type { EventId, EventScore, Mode } from '../engine/types';
import { todayISO } from '../engine/date';
import { getState, setState, type DayPlay } from './store';

export function dayPlay(date: string): DayPlay | undefined {
  return getState().days[date];
}

/** Start (or resume) a day. The mode locks in at the first event so it can't change mid-day. */
export function ensureDay(date: string, mode: Mode): DayPlay {
  const existing = getState().days[date];
  if (existing) return existing;
  const kind: DayPlay['kind'] = date === todayISO() ? 'daily' : 'archive';
  const play: DayPlay = { date, kind, mode, results: {}, startedAt: new Date().toISOString() };
  setState((s) => ({ ...s, days: { ...s.days, [date]: play } }));
  return play;
}

/** Save one event's result. When it completes the day, apply rewards and return true. */
export function saveEventResult(day: DaySet, id: EventId, result: PuzzleResult, score: EventScore): boolean {
  let finished = false;
  setState((s) => {
    const prev = s.days[day.date] ?? { date: day.date, kind: day.date === todayISO() ? 'daily' : 'archive', mode: s.settings.mode, results: {}, startedAt: new Date().toISOString() };
    if (prev.record) return s; // day already complete: replays don't change history
    const results = { ...prev.results, [id]: { result, score, at: new Date().toISOString() } };
    let play: DayPlay = { ...prev, results };
    let progress = s.progress;
    if (day.events.every((e) => results[e.id])) {
      finished = true;
      const now = new Date();
      const events = day.events.map((e) => {
        const sc = results[e.id]!.score;
        return { id: e.id, points: sc.points, medal: sc.medal, hints: sc.hints, accuracy: sc.accuracy, flags: sc.flags };
      });
      // a daily started on its own day stays a daily even if finished after midnight
      const kind: DayRecord['kind'] = prev.kind;
      const record: DayRecord = {
        date: day.date,
        kind,
        mode: prev.mode,
        difficulty: day.difficulty,
        events,
        total: events.reduce((a, e) => a + e.points, 0),
        perfect: events.every((e) => e.medal === 'gold'),
        completedAt: now.toISOString(),
        hour: now.getHours(),
      };
      const outcome = completeDay(s.progress, record, day.events.map((e) => ({ id: e.id, score: results[e.id]!.score })), todayISO(now));
      const { progress: p, ...rest } = outcome;
      progress = p;
      play = { ...play, record, outcome: rest, skills: { before: { ...s.progress.skills }, after: { ...p.skills } } };
    }
    return { ...s, progress, days: { ...s.days, [day.date]: play } };
  });
  return finished;
}

export function savePractice(id: EventId, score: EventScore, d: number, mode: Mode): PracticeOutcome {
  let out!: PracticeOutcome;
  setState((s) => {
    out = completePractice(s.progress, id, score, d, mode, todayISO());
    const log = [...(s.log ?? []), { at: new Date().toISOString(), id, points: score.points, d }].slice(-400);
    return { ...s, progress: out.progress, log };
  });
  return out;
}

export function setTitle(id: string) {
  setState((s) => ({ ...s, progress: { ...s.progress, title: id } }));
}
