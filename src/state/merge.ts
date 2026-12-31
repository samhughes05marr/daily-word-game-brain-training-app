/**
 * Merging two saves (this device and the cloud copy, or two devices) without losing history.
 *
 * Principles: completed days are history and are never dropped; partial days combine
 * event by event; cumulative progress comes from whichever side has done more, with
 * monotonic fields (bests, badges) taken as the union; settings follow the newer edit.
 * A reset on either side wins over everything that happened before it.
 */
import type { Progress } from '../engine/progress';
import type { DayPlay, PracticeEntry, SaveState } from './store';

const activity = (p: Progress) => p.dailiesDone + p.archiveDone + p.practiceDone;

function mergeDay(a: DayPlay, b: DayPlay): DayPlay {
  if (a.record && b.record) return a.record.completedAt <= b.record.completedAt ? a : b; // first completion is history
  if (a.record) return a;
  if (b.record) return b;
  const [main, other] = Object.keys(a.results).length >= Object.keys(b.results).length ? [a, b] : [b, a];
  return {
    ...main,
    startedAt: a.startedAt < b.startedAt ? a.startedAt : b.startedAt,
    results: { ...other.results, ...main.results },
  };
}

function mergeProgress(a: Progress, b: Progress): Progress {
  const [main, other] = activity(a) !== activity(b) ? (activity(a) > activity(b) ? [a, b] : [b, a]) : a.xp >= b.xp ? [a, b] : [b, a];
  const badges = { ...other.badges };
  for (const [k, v] of Object.entries(main.badges)) badges[k] = badges[k] && badges[k] < v ? badges[k] : v;
  const events = { ...other.pbs.events };
  for (const [k, v] of Object.entries(main.pbs.events)) events[k as keyof typeof events] = Math.max(v ?? 0, events[k as keyof typeof events] ?? 0);
  return {
    ...main,
    bestStreak: Math.max(main.bestStreak, other.bestStreak),
    badges,
    pbs: { day: Math.max(main.pbs.day, other.pbs.day), golds: Math.max(main.pbs.golds, other.pbs.golds), events },
    eventsPlayed: [...new Set([...main.eventsPlayed, ...other.eventsPlayed])],
  };
}

function mergeLog(a: PracticeEntry[], b: PracticeEntry[]): PracticeEntry[] {
  const seen = new Map<string, PracticeEntry>();
  for (const e of [...a, ...b]) seen.set(`${e.at}|${e.id}`, e);
  return [...seen.values()].sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0)).slice(-400);
}

const dayTime = (d: DayPlay) => Date.parse(d.record?.completedAt ?? d.startedAt) || 0;

/** Drop anything older than the save's own reset (a stale cloud copy can still hold it). */
function sinceReset(s: SaveState): SaveState {
  const cut = s.resetAt ?? 0;
  if (!cut) return s;
  return { ...s, days: Object.fromEntries(Object.entries(s.days).filter(([, d]) => dayTime(d) > cut)), log: (s.log ?? []).filter((e) => (Date.parse(e.at) || 0) > cut) };
}

export function mergeSaves(x: SaveState, y: SaveState): SaveState {
  const a = sinceReset(x);
  const b = sinceReset(y);
  const ra = a.resetAt ?? 0;
  const rb = b.resetAt ?? 0;
  if (ra !== rb) {
    // the side that reset more recently wins; keep only what the other side did after that reset
    const [win, lose] = ra > rb ? [a, b] : [b, a];
    const cut = win.resetAt ?? 0;
    const later: SaveState = {
      ...sinceReset({ ...lose, resetAt: cut }),
      progress: win.progress,
      settings: win.settings,
      settingsAt: win.settingsAt,
    };
    return mergeSaves(win, later);
  }

  const days: Record<string, DayPlay> = { ...b.days };
  for (const [k, d] of Object.entries(a.days)) days[k] = days[k] ? mergeDay(d, days[k]) : d;

  const sa = a.settingsAt ?? 0;
  const sb = b.settingsAt ?? 0;
  const newer = sa >= sb ? a : b;

  return {
    ...a,
    resetAt: ra,
    settings: { ...newer.settings, onboarded: a.settings.onboarded || b.settings.onboarded },
    settingsAt: Math.max(sa, sb),
    progress: mergeProgress(a.progress, b.progress),
    days,
    seenRules: [...new Set([...a.seenRules, ...b.seenRules])],
    log: mergeLog(a.log ?? [], b.log ?? []),
  };
}

/** Key-order-independent JSON, so "did this document change?" compares content, not key order. */
export function stableJSON(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map((x) => (x === undefined ? 'null' : stableJSON(x))).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stableJSON(o[k])}`)
    .join(',')}}`;
}

// ------------------------------------------------------------------ documents
/** One private document for profile-level state, plus one per played day (each stays small). */
export const PROFILE_DOC = 'profile';
export const dayDocId = (date: string) => `day-${date}`;

export function splitSave(s: SaveState): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {
    [PROFILE_DOC]: { v: s.v, settings: s.settings, settingsAt: s.settingsAt ?? 0, resetAt: s.resetAt ?? 0, progress: s.progress, seenRules: s.seenRules, log: s.log ?? [] },
  };
  for (const [date, d] of Object.entries(s.days)) out[dayDocId(date)] = d as unknown as Record<string, unknown>;
  return out;
}

/** Rebuild a save from cloud documents; null when the cloud holds nothing yet. */
export function joinSave(docs: Record<string, Record<string, unknown>>): Partial<SaveState> | null {
  const profile = docs[PROFILE_DOC] as Partial<SaveState> | undefined;
  const days: Record<string, DayPlay> = {};
  for (const [id, body] of Object.entries(docs)) {
    if (id.startsWith('day-') && body && typeof body === 'object' && typeof body.date === 'string') days[body.date] = body as unknown as DayPlay;
  }
  if (!profile && !Object.keys(days).length) return null;
  return { ...(profile ?? {}), days };
}
