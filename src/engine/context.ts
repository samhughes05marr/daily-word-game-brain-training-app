import type { BluffData, Lexicon } from './lexicon';

/** Everything a generator may depend on. Generators are pure: same ctx + seed = same puzzle. */
export interface GenContext {
  lex: Lexicon;
  bluff: BluffData;
  /** day index for content decks (no repeats across nearby days); random in practice */
  dayIndex: number;
  /** how many earlier days featured this event (wildcards appear ~1 day in 3); defaults to dayIndex */
  ordinal?: number;
  practice: boolean;
}

export class GenerationError extends Error {}

/**
 * Run a candidate generator until its solver approves, deterministically.
 * After half the attempts, `relax` is passed true so a generator can loosen soft constraints.
 */
export function generateVerified<T>(
  name: string,
  attempts: number,
  make: (attempt: number, relax: boolean) => T | null,
  verify: (p: T) => { ok: boolean; issues: string[] },
): T {
  let lastIssues: string[] = [];
  for (let i = 0; i < attempts; i++) {
    const p = make(i, i >= attempts / 2);
    if (!p) continue;
    const v = verify(p);
    if (v.ok) return p;
    lastIssues = v.issues;
  }
  throw new GenerationError(`${name}: no valid puzzle after ${attempts} attempts (${lastIssues.join('; ')})`);
}
