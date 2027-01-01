/**
 * SWITCHEROO — sort each card left or right. The card's frame says WHICH rule applies:
 * a meaning rule (hot or cold?) or a spelling rule (does it start with a vowel?).
 * The rule flips — predictably on Monday, at random on Sunday. Trains mental flexibility
 * (task switching) and processing speed.
 *
 * 2027 edition: the meaning rule comes from a rotating deck of either/or sets (SWITCH_SETS plus
 * the original alive / bigger-than-a-shoebox nouns), and the spelling rule from a wider family
 * (length thresholds, a given letter, ending in a vowel, A to M, even length...). 2026 puzzles
 * (no `setId`) still verify and score through the legacy rules below.
 */
import { SWITCH_NOUNS, type SwitchNoun } from '../../data/switch-nouns';
import { SWITCH_SETS } from '../../data/switch-sets';
import { generateVerified, type GenContext } from '../context';
import type { Lexicon } from '../lexicon';
import { Rng, deckSlice } from '../rng';
import { at, clamp, clamp01, median, medalFor, verdict, type EventScore, type Mode, type Verdict } from '../types';

export type Side = 'L' | 'R';
export type RuleKind = 'meaning' | 'spelling';

export interface RuleDef {
  id: string;
  kind: RuleKind;
  question: string;
  left: string;
  right: string;
}

export const MEANING_RULES: RuleDef[] = [
  { id: 'alive', kind: 'meaning', question: 'Is it alive?', left: 'Living', right: 'Not living' },
  { id: 'big', kind: 'meaning', question: 'Bigger than a shoebox?', left: 'Bigger', right: 'Smaller' },
];

export const SPELLING_RULES: RuleDef[] = [
  { id: 'vowel', kind: 'spelling', question: 'Starts with a vowel?', left: 'Vowel', right: 'Consonant' },
  { id: 'long', kind: 'spelling', question: 'Six letters or more?', left: '6+ letters', right: '5 or fewer' },
  { id: 'double', kind: 'spelling', question: 'Has a double letter?', left: 'Double', right: 'No double' },
  { id: 'hasE', kind: 'spelling', question: 'Contains an E?', left: 'Has an E', right: 'No E' },
];

export function applyRule(ruleId: string, n: SwitchNoun): Side {
  const w = n.word;
  switch (ruleId) {
    case 'alive':
      return n.alive ? 'L' : 'R';
    case 'big':
      return n.big ? 'L' : 'R';
    case 'vowel':
      return /^[aeiou]/.test(w) ? 'L' : 'R';
    case 'long':
      return w.length >= 6 ? 'L' : 'R';
    case 'double':
      return /(.)\1/.test(w) ? 'L' : 'R';
    case 'hasE':
      return w.includes('e') ? 'L' : 'R';
    default:
      throw new Error(`unknown rule ${ruleId}`);
  }
}

// ------------------------------------------------------------------ 2027 rule families
const VOWELS = 'aeiou';

/** A spelling rule from its id: legacy ids plus len:N, has:x, endVowel, half, even. */
export function spellingRule(id: string): RuleDef {
  const legacy = SPELLING_RULES.find((r) => r.id === id);
  if (legacy) return legacy;
  if (id.startsWith('len:')) {
    const n = Number(id.slice(4));
    return { id, kind: 'spelling', question: `${n} letters or more?`, left: `${n}+ letters`, right: `${n - 1} or fewer` };
  }
  if (id.startsWith('has:')) {
    const x = id.slice(4).toUpperCase();
    const an = 'AEFHILMNORSX'.includes(x) ? 'an' : 'a';
    return { id, kind: 'spelling', question: `Contains ${an} ${x}?`, left: `Has ${an} ${x}`, right: `No ${x}` };
  }
  switch (id) {
    case 'endVowel':
      return { id, kind: 'spelling', question: 'Ends in a vowel?', left: 'Vowel end', right: 'Consonant end' };
    case 'half':
      return { id, kind: 'spelling', question: 'Starts with A to M?', left: 'A to M', right: 'N to Z' };
    case 'even':
      return { id, kind: 'spelling', question: 'Even number of letters?', left: 'Even', right: 'Odd' };
  }
  throw new Error(`unknown spelling rule ${id}`);
}

export function spellSide(ruleId: string, w: string): Side {
  if (ruleId.startsWith('len:')) return w.length >= Number(ruleId.slice(4)) ? 'L' : 'R';
  if (ruleId.startsWith('has:')) return w.includes(ruleId.slice(4)) ? 'L' : 'R';
  switch (ruleId) {
    case 'vowel':
      return VOWELS.includes(w[0]) ? 'L' : 'R';
    case 'long':
      return w.length >= 6 ? 'L' : 'R';
    case 'double':
      return /(.)\1/.test(w) ? 'L' : 'R';
    case 'hasE':
      return w.includes('e') ? 'L' : 'R';
    case 'endVowel':
      return VOWELS.includes(w[w.length - 1]) ? 'L' : 'R';
    case 'half':
      return w[0] <= 'm' ? 'L' : 'R';
    case 'even':
      return w.length % 2 === 0 ? 'L' : 'R';
  }
  throw new Error(`unknown spelling rule ${ruleId}`);
}

export interface MeaningSet {
  id: string;
  rule: RuleDef;
  left: string[];
  right: string[];
}

const setCache = new WeakMap<Lexicon, MeaningSet[]>();
/** Every 2027 meaning set, cleaned against the lexicon (unknown, sensitive or two-sided words dropped). */
export function meaningSets(lex: Lexicon): MeaningSet[] {
  let out = setCache.get(lex);
  if (out) return out;
  const ok = (x: string) => lex.accept(x) && !lex.sensitive(x) && /^[a-z]+$/.test(x);
  const clean = (L: string[], R: string[]) => {
    const l = new Set(L.filter(ok));
    const r = new Set(R.filter(ok));
    return { left: [...l].filter((x) => !r.has(x)), right: [...r].filter((x) => !l.has(x)) };
  };
  out = [
    ...SWITCH_SETS.map((st) => ({ id: st.id, rule: { id: st.id, kind: 'meaning' as const, question: st.question, left: st.left, right: st.right }, ...clean(st.leftWords, st.rightWords) })),
    ...MEANING_RULES.map((r) => ({
      id: `nouns:${r.id}`,
      rule: { ...r, id: `nouns:${r.id}` },
      ...clean(SWITCH_NOUNS.filter((n) => applyRule(r.id, n) === 'L').map((n) => n.word), SWITCH_NOUNS.filter((n) => applyRule(r.id, n) === 'R').map((n) => n.word)),
    })),
  ];
  setCache.set(lex, out);
  return out;
}

const SPELL_IDS = ['vowel', 'double', 'endVowel', 'half', 'even', 'has:e', 'has:a', 'has:o', 'has:r', 'has:t', 'has:n', 'has:s', 'has:i', 'has:l'];

export interface SwitchCard {
  word: string;
  rule: RuleKind;
  answer: Side;
  /** rule differs from previous card */
  isSwitch: boolean;
  /** the two rules disagree for this word (the inactive rule is a lure) */
  isConflict: boolean;
}

export interface SwitcherooPuzzle {
  kind: 'switcheroo';
  meaning: RuleDef;
  spelling: RuleDef;
  cards: SwitchCard[];
  timeMs: number;
  /** 'blocks' announces each switch; 'random' only shows it on the card frame */
  switchMode: 'blocks' | 'random';
  difficulty: number;
  /** 2027: the meaning set the words come from */
  setId?: string;
}

export interface SwitchAnswer {
  side: Side | null; // null = timed out
  rtMs: number;
}

export interface SwitcherooResult {
  answers: SwitchAnswer[];
  slowMoUsed: boolean;
}

export const SWITCH_HINT_COST = 80;
export const SLOWMO_CARDS = 6;

function ruleSequence(rng: Rng, n: number, d: number, switchMode: 'blocks' | 'random'): RuleKind[] {
  const rules: RuleKind[] = [];
  let cur: RuleKind = rng.chance(0.5) ? 'meaning' : 'spelling';
  if (switchMode === 'blocks') {
    while (rules.length < n) {
      const len = Math.round(at(d, 6, 4)) + rng.int(2);
      for (let i = 0; i < len && rules.length < n; i++) rules.push(cur);
      cur = cur === 'meaning' ? 'spelling' : 'meaning';
    }
  } else {
    const p = at(d, 0.2, 0.5);
    for (let i = 0; i < n; i++) {
      if (i > 0 && rng.chance(p)) cur = cur === 'meaning' ? 'spelling' : 'meaning';
      rules.push(cur);
    }
  }
  return rules;
}

export function generateSwitcheroo(rng: Rng, d: number, ctx: GenContext): SwitcherooPuzzle {
  const sets = meaningSets(ctx.lex).filter((st) => st.left.length >= 12 && st.right.length >= 12);
  const deck = ctx.practice ? rng.shuffle(sets) : deckSlice(sets, 'switch2-set', ctx.dayIndex, 1, sets.length);
  const n = Math.round(at(d, 18, 24));
  const switchMode: 'blocks' | 'random' = d < 2.5 ? 'blocks' : 'random';
  const need = Math.ceil(n / 4);
  return generateVerified(
    'switcheroo',
    40,
    (attempt) => {
      const set = deck[attempt < 20 ? 0 : attempt % deck.length];
      const words = [...set.left, ...set.right];
      const lens = words.map((x) => x.length).sort((a, b) => a - b);
      const lenIds = [...new Set([lens[lens.length >> 1], lens[lens.length >> 1] + 1])].map((k) => `len:${k}`);
      const side = (x: string): Side => (set.left.includes(x) ? 'L' : 'R');
      const feasible = [...SPELL_IDS, ...lenIds].filter((id) => {
        const c = { LL: 0, LR: 0, RL: 0, RR: 0 } as Record<string, number>;
        for (const x of words) c[side(x) + spellSide(id, x)]++;
        return Object.values(c).every((v) => v >= need + 1);
      });
      if (!feasible.length) return null;
      const spelling = spellingRule(rng.pick(feasible));
      const rules = ruleSequence(rng, n, d, switchMode);
      const combos: Array<[Side, Side]> = [];
      const all: Array<[Side, Side]> = [['L', 'L'], ['L', 'R'], ['R', 'L'], ['R', 'R']];
      while (combos.length < n) combos.push(...rng.shuffle(all));
      combos.length = n;
      const shuffled = rng.shuffle(combos);
      const used = new Set<string>();
      const cards: SwitchCard[] = [];
      for (let i = 0; i < n; i++) {
        const [m, sp] = shuffled[i];
        const fits = words.filter((x) => !used.has(x) && side(x) === m && spellSide(spelling.id, x) === sp);
        if (!fits.length) return null;
        const word = rng.pick(fits);
        used.add(word);
        cards.push({ word, rule: rules[i], answer: rules[i] === 'meaning' ? m : sp, isSwitch: i > 0 && rules[i] !== rules[i - 1], isConflict: m !== sp });
      }
      return {
        kind: 'switcheroo' as const,
        meaning: set.rule,
        spelling,
        cards,
        timeMs: Math.round(at(d, 3400, 1800) / 100) * 100,
        switchMode,
        difficulty: d,
        setId: set.id,
      };
    },
    (p) => verifySwitcheroo(p, ctx.lex),
  );
}

/** Solver: every card has exactly one correct side under its active rule, sides balanced, enough conflict. */
export function verifySwitcheroo(p: SwitcherooPuzzle, lex?: Lexicon): Verdict {
  if (p.setId) return verifySwitcherooSet(p, lex);
  const issues: string[] = [];
  const byWord = new Map(SWITCH_NOUNS.map((x) => [x.word, x]));
  const seen = new Set<string>();
  let conflicts = 0;
  let switchesN = 0;
  const sideCount = { meaning: { L: 0, R: 0 }, spelling: { L: 0, R: 0 } };
  p.cards.forEach((c, i) => {
    const noun = byWord.get(c.word);
    if (!noun) {
      issues.push(`unlabelled word ${c.word}`);
      return;
    }
    if (seen.has(c.word)) issues.push(`repeat ${c.word}`);
    seen.add(c.word);
    const m = applyRule(p.meaning.id, noun);
    const s = applyRule(p.spelling.id, noun);
    const expected = c.rule === 'meaning' ? m : s;
    if (expected !== c.answer) issues.push(`card ${i} answer mismatch`);
    if ((m !== s) !== c.isConflict) issues.push(`card ${i} conflict flag wrong`);
    if (c.isConflict) conflicts++;
    if (c.isSwitch) switchesN++;
    sideCount[c.rule][c.answer]++;
  });
  if (conflicts / p.cards.length < 0.35) issues.push('too few conflict cards');
  if (switchesN < 2) issues.push('too few switches');
  for (const kind of ['meaning', 'spelling'] as const) {
    const { L, R } = sideCount[kind];
    if (L + R > 3 && Math.abs(L - R) / (L + R) > 0.5) issues.push(`${kind} answers unbalanced`);
    if (L + R < 4) issues.push(`${kind} rule barely used`);
  }
  return verdict(issues);
}

/** 2027 puzzles: answers re-derived from the meaning set and the spelling rule family. */
function verifySwitcherooSet(p: SwitcherooPuzzle, lex?: Lexicon): Verdict {
  const issues: string[] = [];
  const set = lex ? meaningSets(lex).find((st) => st.id === p.setId) : undefined;
  const sideOf = (w: string): Side | null => {
    if (set) return set.left.includes(w) ? 'L' : set.right.includes(w) ? 'R' : null;
    const raw = SWITCH_SETS.find((st) => st.id === p.setId);
    if (raw) return raw.leftWords.includes(w) ? 'L' : raw.rightWords.includes(w) ? 'R' : null;
    const noun = SWITCH_NOUNS.find((x) => x.word === w);
    return noun && p.setId?.startsWith('nouns:') ? applyRule(p.setId.slice(6), noun) : null;
  };
  const seen = new Set<string>();
  let conflicts = 0;
  let switchesN = 0;
  const sideCount = { meaning: { L: 0, R: 0 }, spelling: { L: 0, R: 0 } };
  p.cards.forEach((c, i) => {
    const m = sideOf(c.word);
    if (!m) {
      issues.push(`word ${c.word} is not in set ${p.setId}`);
      return;
    }
    if (seen.has(c.word)) issues.push(`repeat ${c.word}`);
    seen.add(c.word);
    const sp = spellSide(p.spelling.id, c.word);
    if ((c.rule === 'meaning' ? m : sp) !== c.answer) issues.push(`card ${i} answer mismatch`);
    if ((m !== sp) !== c.isConflict) issues.push(`card ${i} conflict flag wrong`);
    if (c.isConflict) conflicts++;
    if (c.isSwitch) switchesN++;
    sideCount[c.rule][c.answer]++;
  });
  if (conflicts / p.cards.length < 0.35) issues.push('too few conflict cards');
  if (switchesN < 2) issues.push('too few switches');
  for (const kind of ['meaning', 'spelling'] as const) {
    const { L, R } = sideCount[kind];
    if (L + R > 3 && Math.abs(L - R) / (L + R) > 0.5) issues.push(`${kind} answers unbalanced`);
    if (L + R < 4) issues.push(`${kind} rule barely used`);
  }
  return verdict(issues);
}

export function scoreSwitcheroo(p: SwitcherooPuzzle, res: SwitcherooResult, mode: Mode): EventScore {
  const per = 1000 / p.cards.length;
  let points = 0;
  let correct = 0;
  let swTotal = 0;
  let swRight = 0;
  let cfTotal = 0;
  let cfRight = 0;
  const rts: number[] = [];
  p.cards.forEach((c, i) => {
    const a = res.answers[i];
    const ok = !!a && a.side === c.answer;
    if (c.isSwitch) {
      swTotal++;
      if (ok) swRight++;
    }
    if (c.isConflict) {
      cfTotal++;
      if (ok) cfRight++;
    }
    if (!ok) return;
    correct++;
    rts.push(a.rtMs);
    if (mode === 'zen') points += per;
    else points += per * (0.7 + 0.3 * clamp01(1.25 - a.rtMs / p.timeMs));
  });
  if (res.slowMoUsed) points -= SWITCH_HINT_COST;
  points = Math.round(clamp(points, 0, 1000));
  const accuracy = correct / p.cards.length;
  const swAcc = swTotal ? swRight / swTotal : accuracy;
  const cfAcc = cfTotal ? cfRight / cfTotal : accuracy;
  const medRt = median(rts);
  const lines = [`${correct}/${p.cards.length} sorted correctly`, `Switch cards: ${swRight}/${swTotal}`];
  if (rts.length && mode !== 'zen') lines.push(`Median sort: ${(medRt / 1000).toFixed(2)}s`);
  if (res.slowMoUsed) lines.push('Slow-mo used');
  const skillPerf: EventScore['skillPerf'] = { flex: 0.5 * swAcc + 0.5 * cfAcc };
  if (mode !== 'zen' && rts.length) skillPerf.speed = clamp01(1.2 - medRt / p.timeMs) * accuracy;
  return {
    points,
    medal: medalFor(points),
    accuracy,
    hints: res.slowMoUsed ? 1 : 0,
    skillPerf,
    lines,
    flags: correct === p.cards.length ? ['switch-perfect'] : [],
  };
}
