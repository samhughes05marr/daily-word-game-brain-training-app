import { WEEKDAY_SHORT, weekday } from './date';
import { EVENTS } from './events';
import { labelFor } from './difficulty';
import type { DayRecord } from './progress';
import type { Medal } from './types';

export const MEDAL_EMOJI: Record<Medal, string> = { gold: '🥇', silver: '🥈', bronze: '🥉', none: '▫️' };

/** Spoiler-free share card: event icons + medals, total, streak. No words, no answers. */
export function shareText(rec: DayRecord, number: number, streak: number): string {
  const label = labelFor(rec.difficulty);
  const mode = rec.mode === 'timed' ? ' ⏱️' : rec.mode === 'zen' ? ' 🧘' : '';
  const cells = rec.events.map((e) => `${EVENTS[e.id].emoji}${MEDAL_EMOJI[e.medal]}`);
  const half = Math.ceil(cells.length / 2);
  const rows = [cells.slice(0, half).join(' '), cells.slice(half).join(' ')];
  const tail = [`${rec.total.toLocaleString('en-US')} pts`];
  if (rec.kind === 'daily' && streak > 1) tail.push(`🔥${streak}`);
  if (rec.perfect) tail.push('💎 Perfect day');
  return [
    `Lexathlon #${number} · ${WEEKDAY_SHORT[weekday(rec.date)]} · ${label.emoji} ${label.name}${mode}${rec.kind === 'archive' ? ' (archive)' : ''}`,
    ...rows,
    tail.join(' · '),
  ].join('\n');
}
