import type { EventId } from '../../engine/types';
import { EVENTS } from '../../engine/events';

/** Event identity: a line drawing on the event's soft tint (no emoji in the UI chrome). */
const ICON: Record<EventId, string> = {
  // three cards, one of them askew
  bluff: 'M3.5 7.5h4.4v9.6H3.5zM9.8 7.5h4.4v9.6H9.8zM16.7 6.6l4.25 1.14-2.49 9.27-4.25-1.14z',
  // two words woven together
  tangle: 'M3 8.5c4.2 0 4.8 7 9 7s4.8-7 9-7M3 15.5c4.2 0 4.8-7 9-7s4.8 7 9 7',
  // the rule flips
  switcheroo: 'M4 8.5h14.5M15 5l3.5 3.5L15 12M20 15.5H5.5M9 12l-3.5 3.5L9 19',
  // look back
  flashback: 'M4.2 13a7.9 7.9 0 1 0 1.9-6.2M4 4.5v3.8h3.8M12 8.3V12l2.6 1.8',
  // carved down, letter by letter
  whittle: 'M5 19V6.5M9.7 19V9.5M14.3 19v-6.5M19 19v-3.5',
  // a word ladder
  doublets: 'M7.5 3.5v17M16.5 3.5v17M7.5 7.5h9M7.5 12h9M7.5 16.5h9',
  // the missing middle
  bridge: 'M2.5 16.5h19M4.5 16.5c0-4.4 3.4-8 7.5-8s7.5 3.6 7.5 8M8.2 16.5v-5.7M12 16.5v-8M15.8 16.5v-5.7',
  // hidden words
  stowaways: 'M10.5 15.8a5.3 5.3 0 1 0 0-10.6 5.3 5.3 0 0 0 0 10.6zM14.4 14.4l5.6 5.6',
  // a plus becoming an equals: the running total
  tally: 'M6.5 4v7M3 7.5h7M14 6h7M14 9h7M3.5 17.5h6.5M14 14.5h7M14 17.5h7M14 20.5h7',
  // a receipt with a price column
  ledger: 'M6 3.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4zM9 8h4M9 11.5h4M9 15h4M15.5 8h.01M15.5 11.5h.01M15.5 15h.01',
  // rising steps and a next one
  sequel: 'M3.5 19.5h3v-4h3v-4h3v-4h3M18 7.5h2.5M20.5 5v5',
};

export function EventGlyph({ id, size = 44, solid = false }: { id: EventId; size?: number; solid?: boolean }) {
  return (
    <span class={`glyph ${solid ? 'is-solid' : ''}`} style={{ '--hue': EVENTS[id].hue, '--size': `${size}px` }} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={size < 32 ? 2 : 1.6} stroke-linecap="round" stroke-linejoin="round" focusable="false">
        <path d={ICON[id]} />
      </svg>
    </span>
  );
}
