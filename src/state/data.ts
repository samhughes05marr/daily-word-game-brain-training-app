/**
 * Word data is ~570 KB of JSON, so it loads lazily (its own chunk, precached by the service
 * worker for offline play) while the shell paints a splash.
 */
import { buildDay, buildPractice, type Data, type DaySet, type Puzzle } from '../engine/daily';
import { Lexicon, type BluffData, type LexiconData } from '../engine/lexicon';
import type { EventId } from '../engine/types';

let data: Data | null = null;
let loading: Promise<Data> | null = null;

export function loadWordData(): Promise<Data> {
  if (data) return Promise.resolve(data);
  if (!loading) {
    loading = Promise.all([import('../generated/lexicon.json'), import('../generated/bluff.json')]).then(([lx, bl]) => {
      data = { lex: new Lexicon(lx.default as unknown as LexiconData), bluff: bl.default as unknown as BluffData };
      return data;
    });
  }
  return loading;
}

export function wordData(): Data {
  if (!data) throw new Error('word data not loaded');
  return data;
}

const days = new Map<string, DaySet>();
export function getDay(iso: string): DaySet {
  let d = days.get(iso);
  if (!d) {
    d = buildDay(iso, wordData());
    days.set(iso, d);
  }
  return d;
}

export function practicePuzzle(id: EventId, level: number, seed: string): Puzzle {
  return buildPractice(id, level, seed, wordData());
}
