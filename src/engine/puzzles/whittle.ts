/**
 * WHITTLE — carve a long word down one letter at a time. Letters keep their order and
 * every cut must leave a real word: STARTLING > STARTING > STARING > STRING > STING > SING > SIN > IN.
 * Trains mental flexibility (seeing words inside words) and planning (working memory).
 */
import { generateVerified, type GenContext } from '../context';
import type { Lexicon } from '../lexicon';
import { Rng } from '../rng';
import { cadence, dealFrom, difficultyOfWeekday } from '../deck';
import { at, clamp, clamp01, medalFor, verdict, type EventScore, type Mode, type Verdict } from '../types';

export const WHITTLE_MIN = 2;
export const WHITTLE_UNDO_COST = 60;
export const WHITTLE_HINT_COST = 150;
/** Par only ever routes through common words (SCOWL <= 35), so it is always fair. */
export const WHITTLE_FAIR_TIER = 2;

export interface WhittlePuzzle {
  kind: 'whittle';
  start: string;
  /** shortest length reachable through fair (common) words */
  par: number;
  /** one fair route from start down to par */
  path: string[];
  /** number of distinct fair routes to par: fewer = harder */
  routes: number;
  difficulty: number;
}

export interface WhittleResult {
  chain: string[]; // start ... final
  undos: number;
  hints: number;
  slips: number;
  timeMs: number;
}

export function children(word: string, ok: (w: string) => boolean): string[] {
  const out: string[] = [];
  for (let i = 0; i < word.length; i++) {
    const c = word.slice(0, i) + word.slice(i + 1);
    if (c.length >= WHITTLE_MIN && ok(c) && !out.includes(c)) out.push(c);
  }
  return out;
}

/** Solver with memo: min reachable length and number of routes achieving it. */
export class WhittleSolver {
  private memo = new Map<string, { best: number; routes: number; next: string | null }>();
  constructor(private ok: (w: string) => boolean) {}

  solve(word: string): { best: number; routes: number; next: string | null } {
    const hit = this.memo.get(word);
    if (hit) return hit;
    let best = word.length;
    let routes = 1;
    let next: string | null = null;
    for (const c of children(word, this.ok)) {
      const r = this.solve(c);
      if (r.best < best) {
        best = r.best;
        routes = r.routes;
        next = c;
      } else if (r.best === best && next !== null) {
        routes += r.routes;
      }
    }
    const res = { best, routes, next };
    this.memo.set(word, res);
    return res;
  }

  path(word: string): string[] {
    const out = [word];
    let cur = word;
    for (;;) {
      const r = this.solve(cur);
      if (!r.next) break;
      cur = r.next;
      out.push(cur);
    }
    return out;
  }
}

export function fairPredicate(lex: Lexicon, maxTier = 3) {
  return (w: string) => lex.fair(w, maxTier);
}

const lengthFor = (d: number) => Math.round(at(d, 6, 8.5));
/** fresh start words dealt per day, by length (long valid starts are scarce) */
const QUOTA: Record<number, number> = { 5: 6, 6: 6, 7: 6, 8: 3, 9: 1 };

const startsCache = new WeakMap<Lexicon, Map<number, Array<{ w: string; routes: number }>>>();
/** Every start word of length L whose par is 2 through common words (cached per lexicon). */
export function whittleStarts(lex: Lexicon, L: number): Array<{ w: string; routes: number }> {
  let m = startsCache.get(lex);
  if (!m) startsCache.set(lex, (m = new Map()));
  let arr = m.get(L);
  if (!arr) {
    const solver = new WhittleSolver(fairPredicate(lex, WHITTLE_FAIR_TIER));
    arr = lex
      .byLength(L, L >= 9 ? 3 : 2)
      .filter((w) => !(/est$/.test(w) && lex.accept(w.slice(0, -3)))) // superlatives make dull starts
      .map((w) => ({ w, ...solver.solve(w) }))
      .filter((x) => x.best === WHITTLE_MIN)
      .map(({ w, routes }) => ({ w, routes }));
    m.set(L, arr);
  }
  return arr;
}

export function generateWhittle(rng: Rng, d: number, ctx: GenContext): WhittlePuzzle {
  const solver = new WhittleSolver(fairPredicate(ctx.lex, WHITTLE_FAIR_TIER));
  return generateVerified(
    'whittle',
    4,
    (attempt) => {
      const L = Math.max(5, lengthFor(d) - attempt);
      const pool = whittleStarts(ctx.lex, L);
      if (!pool.length) return null;
      let slice: Array<{ w: string; routes: number }>;
      if (ctx.practice) slice = rng.sample(pool, 8);
      else {
        const { pos, quota } = cadence(ctx.dayIndex, (wd) => (lengthFor(difficultyOfWeekday(wd)) === L ? QUOTA[L] ?? 3 : 0));
        slice = dealFrom(pool, `whittle-${L}`, pos).slice(0, Math.max(1, quota));
      }
      // easy days prefer many routes (forgiving), hard days few routes (full of traps)
      slice.sort((a, b) => b.routes - a.routes || (a.w < b.w ? -1 : 1));
      const pick = slice[Math.min(slice.length - 1, Math.floor(((d - 1) / 4) * slice.length))];
      return {
        kind: 'whittle' as const,
        start: pick.w,
        par: WHITTLE_MIN,
        path: solver.path(pick.w),
        routes: pick.routes,
        difficulty: d,
      };
    },
    (p) => verifyWhittle(p, ctx.lex),
  );
}

export function isOneCut(from: string, to: string): boolean {
  if (to.length !== from.length - 1) return false;
  for (let i = 0; i < from.length; i++) if (from.slice(0, i) + from.slice(i + 1) === to) return true;
  return false;
}

/** Solver: start is fair, par is reachable through fair words, and the stored path proves it. */
export function verifyWhittle(p: WhittlePuzzle, lex: Lexicon): Verdict {
  const issues: string[] = [];
  if (!lex.fair(p.start)) issues.push('start not fair');
  if (p.par > 3) issues.push('par too long');
  if (p.path[0] !== p.start) issues.push('path does not begin at start');
  if (p.path[p.path.length - 1].length !== p.par) issues.push('path does not reach par');
  for (let i = 1; i < p.path.length; i++) {
    if (!isOneCut(p.path[i - 1], p.path[i])) issues.push(`step ${i} is not a single cut`);
    if (!lex.fair(p.path[i], WHITTLE_FAIR_TIER)) issues.push(`step ${p.path[i]} is not common`);
  }
  const best = new WhittleSolver(fairPredicate(lex, WHITTLE_FAIR_TIER)).solve(p.start).best;
  if (best !== p.par && best > p.par) issues.push('par not reachable');
  return verdict(issues);
}

/** Hint: the next cut that keeps the best finish reachable (generous dictionary). */
export function whittleHint(current: string, lex: Lexicon): string | null {
  const fair = new WhittleSolver(fairPredicate(lex, WHITTLE_FAIR_TIER));
  const r = fair.solve(current);
  if (r.next) return r.next;
  const any = new WhittleSolver((w) => lex.accept(w)).solve(current);
  return any.next;
}

export function scoreWhittle(p: WhittlePuzzle, res: WhittleResult, mode: Mode): EventScore {
  const final = res.chain[res.chain.length - 1] ?? p.start;
  const depth = p.start.length - final.length;
  const parDepth = p.start.length - p.par;
  const frac = clamp01(depth / parDepth);
  let points = 1000 * frac - res.undos * WHITTLE_UNDO_COST - res.hints * WHITTLE_HINT_COST;
  if (mode === 'timed') {
    const target = parDepth * 15000;
    const speed = clamp01(1 - (res.timeMs - target) / (target * 2));
    points = points * 0.8 + 0.2 * speed * Math.max(0, points);
  }
  points = Math.round(clamp(points, 0, 1000));
  const lines = [`${p.start.toUpperCase()} → ${final.toUpperCase()} (${depth} cut${depth === 1 ? '' : 's'}, par ${parDepth})`];
  if (res.undos) lines.push(`${res.undos} undo${res.undos > 1 ? 's' : ''}`);
  if (res.hints) lines.push(`${res.hints} hint${res.hints > 1 ? 's' : ''}`);
  const flags: string[] = [];
  if (final.length <= p.par) flags.push('whittle-par');
  if (final.length < p.par) flags.push('whittle-under-par');
  return {
    points,
    medal: medalFor(points),
    accuracy: frac,
    hints: res.hints,
    skillPerf: { flex: frac, vocab: frac, memory: frac * clamp01(1 - res.undos * 0.2) },
    lines,
    flags,
  };
}
