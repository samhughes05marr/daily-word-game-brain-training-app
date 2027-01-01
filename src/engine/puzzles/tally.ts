/**
 * TALLY — a running total under memory pressure. A starting number, then a string of steps
 * (+7, ×2, −5...) flash past one at a time. Keep the total in your head and type it at the end.
 * Trains working memory and number sense.
 */
import { generateVerified, type GenContext } from '../context';
import { Rng } from '../rng';
import { at, clamp, clamp01, medalFor, verdict, type EventScore, type Mode, type Verdict } from '../types';

export type TallyOpKind = '+' | '−' | '×' | '÷';
export interface TallyOp {
  op: TallyOpKind;
  n: number;
}

export interface TallyRound {
  start: number;
  ops: TallyOp[];
  answer: number;
}

export interface TallyPuzzle {
  kind: 'tally';
  rounds: TallyRound[];
  /** how long each step shows, ms (zen: you step through yourself) */
  paceMs: number;
  /** running total never leaves 0..cap */
  cap: number;
  difficulty: number;
}

export interface TallyRoundResult {
  value: number | null;
  /** times the steps were replayed (the hint) */
  replays: number;
  /** from the last step to the answer */
  timeMs: number;
}

export interface TallyResult {
  rounds: TallyRoundResult[];
}

export const TALLY_ROUNDS = 4;
export const TALLY_REPLAY_COST = 0.4;

export function applyOp(v: number, o: TallyOp): number {
  switch (o.op) {
    case '+':
      return v + o.n;
    case '−':
      return v - o.n;
    case '×':
      return v * o.n;
    case '÷':
      return v / o.n;
  }
}

export const runTally = (r: TallyRound): number[] => r.ops.reduce((acc, o) => [...acc, applyOp(acc[acc.length - 1], o)], [r.start]);
export const fmtOp = (o: TallyOp) => `${o.op} ${o.n}`;

function makeRound(rng: Rng, d: number, k: number, cap: number): TallyRound | null {
  const steps = Math.round(at(d, 4, 7)) + (k >> 1);
  const addMax = Math.round(at(d, 9, 19));
  const mulMax = d < 2 ? 0 : Math.round(at(d, 1, 6));
  const allowDiv = d >= 2.4;
  let v = 2 + rng.int(Math.round(at(d, 8, 20)));
  const start = v;
  const ops: TallyOp[] = [];
  for (let s = 0; s < steps; s++) {
    const options: TallyOp[] = [];
    for (let t = 0; t < 12; t++) {
      const roll = rng.next();
      let o: TallyOp;
      if (mulMax >= 2 && roll < 0.22) o = { op: '×', n: 2 + rng.int(mulMax - 1) };
      else if (allowDiv && roll < 0.36) {
        const divs = [2, 3, 4, 5, 6, 7, 8, 9].filter((x) => x <= Math.max(2, mulMax + 3) && v % x === 0 && v / x >= 1);
        if (!divs.length) continue;
        o = { op: '÷', n: rng.pick(divs) };
      } else o = { op: rng.chance(0.55) ? '+' : '−', n: 1 + rng.int(addMax) };
      const nv = applyOp(v, o);
      if (!Number.isInteger(nv) || nv < 0 || nv > cap) continue;
      const prev = ops[ops.length - 1];
      // never undo the step before (+5 then −5) or repeat it exactly
      if (prev && prev.n === o.n && (prev.op === o.op || `${prev.op}${o.op}`.match(/^(\+−|−\+|×÷|÷×)$/))) continue;
      options.push(o);
      break;
    }
    if (!options.length) return null;
    ops.push(options[0]);
    v = applyOp(v, options[0]);
  }
  return { start, ops, answer: v };
}

export function generateTally(rng: Rng, d: number, _ctx: GenContext): TallyPuzzle {
  const cap = Math.round(at(d, 40, 150));
  return generateVerified(
    'tally',
    60,
    () => {
      const rounds: TallyRound[] = [];
      for (let k = 0; k < TALLY_ROUNDS; k++) {
        const r = makeRound(rng, d, k, cap);
        if (!r) return null;
        rounds.push(r);
      }
      return { kind: 'tally' as const, rounds, paceMs: Math.round(at(d, 2300, 1400) / 50) * 50, cap, difficulty: d };
    },
    (p) => verifyTally(p),
  );
}

/** Solver: replay every round; totals stay whole and inside 0..cap; steps are non-trivial. */
export function verifyTally(p: TallyPuzzle): Verdict {
  const issues: string[] = [];
  if (p.rounds.length !== TALLY_ROUNDS) issues.push('wrong round count');
  p.rounds.forEach((r, i) => {
    if (r.ops.length < 3) issues.push(`round ${i}: too few steps`);
    const trail = runTally(r);
    if (trail.some((v) => !Number.isInteger(v) || v < 0 || v > p.cap)) issues.push(`round ${i}: total leaves 0..${p.cap} or stops being whole`);
    if (trail[trail.length - 1] !== r.answer) issues.push(`round ${i}: answer mismatch`);
    if (r.ops.some((o) => o.n <= 0 || ((o.op === '×' || o.op === '÷') && o.n === 1))) issues.push(`round ${i}: a step does nothing`);
    if (r.answer === r.start && r.ops.length < 4) issues.push(`round ${i}: ends where it started`);
  });
  return verdict(issues);
}

export function scoreTally(p: TallyPuzzle, res: TallyResult, mode: Mode): EventScore {
  const per = 1000 / p.rounds.length;
  let points = 0;
  let correct = 0;
  let replays = 0;
  let steps = 0;
  let stepsRight = 0;
  p.rounds.forEach((r, i) => {
    const a = res.rounds[i];
    steps += r.ops.length;
    if (!a) return;
    replays += a.replays;
    if (a.value !== r.answer) return;
    correct++;
    stepsRight += r.ops.length;
    let frac = Math.max(0.2, 1 - a.replays * TALLY_REPLAY_COST);
    if (mode === 'timed') frac *= 0.8 + 0.2 * clamp01(1.3 - a.timeMs / 12000);
    points += per * frac;
  });
  points = Math.round(clamp(points, 0, 1000));
  const accuracy = correct / p.rounds.length;
  const lines = [`${correct}/${p.rounds.length} totals exactly right`];
  if (replays) lines.push(`${replays} replay${replays > 1 ? 's' : ''}`);
  return {
    points,
    medal: medalFor(points),
    accuracy,
    hints: replays,
    skillPerf: { numbers: points / 1000, memory: steps ? stepsRight / steps : 0 },
    lines,
    flags: correct === p.rounds.length && replays === 0 ? ['tally-perfect'] : [],
  };
}
