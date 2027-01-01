import { loadData } from '../scripts/lib/load-data';
import type { GenContext } from '../src/engine/context';
import type { Puzzle, PuzzleResult } from '../src/engine/daily';
import { answerOf } from '../src/engine/puzzles/bluff';

export const data = loadData();
export const ctx = (dayIndex = 100, practice = false): GenContext => ({ ...data, dayIndex, practice });

/** The flawless result for any puzzle: what a perfect player would submit. */
export function perfectResult(p: Puzzle): PuzzleResult {
  switch (p.kind) {
    case 'bluff':
      return { answers: p.rounds.map((r) => ({ chosen: answerOf(r), rtMs: 400, hinted: false })) };
    case 'tangle':
      return { items: p.items.map(() => ({ solved: true, misses: 0, hints: 0, timeMs: 5000 })) };
    case 'switcheroo':
      return { answers: p.cards.map((c) => ({ side: c.answer, rtMs: 300 })), slowMoUsed: false };
    case 'flashback':
      return { selected: p.grid.filter((c) => c.type === 'studied').map((c) => c.word), hintUsed: false };
    case 'whittle':
      return { chain: p.path, undos: 0, hints: 0, slips: 0, timeMs: 20000 };
    case 'doublets':
      return { chain: p.path, reached: true, hints: 0, timeMs: 15000 };
    case 'bridge':
      return { links: p.links.map(() => ({ solved: true, wrong: 0, hints: 0 })), timeMs: 30000 };
    case 'stowaways':
      return { items: p.items.map(() => ({ found: true, wrong: 0, hinted: false })), timeMs: 30000 };
    case 'tally':
      return { rounds: p.rounds.map((r) => ({ value: r.answer, replays: 0, timeMs: 3000 })) };
    case 'ledger':
      return { rounds: p.rounds.map((r) => ({ tries: [r.answer], hints: 0, timeMs: 15000 })) };
    case 'sequel':
      return { rounds: p.rounds.map((r) => ({ value: r.answer, hinted: false, timeMs: 8000 })) };
  }
}

/** The "did nothing" result. */
export function emptyResult(p: Puzzle): PuzzleResult {
  switch (p.kind) {
    case 'bluff':
      return { answers: p.rounds.map(() => ({ chosen: null, rtMs: p.timeMs, hinted: false })) };
    case 'tangle':
      return { items: p.items.map(() => ({ solved: false, misses: 0, hints: 0, timeMs: 0 })) };
    case 'switcheroo':
      return { answers: p.cards.map(() => ({ side: null, rtMs: p.timeMs })), slowMoUsed: false };
    case 'flashback':
      return { selected: [], hintUsed: false };
    case 'whittle':
      return { chain: [p.start], undos: 0, hints: 0, slips: 0, timeMs: 0 };
    case 'doublets':
      return { chain: [p.start], reached: false, hints: 0, timeMs: 0 };
    case 'bridge':
      return { links: p.links.map(() => ({ solved: false, wrong: 0, hints: 0 })), timeMs: 0 };
    case 'stowaways':
      return { items: p.items.map(() => ({ found: false, wrong: 0, hinted: false })), timeMs: 0 };
    case 'tally':
      return { rounds: p.rounds.map(() => ({ value: null, replays: 0, timeMs: 0 })) };
    case 'ledger':
      return { rounds: p.rounds.map(() => ({ tries: [], hints: 0, timeMs: 0 })) };
    case 'sequel':
      return { rounds: p.rounds.map(() => ({ value: null, hinted: false, timeMs: 0 })) };
  }
}
