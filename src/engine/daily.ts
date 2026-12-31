import type { GenContext } from './context';
import { dayIndex, puzzleNumber, weekday } from './date';
import { difficultyFor, labelFor, type DifficultyLabel } from './difficulty';
import type { BluffData, Lexicon } from './lexicon';
import { generateBluff, scoreBluff, verifyBluff, type BluffPuzzle, type BluffResult } from './puzzles/bluff';
import { generateBridge, scoreBridge, verifyBridge, type BridgePuzzle, type BridgeResult } from './puzzles/bridge';
import { generateDoublets, scoreDoublets, verifyDoublets, type DoubletsPuzzle, type DoubletsResult } from './puzzles/doublets';
import { generateFlashback, scoreFlashback, verifyFlashback, type FlashbackPuzzle, type FlashbackResult } from './puzzles/flashback';
import { generateStowaways, scoreStowaways, verifyStowaways, type StowawaysPuzzle, type StowawaysResult } from './puzzles/stowaways';
import { generateSwitcheroo, scoreSwitcheroo, verifySwitcheroo, type SwitcherooPuzzle, type SwitcherooResult } from './puzzles/switcheroo';
import { generateTangle, scoreTangle, verifyTangle, type TanglePuzzle, type TangleResult } from './puzzles/tangle';
import { generateWhittle, scoreWhittle, verifyWhittle, type WhittlePuzzle, type WhittleResult } from './puzzles/whittle';
import { Rng } from './rng';
import { CORE_EVENTS, type EventId, type EventScore, type Mode, type Verdict } from './types';

import { SEED_VERSION, wildcardInfo } from './schedule';

export { SEED_VERSION, wildcardInfo };

export type Puzzle =
  | BluffPuzzle
  | TanglePuzzle
  | SwitcherooPuzzle
  | FlashbackPuzzle
  | WhittlePuzzle
  | DoubletsPuzzle
  | BridgePuzzle
  | StowawaysPuzzle;

export type PuzzleResult =
  | BluffResult
  | TangleResult
  | SwitcherooResult
  | FlashbackResult
  | WhittleResult
  | DoubletsResult
  | BridgeResult
  | StowawaysResult;

export interface DayEvent {
  id: EventId;
  puzzle: Puzzle;
}

export interface DaySet {
  date: string;
  number: number;
  difficulty: number;
  label: DifficultyLabel;
  wildcard: EventId;
  events: DayEvent[];
}

export interface Data {
  lex: Lexicon;
  bluff: BluffData;
}

export function generate(id: EventId, rng: Rng, d: number, ctx: GenContext): Puzzle {
  switch (id) {
    case 'bluff':
      return generateBluff(rng, d, ctx);
    case 'tangle':
      return generateTangle(rng, d, ctx);
    case 'switcheroo':
      return generateSwitcheroo(rng, d, ctx);
    case 'flashback':
      return generateFlashback(rng, d, ctx);
    case 'whittle':
      return generateWhittle(rng, d, ctx);
    case 'doublets':
      return generateDoublets(rng, d, ctx);
    case 'bridge':
      return generateBridge(rng, d, ctx);
    case 'stowaways':
      return generateStowaways(rng, d, ctx);
  }
}

export function verify(p: Puzzle, ctx: GenContext): Verdict {
  switch (p.kind) {
    case 'bluff':
      return verifyBluff(p, ctx);
    case 'tangle':
      return verifyTangle(p, ctx.lex);
    case 'switcheroo':
      return verifySwitcheroo(p);
    case 'flashback':
      return verifyFlashback(p, ctx.lex);
    case 'whittle':
      return verifyWhittle(p, ctx.lex);
    case 'doublets':
      return verifyDoublets(p, ctx.lex);
    case 'bridge':
      return verifyBridge(p, ctx.lex);
    case 'stowaways':
      return verifyStowaways(p, ctx.lex);
  }
}

export function score(p: Puzzle, r: PuzzleResult, mode: Mode, lex?: Lexicon): EventScore {
  switch (p.kind) {
    case 'bluff':
      return scoreBluff(p, r as BluffResult, mode);
    case 'tangle':
      return scoreTangle(p, r as TangleResult, mode);
    case 'switcheroo':
      return scoreSwitcheroo(p, r as SwitcherooResult, mode);
    case 'flashback':
      return scoreFlashback(p, r as FlashbackResult, mode);
    case 'whittle':
      return scoreWhittle(p, r as WhittleResult, mode);
    case 'doublets':
      return scoreDoublets(p, r as DoubletsResult, mode, lex);
    case 'bridge':
      return scoreBridge(p, r as BridgeResult, mode);
    case 'stowaways':
      return scoreStowaways(p, r as StowawaysResult, mode);
  }
}

/**
 * Wildcard of the day: never the same as yesterday. Computed iteratively from the epoch so
 * it is a pure function of the date.
 */
export function wildcardFor(iso: string): EventId {
  return wildcardInfo(iso).id;
}


/** The whole daily set for a date: deterministic, offline, verified. */
export function buildDay(iso: string, data: Data): DaySet {
  const d = difficultyFor(iso);
  const idx = dayIndex(iso);
  const ctx: GenContext = { ...data, dayIndex: idx, practice: false };
  const { id: wildcard, ordinal } = wildcardInfo(iso);
  const ids: EventId[] = [...CORE_EVENTS, wildcard];
  const root = new Rng(`${SEED_VERSION}|${iso}`);
  const events = ids.map((id) => ({
    id,
    puzzle: generate(id, root.fork(id), d, id === wildcard ? { ...ctx, ordinal } : ctx),
  }));
  return { date: iso, number: puzzleNumber(iso), difficulty: d, label: labelFor(d), wildcard, events };
}

/** A single practice puzzle at an arbitrary difficulty. */
export function buildPractice(id: EventId, d: number, seed: string, data: Data): Puzzle {
  const rng = new Rng(`practice|${seed}`);
  const ctx: GenContext = { ...data, dayIndex: rng.int(100000), practice: true };
  return generate(id, rng, d, ctx);
}

export { weekday };
