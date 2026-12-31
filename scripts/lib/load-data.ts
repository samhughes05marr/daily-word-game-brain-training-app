/** Node-side loader for tests and scripts (the app lazy-imports the same JSON). */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Lexicon, type BluffData, type LexiconData } from '../../src/engine/lexicon';
import type { Data } from '../../src/engine/daily';

const gen = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'generated');
let cached: Data | null = null;

export function loadData(): Data {
  if (cached) return cached;
  const lexData = JSON.parse(readFileSync(join(gen, 'lexicon.json'), 'utf8')) as LexiconData;
  const bluff = JSON.parse(readFileSync(join(gen, 'bluff.json'), 'utf8')) as BluffData;
  cached = { lex: new Lexicon(lexData), bluff };
  return cached;
}
