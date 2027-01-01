/**
 * Feedback that draws on the player's own history: every score is read against their bests,
 * recent averages, previous attempts and the difficulty they faced. Pure and unit-tested.
 * Tone rule: specific and encouraging. A dip is context, never a scolding.
 */
import { WEEKDAY_NAMES, weekday } from './date';
import { difficultyFor } from './difficulty';
import { EVENTS } from './events';
import type { DayRecord } from './progress';
import type { EventId } from './types';

export interface HistDay {
  date: string;
  kind: 'daily' | 'archive';
  startedAt: string;
  results: Partial<Record<EventId, { score: { points: number }; at?: string }>>;
  record?: DayRecord;
}
export interface HistPractice {
  at: string;
  id: EventId;
  points: number;
  d: number;
}
export interface History {
  days: Record<string, HistDay>;
  log?: HistPractice[];
}

export interface Play {
  at: string;
  points: number;
  kind: 'daily' | 'archive' | 'practice';
  d: number;
  date?: string;
}

export interface Stat {
  label: string;
  value: string;
  note?: string;
  dir?: 'up' | 'down' | 'flat';
}

export type Tone = 'first' | 'best' | 'up' | 'steady' | 'down';

export interface EventInsight {
  tone: Tone;
  headline: string;
  detail?: string;
  stats: Stat[];
  /** recent scores, oldest first, the current one last */
  spark: number[];
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const fmt = (n: number) => Math.round(n).toLocaleString('en-GB');
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${fmt(Math.abs(n))}`;
export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${s}`;
}
const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Every recorded play of one event, oldest first. `excludeDate` drops that day's play. */
export function eventPlays(h: History, id: EventId, excludeDate?: string): Play[] {
  const out: Play[] = [];
  for (const day of Object.values(h.days)) {
    if (day.date === excludeDate) continue;
    const r = day.results[id];
    if (!r) continue;
    out.push({ at: r.at ?? day.record?.completedAt ?? day.startedAt, points: r.score.points, kind: day.kind, d: day.record?.difficulty ?? difficultyFor(day.date), date: day.date });
  }
  for (const p of h.log ?? []) if (p.id === id) out.push({ at: p.at, points: p.points, kind: 'practice', d: p.d });
  return out.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}

/** How many plays in a row (ending with the latest) each beat the one before. */
function climbing(xs: number[]): number {
  let k = 0;
  for (let i = xs.length - 1; i > 0 && xs[i] > xs[i - 1]; i--) k++;
  return k;
}

/** Read one event score against the player's earlier plays of that event. */
export function eventInsight(prior: Play[], points: number, d: number | undefined, id: EventId): EventInsight {
  const name = EVENTS[id].name;
  const n = prior.length;
  const spark = [...prior.slice(-11).map((p) => p.points), points];
  if (!n) {
    return { tone: 'first', headline: `Your first ${name} on record.`, detail: 'This score is your benchmark. From now on you’re racing yourself.', stats: [], spark };
  }
  const best = Math.max(...prior.map((p) => p.points));
  const recent = prior.slice(-5);
  const avg = Math.round(mean(recent.map((p) => p.points)));
  const last = prior[n - 1];
  const rank = 1 + prior.filter((p) => p.points > points).length;
  const recentD = mean(recent.map((p) => p.d));
  const harder = d !== undefined && d - recentD >= 0.8;
  const easier = d !== undefined && recentD - d >= 0.8;
  const climb = climbing(spark);

  let tone: Tone;
  let headline: string;
  let detail: string | undefined;
  if (points > best) {
    tone = 'best';
    headline = `New personal best, ${fmt(points - best)} above your old ${fmt(best)}.`;
    detail = harder ? 'And on a harder card than you’ve been playing. That’s real progress.' : n >= 4 ? `Best of ${n + 1} attempts.` : undefined;
  } else if (points === best) {
    tone = 'best';
    headline = `Equal to your best ${name}.`;
  } else if (points - avg >= 60) {
    tone = 'up';
    headline = `${signed(points - avg)} on your recent average of ${fmt(avg)}.`;
    detail = rank <= 3 && n >= 3 ? `Your ${ordinal(rank)} best ${name} of ${n + 1}.` : easier ? 'A gentler card helped, but you took the chance.' : undefined;
  } else if (avg - points >= 80) {
    tone = 'down';
    if (harder) {
      headline = 'A tougher card than you’ve been playing.';
      detail = `${fmt(avg - points)} under your recent average of ${fmt(avg)}, against a harder set. Your best is still ${fmt(best)}.`;
    } else {
      headline = `Below your usual ${fmt(avg)}.`;
      detail = `Off rounds happen to everyone. Your best ${name} is ${fmt(best)}, and the trend matters more than any single round.`;
    }
  } else {
    tone = 'steady';
    headline = 'Right on your usual form.';
    detail = `Within ${fmt(Math.abs(points - avg))} of your recent average of ${fmt(avg)}.`;
  }
  if (climb >= 3 && tone !== 'down') detail = `${detail ? `${detail} ` : ''}That’s ${climb} improvements in a row.`;

  const stats: Stat[] = [
    { label: 'Your best', value: fmt(best), note: points > best ? 'until now' : undefined },
    { label: recent.length >= 5 ? 'Last 5 average' : `Average of ${recent.length}`, value: fmt(avg), note: signed(points - avg), dir: points > avg + 15 ? 'up' : points < avg - 15 ? 'down' : 'flat' },
    { label: 'Last time', value: fmt(last.points), note: signed(points - last.points), dir: points > last.points ? 'up' : points < last.points ? 'down' : 'flat' },
  ];
  if (n >= 2) stats.push({ label: 'Rank', value: `${ordinal(rank)} of ${n + 1}` });
  return { tone, headline, detail, stats, spark };
}

// ------------------------------------------------------------------ whole days
export interface DayInsight {
  tone: Tone;
  headline: string;
  lines: string[];
  stats: Stat[];
  /** recent completed-day totals, oldest first, this day last */
  spark: Array<{ date: string; total: number }>;
  standout?: { id: EventId; delta: number };
  lagging?: { id: EventId; delta: number };
}

export const completedDays = (h: History, excludeDate?: string): DayRecord[] =>
  Object.values(h.days)
    .filter((d) => d.record && d.date !== excludeDate)
    .map((d) => d.record!)
    .sort((a, b) => (a.completedAt < b.completedAt ? -1 : a.completedAt > b.completedAt ? 1 : 0));

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
export const countWord = (n: number) => WORDS[n] ?? String(n);

export function dayInsight(h: History, rec: DayRecord): DayInsight {
  const all = completedDays(h, rec.date);
  // totals are only comparable between days with the same number of events (2027 added one)
  const prior = all.filter((r) => r.events.length === rec.events.length);
  const n = prior.length;
  const spark = [...prior.slice(-13).map((r) => ({ date: r.date, total: r.total })), { date: rec.date, total: rec.total }];
  const wd = WEEKDAY_NAMES[weekday(rec.date)];

  // per-event: how did each score compare with that event's own average?
  let standout: DayInsight['standout'];
  let lagging: DayInsight['lagging'];
  for (const e of rec.events) {
    const plays = eventPlays(h, e.id, rec.date).slice(-5);
    if (plays.length < 2) continue;
    const delta = Math.round(e.points - mean(plays.map((p) => p.points)));
    if (delta >= 60 && (!standout || delta > standout.delta)) standout = { id: e.id, delta };
    if (delta <= -80 && (!lagging || delta < lagging.delta)) lagging = { id: e.id, delta };
  }

  if (!n) {
    if (all.length) {
      const k = countWord(rec.events.length);
      const lines = [`Days now include a numbers event, so totals run to ${fmt(rec.events.length * 1000)}. From here, ${k}-event days are compared with each other.`];
      if (standout) lines.push(`Standout: ${EVENTS[standout.id].name}, ${signed(standout.delta)} on your average.`);
      if (lagging) lines.push(`${EVENTS[lagging.id].name} came in ${fmt(-lagging.delta)} under your average.`);
      return { tone: 'first', headline: `Your first ${k}-event day`, lines, stats: [], spark, standout, lagging };
    }
    const lines = ['Every future day gets compared with this one, so you can watch yourself improve.'];
    return { tone: 'first', headline: 'Your first full day on record', lines, stats: [], spark, standout, lagging };
  }

  const best = Math.max(...prior.map((r) => r.total));
  const prev = prior[n - 1];
  const recent = prior.slice(-7);
  const avg = Math.round(mean(recent.map((r) => r.total)));
  const rank = 1 + prior.filter((r) => r.total > rec.total).length;
  const golds = rec.events.filter((e) => e.medal === 'gold').length;
  const avgGolds = mean(recent.map((r) => r.events.filter((e) => e.medal === 'gold').length));
  const same = prior.filter((r) => weekday(r.date) === weekday(rec.date));

  let tone: Tone;
  let headline: string;
  const lines: string[] = [];
  if (rec.total > best) {
    tone = 'best';
    headline = 'Your best day yet';
    lines.push(`${fmt(rec.total)} beats your previous best of ${fmt(best)}.`);
  } else if (rec.total - avg >= 250) {
    tone = 'up';
    headline = 'Well above your form';
    lines.push(`${signed(rec.total - avg)} on your recent average of ${fmt(avg)}${n >= 2 ? `, your ${ordinal(rank)} best of ${n + 1}` : ''}.`);
  } else if (avg - rec.total >= 350) {
    tone = 'down';
    headline = rec.difficulty >= 4 ? 'A hard card, well fought' : 'A quieter day';
    lines.push(`${fmt(avg - rec.total)} under your recent average of ${fmt(avg)}. Your best day is still ${fmt(best)}.`);
  } else {
    tone = 'steady';
    headline = 'Right on your form';
    lines.push(`Within ${fmt(Math.abs(rec.total - avg))} of your recent average of ${fmt(avg)}.`);
  }

  lines.push(`${signed(rec.total - prev.total)} on your last completed day (${fmt(prev.total)}, ${shortDate(prev.date)}).`);
  if (same.length) {
    const bestSame = Math.max(...same.map((r) => r.total));
    lines.push(rec.total > bestSame ? `Your best ${wd} so far, up from ${fmt(bestSame)}.` : `Your ${wd} best is ${fmt(bestSame)}.${weekday(rec.date) === 0 ? ' Sundays are the hardest card of the week.' : ''}`);
  }
  if (golds - avgGolds >= 1.5) lines.push(`${golds} golds, against your usual ${avgGolds.toFixed(1)}.`);
  if (standout) lines.push(`Standout: ${EVENTS[standout.id].name}, ${signed(standout.delta)} on your average.`);
  if (lagging) lines.push(`${EVENTS[lagging.id].name} came in ${fmt(-lagging.delta)} under your average. A practice round or two will help.`);

  const stats: Stat[] = [
    { label: recent.length >= 7 ? '7-day average' : `Average of ${recent.length}`, value: fmt(avg), note: signed(rec.total - avg), dir: rec.total > avg + 50 ? 'up' : rec.total < avg - 50 ? 'down' : 'flat' },
    { label: 'Best day', value: fmt(Math.max(best, rec.total)), note: rec.total > best ? 'today' : shortDate(prior.find((r) => r.total === best)!.date) },
    { label: 'Days completed', value: fmt(n + 1) },
  ];
  return { tone, headline, lines, stats, spark, standout, lagging };
}

// ------------------------------------------------------------------ before you play
/** One or two lines for the day card, drawn from history. Empty for new players. */
export function cardInsights(h: History, date: string, events: EventId[]): string[] {
  const prior = completedDays(h, date).filter((r) => r.events.length === events.length);
  const out: string[] = [];
  // a numbers event you have never played gets a heads-up
  const fresh = events.find((id) => EVENTS[id].family === 'numbers' && eventPlays(h, id).length === 0);
  if (fresh && completedDays(h, date).length) out.push(`New today: ${EVENTS[fresh].name}, a numbers event. ${EVENTS[fresh].tagline}`);
  const wd = weekday(date);
  const lastSame = [...prior].reverse().find((r) => weekday(r.date) === wd && r.date < date);
  if (lastSame) {
    const golds = lastSame.events.filter((e) => e.medal === 'gold').length;
    out.push(`Last ${WEEKDAY_NAMES[wd]} you scored ${fmt(lastSame.total)}${golds ? ` with ${golds} gold${golds > 1 ? 's' : ''}` : ''}. Can you beat it?`);
  }
  const totals = prior.slice(-3).map((r) => r.total);
  if (totals.length === 3 && totals[2] > totals[1] && totals[1] > totals[0]) out.push('Each of your last three days beat the one before.');

  // the event on today's card that has been scoring furthest under the rest
  const avgs = events
    .map((id) => {
      const plays = eventPlays(h, id, date).slice(-5);
      return { id, n: plays.length, avg: mean(plays.map((p) => p.points)) };
    })
    .filter((x) => x.n >= 2);
  if (avgs.length >= 3 && out.length < 2) {
    const low = avgs.reduce((a, b) => (b.avg < a.avg ? b : a));
    const rest = mean(avgs.filter((x) => x !== low).map((x) => x.avg));
    if (rest - low.avg >= 100) out.push(`${EVENTS[low.id].name} is your lowest-scoring event on this card (average ${fmt(low.avg)}). Take it steady.`);
  }
  return out.slice(0, 2);
}

/** Small tag for a finished event row: personal best, or the gap to its recent average. */
export function rowDelta(h: History, id: EventId, date: string, points: number): { text: string; dir: 'up' | 'down' | 'flat'; best: boolean } | null {
  const prior = eventPlays(h, id, date);
  if (prior.length < 1) return null;
  const best = Math.max(...prior.map((p) => p.points));
  if (points > best) return { text: 'New best', dir: 'up', best: true };
  const avg = mean(prior.slice(-5).map((p) => p.points));
  const d = Math.round(points - avg);
  if (Math.abs(d) < 15) return { text: 'On form', dir: 'flat', best: false };
  return { text: `${signed(d)} vs avg`, dir: d > 0 ? 'up' : 'down', best: false };
}

// ------------------------------------------------------------------ form per event (progress)
export interface EventForm {
  id: EventId;
  plays: number;
  best: number;
  avg: number;
  /** recent five vs the five before; null until there are enough plays */
  trend: number | null;
  spark: number[];
}

export function eventForms(h: History, ids: EventId[]): EventForm[] {
  return ids.map((id) => {
    const p = eventPlays(h, id).map((x) => x.points);
    const last5 = p.slice(-5);
    const prev5 = p.slice(-10, -5);
    return {
      id,
      plays: p.length,
      best: p.length ? Math.max(...p) : 0,
      avg: Math.round(mean(last5)),
      trend: prev5.length >= 3 && last5.length >= 3 ? Math.round(mean(last5) - mean(prev5)) : null,
      spark: p.slice(-12),
    };
  });
}
