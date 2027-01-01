/**
 * LEDGER — every letter has a secret value from 1 to 9, and a word is worth the sum of its
 * letters. From a few word totals, work out what a new word is worth.
 * e.g. RAT = 12 and TAN = 15, so what is ANT? (An anagram of TAN: 15.) Later in the week it
 * takes sums and differences: TARN = RAT + TAN − AT. Trains pattern reasoning and number sense.
 *
 * Fairness: the target's letter counts are a whole-number combination of the clue words'
 * (TARN = RAT + TAN − AT ...), so its total is fixed whatever the hidden values are. The
 * generator finds the simplest such combination and the solver re-derives it.
 */
import { generateVerified, type GenContext } from '../context';
import type { Lexicon } from '../lexicon';
import { Rng } from '../rng';
import { at, clamp, clamp01, medalFor, verdict, type EventScore, type Mode, type Verdict } from '../types';

export interface LedgerClue {
  word: string;
  total: number;
}

export interface LedgerRound {
  letters: string[];
  values: Record<string, number>;
  clues: LedgerClue[];
  target: string;
  answer: number;
  /** coefficient per clue: target = sum(coef[i] * clue[i]) */
  combo: number[];
}

export interface LedgerPuzzle {
  kind: 'ledger';
  rounds: LedgerRound[];
  difficulty: number;
}

export interface LedgerRoundResult {
  /** first and (if wrong) second try */
  tries: number[];
  hints: number;
  timeMs: number;
}

export interface LedgerResult {
  rounds: LedgerRoundResult[];
}

export const LEDGER_ROUNDS = 3;
export const LEDGER_HINT_COST = 0.25;

const counts = (w: string, letters: string[]) => letters.map((l) => w.split('').filter((c) => c === l).length);
export const wordValue = (w: string, values: Record<string, number>) => w.split('').reduce((s, c) => s + (values[c] ?? 0), 0);

/** The simplest whole-number combination of clue vectors equal to the target vector, or null. */
export function findCombo(target: string, clues: string[], letters: string[], maxCoef = 2): number[] | null {
  const t = counts(target, letters);
  const cs = clues.map((c) => counts(c, letters));
  let best: number[] | null = null;
  let bestCost = Infinity;
  const coef = clues.map(() => 0);
  const rec = (i: number) => {
    if (i === clues.length) {
      const cost = coef.reduce((s, x) => s + Math.abs(x), 0);
      if (cost === 0 || cost >= bestCost) return;
      if (t.every((tv, j) => tv === cs.reduce((s, c, k) => s + coef[k] * c[j], 0))) {
        best = coef.slice();
        bestCost = cost;
      }
      return;
    }
    for (let x = -maxCoef; x <= maxCoef; x++) {
      coef[i] = x;
      rec(i + 1);
    }
    coef[i] = 0;
  };
  rec(0);
  return best;
}

export function comboText(r: LedgerRound): string {
  const parts: string[] = [];
  r.combo.forEach((c, i) => {
    if (!c) return;
    const w = r.clues[i].word.toUpperCase();
    const term = Math.abs(c) === 1 ? w : `${Math.abs(c)}×${w}`;
    parts.push(parts.length === 0 ? (c < 0 ? `−${term}` : term) : `${c < 0 ? '−' : '+'} ${term}`);
  });
  const nums: string[] = [];
  r.combo.forEach((c, i) => {
    if (!c) return;
    const v = r.clues[i].total;
    const term = Math.abs(c) === 1 ? `${v}` : `${Math.abs(c)}×${v}`;
    nums.push(nums.length === 0 ? (c < 0 ? `−${term}` : term) : `${c < 0 ? '−' : '+'} ${term}`);
  });
  return `${r.target.toUpperCase()} = ${parts.join(' ')} = ${nums.join(' ')} = ${r.answer}`;
}

const wordsCache = new WeakMap<Lexicon, Map<number, string[]>>();
/** Everyday words of 3 to 7 letters (tier <= maxTier), cached. */
function shortWords(lex: Lexicon, maxTier: number): string[] {
  let m = wordsCache.get(lex);
  if (!m) wordsCache.set(lex, (m = new Map()));
  let ws = m.get(maxTier);
  if (!ws) {
    ws = [3, 4, 5, 6, 7].flatMap((n) => lex.byLength(n, maxTier)).filter((w) => /^[a-z]+$/.test(w) && !lex.sensitive(w));
    m.set(maxTier, ws);
  }
  return ws;
}

const sortedKey = (w: string) => [...w].sort().join('');

const seedCache = new WeakMap<Lexicon, Map<number, string[]>>();
/** Letter sets (everyday words with distinct letters), in a fixed shuffled order per size. */
function seedDeck(lex: Lexicon, n: number): string[] {
  let m = seedCache.get(lex);
  if (!m) seedCache.set(lex, (m = new Map()));
  let deck = m.get(n);
  if (!deck) m.set(n, (deck = new Rng(`ledger-seeds|${n}`).shuffle(lex.byLength(n, 2).filter((w) => new Set(w).size === w.length && /[aeiou]/.test(w)))));
  return deck;
}

function makeRound(rng: Rng, d: number, k: number, lex: Lexicon, relax: boolean, pos: number | null): LedgerRound | null {
  const words = shortWords(lex, relax ? 3 : 2);
  const kLetters = clamp(Math.round(at(d, 4, 6)) + (k === 2 ? 1 : 0), 4, 7);
  const seeds = seedDeck(lex, kLetters);
  if (!seeds.length) return null;
  // daily puzzles walk the deck (a new letter set every appearance); practice picks at random
  const letters = [...(pos === null ? rng.pick(seeds) : seeds[pos % seeds.length])].sort();
  const set = new Set(letters);
  const pool = words.filter((w) => w.length <= kLetters + 2 && [...w].every((c) => set.has(c)));
  if (pool.length < 5) return null;
  // difficulty: how many clues, how many red herrings, how intricate the combination
  const nClues = clamp(Math.round(at(d, 2, 4)) + (k === 0 ? -1 : 0) + (k === 2 ? 1 : 0), 2, 5);
  const [minCost, maxCost] = d < 2 ? [1, 2] : d < 3 ? [2, 3] : [2, 4];
  // early in the week, build a target straight from two clue words (TARTAN = TAN + RAT)
  const byKey = new Map<string, string[]>();
  for (const w of pool) byKey.set(sortedKey(w), [...(byKey.get(sortedKey(w)) ?? []), w]);
  const sumTarget = (): { target: string; base: string[] } | null => {
    for (let t = 0; t < 400; t++) {
      const a = rng.pick(pool);
      const b = rng.pick(pool);
      const hits = (byKey.get(sortedKey(a + b)) ?? []).filter((x) => x !== a && x !== b);
      if (hits.length) return { target: rng.pick(hits), base: a === b ? [a] : [a, b] };
    }
    return null;
  };
  for (let t = 0; t < 60; t++) {
    const built = d < 2 && k > 0 ? sumTarget() : null;
    if (d < 2 && k > 0 && !built) return null;
    const target = built ? built.target : rng.pick(pool);
    const others = rng.shuffle(pool.filter((w) => w !== target && !built?.base.includes(w)));
    const clues = built ? rng.shuffle([...built.base, ...others.slice(0, Math.max(0, nClues - built.base.length))]) : others.slice(0, nClues);
    if (clues.length < Math.min(nClues, 2)) return null;
    // every letter of the target must appear somewhere in the clues
    if (![...target].every((c) => clues.some((w) => w.includes(c)))) continue;
    const combo = findCombo(target, clues, letters);
    if (!combo) continue;
    const cost = combo.reduce((s, x) => s + Math.abs(x), 0);
    if (cost < minCost || cost > maxCost) continue;
    // early in the week, combinations only add (no subtracting a word)
    if (d < 2 && combo.some((x) => x < 0)) continue;
    // a single anagram clue is a Monday treat, not a weekend giveaway
    if (cost === 1 && k > 0) continue;
    const vals = rng.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, letters.length);
    const values = Object.fromEntries(letters.map((l, i) => [l, vals[i]]));
    return {
      letters,
      values,
      clues: clues.map((w) => ({ word: w, total: wordValue(w, values) })),
      target,
      answer: wordValue(target, values),
      combo,
    };
  }
  return null;
}

export function generateLedger(rng: Rng, d: number, ctx: GenContext): LedgerPuzzle {
  return generateVerified(
    'ledger',
    80,
    (attempt, relax) => {
      const rounds: LedgerRound[] = [];
      const ord = ctx.practice ? null : (ctx.ordinal ?? ctx.dayIndex);
      for (let k = 0; k < LEDGER_ROUNDS; k++) {
        const r = makeRound(rng, d, k, ctx.lex, relax, ord === null || attempt >= 40 ? null : ord * 7 + k * 3 + attempt * 11);
        if (r && rounds.some((x) => x.target === r.target || x.letters.join('') === r.letters.join(''))) return null;
        if (!r) return null;
        rounds.push(r);
      }
      return { kind: 'ledger' as const, rounds, difficulty: d };
    },
    (p) => verifyLedger(p, ctx.lex),
  );
}

/** Solver: the target is a whole-number combination of the clues, so its total is forced. */
export function verifyLedger(p: LedgerPuzzle, lex: Lexicon): Verdict {
  const issues: string[] = [];
  if (p.rounds.length !== LEDGER_ROUNDS) issues.push('wrong round count');
  if (new Set(p.rounds.map((r) => r.target)).size !== p.rounds.length) issues.push('a target word repeats');
  p.rounds.forEach((r, i) => {
    const words = [r.target, ...r.clues.map((c) => c.word)];
    if (new Set(words).size !== words.length) issues.push(`round ${i}: repeated word`);
    for (const w of words) {
      if (!lex.fair(w)) issues.push(`round ${i}: unfair word ${w}`);
      if ([...w].some((c) => !r.letters.includes(c))) issues.push(`round ${i}: ${w} uses a letter outside the set`);
    }
    if (r.letters.some((l) => !(r.values[l] >= 1 && r.values[l] <= 9))) issues.push(`round ${i}: value out of 1..9`);
    r.clues.forEach((c) => c.total !== wordValue(c.word, r.values) && issues.push(`round ${i}: clue ${c.word} total wrong`));
    if (r.answer !== wordValue(r.target, r.values)) issues.push(`round ${i}: answer wrong`);
    const combo = findCombo(r.target, r.clues.map((c) => c.word), r.letters);
    if (!combo) issues.push(`round ${i}: target total is not forced by the clues`);
    else {
      const byCombo = combo.reduce((s, c, j) => s + c * r.clues[j].total, 0);
      if (byCombo !== r.answer) issues.push(`round ${i}: combination gives ${byCombo}, not ${r.answer}`);
    }
  });
  return verdict(issues);
}

export function scoreLedger(p: LedgerPuzzle, res: LedgerResult, mode: Mode): EventScore {
  const per = 1000 / p.rounds.length;
  let points = 0;
  let correct = 0;
  let firstTry = 0;
  let hints = 0;
  p.rounds.forEach((r, i) => {
    const a = res.rounds[i];
    if (!a) return;
    hints += a.hints;
    const k = a.tries.indexOf(r.answer);
    if (k < 0) return;
    correct++;
    if (k === 0) firstTry++;
    let frac = (k === 0 ? 1 : 0.5) - a.hints * LEDGER_HINT_COST;
    if (mode === 'timed') frac *= 0.8 + 0.2 * clamp01(1.3 - a.timeMs / 45000);
    points += per * Math.max(0.15, frac);
  });
  points = Math.round(clamp(points, 0, 1000));
  const accuracy = correct / p.rounds.length;
  const lines = [`${correct}/${p.rounds.length} ledgers balanced`];
  if (correct > firstTry) lines.push(`${correct - firstTry} on the second try`);
  if (hints) lines.push(`${hints} value${hints > 1 ? 's' : ''} revealed`);
  return {
    points,
    medal: medalFor(points),
    accuracy,
    hints,
    skillPerf: { numbers: accuracy, pattern: points / 1000 },
    lines,
    flags: firstTry === p.rounds.length && hints === 0 ? ['ledger-clean'] : [],
  };
}
