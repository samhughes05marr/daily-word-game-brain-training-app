/**
 * FLASHBACK — words flash by one at a time. Then: which ones did you actually see?
 * Built on the DRM false-memory paradigm: every list orbits a "critical lure" that is never
 * shown but feels familiar. Trains working memory and source monitoring.
 */
import { MEMORY_THEMES, type MemoryTheme } from '../../data/memory-themes';
import { generateVerified, type GenContext } from '../context';
import type { Lexicon } from '../lexicon';
import { Rng, deckSlice } from '../rng';
import { at, clamp, clamp01, medalFor, verdict, type EventScore, type Mode, type Verdict } from '../types';

export type CellType = 'studied' | 'lure' | 'related' | 'foil';

export interface FlashCell {
  word: string;
  type: CellType;
}

export interface FlashbackPuzzle {
  kind: 'flashback';
  study: string[];
  exposureMs: number;
  grid: FlashCell[];
  lures: string[];
  difficulty: number;
}

export interface FlashbackResult {
  selected: string[];
  hintUsed: boolean;
}

export const FLASH_HINT_COST = 120;

/** Usable themes: only words in the dictionary and safe to show. */
export function memoryThemes(lex: Lexicon): MemoryTheme[] {
  return MEMORY_THEMES.map((t) => ({
    lure: t.lure,
    associates: t.associates.filter((w) => w !== t.lure && lex.accept(w) && !lex.sensitive(w)),
  })).filter((t) => lex.accept(t.lure) && !lex.sensitive(t.lure) && t.associates.length >= 10);
}

/** Two words are "too close" if one starts with the other (snow/snowy, cup/cupcake). */
export function tooClose(a: string, b: string): boolean {
  if (a === b) return true;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  if (s.length >= 3 && l.startsWith(s)) return true;
  return s.length >= 5 && l.slice(0, 5) === s.slice(0, 5);
}

export function generateFlashback(rng: Rng, d: number, ctx: GenContext): FlashbackPuzzle {
  const themes = memoryThemes(ctx.lex);
  const twoThemes = d >= 3;
  const deck = ctx.practice ? rng.shuffle(themes) : deckSlice(themes, 'flash-theme', ctx.dayIndex, 2, themes.length);
  return generateVerified(
    'flashback',
    40,
    (attempt) => {
      const chosen = twoThemes
        ? [deck[attempt % deck.length], deck[(attempt + 1) % deck.length]]
        : [deck[attempt % deck.length]];
      if (twoThemes && themeOverlap(chosen[0], chosen[1])) return null;
      const perTheme = twoThemes ? Math.round(at(d, 6, 6)) : Math.round(at(d, 8, 10));
      const shownPerTheme = twoThemes ? 4 : Math.round(at(d, 6, 7));
      const relatedPerTheme = twoThemes ? 1 : 2;
      const foilCount = twoThemes ? 4 : 3;
      const study: string[] = [];
      const grid: FlashCell[] = [];
      for (const t of chosen) {
        const words = rng.shuffle(t.associates);
        const studied = words.slice(0, perTheme);
        const related = words.slice(perTheme, perTheme + relatedPerTheme);
        if (related.length < relatedPerTheme) return null;
        study.push(...studied);
        rng.sample(studied, shownPerTheme).forEach((w) => grid.push({ word: w, type: 'studied' }));
        grid.push({ word: t.lure, type: 'lure' });
        related.forEach((w) => grid.push({ word: w, type: 'related' }));
      }
      // foils: from themes that share nothing with the chosen ones
      const taken = new Set(chosen.flatMap((t) => [t.lure, ...t.associates]));
      const foilPool = themes
        .filter((t) => !chosen.includes(t) && ![t.lure, ...t.associates].some((w) => taken.has(w)))
        .flatMap((t) => t.associates);
      const foils: string[] = [];
      for (const f of rng.shuffle(foilPool)) {
        if (foils.length >= foilCount) break;
        if ([...grid.map((c) => c.word), ...study, ...foils].some((w) => tooClose(w, f))) continue;
        foils.push(f);
      }
      foils.forEach((w) => grid.push({ word: w, type: 'foil' }));
      return {
        kind: 'flashback' as const,
        study: rng.shuffle(study),
        exposureMs: Math.round(at(d, 1600, 900) / 50) * 50,
        grid: rng.shuffle(grid),
        lures: chosen.map((t) => t.lure),
        difficulty: d,
      };
    },
    (p) => verifyFlashback(p, ctx.lex),
  );
}

function themeOverlap(a: MemoryTheme, b: MemoryTheme): boolean {
  const A = [a.lure, ...a.associates];
  const B = [b.lure, ...b.associates];
  return A.some((x) => B.some((y) => tooClose(x, y)));
}

/** Solver: every grid word is unambiguously studied or not; no near-duplicates; sensible counts. */
export function verifyFlashback(p: FlashbackPuzzle, lex: Lexicon): Verdict {
  const issues: string[] = [];
  const studySet = new Set(p.study);
  if (studySet.size !== p.study.length) issues.push('duplicate study word');
  const words = p.grid.map((c) => c.word);
  if (new Set(words).size !== words.length) issues.push('duplicate grid word');
  for (const c of p.grid) {
    if (!lex.accept(c.word) || lex.sensitive(c.word)) issues.push(`bad word ${c.word}`);
    const wasStudied = studySet.has(c.word);
    if ((c.type === 'studied') !== wasStudied) issues.push(`${c.word} type mismatch`);
    if (c.type !== 'studied' && p.study.some((s) => tooClose(s, c.word))) issues.push(`${c.word} too close to a studied word`);
  }
  for (let i = 0; i < words.length; i++)
    for (let j = i + 1; j < words.length; j++)
      if (tooClose(words[i], words[j])) issues.push(`${words[i]} ~ ${words[j]}`);
  const count = (t: CellType) => p.grid.filter((c) => c.type === t).length;
  if (count('studied') < 4) issues.push('too few studied words in grid');
  if (count('lure') !== p.lures.length) issues.push('lure missing from grid');
  if (count('foil') < 2) issues.push('too few foils');
  return verdict(issues);
}

export function scoreFlashback(p: FlashbackPuzzle, res: FlashbackResult, _mode: Mode): EventScore {
  const sel = new Set(res.selected);
  const studied = p.grid.filter((c) => c.type === 'studied');
  const others = p.grid.filter((c) => c.type !== 'studied');
  const hits = studied.filter((c) => sel.has(c.word)).length;
  const fas = others.filter((c) => sel.has(c.word));
  const lureFas = fas.filter((c) => c.type === 'lure').length;
  const weightedFa = fas.length + lureFas; // the lure counts double: dodging it is the skill
  const hitRate = studied.length ? hits / studied.length : 0;
  const faRate = others.length ? fas.length / others.length : 0;
  let points = 1000 * clamp01(hitRate - (0.85 * weightedFa) / Math.max(1, others.length));
  if (res.hintUsed) points -= FLASH_HINT_COST;
  points = Math.round(clamp(points, 0, 1000));
  const lines = [`${hits}/${studied.length} remembered`, `${fas.length} false alarm${fas.length === 1 ? '' : 's'}`];
  lines.push(lureFas ? `Fooled by the lure "${p.lures.join('" / "')}"` : `Dodged the lure "${p.lures.join('" / "')}"`);
  const flags: string[] = [];
  if (hits === studied.length && fas.length === 0) flags.push('flash-perfect');
  if (!lureFas) flags.push('lure-dodged');
  return {
    points,
    medal: medalFor(points),
    accuracy: (hits + others.length - fas.length) / p.grid.length,
    hints: res.hintUsed ? 1 : 0,
    skillPerf: { memory: clamp01(hitRate - faRate) },
    lines,
    flags,
  };
}
