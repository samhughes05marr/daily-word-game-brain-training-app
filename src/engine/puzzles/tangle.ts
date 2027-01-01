/**
 * TANGLE — words woven together, each keeping its letter order. Pull one thread out.
 * e.g. LEMON + PEAR -> "PLEEAMORN". Trains pattern recognition.
 *
 * 2027 edition (this file): every pull is submitted, so a wrong pull is a miss rather than a free
 * probe; word lengths are shown only early in the week; from midweek the last tangle hides its
 * category, and from Friday it is a triple knot of three words. 2026 puzzles (puzzles/v1) have
 * no `pull`, `owner` or `show*` fields and play exactly as they did.
 */
import { CATEGORIES, type Category } from '../../data/categories';
import { CATEGORIES2 } from '../../data/categories2';
import { FAKE_SUBSTRINGS } from '../../data/blocklist';
import { generateVerified, type GenContext } from '../context';
import type { Lexicon } from '../lexicon';
import { Rng, deckSlice } from '../rng';
import { at, clamp, medalFor, verdict, type EventScore, type Mode, type Verdict } from '../types';

export interface TangleItem {
  woven: string;
  a: string;
  b: string;
  /** third word of a triple knot */
  c?: string;
  /** mask[i] === true when woven[i] belongs to word a */
  mask: boolean[];
  /** which word (0 a, 1 b, 2 c) each letter belongs to; absent on 2026 puzzles */
  owner?: number[];
  categoryId: string;
  categoryLabel: string;
  /** default true */
  showCategory?: boolean;
  /** default true */
  showLengths?: boolean;
}

export interface TanglePuzzle {
  kind: 'tangle';
  items: TangleItem[];
  difficulty: number;
  /** 'submit': pulls are checked when you press Pull; absent (2026): checked as you tap */
  pull?: 'submit';
}

export interface TangleItemResult {
  solved: boolean;
  misses: number; // wrong complete selections
  hints: number; // letters revealed
  timeMs: number;
}

export interface TangleResult {
  items: TangleItemResult[];
}

export const TANGLE_HINT_COST = 0.25; // fraction of an item's value per revealed letter
export const TANGLE_MISS_COST = 0.1;
const MIN_WORD = 3;

export const tangleWords = (it: TangleItem): string[] => (it.c ? [it.a, it.b, it.c] : [it.a, it.b]);
export const tangleOwners = (it: TangleItem): number[] => it.owner ?? it.mask.map((m) => (m ? 0 : 1));

/** Weave words together. chaos 0 = long alternating chunks, 1 = short random runs. */
export function weaveMany(rng: Rng, words: string[], chaos: number): { woven: string; owner: number[] } {
  const pos = words.map(() => 0);
  let out = '';
  const owner: number[] = [];
  const maxChunk = Math.max(1, Math.round(3 - 2 * chaos));
  let cur = rng.int(words.length);
  const total = words.reduce((s, w) => s + w.length, 0);
  while (out.length < total) {
    if (pos[cur] >= words[cur].length) cur = words.findIndex((w, i) => pos[i] < w.length);
    const run = 1 + rng.int(maxChunk);
    for (let r = 0; r < run && pos[cur] < words[cur].length; r++) {
      out += words[cur][pos[cur]++];
      owner.push(cur);
    }
    const others = words.map((_, i) => i).filter((i) => i !== cur && pos[i] < words[i].length);
    if (others.length && !(chaos > 0.5 && pos[cur] < words[cur].length && rng.chance(0.3))) cur = rng.pick(others);
  }
  return { woven: out, owner };
}

/** Two-word weave (kept for the 2026 tests and tools). */
export function weave(rng: Rng, a: string, b: string, chaos: number): { woven: string; mask: boolean[] } {
  const { woven, owner } = weaveMany(rng, [a, b], chaos);
  return { woven, mask: owner.map((o) => o === 0) };
}

function switches(owner: readonly (number | boolean)[]): number {
  let n = 0;
  for (let i = 1; i < owner.length; i++) if (owner[i] !== owner[i - 1]) n++;
  return n;
}

/**
 * Every subsequence of `s` of length k that is an accepted word, with the leftover letters.
 * Depth-first with prefix pruning: a branch stops as soon as no word starts with it.
 */
function wordSubsequences(s: string, k: number, lex: Lexicon): Array<{ word: string; rest: string }> {
  const n = s.length;
  const out: Array<{ word: string; rest: string }> = [];
  const picked: boolean[] = new Array(n).fill(false);
  const rec = (i: number, word: string) => {
    if (word.length === k) {
      if (!lex.accept(word)) return;
      let rest = '';
      for (let j = 0; j < n; j++) if (!picked[j]) rest += s[j];
      out.push({ word, rest });
      return;
    }
    if (n - i < k - word.length) return;
    const w2 = word + s[i];
    if (lex.hasPrefix(w2)) {
      picked[i] = true;
      rec(i + 1, w2);
      picked[i] = false;
    }
    rec(i + 1, word);
  };
  rec(0, '');
  return out;
}

const range = (lo: number, hi: number) => (hi < lo ? [] : Array.from({ length: hi - lo + 1 }, (_, i) => lo + i));

/**
 * Solver: every way to split `woven` into a subsequence of length la and its complement
 * where BOTH are accepted dictionary words. Returns distinct unordered pairs.
 */
export function solveTangle(woven: string, la: number, lb: number, lex: Lexicon): Array<[string, string]> {
  if (la + lb !== woven.length) return [];
  const pairs = new Map<string, [string, string]>();
  for (const { word, rest } of wordSubsequences(woven, la, lex)) {
    if (lex.accept(rest)) pairs.set([word, rest].sort().join('|'), [word, rest]);
  }
  return [...pairs.values()];
}

/** Every unordered split into `parts` accepted words (3+ letters each), optionally of given lengths. */
export function solveTangleAny(woven: string, parts: 2 | 3, lex: Lexicon, lengths?: number[]): string[][] {
  const found = new Map<string, string[]>();
  const n = woven.length;
  const add = (ws: string[]) => found.set(ws.slice().sort().join('|'), ws);
  if (parts === 2) {
    const ks = lengths ? [lengths[0]] : range(MIN_WORD, n - MIN_WORD);
    for (const k of ks) for (const { word, rest } of wordSubsequences(woven, k, lex)) if (lex.accept(rest)) add([word, rest]);
  } else {
    const ks = lengths ? [lengths[0]] : range(MIN_WORD, n - 2 * MIN_WORD);
    for (const k of ks) {
      for (const first of wordSubsequences(woven, k, lex)) {
        const ks2 = lengths ? [lengths[1]] : range(MIN_WORD, first.rest.length - MIN_WORD);
        for (const k2 of ks2) {
          for (const second of wordSubsequences(first.rest, k2, lex)) {
            if (!lex.accept(second.rest)) continue;
            if (lengths && second.rest.length !== lengths[2]) continue;
            add([first.word, second.word, second.rest]);
          }
        }
      }
    }
  }
  return [...found.values()];
}

/** Can `rest` be split into `parts` accepted words? (the UI's check on a triple's first pull) */
export function splitsInto(rest: string, parts: 1 | 2, lex: Lexicon): boolean {
  return parts === 1 ? lex.accept(rest) : solveTangleAny(rest, 2, lex).length > 0;
}

export function tangleCategories(lex: Lexicon): Category[] {
  return [...CATEGORIES, ...CATEGORIES2]
    .filter((c) => c.tangle)
    .map((c) => ({ ...c, members: [...new Set(c.members)].filter((m) => lex.fair(m, 3) && m.length >= 3) }))
    .filter((c) => c.members.length >= 8);
}

const orderCache = new WeakMap<Lexicon, Map<string, string[]>>();
function tangleOrder(lex: Lexicon, cat: Category): string[] {
  let m = orderCache.get(lex);
  if (!m) orderCache.set(lex, (m = new Map()));
  let o = m.get(cat.id);
  if (!o) m.set(cat.id, (o = new Rng(`tangle2-order|${cat.id}`).shuffle(cat.members)));
  return o;
}

const distinct = (ws: string[]) => ws.every((x, i) => ws.every((y, j) => i === j || (x !== y && !x.includes(y) && !y.includes(x))));

export function generateTangle(rng: Rng, d: number, ctx: GenContext): TanglePuzzle {
  const cats = tangleCategories(ctx.lex);
  const catDeck = ctx.practice ? rng.shuffle(cats) : deckSlice(cats, 'tangle2-cat', ctx.dayIndex, 3, cats.length);
  const chaos = at(d, 0.45, 1);
  const showLengths = d < 2;
  const usedCats = new Set<string>();
  const items: TangleItem[] = [];

  for (let k = 0; k < 3; k++) {
    const triple = k === 2 && d >= 3.6;
    const showCategory = !(k === 2 && (triple ? d >= 4.6 : d >= 2.4));
    const minSwitch = Math.round(at(d, 4, 7)) + (triple ? 2 : 0);
    const item = generateVerified<TangleItem>(
      `tangle#${k}`,
      200,
      (attempt, relax) => {
        const today = attempt < 100 ? catDeck.slice(0, 3) : catDeck;
        const fresh = today.filter((c) => !usedCats.has(c.id));
        const cat = rng.pick(fresh.length ? fresh : catDeck);
        const maxTier = relax || d >= 2.4 ? 3 : 2;
        const all = cat.members.filter((m) => (ctx.lex.tierOf(m) ?? 9) <= maxTier);
        // a rolling window of the category's words, so neighbouring appearances use different ones
        const j = catDeck.indexOf(cat);
        const lap = ctx.practice || j < 0 ? -1 : Math.floor((ctx.dayIndex * 3 + j) / cats.length);
        const order = tangleOrder(ctx.lex, cat).filter((m) => all.includes(m));
        const W = Math.min(order.length, 12);
        const windowed = lap >= 0 && attempt < 60 ? Array.from({ length: W }, (_, i) => order[(lap * W + i) % order.length]) : all;
        const pool = windowed.length >= 4 ? windowed : all;
        const count = triple ? 3 : 2;
        const total = triple ? Math.round(at(d, 12, 15)) - (relax ? 1 : 0) : Math.min(15, Math.round(at(d, 9, 12)) + k - (relax ? 1 : 0));
        const words: string[] = [];
        for (let t = 0; t < 30 && words.length < count; t++) {
          const need = count - words.length;
          const remaining = total - words.reduce((s, x) => s + x.length, 0);
          const cands = pool.filter((m) => {
            if (words.includes(m)) return false;
            if (need === 1) return Math.abs(m.length - remaining) <= 1;
            return m.length >= MIN_WORD + (triple ? 0 : 1) && m.length <= remaining - MIN_WORD * (need - 1);
          });
          if (!cands.length) break;
          const w = rng.pick(cands);
          if (distinct([...words, w])) words.push(w);
        }
        if (words.length !== count) return null;
        // shared first letters make the opening too ambiguous to be fun early in the week
        if (d < 3 && new Set(words.map((x) => x[0])).size < count) return null;
        const { woven, owner } = weaveMany(rng, words, chaos);
        return {
          woven,
          a: words[0],
          b: words[1],
          ...(triple ? { c: words[2] } : {}),
          mask: owner.map((o) => o === 0),
          owner,
          categoryId: cat.id,
          categoryLabel: cat.label,
          showCategory,
          showLengths,
        };
      },
      (it) => verifyTangleItem(it, ctx.lex, minSwitch),
    );
    usedCats.add(item.categoryId);
    items.push(item);
  }
  return { kind: 'tangle', items, difficulty: d, pull: 'submit' };
}

export function verifyTangleItem(it: TangleItem, lex: Lexicon, minSwitch = 3): Verdict {
  const issues: string[] = [];
  const words = tangleWords(it);
  const owner = tangleOwners(it);
  if (it.woven.length !== words.reduce((s, w) => s + w.length, 0)) issues.push('length mismatch');
  if (owner.length !== it.woven.length) issues.push('owner length mismatch');
  words.forEach((w, k) => {
    const rebuilt = it.woven.split('').filter((_, i) => owner[i] === k).join('');
    if (rebuilt !== w) issues.push(k < 2 ? 'mask does not rebuild the words' : 'owner does not rebuild the third word');
  });
  if (it.mask.some((m, i) => m !== (owner[i] === 0))) issues.push('mask disagrees with owner');
  if (switches(owner) < minSwitch) issues.push('not tangled enough');
  if (FAKE_SUBSTRINGS.some((s) => it.woven.includes(s))) issues.push('weave shows a blocked substring');
  if (words.some((w) => it.woven.includes(w))) issues.push('a word is visible intact');
  if (words.some((w) => !lex.fair(w))) issues.push('unfair answer word');
  const lengthsShown = it.showLengths !== false;
  const sols: string[][] =
    words.length === 2 && lengthsShown
      ? solveTangle(it.woven, it.a.length, it.b.length, lex)
      : solveTangleAny(it.woven, words.length as 2 | 3, lex, lengthsShown ? words.map((w) => w.length) : undefined);
  if (sols.length !== 1) issues.push(`${sols.length} solutions: ${sols.map((s) => s.join('+')).join(', ')}`);
  else if (sols[0].slice().sort().join('|') !== words.slice().sort().join('|')) issues.push('solver found a different pair');
  return verdict(issues);
}

export function verifyTangle(p: TanglePuzzle, lex: Lexicon): Verdict {
  const issues: string[] = [];
  if (p.items.length !== 3) issues.push('need 3 items');
  p.items.forEach((it, i) => verifyTangleItem(it, lex, 1).issues.forEach((x) => issues.push(`item ${i}: ${x}`)));
  return verdict(issues);
}

export function scoreTangle(p: TanglePuzzle, res: TangleResult, mode: Mode): EventScore {
  const per = 1000 / p.items.length;
  let points = 0;
  let solved = 0;
  let hints = 0;
  let misses = 0;
  let totalTime = 0;
  p.items.forEach((it, i) => {
    const r = res.items[i];
    if (!r) return;
    hints += r.hints;
    misses += r.misses;
    totalTime += r.timeMs;
    if (!r.solved) return;
    solved++;
    let frac = 1 - r.hints * TANGLE_HINT_COST - Math.min(3, r.misses) * TANGLE_MISS_COST;
    if (mode === 'timed') {
      const target = (it.woven.length * 2.2 + 6) * 1000;
      const speed = clamp(1 - (r.timeMs - target) / (target * 2), 0, 1);
      frac = frac * 0.8 + 0.2 * speed * frac;
    }
    points += per * Math.max(0.15, frac);
  });
  points = Math.round(clamp(points, 0, 1000));
  const accuracy = solved / p.items.length;
  const lines = [`${solved}/${p.items.length} tangles unpicked`];
  if (misses) lines.push(`${misses} wrong pull${misses > 1 ? 's' : ''}`);
  if (hints) lines.push(`${hints} letter${hints > 1 ? 's' : ''} revealed`);
  if (mode === 'timed') lines.push(`Total time ${(totalTime / 1000).toFixed(0)}s`);
  return {
    points,
    medal: medalFor(points),
    accuracy,
    hints,
    skillPerf: { pattern: points / 1000, vocab: accuracy },
    lines,
    flags: solved === p.items.length && hints === 0 && misses === 0 ? ['tangle-clean'] : [],
  };
}
