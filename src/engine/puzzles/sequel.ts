/**
 * SEQUEL — what comes next? Six numbers follow a hidden rule; type the seventh.
 * Trains pattern recognition and number sense.
 *
 * Fairness: the solver fits a library of rule families (constant step, constant ratio, steps
 * that grow steadily, steps that multiply, add-the-last-two, two interleaved runs, alternating
 * operations, "double then add"...) to the six shown numbers. A puzzle ships only when every
 * family that fits agrees on the next number.
 */
import { generateVerified, type GenContext } from '../context';
import { Rng } from '../rng';
import { at, clamp, clamp01, medalFor, verdict, type EventScore, type Mode, type Verdict } from '../types';

export interface SequelRound {
  terms: number[];
  answer: number;
  family: string;
  /** plain-English rule, shown after the round */
  rule: string;
}

export interface SequelPuzzle {
  kind: 'sequel';
  rounds: SequelRound[];
  difficulty: number;
}

export interface SequelRoundResult {
  value: number | null;
  hinted: boolean;
  timeMs: number;
}

export interface SequelResult {
  rounds: SequelRoundResult[];
}

export const SEQUEL_ROUNDS = 5;
export const SEQUEL_TERMS = 6;
export const SEQUEL_HINT_COST = 0.35;

const diffs = (xs: number[]) => xs.slice(1).map((x, i) => x - xs[i]);
const isInt = (x: number) => Number.isFinite(x) && Math.abs(x - Math.round(x)) < 1e-9;
const sgn = (n: number) => (n < 0 ? `− ${-n}` : `+ ${n}`);

// ------------------------------------------------------------------ fitters (the solver)
type Fitter = (xs: number[]) => number | null;

/** Each fitter returns the next term if the family explains every shown term, else null. */
export const FITTERS: Record<string, Fitter> = {
  step: (xs) => {
    const ds = diffs(xs);
    return ds.every((d) => d === ds[0]) ? xs[xs.length - 1] + ds[0] : null;
  },
  ratio: (xs) => {
    if (xs.some((x) => x === 0)) return null;
    const r = xs[1] / xs[0];
    return xs.every((x, i) => i === 0 || Math.abs(x - xs[i - 1] * r) < 1e-9) ? xs[xs.length - 1] * r : null;
  },
  growingStep: (xs) => {
    const dd = diffs(diffs(xs));
    if (!dd.every((d) => d === dd[0])) return null;
    const ds = diffs(xs);
    return xs[xs.length - 1] + ds[ds.length - 1] + dd[0];
  },
  cubic: (xs) => {
    const d3 = diffs(diffs(diffs(xs)));
    if (!d3.every((d) => d === d3[0])) return null;
    const ds = diffs(xs);
    const dd = diffs(ds);
    return xs[xs.length - 1] + ds[ds.length - 1] + dd[dd.length - 1] + d3[0];
  },
  // x[n] = r·x[n-1] + c ("double then add three")
  affine: (xs) => {
    if (xs[1] === xs[0]) return null;
    const r = (xs[2] - xs[1]) / (xs[1] - xs[0]);
    const c = xs[1] - r * xs[0];
    return xs.every((x, i) => i === 0 || Math.abs(x - (r * xs[i - 1] + c)) < 1e-9) ? r * xs[xs.length - 1] + c : null;
  },
  // x[n] = p·x[n-1] + q·x[n-2] (add the last two; steps that multiply)
  recur2: (xs) => {
    const [a, b, c, d] = xs;
    const det = b * b - a * c;
    if (det === 0) return null;
    const p = (b * c - a * d) / det;
    const q = (c * c - b * d) / det;
    return xs.every((x, i) => i < 2 || Math.abs(x - (p * xs[i - 1] + q * xs[i - 2])) < 1e-9) ? p * xs[xs.length - 1] + q * xs[xs.length - 2] : null;
  },
  // two interleaved constant-step runs
  interleave: (xs) => {
    const ev = xs.filter((_, i) => i % 2 === 0);
    const od = xs.filter((_, i) => i % 2 === 1);
    const de = diffs(ev);
    const dn = diffs(od);
    if (!de.every((d) => d === de[0]) || !dn.every((d) => d === dn[0])) return null;
    return xs.length % 2 === 0 ? ev[ev.length - 1] + de[0] : od[od.length - 1] + dn[0];
  },
  // alternating steps: +a then +b, repeating
  alternate: (xs) => {
    const ds = diffs(xs);
    if (!ds.every((d, i) => d === ds[i % 2])) return null;
    return xs[xs.length - 1] + ds[ds.length % 2];
  },
  // alternating operations: x → r1·x + c1, then x → r2·x + c2, repeating
  alternateOps: (xs) => {
    const fit = (pairs: Array<[number, number]>) => {
      if (pairs.length < 2 || pairs[0][0] === pairs[1][0]) return null;
      const r = (pairs[1][1] - pairs[0][1]) / (pairs[1][0] - pairs[0][0]);
      const c = pairs[0][1] - r * pairs[0][0];
      return pairs.every(([x, y]) => Math.abs(y - (r * x + c)) < 1e-9) ? { r, c } : null;
    };
    const A: Array<[number, number]> = [];
    const B: Array<[number, number]> = [];
    for (let i = 1; i < xs.length; i++) (i % 2 === 1 ? A : B).push([xs[i - 1], xs[i]]);
    const fa = fit(A);
    const fb = fit(B);
    if (!fa || !fb) return null;
    const f = xs.length % 2 === 1 ? fa : fb;
    return f.r * xs[xs.length - 1] + f.c;
  },
};

/** Every distinct whole-number next term that some family predicts. */
export function sequelRivals(xs: number[]): number[] {
  const out = new Set<number>();
  for (const f of Object.values(FITTERS)) {
    const n = f(xs);
    if (n !== null && isInt(n)) out.add(Math.round(n));
  }
  return [...out];
}

// ------------------------------------------------------------------ generators (the setter)
type Maker = (rng: Rng, d: number) => { terms: number[]; family: string; rule: string } | null;

const build = (first: number[], n: number, next: (xs: number[], i: number) => number) => {
  const xs = first.slice();
  while (xs.length < n) xs.push(next(xs, xs.length));
  return xs;
};

const N = SEQUEL_TERMS + 1;

const MAKERS: Record<string, { min: number; max: number; make: Maker }> = {
  step: {
    min: 1, max: 3.2,
    make: (rng, d) => {
      const s = (1 + rng.int(Math.round(at(d, 9, 25)))) * (rng.chance(d < 2 ? 0.2 : 0.4) ? -1 : 1);
      const a = s < 0 ? 40 + rng.int(60) - s * N : 1 + rng.int(30);
      return { terms: build([a], N, (xs) => xs[xs.length - 1] + s), family: 'step', rule: `Each number is ${s > 0 ? `${s} more` : `${-s} less`} than the one before.` };
    },
  },
  ratio: {
    min: 1, max: 3,
    make: (rng, d) => {
      const r = d < 2 ? 2 : 2 + rng.int(2);
      const a = 1 + rng.int(r === 2 ? 12 : 6);
      return { terms: build([a], N, (xs) => xs[xs.length - 1] * r), family: 'ratio', rule: `Each number is ${r === 2 ? 'double' : 'triple'} the one before.` };
    },
  },
  alternate: {
    min: 1, max: 4,
    make: (rng, d) => {
      const p = 1 + rng.int(Math.round(at(d, 6, 12)));
      let q = 1 + rng.int(Math.round(at(d, 6, 12)));
      if (d >= 2.4 && rng.chance(0.5)) q = -q;
      if (p === q || p + q <= 0) return null;
      const a = 2 + rng.int(20);
      return { terms: build([a], N, (xs, i) => xs[i - 1] + (i % 2 === 1 ? p : q)), family: 'alternate', rule: `The steps alternate: ${sgn(p)}, then ${sgn(q)}.` };
    },
  },
  growingStep: {
    min: 1.7, max: 5,
    make: (rng, d) => {
      const s0 = 1 + rng.int(6);
      const g = 1 + rng.int(Math.round(at(d, 2, 5)));
      const a = 1 + rng.int(15);
      return { terms: build([a], N, (xs, i) => xs[i - 1] + s0 + g * (i - 1)), family: 'growingStep', rule: `The step grows by ${g} each time (${sgn(s0)}, ${sgn(s0 + g)}, ${sgn(s0 + 2 * g)}...).` };
    },
  },
  interleave: {
    min: 2.4, max: 5,
    make: (rng, d) => {
      const a = 1 + rng.int(20);
      const b = 20 + rng.int(40);
      const p = 1 + rng.int(Math.round(at(d, 5, 9)));
      const q = -(1 + rng.int(Math.round(at(d, 4, 7))));
      return {
        terms: build([a, b], N, (xs, i) => xs[i - 2] + (i % 2 === 0 ? p : q)),
        family: 'interleave',
        rule: `Two runs take turns: one goes up by ${p}, the other down by ${-q}.`,
      };
    },
  },
  fibonacci: {
    min: 2.4, max: 5,
    make: (rng) => {
      const a = 1 + rng.int(6);
      const b = a + 1 + rng.int(6);
      return { terms: build([a, b], N, (xs, i) => xs[i - 1] + xs[i - 2]), family: 'fibonacci', rule: 'Each number is the sum of the two before it.' };
    },
  },
  affine: {
    min: 3, max: 5,
    make: (rng, d) => {
      const r = 2;
      const c = (1 + rng.int(Math.round(at(d, 3, 6)))) * (rng.chance(0.4) ? -1 : 1);
      const a = c < 0 ? 4 + rng.int(6) : 1 + rng.int(5);
      return { terms: build([a], N, (xs, i) => r * xs[i - 1] + c), family: 'affine', rule: `Double the number, then ${c > 0 ? `add ${c}` : `take away ${-c}`}.` };
    },
  },
  multiStep: {
    min: 3, max: 5,
    make: (rng) => {
      const s = 1 + rng.int(4);
      const r = 2 + rng.int(2);
      const a = 1 + rng.int(12);
      return { terms: build([a], N, (xs, i) => xs[i - 1] + s * r ** (i - 1)), family: 'multiStep', rule: `The step ${r === 2 ? 'doubles' : 'triples'} each time (${sgn(s)}, ${sgn(s * r)}, ${sgn(s * r * r)}...).` };
    },
  },
  alternateOps: {
    min: 3.6, max: 5,
    make: (rng) => {
      const m = 2 + rng.int(2);
      const c = 1 + rng.int(5);
      const sub = rng.chance(0.5);
      const a = 2 + rng.int(6);
      return {
        terms: build([a], N, (xs, i) => (i % 2 === 1 ? xs[i - 1] * m : xs[i - 1] + (sub ? -c : c))),
        family: 'alternateOps',
        rule: `Alternate: times ${m}, then ${sub ? `take away ${c}` : `add ${c}`}.`,
      };
    },
  },
  squares: {
    min: 2.4, max: 5,
    make: (rng) => {
      const off = rng.int(6);
      const c = rng.int(9) - 2;
      return { terms: build([], N, (_, i) => (i + 1 + off) ** 2 + c), family: 'squares', rule: `Square numbers${c ? ` ${c > 0 ? 'plus' : 'minus'} ${Math.abs(c)}` : ''}: ${(1 + off) ** 2}, ${(2 + off) ** 2}, ${(3 + off) ** 2}...` };
    },
  },
};

function makeRound(rng: Rng, d: number, used: Set<string>): SequelRound | null {
  const fams = Object.entries(MAKERS).filter(([f, m]) => d + 0.7 >= m.min && d <= m.max + 0.01 && !used.has(f));
  if (!fams.length) return null;
  const [family, m] = rng.pick(fams);
  const made = m.make(rng, d);
  if (!made) return null;
  const terms = made.terms.slice(0, SEQUEL_TERMS);
  const answer = made.terms[SEQUEL_TERMS];
  if (made.terms.some((x) => !Number.isInteger(x) || x < 0) || answer > 9999) return null;
  return { terms, answer, family, rule: made.rule };
}

export function generateSequel(rng: Rng, d: number, _ctx: GenContext): SequelPuzzle {
  return generateVerified(
    'sequel',
    200,
    () => {
      const rounds: SequelRound[] = [];
      const used = new Set<string>();
      for (let k = 0; k < SEQUEL_ROUNDS; k++) {
        // rounds get harder through the event: early rounds lean on the easier families
        const dk = clamp(d - 0.5 + 0.35 * k, 1, 5);
        let r: SequelRound | null = null;
        for (let t = 0; t < 40 && !r; t++) {
          const cand = makeRound(rng, dk, used);
          if (cand && verifyRound(cand).length === 0) r = cand;
        }
        if (!r) return null;
        used.add(r.family);
        rounds.push(r);
      }
      return { kind: 'sequel' as const, rounds, difficulty: d };
    },
    (p) => verifySequel(p),
  );
}

function verifyRound(r: SequelRound): string[] {
  const issues: string[] = [];
  if (r.terms.length !== SEQUEL_TERMS) issues.push('wrong number of terms');
  if (r.terms.some((x) => !Number.isInteger(x) || x < 0)) issues.push('terms must be whole and non-negative');
  if (new Set(r.terms).size < 4) issues.push('too repetitive');
  const rivals = sequelRivals(r.terms);
  if (!rivals.includes(r.answer)) issues.push('no family in the library explains the answer');
  if (rivals.some((x) => x !== r.answer)) issues.push(`ambiguous: ${rivals.join(' or ')}`);
  return issues;
}

/** Solver: every fitting family agrees on the answer; families don't repeat in a puzzle. */
export function verifySequel(p: SequelPuzzle): Verdict {
  const issues: string[] = [];
  if (p.rounds.length !== SEQUEL_ROUNDS) issues.push('wrong round count');
  if (new Set(p.rounds.map((r) => r.family)).size !== p.rounds.length) issues.push('a rule family repeats');
  p.rounds.forEach((r, i) => verifyRound(r).forEach((x) => issues.push(`round ${i}: ${x}`)));
  return verdict(issues);
}

export function scoreSequel(p: SequelPuzzle, res: SequelResult, mode: Mode): EventScore {
  const per = 1000 / p.rounds.length;
  let points = 0;
  let correct = 0;
  let hints = 0;
  p.rounds.forEach((r, i) => {
    const a = res.rounds[i];
    if (!a) return;
    if (a.hinted) hints++;
    if (a.value !== r.answer) return;
    correct++;
    let frac = 1 - (a.hinted ? SEQUEL_HINT_COST : 0);
    if (mode === 'timed') frac *= 0.8 + 0.2 * clamp01(1.3 - a.timeMs / 30000);
    points += per * frac;
  });
  points = Math.round(clamp(points, 0, 1000));
  const accuracy = correct / p.rounds.length;
  const lines = [`${correct}/${p.rounds.length} sequences cracked`];
  if (hints) lines.push(`${hints} step hint${hints > 1 ? 's' : ''}`);
  return {
    points,
    medal: medalFor(points),
    accuracy,
    hints,
    skillPerf: { pattern: points / 1000, numbers: accuracy },
    lines,
    flags: correct === p.rounds.length && hints === 0 ? ['sequel-perfect'] : [],
  };
}
