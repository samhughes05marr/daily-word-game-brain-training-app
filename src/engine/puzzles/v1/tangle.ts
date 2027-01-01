/** FROZEN: the 2026 edition of this generator. Days before EDITION2_START are built with it, so the archive replays exactly as it was played. Do not edit. */
/**
 * TANGLE — two words woven together, each keeping its letter order. Pull one thread out.
 * e.g. LEMON + PEAR -> "PLEEAMORN". Trains pattern recognition.
 */
import { CATEGORIES, type Category } from '../../../data/categories';
import { FAKE_SUBSTRINGS } from '../../../data/blocklist';
import { generateVerified, type GenContext } from '../../context';
import type { Lexicon } from '../../lexicon';
import { Rng, deckSlice } from '../../rng';
import { at, clamp, medalFor, verdict, type EventScore, type Mode, type Verdict } from '../../types';

export interface TangleItem {
  woven: string;
  a: string;
  b: string;
  /** mask[i] === true when woven[i] belongs to word a */
  mask: boolean[];
  categoryId: string;
  categoryLabel: string;
}

export interface TanglePuzzle {
  kind: 'tangle';
  items: TangleItem[];
  difficulty: number;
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

/** Total woven length grows per item (Mon 8/10/12 ... Sun 12/14/15); split into two near-equal words. */
function lengthsFor(d: number, k: number, rng: Rng): [number, number] {
  const total = Math.min(15, Math.round(at(d, 8, 11.5)) + 2 * k);
  const gap = rng.int(Math.min(3, total - 7));
  const b = Math.max(3, Math.floor((total - gap) / 2));
  return [total - b, b];
}

/** Weave two words. chaos 0 = long alternating chunks, 1 = per-letter coin flips. */
export function weave(rng: Rng, a: string, b: string, chaos: number): { woven: string; mask: boolean[] } {
  let i = 0;
  let j = 0;
  let fromA = rng.chance(0.5);
  let out = '';
  const mask: boolean[] = [];
  const maxChunk = Math.max(1, Math.round(3 - 2 * chaos));
  while (i < a.length || j < b.length) {
    if (i >= a.length) fromA = false;
    else if (j >= b.length) fromA = true;
    const run = 1 + rng.int(maxChunk);
    for (let r = 0; r < run; r++) {
      if (fromA && i < a.length) {
        out += a[i++];
        mask.push(true);
      } else if (!fromA && j < b.length) {
        out += b[j++];
        mask.push(false);
      }
    }
    fromA = chaos > 0.5 ? rng.chance(0.5) : !fromA;
  }
  return { woven: out, mask };
}

function switches(mask: boolean[]): number {
  let n = 0;
  for (let i = 1; i < mask.length; i++) if (mask[i] !== mask[i - 1]) n++;
  return n;
}

/**
 * Solver: every way to split `woven` into a subsequence of length la and its complement
 * where BOTH are accepted dictionary words. Returns distinct unordered pairs.
 */
export function solveTangle(woven: string, la: number, lb: number, lex: Lexicon): Array<[string, string]> {
  const n = woven.length;
  if (la + lb !== n) return [];
  const pairs = new Map<string, [string, string]>();
  const pick: number[] = [];
  const rec = (pos: number) => {
    if (pick.length === la) {
      let s = '';
      let rest = '';
      let p = 0;
      for (let i = 0; i < n; i++) {
        if (p < pick.length && pick[p] === i) {
          s += woven[i];
          p++;
        } else rest += woven[i];
      }
      if (lex.accept(s) && lex.accept(rest)) {
        const key = [s, rest].sort().join('|');
        pairs.set(key, [s, rest]);
      }
      return;
    }
    if (n - pos < la - pick.length) return;
    for (let i = pos; i < n; i++) {
      pick.push(i);
      rec(i + 1);
      pick.pop();
    }
  };
  rec(0);
  return [...pairs.values()];
}

export function tangleCategories(lex: Lexicon): Category[] {
  return CATEGORIES.filter((c) => c.tangle).map((c) => ({
    ...c,
    members: c.members.filter((m) => lex.fair(m, 3) && m.length >= 3),
  }));
}

const orderCache = new WeakMap<Lexicon, Map<string, string[]>>();
/** A category's words in a fixed, seeded order (the daily deal walks it lap by lap). */
function tangleOrder(lex: Lexicon, cat: { id: string; members: readonly string[] }): string[] {
  let m = orderCache.get(lex);
  if (!m) orderCache.set(lex, (m = new Map()));
  let o = m.get(cat.id);
  if (!o) {
    o = new Rng(`tangle-order|${cat.id}`).shuffle(cat.members.filter((w) => (lex.tierOf(w) ?? 9) <= 3 && w.length >= 3));
    m.set(cat.id, o);
  }
  return o;
}

export function generateTangle(rng: Rng, d: number, ctx: GenContext): TanglePuzzle {
  const cats = tangleCategories(ctx.lex);
  const catDeck = ctx.practice ? rng.shuffle(cats) : deckSlice(cats, 'tangle-cat', ctx.dayIndex, 3, cats.length);
  const maxTier = d < 2.5 ? 2 : 3;
  const chaos = at(d, 0.15, 1);
  const minSwitch = Math.round(at(d, 3, 6));
  const usedCats = new Set<string>();
  const items: TangleItem[] = [];

  for (let k = 0; k < 3; k++) {
    const item = generateVerified<TangleItem>(
      `tangle#${k}`,
      120,
      (attempt, relax) => {
        // today's three categories first; only wander the whole deck if they can't make a fair tangle
        const today = attempt < 60 ? catDeck.slice(0, 3) : catDeck;
        const fresh = today.filter((c) => !usedCats.has(c.id));
        const cat = rng.pick(fresh.length ? fresh : catDeck);
        let [la, lb] = lengthsFor(d, k, rng);
        if (relax) {
          la = Math.max(4, la - 1);
          lb = Math.max(3, lb - 1);
        }
        const tierOk = (m: string) => (ctx.lex.tierOf(m) ?? 9) <= (relax ? 3 : maxTier);
        const okPair = (a: string, b: string) => b !== a && !b.includes(a) && !a.includes(b);
        let a: string;
        let b: string;
        // Daily puzzles deal each category from a fixed shuffled order, one disjoint window of six
        // words per lap (a category comes round about weekly). Neighbouring appearances can't
        // share a word, and an exact pair only recurs once the windows wrap round, months later.
        const j = catDeck.indexOf(cat);
        const catLap = !ctx.practice && j >= 0 && j < 3 ? Math.floor((ctx.dayIndex * 3 + j) / cats.length) : -1;
        const lap = !relax && attempt < 40 ? catLap : -1;
        const order = tangleOrder(ctx.lex, cat);
        const n = order.length;
        const W = Math.min(6, n);
        if (lap >= 0) {
          // most failed checks are the random weave, not the pair: retries stay in this lap's
          // window, re-weaving each ranked pair a few times, so they can't stray into a
          // neighbouring lap's words (after 40 attempts the generator falls back to a free draw)
          const from = lap * W;
          const win = Array.from({ length: W }, (_, i) => order[(from + i) % n]).filter((w) => tierOk(w) && w.length >= 3);
          const total = la + lb;
          const ranked: Array<{ pair: [string, string]; cost: number }> = [];
          for (let x = 0; x < win.length; x++) {
            for (let y = 0; y < win.length; y++) {
              const [p, q] = [win[x], win[y]];
              if (x === y || p.length < q.length || p.length < 4 || !okPair(p, q)) continue;
              if (p[0] === q[0] && d < 3) continue;
              const cost = Math.abs(p.length + q.length - total) * 10 + x + y;
              if (cost < 30) ranked.push({ pair: [p, q], cost }); // at most two letters off today's length
            }
          }
          ranked.sort((u, v) => u.cost - v.cost);
          const choice = ranked[Math.floor(attempt / 3) % Math.max(1, ranked.length)];
          if (!choice) return null;
          [a, b] = choice.pair;
        } else {
          // a free draw (practice, or a daily window with no fair pair) still steers clear of the
          // words dealt on this category's previous and next appearances
          const near = new Set<string>();
          if (catLap >= 0) for (const L of [catLap - 1, catLap + 1]) for (let i = 0; i < W; i++) near.add(order[(((L * W + i) % n) + n) % n]);
          const all = cat.members.filter(tierOk);
          const pool = all.filter((m) => !near.has(m)).length >= 6 ? all.filter((m) => !near.has(m)) : all;
          const as = pool.filter((m) => m.length === la);
          const bs = pool.filter((m) => m.length === lb);
          if (!as.length || !bs.length) return null;
          a = rng.pick(as);
          const bCands = bs.filter((x) => okPair(a, x));
          if (!bCands.length) return null;
          b = rng.pick(bCands);
        }
        // shared first letters make the opening too ambiguous to be fun
        if (a[0] === b[0] && d < 3) return null;
        const { woven, mask } = weave(rng, a, b, chaos);
        return { woven, a, b, mask, categoryId: cat.id, categoryLabel: cat.label };
      },
      (it) => verifyTangleItem(it, ctx.lex, minSwitch),
    );
    usedCats.add(item.categoryId);
    items.push(item);
  }
  return { kind: 'tangle', items, difficulty: d };
}

export function verifyTangleItem(it: TangleItem, lex: Lexicon, minSwitch = 3): Verdict {
  const issues: string[] = [];
  if (it.woven.length !== it.a.length + it.b.length) issues.push('length mismatch');
  const rebuiltA = it.woven.split('').filter((_, i) => it.mask[i]).join('');
  const rebuiltB = it.woven.split('').filter((_, i) => !it.mask[i]).join('');
  if (rebuiltA !== it.a || rebuiltB !== it.b) issues.push('mask does not rebuild the words');
  if (switches(it.mask) < minSwitch) issues.push('not tangled enough');
  if (FAKE_SUBSTRINGS.some((s) => it.woven.includes(s))) issues.push('weave shows a blocked substring');
  if (it.woven.includes(it.a) || it.woven.includes(it.b)) issues.push('a word is visible intact');
  if (!lex.fair(it.a) || !lex.fair(it.b)) issues.push('unfair answer word');
  const sols = solveTangle(it.woven, it.a.length, it.b.length, lex);
  if (sols.length !== 1) issues.push(`${sols.length} solutions: ${sols.map((s) => s.join('+')).join(', ')}`);
  else {
    const [s, r] = sols[0];
    if (!((s === it.a && r === it.b) || (s === it.b && r === it.a))) issues.push('solver found a different pair');
  }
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
