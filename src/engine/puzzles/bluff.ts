/**
 * BLUFF — real words against confident fakes. Trains vocabulary breadth (lexical decision)
 * under time pressure.
 *
 * 2027 edition: a different format each day (rotating, so no two neighbouring days match):
 *   classic  three words, one fake: find it          (10 rounds)
 *   lone     three words, only one real: find it     (10 rounds)
 *   meaning  a rare real word, three definitions     (8 rounds)
 *   verdict  one word at a time: real or fake?       (16 rounds)
 * 2026 puzzles have no `format` and are all classic.
 */
import { FAKE_SUBSTRINGS } from '../../data/blocklist';
import { generateVerified, type GenContext } from '../context';
import { Rng } from '../rng';
import { cadence, dealFrom, difficultyOfWeekday, roundedUniformShare } from '../deck';
import { at, clamp, clamp01, median, medalFor, verdict, type EventScore, type Mode, type Verdict } from '../types';

export type BluffFormat = 'classic' | 'lone' | 'meaning' | 'verdict';
export const BLUFF_FORMATS: BluffFormat[] = ['classic', 'meaning', 'lone', 'verdict'];

export const BLUFF_FORMAT_META: Record<BluffFormat, { name: string; prompt: string; rounds: number; blurb: string }> = {
  classic: { name: 'Spot the fake', prompt: 'Which one is the fraud?', rounds: 10, blurb: 'Two real words, one impostor. Find the fake.' },
  lone: { name: 'One is real', prompt: 'Only one of these is real. Which?', rounds: 10, blurb: 'Two fakes, one real word. Find the real one.' },
  meaning: { name: 'True meaning', prompt: 'What does it really mean?', rounds: 8, blurb: 'A real but rare word and three definitions. Only one is true.' },
  verdict: { name: 'Real or fake', prompt: 'Real word, or fake?', rounds: 16, blurb: 'One word at a time. Call it, fast.' },
};

export interface BluffRound {
  /** classic/lone: three words; meaning/verdict: the one word on show */
  words: string[];
  /** classic: index of the fake (-1 on other formats) */
  fakeIndex: number;
  /** glosses for the real words */
  glosses: Record<string, string>;
  /** absent on 2026 puzzles: classic */
  format?: BluffFormat;
  /** meaning: three definitions; verdict: ['Real', 'Fake'] */
  options?: string[];
  /** the correct pick: an index into options if present, else into words (classic: fakeIndex) */
  answer?: number;
}

export interface BluffPuzzle {
  kind: 'bluff';
  rounds: BluffRound[];
  /** per-round time limit in ms (ignored in zen) */
  timeMs: number;
  difficulty: number;
  /** absent on 2026 puzzles: classic */
  format?: BluffFormat;
}

export const roundFormat = (r: BluffRound): BluffFormat => r.format ?? 'classic';
export const answerOf = (r: BluffRound): number => r.answer ?? r.fakeIndex;
/** The things you can pick in a round: words, or the options. */
export const choicesOf = (r: BluffRound): string[] => r.options ?? r.words;
export const puzzleFormat = (p: BluffPuzzle): BluffFormat => p.format ?? 'classic';

/** The day's format: a rotation offset from the week, so each weekday meets every format. */
export function bluffFormatFor(dayIndex: number): BluffFormat {
  return BLUFF_FORMATS[((dayIndex % BLUFF_FORMATS.length) + BLUFF_FORMATS.length) % BLUFF_FORMATS.length];
}

/** Rough word class of a WordNet gloss, so a definition's grammar can't give the answer away. */
export function glossClass(g: string): 'n' | 'adj' | 'adv' | 'v' {
  const f = g.split(' ')[0];
  if (f === 'a' || f === 'an' || f === 'the') return 'n';
  if (g.startsWith('in a ') || g.startsWith('in an ')) return 'adv';
  if (/^(of|having|not|being|relating|characterized|lacking|full|capable|marked|showing|resembling|causing|without|able|very|extremely|highly|used|made|belonging|pertaining|tending|like|free)$/.test(f)) return 'adj';
  return 'v';
}

const contentWords = (g: string) => new Set(g.toLowerCase().match(/[a-z]{4,}/g) ?? []);

export interface BluffAnswer {
  chosen: number | null; // null = timed out
  rtMs: number;
  hinted: boolean;
}

export interface BluffResult {
  answers: BluffAnswer[];
}

export const BLUFF_ROUNDS = 10;
export const BLUFF_HINT_COST = 30; // points removed from that round's max

const TIER_SPREAD = 1.1;
const tierCentre = (d: number) => at(d, 1.2, 4.3);

/** Real-word tier by difficulty: Monday mostly tier 1-2, Sunday tier 3-5. */
function realTierFor(rng: Rng, d: number): number {
  const t = Math.round(tierCentre(d) + (rng.next() - 0.5) * 2 * TIER_SPREAD);
  return clamp(t, 1, 5);
}

function fakeBucketShares(d: number): [number, number, number] {
  if (d < 2) return [0.6, 0.4, 0];
  if (d < 3.4) return [0.2, 0.6, 0.2];
  return [0, 0.3, 0.7];
}

function fakeBucketFor(rng: Rng, d: number): number {
  const [a, b] = fakeBucketShares(d);
  const x = rng.next();
  return x < a ? 1 : x < a + b ? 2 : 3;
}

/** Expected cards each weekday draws from each pool (with headroom), for usage-aware decks. */
const realUsage = (tier: number) => (wd: number) => {
  const share = roundedUniformShare(tierCentre(difficultyOfWeekday(wd)), TIER_SPREAD, tier, 1, 5);
  return share > 0 ? 2 * BLUFF_ROUNDS * share * 1.3 + 2 : 0;
};
const fakeUsage = (bucket: number) => (wd: number) => {
  const share = fakeBucketShares(difficultyOfWeekday(wd))[bucket - 1];
  return share > 0 ? BLUFF_ROUNDS * share * 1.3 + 2 : 0;
};

interface Dealt<T> {
  deck: T[];
  quota: number;
}

export function generateBluff(rng: Rng, d: number, ctx: GenContext): BluffPuzzle {
  const format = ctx.practice ? rng.pick(BLUFF_FORMATS) : bluffFormatFor(ctx.dayIndex);
  return generateBluffFormat(rng, d, ctx, format);
}

export function generateBluffFormat(rng: Rng, d: number, ctx: GenContext, format: BluffFormat): BluffPuzzle {
  const realsByTier: Array<Array<[string, number, string]>> = [[], [], [], [], []];
  for (const r of ctx.bluff.reals) realsByTier[r[1] - 1].push(r);
  const fakesByBucket: string[][] = [[], [], []];
  for (const [w, b] of ctx.bluff.fakes) fakesByBucket[b - 1].push(w);

  // Usage-aware decks: each day deals fresh cards, so words don't repeat for weeks.
  const deal = <T>(pool: T[], seed: string, usage: (wd: number) => number): Dealt<T> => {
    if (ctx.practice) return { deck: rng.shuffle(pool), quota: pool.length };
    const { pos, quota } = cadence(ctx.dayIndex, (wd) => usage(wd) * 2);
    return { deck: dealFrom(pool, seed, pos), quota: Math.max(quota, 1) };
  };
  const decks = realsByTier.map((pool, i) => deal(pool, `bluff2-real-${i + 1}`, realUsage(i + 1)));
  const fakeDecks = fakesByBucket.map((pool, i) => deal(pool, `bluff2-fake-${i + 1}`, fakeUsage(i + 1)));
  const glossPool = ctx.bluff.reals.filter((r) => !r[2].includes('…'));
  const meta = BLUFF_FORMAT_META[format];

  return generateVerified(
    'bluff',
    20,
    () => {
      const used = new Set<string>();
      /**
       * Prefer a random fresh card from today's quota. If that runs dry, fall back to cards half a
       * cycle away (used longest ago, needed again latest), never to tomorrow's cards.
       */
      const take = <T>(dealt: Dealt<T>, key: (t: T) => string, ok: (t: T) => boolean): T | null => {
        const fresh = dealt.deck.slice(0, dealt.quota).filter((x) => !used.has(key(x)) && ok(x));
        const len = dealt.deck.length;
        const half = len >> 1;
        // The deck is rotated to today: [today's quota | coming days … | dealt half a cycle ago …
        // dealt yesterday]. Rarely drawn tiers barely rotate, so "first eligible after the
        // halfway mark" re-dealt one word on neighbouring days. Instead each day starts at its own
        // offset inside the oldest quarter (dealt a quarter to half a cycle ago, due again no
        // sooner), then widens to the rest of the old half, then to the coming days.
        const q = Math.max(1, len >> 2);
        const off = ((ctx.dayIndex * 37) % q + q) % q;
        const oldest = dealt.deck.slice(half, half + q);
        const fallback = [...oldest.slice(off), ...oldest.slice(0, off), ...dealt.deck.slice(half + q), ...dealt.deck.slice(dealt.quota, half)];
        const pick = fresh.length ? rng.pick(fresh) : fallback.find((x) => !used.has(key(x)) && ok(x));
        if (pick === undefined) return null;
        used.add(key(pick));
        return pick;
      };
      const rounds: BluffRound[] = [];
      const takeFake = () => take(fakeDecks[fakeBucketFor(rng, d) - 1], (w) => w, () => true);
      const takeReal = (len: number, tierShift = 0, ok: (x: [string, number, string]) => boolean = () => true) => {
        const tier = clamp(realTierFor(rng, d) + tierShift, 1, 5);
        return (
          take(decks[tier - 1], (x) => x[0], (x) => Math.abs(x[0].length - len) <= 2 && ok(x)) ??
          take(decks[tier - 1], (x) => x[0], ok) ??
          take(decks[clamp(tier - 1, 1, 5) - 1], (x) => x[0], ok)
        );
      };
      // verdict: a shuffled plan with close to half fakes, so always pressing one button can't win
      const fakeCount = (meta.rounds >> 1) + rng.int(3) - 1;
      const verdictPlan = rng.shuffle(Array.from({ length: meta.rounds }, (_, i) => i < fakeCount));
      for (let r = 0; r < meta.rounds; r++) {
        if (format === 'classic' || format === 'lone') {
          const lone = format === 'lone';
          const first = lone ? takeReal(7) : takeFake();
          if (!first) return null;
          const len = typeof first === 'string' ? first.length : first[0].length;
          const others: Array<string | [string, number, string]> = [];
          for (let k = 0; k < 2; k++) {
            const o = lone ? takeFake() : takeReal(len);
            if (!o) return null;
            others.push(o);
          }
          const pos = rng.int(3);
          const items = [...others];
          items.splice(pos, 0, first);
          const words = items.map((x) => (typeof x === 'string' ? x : x[0]));
          const glosses = Object.fromEntries(items.filter((x): x is [string, number, string] => typeof x !== 'string').map((x) => [x[0], x[2]]));
          rounds.push(lone ? { words, fakeIndex: -1, glosses, format, answer: pos } : { words, fakeIndex: pos, glosses, format });
        } else if (format === 'meaning') {
          const head = takeReal(7, 0, (x) => !x[2].includes('…') && (glossClass(x[2]) === 'n' || glossClass(x[2]) === 'adj'));
          if (!head) return null;
          const cls = glossClass(head[2]);
          const cw = contentWords(head[2]);
          const picks: string[] = [];
          for (let t = 0; t < 60 && picks.length < 2; t++) {
            const o = rng.pick(glossPool);
            if (o[0] === head[0] || used.has(o[0]) || glossClass(o[2]) !== cls) continue;
            if (o[2] === head[2] || picks.includes(o[2]) || o[2].includes(head[0])) continue;
            if ([...contentWords(o[2])].some((x) => cw.has(x))) continue;
            if (Math.abs(o[2].length - head[2].length) > 30) continue;
            picks.push(o[2]);
            used.add(o[0]);
          }
          if (picks.length < 2) return null;
          const pos = rng.int(3);
          const options = [...picks];
          options.splice(pos, 0, head[2]);
          rounds.push({ words: [head[0]], fakeIndex: -1, glosses: { [head[0]]: head[2] }, format, options, answer: pos });
        } else {
          const isFake = verdictPlan[r];
          const item = isFake ? takeFake() : takeReal(8);
          if (!item) return null;
          const word = typeof item === 'string' ? item : item[0];
          rounds.push({ words: [word], fakeIndex: -1, glosses: typeof item === 'string' ? {} : { [word]: item[2] }, format, options: ['Real', 'Fake'], answer: isFake ? 1 : 0 });
        }
      }
      const ms = format === 'meaning' ? at(d, 12000, 8000) : format === 'verdict' ? at(d, 4500, 2600) : at(d, 9000, 5500);
      return { kind: 'bluff' as const, rounds, timeMs: Math.round(ms / 100) * 100, difficulty: d, format };
    },
    (p) => verifyBluff(p, ctx),
  );
}

/** Solver: every fake must be a non-word, every real real, fair and inoffensive; meanings must match. */
export function verifyBluff(p: BluffPuzzle, ctx: GenContext): Verdict {
  const issues: string[] = [];
  const seen = new Set<string>();
  const format = puzzleFormat(p);
  const want = p.format ? BLUFF_FORMAT_META[format].rounds : BLUFF_ROUNDS;
  if (p.rounds.length !== want) issues.push('wrong round count');
  const realGloss = new Map(ctx.bluff.reals.map((x) => [x[0], x[2]]));
  const isReal = (w: string) => ctx.lex.accept(w) || realGloss.has(w);
  const checkFake = (w: string, i: number) => {
    if (ctx.lex.accept(w)) issues.push(`round ${i}: fake "${w}" is actually a word`);
    if (FAKE_SUBSTRINGS.some((s) => w.includes(s))) issues.push(`round ${i}: fake "${w}" contains a blocked substring`);
  };
  const checkReal = (w: string, r: BluffRound, i: number) => {
    if (!isReal(w)) issues.push(`round ${i}: real "${w}" not in dictionary`);
    if (ctx.lex.sensitive(w)) issues.push(`round ${i}: real "${w}" is sensitive`);
    if (!r.glosses[w]) issues.push(`round ${i}: real "${w}" lacks a gloss`);
  };
  p.rounds.forEach((r, i) => {
    const f = roundFormat(r);
    const ans = answerOf(r);
    r.words.forEach((w) => {
      if (seen.has(w)) issues.push(`duplicate word ${w}`);
      seen.add(w);
    });
    if (f === 'classic' || f === 'lone') {
      if (r.words.length !== 3) issues.push(`round ${i}: needs 3 words`);
      if (ans < 0 || ans > 2) issues.push(`round ${i}: bad answer index`);
      if (f === 'classic' && r.fakeIndex !== ans) issues.push(`round ${i}: fake index mismatch`);
      r.words.forEach((w, j) => {
        const fake = f === 'classic' ? j === ans : j !== ans;
        if (fake) checkFake(w, i);
        else checkReal(w, r, i);
      });
    } else if (f === 'meaning') {
      const w = r.words[0];
      checkReal(w, r, i);
      if (!r.options || r.options.length !== 3) issues.push(`round ${i}: needs 3 definitions`);
      else {
        if (r.options[ans] !== realGloss.get(w)) issues.push(`round ${i}: the right definition is not ${w}'s`);
        if (new Set(r.options).size !== 3) issues.push(`round ${i}: repeated definition`);
        const cw = contentWords(realGloss.get(w) ?? '');
        r.options.forEach((o, j) => {
          if (j === ans) return;
          if (o.includes(w)) issues.push(`round ${i}: a wrong definition names the word`);
          if ([...contentWords(o)].some((x) => cw.has(x))) issues.push(`round ${i}: a wrong definition overlaps the right one`);
          if (glossClass(o) !== glossClass(r.options![ans])) issues.push(`round ${i}: definitions differ in word class`);
        });
      }
    } else {
      const w = r.words[0];
      if (ans === 1) checkFake(w, i);
      else if (ans === 0) checkReal(w, r, i);
      else issues.push(`round ${i}: bad verdict`);
    }
  });
  return verdict(issues);
}

export function scoreBluff(p: BluffPuzzle, res: BluffResult, mode: Mode): EventScore {
  let points = 0;
  let correct = 0;
  let hints = 0;
  const rts: number[] = [];
  const per = 1000 / p.rounds.length; // 100 on a 10-round day, as in 2026
  const hintCost = (BLUFF_HINT_COST / 100) * per;
  p.rounds.forEach((r, i) => {
    const a = res.answers[i];
    if (!a) return;
    if (a.hinted) hints++;
    const max = per - (a.hinted ? hintCost : 0);
    if (a.chosen === answerOf(r)) {
      correct++;
      rts.push(a.rtMs);
      if (mode === 'zen') points += max;
      else {
        const speed = clamp01(1 - a.rtMs / p.timeMs);
        points += max - 0.3 * per + Math.round(0.3 * per * Math.min(1, speed * 1.6));
      }
    }
  });
  const accuracy = correct / p.rounds.length;
  const medRt = median(rts);
  const speedPerf = mode === 'zen' || !rts.length ? undefined : clamp01(1.15 - medRt / p.timeMs);
  const f = puzzleFormat(p);
  const unit = f === 'classic' ? 'frauds unmasked' : f === 'lone' ? 'real words found' : f === 'meaning' ? 'true meanings picked' : 'calls right';
  const lines = [`${correct}/${p.rounds.length} ${unit}`];
  if (rts.length) lines.push(`Median decision: ${(medRt / 1000).toFixed(1)}s`);
  if (hints) lines.push(`${hints} hint${hints > 1 ? 's' : ''} used`);
  points = Math.round(clamp(points, 0, 1000));
  return {
    points,
    medal: medalFor(points),
    accuracy,
    hints,
    skillPerf: speedPerf === undefined ? { vocab: accuracy } : { vocab: accuracy, speed: speedPerf * accuracy },
    lines,
    flags: correct === p.rounds.length ? ['bluff-perfect'] : [],
  };
}
