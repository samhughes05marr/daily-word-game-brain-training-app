import { decodeFrontCoded } from './frontcode';

export interface LexiconData {
  v: number;
  tiers: string[];
  variants: string;
  sensitive: string;
}

export interface BluffData {
  v: number;
  /** [word, tier 1..5, gloss] */
  reals: Array<[string, number, string]>;
  /** [word, plausibility bucket 1..3 (3 = most convincing)] */
  fakes: Array<[string, number]>;
}

/** Tier 9 marks regional spellings: accepted from players, never generated. */
export const VARIANT_TIER = 9;

/**
 * The game dictionary.
 *  - tier 1: SCOWL 10-20 (very common) ... tier 4: SCOWL 55-60 (uncommon)
 *  - accept(): anything a player may legitimately type
 *  - fair(): words a generator may build puzzles from (spelling-neutral, tier-capped, not sensitive)
 */
export class Lexicon {
  private tier = new Map<string, number>();
  private sensitiveSet = new Set<string>();
  private byLenCache = new Map<string, string[]>();
  readonly size: number;

  constructor(data: LexiconData) {
    data.tiers.forEach((enc, i) => {
      for (const w of decodeFrontCoded(enc)) this.tier.set(w, i + 1);
    });
    for (const w of decodeFrontCoded(data.variants)) if (!this.tier.has(w)) this.tier.set(w, VARIANT_TIER);
    for (const w of decodeFrontCoded(data.sensitive)) this.sensitiveSet.add(w);
    this.size = this.tier.size;
  }

  /** Is this a word a player may use? */
  accept(w: string): boolean {
    return this.tier.has(w);
  }

  tierOf(w: string): number | undefined {
    return this.tier.get(w);
  }

  sensitive(w: string): boolean {
    return this.sensitiveSet.has(w);
  }

  /** Fit to show as puzzle content / to be a required answer. */
  fair(w: string, maxTier = 3): boolean {
    const t = this.tier.get(w);
    return t !== undefined && t <= maxTier && !this.sensitiveSet.has(w);
  }

  /** Fair words of a given length (sorted, cached). */
  byLength(len: number, maxTier = 3): string[] {
    const key = `${len}:${maxTier}`;
    let arr = this.byLenCache.get(key);
    if (!arr) {
      arr = [];
      for (const [w, t] of this.tier) {
        if (w.length === len && t <= maxTier && !this.sensitiveSet.has(w)) arr.push(w);
      }
      arr.sort();
      this.byLenCache.set(key, arr);
    }
    return arr;
  }

  /** Every accepted word (iteration order is insertion order: deterministic). */
  allWords(): IterableIterator<string> {
    return this.tier.keys();
  }

  private sorted: string[] | null = null;
  /** Does any accepted word start with `p`? (binary search over a sorted copy, built once) */
  hasPrefix(p: string): boolean {
    const a = (this.sorted ??= [...this.tier.keys()].sort());
    let lo = 0;
    let hi = a.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (a[mid] < p) lo = mid + 1;
      else hi = mid;
    }
    return lo < a.length && a[lo].startsWith(p);
  }
}
