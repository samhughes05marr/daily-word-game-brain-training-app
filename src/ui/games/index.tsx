import type { ComponentType } from 'preact';
import type { Puzzle, PuzzleResult } from '../../engine/daily';
import type { EventId, Mode } from '../../engine/types';
import { BluffGame, BluffReview } from './Bluff';
import { BridgeGame, BridgeReview } from './Bridge';
import { DoubletsGame, DoubletsReview } from './Doublets';
import { FlashbackGame, FlashbackReview } from './Flashback';
import { StowawaysGame, StowawaysReview } from './Stowaways';
import { SwitcherooGame, SwitcherooReview } from './Switcheroo';
import { TangleGame, TangleReview } from './Tangle';
import { WhittleGame, WhittleReview } from './Whittle';
import { TallyGame, TallyReview } from './Tally';
import { LedgerGame, LedgerReview } from './Ledger';
import { SequelGame, SequelReview } from './Sequel';

type AnyGame = ComponentType<{ puzzle: Puzzle; mode: Mode; onDone: (r: PuzzleResult) => void }>;
type AnyReview = ComponentType<{ puzzle: Puzzle; result: PuzzleResult }>;

export const GAMES: Record<EventId, { Game: AnyGame; Review: AnyReview }> = {
  bluff: { Game: BluffGame as unknown as AnyGame, Review: BluffReview as unknown as AnyReview },
  tangle: { Game: TangleGame as unknown as AnyGame, Review: TangleReview as unknown as AnyReview },
  switcheroo: { Game: SwitcherooGame as unknown as AnyGame, Review: SwitcherooReview as unknown as AnyReview },
  flashback: { Game: FlashbackGame as unknown as AnyGame, Review: FlashbackReview as unknown as AnyReview },
  whittle: { Game: WhittleGame as unknown as AnyGame, Review: WhittleReview as unknown as AnyReview },
  doublets: { Game: DoubletsGame as unknown as AnyGame, Review: DoubletsReview as unknown as AnyReview },
  bridge: { Game: BridgeGame as unknown as AnyGame, Review: BridgeReview as unknown as AnyReview },
  stowaways: { Game: StowawaysGame as unknown as AnyGame, Review: StowawaysReview as unknown as AnyReview },
  tally: { Game: TallyGame as unknown as AnyGame, Review: TallyReview as unknown as AnyReview },
  ledger: { Game: LedgerGame as unknown as AnyGame, Review: LedgerReview as unknown as AnyReview },
  sequel: { Game: SequelGame as unknown as AnyGame, Review: SequelReview as unknown as AnyReview },
};
