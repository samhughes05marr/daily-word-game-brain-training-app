/**
 * DOUBLETS — Lewis Carroll's 1877 word game (public domain): turn one word into another,
 * changing a single letter per step, every step a real word. COLD > CORD > CARD > WARD > WARM.
 * Trains mental flexibility and vocabulary. Any valid route counts; par = shortest route.
 */
import { generateVerified, type GenContext } from '../context';
import type { Lexicon } from '../lexicon';
import { Rng, deckSlice } from '../rng';
import { at, clamp, clamp01, medalFor, verdict, type EventScore, type Mode, type Verdict } from '../types';

export const DOUBLETS_EXTRA_STEP_COST = 120;
export const DOUBLETS_HINT_COST = 150;

export interface DoubletsPuzzle {
  kind: 'doublets';
  start: string;
  target: string;
  par: number; // steps on the shortest route
  path: string[];
  difficulty: number;
}

export interface DoubletsResult {
  chain: string[]; // start ... last word entered
  reached: boolean;
  hints: number;
  timeMs: number;
}

export function oneLetterApart(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++diff > 1) return false;
  return diff === 1;
}

/** Wildcard-bucket graph over words of one length. */
export class LadderGraph {
  private buckets = new Map<string, string[]>();
  constructor(readonly words: string[]) {
    for (const w of words) {
      for (let i = 0; i < w.length; i++) {
        const k = w.slice(0, i) + '_' + w.slice(i + 1);
        const arr = this.buckets.get(k);
        if (arr) arr.push(w);
        else this.buckets.set(k, [w]);
      }
    }
  }
  neighbours(w: string): string[] {
    const out = new Set<string>();
    for (let i = 0; i < w.length; i++) {
      for (const x of this.buckets.get(w.slice(0, i) + '_' + w.slice(i + 1)) ?? []) if (x !== w) out.add(x);
    }
    return [...out].sort();
  }
  /** BFS distances from a word (only through graph words). */
  distances(from: string): Map<string, number> {
    const dist = new Map<string, number>([[from, 0]]);
    const q = [from];
    for (let qi = 0; qi < q.length; qi++) {
      const cur = q[qi];
      for (const n of this.neighbours(cur)) {
        if (!dist.has(n)) {
          dist.set(n, dist.get(cur)! + 1);
          q.push(n);
        }
      }
    }
    return dist;
  }
  shortestPath(from: string, to: string): string[] | null {
    const prev = new Map<string, string | null>([[from, null]]);
    const q = [from];
    for (let qi = 0; qi < q.length; qi++) {
      const cur = q[qi];
      if (cur === to) break;
      for (const n of this.neighbours(cur)) {
        if (!prev.has(n)) {
          prev.set(n, cur);
          q.push(n);
        }
      }
    }
    if (!prev.has(to)) return null;
    const path: string[] = [];
    for (let c: string | null = to; c; c = prev.get(c) ?? null) path.unshift(c);
    return path;
  }
}

const graphCache = new WeakMap<Lexicon, Map<string, LadderGraph>>();
export function ladderGraph(lex: Lexicon, len: number, maxTier: number): LadderGraph {
  let m = graphCache.get(lex);
  if (!m) graphCache.set(lex, (m = new Map()));
  const key = `${len}:${maxTier}`;
  let g = m.get(key);
  if (!g) m.set(key, (g = new LadderGraph(lex.byLength(len, maxTier))));
  return g;
}

function settingsFor(d: number) {
  const len = d < 3.5 ? 4 : 5;
  const par = len === 4 ? Math.round(at(d, 3, 4.6)) : clamp(Math.round(at(d, 2.5, 6)), 4, 6);
  return { len, par, tier: len === 4 ? 2 : 3 };
}

export function generateDoublets(rng: Rng, d: number, ctx: GenContext): DoubletsPuzzle {
  const { len, par, tier } = settingsFor(d);
  const graph = ladderGraph(ctx.lex, len, tier);
  const ends = ctx.lex.byLength(len, 2);
  const starts = ctx.practice ? rng.shuffle(ends) : deckSlice(ends, `doublets-${len}`, ctx.ordinal ?? ctx.dayIndex, 60);
  return generateVerified(
    'doublets',
    60,
    (attempt, relax) => {
      const start = starts[attempt % starts.length];
      const want = relax ? par - 1 : par;
      const dist = graph.distances(start);
      const targets = [...dist].filter(([w, k]) => k === want && (ctx.lex.tierOf(w) ?? 9) <= 2).map(([w]) => w).sort();
      if (!targets.length) return null;
      // prefer targets sharing no letter positions with the start (feels like a real journey)
      const distinct = targets.filter((t) => [...t].every((ch, i) => ch !== start[i]));
      const target = rng.pick(distinct.length ? distinct : targets);
      const path = graph.shortestPath(start, target);
      if (!path) return null;
      return { kind: 'doublets' as const, start, target, par: want, path, difficulty: d };
    },
    (p) => verifyDoublets(p, ctx.lex),
  );
}

/** Solver: BFS through fair words confirms par is the true shortest distance. */
export function verifyDoublets(p: DoubletsPuzzle, lex: Lexicon): Verdict {
  const issues: string[] = [];
  const tier = p.start.length === 4 ? 2 : 3;
  if (p.start === p.target) issues.push('start equals target');
  if (!lex.fair(p.start, 2) || !lex.fair(p.target, 2)) issues.push('endpoints not common');
  const g = ladderGraph(lex, p.start.length, tier);
  const d = g.distances(p.start).get(p.target);
  if (d === undefined) issues.push('target unreachable');
  else if (d !== p.par) issues.push(`par ${p.par} but true distance ${d}`);
  if (p.path.length !== p.par + 1) issues.push('path length != par');
  for (let i = 1; i < p.path.length; i++) {
    if (!oneLetterApart(p.path[i - 1], p.path[i])) issues.push(`bad step ${p.path[i]}`);
    if (!lex.fair(p.path[i], tier)) issues.push(`unfair step ${p.path[i]}`);
  }
  if (p.par < 2) issues.push('too short');
  return verdict(issues);
}

/** Next word on a shortest route from `current` to the target. */
export function doubletsHint(current: string, target: string, lex: Lexicon): string | null {
  const len = current.length;
  for (const tier of [2, 3, 4]) {
    const g = ladderGraph(lex, len, tier);
    if (!g.words.includes(current) && tier < 4) {
      // current word is rarer than the fair graph: route from a fair neighbour instead
      const nb = new LadderGraph([...g.words, current]);
      const path = nb.shortestPath(current, target);
      if (path && path.length > 1) return path[1];
      continue;
    }
    const path = g.shortestPath(current, target);
    if (path && path.length > 1) return path[1];
  }
  return null;
}

export function scoreDoublets(p: DoubletsPuzzle, res: DoubletsResult, mode: Mode, lex?: Lexicon): EventScore {
  const steps = res.chain.length - 1;
  let points: number;
  let frac: number;
  if (res.reached) {
    points = 1000 - Math.max(0, steps - p.par) * DOUBLETS_EXTRA_STEP_COST - res.hints * DOUBLETS_HINT_COST;
    frac = clamp01(p.par / Math.max(steps, 1));
  } else {
    // partial credit (up to 400) for getting closer, measured on one consistent graph
    const last = res.chain[res.chain.length - 1] ?? p.start;
    let progress = 0;
    if (lex && last !== p.start) {
      const g = ladderGraph(lex, p.start.length, 4);
      const dist = g.distances(p.target);
      const from = dist.get(p.start) ?? p.par;
      const now = dist.get(last) ?? from;
      progress = clamp01((from - now) / Math.max(1, from));
    }
    frac = progress * 0.5;
    points = 400 * progress - res.hints * DOUBLETS_HINT_COST;
  }
  if (mode === 'timed' && res.reached) {
    const target = p.par * 12000;
    const speed = clamp01(1 - (res.timeMs - target) / (target * 2));
    points = points * 0.8 + 0.2 * speed * Math.max(0, points);
  }
  points = Math.round(clamp(points, 0, 1000));
  const lines = res.reached
    ? [`${p.start.toUpperCase()} → ${p.target.toUpperCase()} in ${steps} step${steps === 1 ? '' : 's'} (par ${p.par})`]
    : [`Stopped at ${res.chain[res.chain.length - 1].toUpperCase()} (par ${p.par})`];
  if (res.hints) lines.push(`${res.hints} hint${res.hints > 1 ? 's' : ''}`);
  return {
    points,
    medal: medalFor(points),
    accuracy: res.reached ? frac : frac,
    hints: res.hints,
    skillPerf: { flex: points / 1000, vocab: res.reached ? 1 : frac, memory: points / 1000 },
    lines,
    flags: res.reached && steps <= p.par && res.hints === 0 ? ['doublets-par'] : [],
  };
}
