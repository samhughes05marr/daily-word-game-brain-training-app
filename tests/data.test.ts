import { describe, expect, it } from 'vitest';
import naughty from 'naughty-words';
import { CATEGORIES } from '../src/data/categories';
import { SWITCH_NOUNS } from '../src/data/switch-nouns';
import { HARD_SUBSTRINGS, FAKE_SUBSTRINGS } from '../src/data/blocklist';
import { TWO_LETTER_WORDS } from '../src/data/two-letter';
import { memoryThemes } from '../src/engine/puzzles/flashback';
import { bridgeCandidates } from '../src/engine/puzzles/bridge';
import { tangleCategories } from '../src/engine/puzzles/tangle';
import { stowCategories } from '../src/engine/puzzles/stowaways';
import { data } from './helpers';

const { lex, bluff } = data;

describe('lexicon', () => {
  it('loads tens of thousands of words with tiers', () => {
    expect(lex.size).toBeGreaterThan(70000);
    expect(lex.tierOf('the')).toBe(1);
    expect(lex.accept('colour')).toBe(true); // regional spelling accepted...
    expect(lex.fair('colour')).toBe(false); // ...but never generated
    expect(lex.accept('qzxv')).toBe(false);
  });

  it('contains no profanity from LDNOOBW and no hard-blocked substrings', () => {
    const en: string[] = (naughty as { en: string[] }).en;
    for (const w of en) if (/^[a-z]+$/.test(w)) expect(lex.accept(w), w).toBe(false);
    for (const w of lex.allWords()) for (const s of HARD_SUBSTRINGS) if (w.includes(s)) throw new Error(`${w} contains ${s}`);
  });

  it('only accepts whitelisted two-letter words and no contraction debris', () => {
    const allowed = new Set(TWO_LETTER_WORDS);
    for (const w of lex.allWords()) if (w.length === 2) expect(allowed.has(w), w).toBe(true);
    expect(lex.accept('hes')).toBe(false);
    expect(lex.accept('shes')).toBe(false);
  });

  it('marks sensitive words so they are never puzzle content', () => {
    expect(lex.sensitive('murder')).toBe(true);
    expect(lex.fair('murder')).toBe(false);
    expect(lex.accept('murder')).toBe(true);
    // common innocent words are not swept up by broad WordNet flags
    for (const w of ['cat', 'know', 'accept', 'turn', 'light', 'blue', 'ward', 'wary', 'assess', 'diet']) expect(lex.sensitive(w), w).toBe(false);
    for (const w of ['wars', 'killed', 'stabbing', 'murders']) expect(lex.sensitive(w), w).toBe(true);
  });
});

describe('bluff data', () => {
  it('has real words that are real and fakes that are not', () => {
    expect(bluff.reals.length).toBeGreaterThan(2500);
    expect(bluff.fakes.length).toBeGreaterThan(4000);
    for (const [w, tier] of bluff.reals) {
      if (tier <= 4) expect(lex.accept(w), w).toBe(true);
      expect(lex.sensitive(w), w).toBe(false);
    }
    for (const [w] of bluff.fakes) {
      expect(lex.accept(w), w).toBe(false);
      for (const s of FAKE_SUBSTRINGS) if (w.includes(s)) throw new Error(`fake ${w} contains ${s}`);
    }
  });

  it('has glosses that never give the word away', () => {
    for (const [w, , gloss] of bluff.reals) {
      expect(gloss.length).toBeGreaterThan(5);
      expect(gloss.toLowerCase().includes(w), `${w}: ${gloss}`).toBe(false);
    }
  });
});

describe('curated content', () => {
  it('categories are mostly real dictionary words', () => {
    for (const c of CATEGORIES) {
      const known = c.members.filter((m) => lex.accept(m));
      expect(known.length / c.members.length, c.id).toBeGreaterThan(0.85);
    }
    expect(tangleCategories(lex).length).toBeGreaterThanOrEqual(20);
    expect(stowCategories().length).toBeGreaterThanOrEqual(5);
  });

  it('switcheroo nouns are all dictionary words with balanced labels', () => {
    for (const n of SWITCH_NOUNS) expect(lex.accept(n.word), n.word).toBe(true);
    const combos = new Map<string, number>();
    for (const n of SWITCH_NOUNS) combos.set(`${n.alive}${n.big}`, (combos.get(`${n.alive}${n.big}`) ?? 0) + 1);
    expect(combos.size).toBe(4);
    for (const v of combos.values()) expect(v).toBeGreaterThanOrEqual(25);
  });

  it('memory themes have enough usable associates', () => {
    const themes = memoryThemes(lex);
    expect(themes.length).toBeGreaterThanOrEqual(40);
    for (const t of themes) expect(t.associates.length, t.lure).toBeGreaterThanOrEqual(10);
  });

  it('compound hubs yield a healthy pool of bridge candidates', () => {
    expect(bridgeCandidates(lex).length).toBeGreaterThan(400);
  });
});
