/** FROZEN: the 2026 edition of this generator. Days before EDITION2_START are built with it, so the archive replays exactly as it was played. Do not edit. */
/**
 * SWITCHEROO — sort each card left or right. The card's frame says WHICH rule applies:
 * a meaning rule (is it alive?) or a spelling rule (does it start with a vowel?).
 * The rule flips — predictably on Monday, at random on Sunday. Trains mental flexibility
 * (task switching) and processing speed.
 */
import { SWITCH_NOUNS, type SwitchNoun } from '../../../data/switch-nouns';
import { generateVerified, type GenContext } from '../../context';
import { Rng } from '../../rng';
import { at, clamp, clamp01, median, medalFor, verdict, type EventScore, type Mode, type Verdict } from '../../types';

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

function nounPool(ctx: GenContext): SwitchNoun[] {
  return SWITCH_NOUNS.filter((n) => ctx.lex.accept(n.word) && !ctx.lex.sensitive(n.word));
}

export function generateSwitcheroo(rng: Rng, d: number, ctx: GenContext): SwitcherooPuzzle {
  const pool = nounPool(ctx);
  const n = Math.round(at(d, 18, 24));
  const switchMode: 'blocks' | 'random' = d < 2.5 ? 'blocks' : 'random';
  return generateVerified(
    'switcheroo',
    40,
    () => {
      const meaning = rng.pick(MEANING_RULES);
      const spelling = rng.pick(SPELLING_RULES);
      // rule sequence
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
      // balanced combos (meaning answer, spelling answer): LL LR RL RR, shuffled
      const combos: Array<[Side, Side]> = [];
      const all: Array<[Side, Side]> = [['L', 'L'], ['L', 'R'], ['R', 'L'], ['R', 'R']];
      while (combos.length < n) combos.push(...rng.shuffle(all));
      combos.length = n;
      const shuffled = rng.shuffle(combos);
      const used = new Set<string>();
      const cards: SwitchCard[] = [];
      for (let i = 0; i < n; i++) {
        const [m, s] = shuffled[i];
        const fits = pool.filter((x) => !used.has(x.word) && applyRule(meaning.id, x) === m && applyRule(spelling.id, x) === s);
        if (!fits.length) return null;
        const noun = rng.pick(fits);
        used.add(noun.word);
        cards.push({
          word: noun.word,
          rule: rules[i],
          answer: rules[i] === 'meaning' ? m : s,
          isSwitch: i > 0 && rules[i] !== rules[i - 1],
          isConflict: m !== s,
        });
      }
      return {
        kind: 'switcheroo' as const,
        meaning,
        spelling,
        cards,
        timeMs: Math.round(at(d, 3400, 1800) / 100) * 100,
        switchMode,
        difficulty: d,
      };
    },
    (p) => verifySwitcheroo(p),
  );
}

/** Solver: every card has exactly one correct side under its active rule, sides balanced, enough conflict. */
export function verifySwitcheroo(p: SwitcherooPuzzle): Verdict {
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
