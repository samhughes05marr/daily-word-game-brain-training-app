/**
 * BRIDGE — find the word that finishes one compound and starts the next.
 * SUN ▢▢▢▢▢▢ POT  ->  FLOWER (SUNFLOWER, FLOWERPOT). Trains vocabulary and flexible association.
 */
import { HUBS } from '../../data/compounds';
import { generateVerified, type GenContext } from '../context';
import type { Lexicon } from '../lexicon';
import { Rng, deckSlice } from '../rng';
import { at, clamp, medalFor, verdict, type EventScore, type Mode, type Verdict } from '../types';

export const BRIDGE_LINKS = 5;
export const BRIDGE_HINT_COST = 50;
export const BRIDGE_WRONG_COST = 10;

export interface BridgeLink {
  left: string;
  answer: string;
  right: string;
  /** letters of the answer revealed from the start (easy days) */
  reveal: number;
}

export interface BridgePuzzle {
  kind: 'bridge';
  links: BridgeLink[];
  difficulty: number;
}

export interface BridgeLinkResult {
  solved: boolean;
  wrong: number;
  hints: number;
}

export interface BridgeResult {
  links: BridgeLinkResult[];
  timeMs: number;
}

interface Candidate {
  left: string;
  hub: string;
  right: string;
  hardness: number;
}

const sortedCache = new WeakMap<Lexicon, string[]>();
function sortedWords(lex: Lexicon): string[] {
  let s = sortedCache.get(lex);
  if (!s) sortedCache.set(lex, (s = [...lex.allWords()].sort()));
  return s;
}

function prefixRange(words: string[], prefix: string): [number, number] {
  let lo = 0;
  let hi = words.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (words[mid] < prefix) lo = mid + 1;
    else hi = mid;
  }
  let end = lo;
  while (end < words.length && words[end].startsWith(prefix)) end++;
  return [lo, end];
}

/** Solver: every X (3+ letters, a word itself) with LEFT+X and X+RIGHT both dictionary words. */
export function solveBridge(left: string, right: string, lex: Lexicon): string[] {
  const words = sortedWords(lex);
  const [a, b] = prefixRange(words, left);
  const out: string[] = [];
  for (let i = a; i < b; i++) {
    const x = words[i].slice(left.length);
    if (x.length >= 3 && lex.accept(x) && lex.accept(x + right)) out.push(x);
  }
  return out;
}

const candCache = new WeakMap<Lexicon, Candidate[]>();
export function bridgeCandidates(lex: Lexicon): Candidate[] {
  const hit = candCache.get(lex);
  if (hit) return hit;
  const out: Candidate[] = [];
  for (const h of HUBS) {
    if (!lex.fair(h.hub, 3) || h.hub.length < 3) continue;
    for (const l of h.lefts) {
      const lc = l + h.hub;
      if (l.length < 3 || !lex.fair(l, 3) || !lex.accept(lc) || lex.sensitive(lc)) continue;
      for (const r of h.rights) {
        const rc = h.hub + r;
        if (r.length < 3 || !lex.fair(r, 3) || !lex.accept(rc) || lex.sensitive(rc) || l === r) continue;
        const hardness = (lex.tierOf(lc) ?? 4) + (lex.tierOf(rc) ?? 4) + (lex.tierOf(h.hub) ?? 3) - 3 + (h.hub.length > 5 ? 1 : 0);
        out.push({ left: l, hub: h.hub, right: r, hardness });
      }
    }
  }
  candCache.set(lex, out);
  return out;
}

export function generateBridge(rng: Rng, d: number, ctx: GenContext): BridgePuzzle {
  const all = bridgeCandidates(ctx.lex);
  const maxHard = Math.round(at(d, 3, 9));
  const minHard = Math.round(at(d, 0, 3));
  const reveal = d < 2 ? 1 : 0;
  // One stable deck over every candidate; each bridge-day deals onward and keeps in-band links.
  const fullDeck = ctx.practice ? rng.shuffle(all) : deckSlice(all, 'bridge', ctx.ordinal ?? ctx.dayIndex, 40, all.length);
  return generateVerified(
    'bridge',
    10,
    (_attempt, relax) => {
      const deck = fullDeck.filter((c) => c.hardness <= maxHard + (relax ? 2 : 0) && c.hardness >= (relax ? 0 : minHard));
      const usedHubs = new Set<string>();
      const usedEnds = new Set<string>();
      const links: BridgeLink[] = [];
      for (const c of deck) {
        if (links.length >= BRIDGE_LINKS) break;
        if (usedHubs.has(c.hub) || usedEnds.has(c.left) || usedEnds.has(c.right)) continue;
        const sols = solveBridge(c.left, c.right, ctx.lex);
        if (sols.length !== 1 || sols[0] !== c.hub) continue;
        usedHubs.add(c.hub);
        usedEnds.add(c.left);
        usedEnds.add(c.right);
        links.push({ left: c.left, answer: c.hub, right: c.right, reveal });
      }
      if (links.length < BRIDGE_LINKS) return null;
      // easier links first
      const hard = (l: BridgeLink) => all.find((c) => c.left === l.left && c.hub === l.answer && c.right === l.right)?.hardness ?? 0;
      links.sort((x, y) => hard(x) - hard(y));
      return { kind: 'bridge' as const, links, difficulty: d };
    },
    (p) => verifyBridge(p, ctx.lex),
  );
}

export function verifyBridge(p: BridgePuzzle, lex: Lexicon): Verdict {
  const issues: string[] = [];
  if (p.links.length !== BRIDGE_LINKS) issues.push('wrong link count');
  const answers = new Set<string>();
  for (const l of p.links) {
    if (answers.has(l.answer)) issues.push(`repeated answer ${l.answer}`);
    answers.add(l.answer);
    if (!lex.accept(l.left + l.answer) || !lex.accept(l.answer + l.right)) issues.push(`${l.left}/${l.answer}/${l.right} not compounds`);
    const sols = solveBridge(l.left, l.right, lex);
    if (sols.length !== 1 || sols[0] !== l.answer) issues.push(`${l.left} _ ${l.right}: answers ${sols.join(',') || 'none'}`);
  }
  return verdict(issues);
}

export function scoreBridge(p: BridgePuzzle, res: BridgeResult, mode: Mode): EventScore {
  const per = 1000 / p.links.length;
  let points = 0;
  let solved = 0;
  let hints = 0;
  p.links.forEach((_, i) => {
    const r = res.links[i];
    if (!r) return;
    hints += r.hints;
    if (!r.solved) return;
    solved++;
    points += Math.max(per * 0.2, per - r.hints * BRIDGE_HINT_COST - Math.min(5, r.wrong) * BRIDGE_WRONG_COST);
  });
  if (mode === 'timed') {
    const target = p.links.length * 20000;
    const speed = clamp(1 - (res.timeMs - target) / (target * 2), 0, 1);
    points = points * 0.8 + 0.2 * speed * points;
  }
  points = Math.round(clamp(points, 0, 1000));
  const lines = [`${solved}/${p.links.length} bridges built`];
  if (hints) lines.push(`${hints} letter${hints > 1 ? 's' : ''} revealed`);
  return {
    points,
    medal: medalFor(points),
    accuracy: solved / p.links.length,
    hints,
    skillPerf: { vocab: solved / p.links.length, flex: points / 1000 },
    lines,
    flags: solved === p.links.length && hints === 0 ? ['bridge-clean'] : [],
  };
}
