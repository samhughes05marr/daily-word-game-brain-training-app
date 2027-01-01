export type EventId =
  | 'bluff'
  | 'tangle'
  | 'switcheroo'
  | 'flashback'
  | 'whittle'
  | 'doublets'
  | 'bridge'
  | 'stowaways'
  | 'tally'
  | 'ledger'
  | 'sequel';

export const CORE_EVENTS: EventId[] = ['bluff', 'tangle', 'switcheroo', 'flashback', 'whittle'];
/** The numbers slot (from EDITION2_START): one of these every day, never the same two days running. */
export const NUMBER_EVENTS: EventId[] = ['tally', 'ledger', 'sequel'];
export const WILDCARDS: EventId[] = ['doublets', 'bridge', 'stowaways'];
export const ALL_EVENTS: EventId[] = [...CORE_EVENTS, ...NUMBER_EVENTS, ...WILDCARDS];

export type Skill = 'vocab' | 'memory' | 'speed' | 'flex' | 'pattern' | 'numbers';
export const SKILLS: Skill[] = ['vocab', 'memory', 'speed', 'flex', 'pattern', 'numbers'];

export type Mode = 'standard' | 'timed' | 'zen';
export type Medal = 'gold' | 'silver' | 'bronze' | 'none';

export interface Verdict {
  ok: boolean;
  issues: string[];
}

export function verdict(issues: string[]): Verdict {
  return { ok: issues.length === 0, issues };
}

/** Outcome of scoring a finished event. */
export interface EventScore {
  points: number; // 0..1000
  medal: Medal;
  accuracy: number; // 0..1
  hints: number;
  /** per-skill performance 0..1 (only the skills this event measured) */
  skillPerf: Partial<Record<Skill, number>>;
  /** human-readable breakdown lines */
  lines: string[];
  /** event-specific flags for badges */
  flags: string[];
}

export const MEDAL_THRESHOLDS = { gold: 850, silver: 650, bronze: 400 } as const;

export function medalFor(points: number): Medal {
  if (points >= MEDAL_THRESHOLDS.gold) return 'gold';
  if (points >= MEDAL_THRESHOLDS.silver) return 'silver';
  if (points >= MEDAL_THRESHOLDS.bronze) return 'bronze';
  return 'none';
}

export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
export const clamp01 = (x: number) => clamp(x, 0, 1);

/** linear interpolation across the difficulty range 1..5 */
export function at(d: number, easy: number, hard: number): number {
  return easy + ((hard - easy) * (clamp(d, 1, 5) - 1)) / 4;
}

export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = xs.slice().sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
