/** FROZEN: the 2026 edition of this generator. Days before EDITION2_START are built with it, so the archive replays exactly as it was played. Do not edit. */
/**
 * BLUFF — three words, one is a fake. Find the fraud.
 * Trains vocabulary breadth (lexical decision) under time pressure.
 */
import { FAKE_SUBSTRINGS } from '../../../data/blocklist';
import { generateVerified, type GenContext } from '../../context';
import { Rng } from '../../rng';
import { cadence, dealFrom, difficultyOfWeekday, roundedUniformShare } from '../../deck';
import { at, clamp, clamp01, median, medalFor, verdict, type EventScore, type Mode, type Verdict } from '../../types';

export interface BluffRound {
  words: [string, string, string];
  fakeIndex: number;
  /** glosses for the two real words */
  glosses: Record<string, string>;
}

export interface BluffPuzzle {
  kind: 'bluff';
  rounds: BluffRound[];
  /** per-round time limit in ms (ignored in zen) */
  timeMs: number;
  difficulty: number;
}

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
  const realsByTier: Array<Array<[string, number, string]>> = [[], [], [], [], []];
  for (const r of ctx.bluff.reals) realsByTier[r[1] - 1].push(r);
  const fakesByBucket: string[][] = [[], [], []];
  for (const [w, b] of ctx.bluff.fakes) fakesByBucket[b - 1].push(w);

  // Usage-aware decks: each day deals fresh cards, so words don't repeat for weeks.
  const deal = <T>(pool: T[], seed: string, usage: (wd: number) => number): Dealt<T> => {
    if (ctx.practice) return { deck: rng.shuffle(pool), quota: pool.length };
    const { pos, quota } = cadence(ctx.dayIndex, usage);
    return { deck: dealFrom(pool, seed, pos), quota: Math.max(quota, 1) };
  };
  const decks = realsByTier.map((pool, i) => deal(pool, `bluff-real-${i + 1}`, realUsage(i + 1)));
  const fakeDecks = fakesByBucket.map((pool, i) => deal(pool, `bluff-fake-${i + 1}`, fakeUsage(i + 1)));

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
      for (let r = 0; r < BLUFF_ROUNDS; r++) {
        const fake = take(fakeDecks[fakeBucketFor(rng, d) - 1], (w) => w, () => true);
        if (!fake) return null;
        const len = fake.length;
        const reals: Array<[string, number, string]> = [];
        for (let k = 0; k < 2; k++) {
          const tier = realTierFor(rng, d);
          // similar length so length is never a tell
          const pick =
            take(decks[tier - 1], (x) => x[0], (x) => Math.abs(x[0].length - len) <= 2) ??
            take(decks[tier - 1], (x) => x[0], () => true);
          if (!pick) return null;
          reals.push(pick);
        }
        const fakeIndex = rng.int(3);
        const words = reals.map((x) => x[0]);
        words.splice(fakeIndex, 0, fake);
        rounds.push({
          words: words as [string, string, string],
          fakeIndex,
          glosses: Object.fromEntries(reals.map((x) => [x[0], x[2]])),
        });
      }
      return {
        kind: 'bluff' as const,
        rounds,
        timeMs: Math.round(at(d, 9000, 5500) / 100) * 100,
        difficulty: d,
      };
    },
    (p) => verifyBluff(p, ctx),
  );
}

/** Solver: the fake must be a non-word, the reals must be real, fair and inoffensive. */
export function verifyBluff(p: BluffPuzzle, ctx: GenContext): Verdict {
  const issues: string[] = [];
  const seen = new Set<string>();
  if (p.rounds.length !== BLUFF_ROUNDS) issues.push('wrong round count');
  p.rounds.forEach((r, i) => {
    if (r.words.length !== 3) issues.push(`round ${i}: needs 3 words`);
    if (r.fakeIndex < 0 || r.fakeIndex > 2) issues.push(`round ${i}: bad fake index`);
    r.words.forEach((w, j) => {
      if (seen.has(w)) issues.push(`duplicate word ${w}`);
      seen.add(w);
      if (j === r.fakeIndex) {
        if (ctx.lex.accept(w)) issues.push(`fake "${w}" is actually a word`);
        if (FAKE_SUBSTRINGS.some((s) => w.includes(s))) issues.push(`fake "${w}" contains a blocked substring`);
      } else {
        if (!ctx.lex.accept(w) && !ctx.bluff.reals.some((x) => x[0] === w)) issues.push(`real "${w}" not in dictionary`);
        if (ctx.lex.sensitive(w)) issues.push(`real "${w}" is sensitive`);
        if (!r.glosses[w]) issues.push(`real "${w}" lacks a gloss`);
      }
    });
  });
  return verdict(issues);
}

export function scoreBluff(p: BluffPuzzle, res: BluffResult, mode: Mode): EventScore {
  let points = 0;
  let correct = 0;
  let hints = 0;
  const rts: number[] = [];
  p.rounds.forEach((r, i) => {
    const a = res.answers[i];
    if (!a) return;
    if (a.hinted) hints++;
    const max = 100 - (a.hinted ? BLUFF_HINT_COST : 0);
    if (a.chosen === r.fakeIndex) {
      correct++;
      rts.push(a.rtMs);
      if (mode === 'zen') points += max;
      else {
        const speed = clamp01(1 - a.rtMs / p.timeMs);
        points += max - 30 + Math.round(30 * Math.min(1, speed * 1.6));
      }
    }
  });
  const accuracy = correct / p.rounds.length;
  const medRt = median(rts);
  const speedPerf = mode === 'zen' || !rts.length ? undefined : clamp01(1.15 - medRt / p.timeMs);
  const lines = [`${correct}/${p.rounds.length} frauds unmasked`];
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
