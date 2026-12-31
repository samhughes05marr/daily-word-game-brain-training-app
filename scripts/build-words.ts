/**
 * Build-time word pipeline. Turns openly licensed corpora into compact, filtered game data.
 *
 *   SCOWL (via wordlist-english)  -> frequency/difficulty tiers + acceptance dictionary
 *   LDNOOBW (naughty-words)        -> profanity blocklist
 *   WordNet 3.1 (wordnet-db)       -> lemmas, glosses, usage flags (slurs, obscenity, trade names)
 *   an-array-of-english-words      -> extra "is this real?" net for vetting fake words (not shipped)
 *
 * Output (committed, so the app builds without these dev dependencies):
 *   src/generated/lexicon.json  front-coded tiers, variants, sensitive words
 *   src/generated/bluff.json    graded real words with glosses + vetted fake words
 *
 * Run: npm run words
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Rng } from '../src/engine/rng';
import { HARD_SUBSTRINGS, FAKE_SUBSTRINGS, SENSITIVE, INFLECTIONS } from '../src/data/blocklist';
import { TWO_LETTER_WORDS } from '../src/data/two-letter';
import { encodeFrontCoded } from '../src/engine/frontcode';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const wlDir = dirname(require.resolve('wordlist-english/package.json'));
const wnDir = join(dirname(require.resolve('wordnet-db/package.json')), 'dict');

const ALPHA = /^[a-z]+$/;
const SCOWL_LEVELS = [10, 20, 35, 40, 50, 55, 60, 70] as const;
const TIER_OF_LEVEL: Record<number, number> = { 10: 1, 20: 1, 35: 2, 40: 3, 50: 3, 55: 4, 60: 4, 70: 5 };
const VARIANTS = ['american', 'british', 'canadian', 'australian'];

function loadList(name: string): string[] {
  return JSON.parse(readFileSync(join(wlDir, `${name}.json`), 'utf8'));
}

// ---------------------------------------------------------------- blocklists
const naughty: string[] = require('naughty-words').en;
const blockedExact = new Set<string>();
for (const raw of naughty) {
  const w = raw.toLowerCase().trim();
  if (!ALPHA.test(w)) continue;
  for (const inf of INFLECTIONS) blockedExact.add(w + inf);
}
const hasHard = (w: string) => HARD_SUBSTRINGS.some((s) => w.includes(s));
const hasFakeBad = (w: string) => FAKE_SUBSTRINGS.some((s) => w.includes(s));

// ---------------------------------------------------------------- WordNet
type WnInfo = { pos: string; tagCount: number; offsets: string[] };
const wnIndex = new Map<string, WnInfo[]>();
const POS_FILES: Array<[string, string]> = [['n', 'noun'], ['v', 'verb'], ['a', 'adj'], ['r', 'adv']];
for (const [pos, file] of POS_FILES) {
  for (const line of readFileSync(join(wnDir, `index.${file}`), 'utf8').split('\n')) {
    if (!line || line.startsWith(' ')) continue;
    const parts = line.trim().split(' ');
    const lemma = parts[0];
    const pCnt = parseInt(parts[3], 10);
    const tagCount = parseInt(parts[5 + pCnt], 10);
    const offsets = parts.slice(6 + pCnt);
    const arr = wnIndex.get(lemma) ?? [];
    arr.push({ pos, tagCount, offsets });
    wnIndex.set(lemma, arr);
  }
}
// Usage-domain synsets: ethnic slur, obscenity, disparagement, trade names.
const SLUR_DOMAIN = '06731706';
const OBSCENE_DOMAIN = '07139048';
const DISPARAGE_DOMAIN = '06730109';
const TRADE_DOMAINS = new Set(['06858649', '06864792']);
type Flag = 'slur' | 'obscene' | 'disparage' | 'trade' | null;
type Synset = { gloss: string; flag: Flag; words: string[]; proper: boolean; lexFile: string };
const synsets = new Map<string, Synset>(); // key pos:offset
for (const [pos, file] of POS_FILES) {
  for (const line of readFileSync(join(wnDir, `data.${file}`), 'utf8').split('\n')) {
    if (!line || line.startsWith(' ')) continue;
    const bar = line.indexOf(' | ');
    const head = line.slice(0, bar).split(' ');
    const gloss = line.slice(bar + 3).trim();
    const offset = head[0];
    const wCnt = parseInt(head[3], 16);
    const raw: string[] = [];
    for (let i = 0; i < wCnt; i++) raw.push(head[4 + i * 2].replace(/\(.*\)$/, ''));
    const domains = new Set<string>();
    for (let i = 0; i < head.length - 1; i++) if (head[i] === ';u') domains.add(head[i + 1]);
    let flag: Flag = null;
    if (domains.has(SLUR_DOMAIN) || /ethnic slur/i.test(gloss)) flag = 'slur';
    else if (domains.has(OBSCENE_DOMAIN) || /obscen|vulgar/i.test(gloss)) flag = 'obscene';
    else if (domains.has(DISPARAGE_DOMAIN) || /offensive (term|name|word)|derogatory|disparaging/i.test(gloss)) flag = 'disparage';
    else if ([...domains].some((d) => TRADE_DOMAINS.has(d))) flag = 'trade';
    synsets.set(`${pos}:${offset}`, { gloss, flag, words: raw.map((w) => w.toLowerCase()), proper: raw.some((w) => /^[A-Z]/.test(w)), lexFile: head[1] });
  }
}
/** Lemma-level verdicts: slurs on any sense; obscene/disparaging only when it is a primary sense. */
const wnSensitive = new Set<string>();
const wnAnyFlag = new Set<string>();
const wnProper = new Set<string>();
for (const [lemma, infos] of wnIndex) {
  for (const inf of infos) {
    inf.offsets.forEach((o, i) => {
      const syn = synsets.get(`${inf.pos}:${o}`);
      if (!syn) return;
      if (syn.flag) wnAnyFlag.add(lemma);
      if (syn.flag === 'slur') wnSensitive.add(lemma);
      if (i === 0 && (syn.flag === 'obscene' || syn.flag === 'disparage')) wnSensitive.add(lemma);
      const idx = syn.words.indexOf(lemma);
      if (i === 0 && idx >= 0 && syn.proper) wnProper.add(lemma);
    });
  }
}
const wnLemmas = new Set<string>();
for (const k of wnIndex.keys()) {
  wnLemmas.add(k);
  for (const part of k.split(/[_-]/)) if (ALPHA.test(part)) wnLemmas.add(part);
}

// ---------------------------------------------------------------- SCOWL tiers
const tierOf = new Map<string, number>(); // spelling-neutral words
const variantWords = new Set<string>(); // regional spellings (accepted, not generated)
const everything = new Set<string>(); // every spelling at every level, for vetting fakes
for (const lvl of SCOWL_LEVELS) {
  for (const raw of loadList(`english-words-${lvl}`)) {
    const w = raw.toLowerCase();
    everything.add(w);
    if (ALPHA.test(raw) && !tierOf.has(w)) tierOf.set(w, TIER_OF_LEVEL[lvl]);
  }
  for (const v of VARIANTS) {
    for (const raw of loadList(`${v}-words-${lvl}`)) {
      const w = raw.toLowerCase();
      everything.add(w);
      if (ALPHA.test(raw) && lvl <= 60) variantWords.add(w);
    }
  }
}
for (const w of require('an-array-of-english-words') as string[]) everything.add(w.toLowerCase());
for (const w of wnLemmas) everything.add(w);

const twoLetter = new Set(TWO_LETTER_WORDS);
/** Contraction debris and pronoun plurals that SCOWL lists but nobody would call a word. */
const NOT_WORDS = new Set(
  `hes shes mes yous hims wheres whats whos hows whys hed youre theyre dont isnt didnt doesnt wasnt
  arent aint ive youve youd youll theyd theyll itll thats heres theres hadnt hasnt havent wouldnt
  couldnt shouldnt werent mustnt neednt oughtnt shant im ohs ahs ums uhs`.split(/\s+/),
);
function acceptable(w: string): boolean {
  if (NOT_WORDS.has(w)) return false;
  if (w.length === 1) return w === 'a' || w === 'i';
  if (w.length === 2) return twoLetter.has(w);
  if (!/[aeiouy]/.test(w) && w.length > 3) return false;
  if (blockedExact.has(w) || hasHard(w)) return false;
  return true;
}

const sensitiveRoots = new Set<string>(SENSITIVE);
for (const w of wnSensitive) if (ALPHA.test(w)) sensitiveRoots.add(w);
for (const raw of naughty) if (ALPHA.test(raw.toLowerCase())) sensitiveRoots.add(raw.toLowerCase());
/**
 * Inflected forms of sensitive roots, applied with word-shape rules so that
 * WAR does not catch WARD/WARY and ASSES does not catch ASSESS.
 */
function inflectionOf(w: string, root: string): boolean {
  if (!w.startsWith(root)) return false;
  const inf = w.slice(root.length);
  const long = root.length >= 4;
  switch (inf) {
    case 's': return !root.endsWith('s');
    case 'es': return /(s|x|z|ch|sh|o)$/.test(root);
    case 'd': return root.endsWith('e');
    case 'ed': case 'ing': case 'er': case 'ers': return !root.endsWith('e') && root.length >= 3;
    case 'y': case 'ish': case 'ly': return long;
    default: return false;
  }
}
function isSensitive(w: string): boolean {
  if (sensitiveRoots.has(w)) return true;
  for (let cut = 1; cut <= 3; cut++) {
    const root = w.slice(0, -cut);
    if (sensitiveRoots.has(root) && inflectionOf(w, root)) return true;
  }
  // doubled consonant (stab -> stabbed) and y -> ies
  if (/(.)\1(ed|ing|er)$/.test(w) && sensitiveRoots.has(w.replace(/(.)\1(ed|ing|er)$/, '$1'))) return true;
  if (w.endsWith('ies') && sensitiveRoots.has(w.slice(0, -3) + 'y')) return true;
  if (w.endsWith('ied') && sensitiveRoots.has(w.slice(0, -3) + 'y')) return true;
  return false;
}

const tiers: string[][] = [[], [], [], []];
const sensitive: string[] = [];
for (const [w, t] of tierOf) {
  if (t > 4 || !acceptable(w)) continue;
  tiers[t - 1].push(w);
  if (isSensitive(w)) sensitive.push(w);
}
for (const w of TWO_LETTER_WORDS) if (!tierOf.has(w)) tiers[0].push(w);
const variantsOut = [...variantWords].filter((w) => !tierOf.has(w) && acceptable(w));
for (const w of variantsOut) if (isSensitive(w)) sensitive.push(w);

// ---------------------------------------------------------------- Bluff: real words
function shorten(gloss: string): string {
  let g = gloss.split('; "')[0].split('"')[0].trim();
  g = g.replace(/;\s*$/, '');
  if (g.length > 64) g = g.replace(/\s*\([^)]*\)/g, '');
  if (g.length > 64) g = g.split(';')[0];
  if (g.length > 70) {
    const cut = g.slice(0, 66);
    g = cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:]$/, '') + '…';
  }
  return g.trim();
}
type Real = [string, number, string];
const GRIM_GLOSS = /\b(kill|murder|death|dead|die[sd]?|dying|disease|infect|sex|sexual|penis|vagina|genital|erect|copulat|drug|marijuana|cocaine|heroin|narcotic|strangl|execut|corpse|wound|blood|violen|weapon|bomb|gun|firearm|cancer|tumou?r|urine|urinat|fec(es|al)|excre|vomit|prostitut|brothel|rape|torture|slave|suicid|homicid|poison|intoxicat|drunk|alcohol|liquor|lust|seduc|naked|nude|buttock|breast|anus|rectum)/i;
/** A gloss that contains the word, its stem, or a long chunk of it is a giveaway (e.g. nondriver: "not a driver"). */
function glossGivesAway(w: string, gloss: string): boolean {
  const g = gloss.toLowerCase();
  if (g.includes(w.slice(0, Math.min(5, w.length - 1)))) return true;
  return g.split(/[^a-z]+/).some((tok) => tok.length >= 4 && w.includes(tok));
}
const realsByTier: Real[][] = [[], [], [], [], []];
for (const [w, t] of tierOf) {
  if (w.length < 5 || w.length > 11) continue;
  if (!acceptable(w) || isSensitive(w) || wnAnyFlag.has(w) || wnProper.has(w) || hasFakeBad(w)) continue;
  const infos = wnIndex.get(w);
  if (!infos) continue;
  // Bluff shows a gloss on screen: screen EVERY sense for grim or adult content.
  const allGlosses = infos.flatMap((inf) => inf.offsets.map((o) => synsets.get(`${inf.pos}:${o}`)?.gloss ?? ''));
  if (allGlosses.some((g) => GRIM_GLOSS.test(g))) continue;
  const primary = infos.slice().sort((a, b) => b.tagCount - a.tagCount)[0];
  const totalTag = infos.reduce((s, i) => s + i.tagCount, 0);
  if (t === 5 && totalTag < 1) continue; // rare words must be attested in a tagged corpus
  const syn = synsets.get(`${primary.pos}:${primary.offsets[0]}`);
  if (!syn) continue;
  if (syn.lexFile === '29') continue; // verb.body: bodily functions are not a fun morning quiz
  const gloss = shorten(syn.gloss);
  if (!gloss || gloss.length < 6 || glossGivesAway(w, gloss)) continue;
  // skip obvious inflections (plural nouns / -ed / -ing forms of other lemmas)
  if (w.endsWith('s') && wnIndex.has(w.slice(0, -1)) && !infos.some((i) => i.pos !== 'n')) continue;
  realsByTier[t - 1].push([w, t, gloss]);
}
const buildRng = new Rng('lexathlon-build-v1');
const REAL_CAP = 750;
const realsOut: Real[] = [];
for (const arr of realsByTier) {
  arr.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const preferred = arr.filter((r) => r[0].length >= 5 && r[0].length <= 10);
  realsOut.push(...buildRng.sample(preferred, REAL_CAP).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
}

// ---------------------------------------------------------------- Bluff: fake words
// Order-3 character Markov model trained on common words.
const ORDER = 3;
const train = [...tierOf].filter(([w, t]) => t <= 3 && w.length >= 4 && w.length <= 11).map(([w]) => w).sort();
const counts = new Map<string, Map<string, number>>();
for (const w of train) {
  const s = '^'.repeat(ORDER) + w + '$';
  for (let i = ORDER; i < s.length; i++) {
    const ctx = s.slice(i - ORDER, i);
    const m = counts.get(ctx) ?? new Map<string, number>();
    m.set(s[i], (m.get(s[i]) ?? 0) + 1);
    counts.set(ctx, m);
  }
}
const model = new Map<string, { chars: string[]; cum: number[]; total: number; logp: Map<string, number> }>();
for (const [ctx, m] of counts) {
  const chars = [...m.keys()].sort();
  let acc = 0;
  const cum: number[] = [];
  const logp = new Map<string, number>();
  const total = [...m.values()].reduce((a, b) => a + b, 0);
  for (const c of chars) {
    acc += m.get(c)!;
    cum.push(acc);
    logp.set(c, Math.log(m.get(c)! / total));
  }
  model.set(ctx, { chars, cum, total, logp });
}
function sampleFake(rng: Rng): string {
  let s = '^'.repeat(ORDER);
  for (let i = 0; i < 14; i++) {
    const node = model.get(s.slice(-ORDER));
    if (!node) break;
    const r = rng.int(node.total);
    let k = 0;
    while (node.cum[k] <= r) k++;
    const c = node.chars[k];
    if (c === '$') break;
    s += c;
  }
  return s.slice(ORDER);
}
function plausibility(w: string): number {
  const s = '^'.repeat(ORDER) + w + '$';
  let lp = 0;
  for (let i = ORDER; i < s.length; i++) {
    const node = model.get(s.slice(i - ORDER, i));
    lp += node?.logp.get(s[i]) ?? -12;
  }
  return lp / (s.length - ORDER);
}
const SUFFIXES = ['s', 'es', 'ed', 'd', 'ing', 'er', 'ers', 'est', 'ly', 'ness', 'ful', 'less', 'able', 'ible', 'ment', 'ments', 'ism', 'ist', 'ists', 'ize', 'ise', 'ity', 'ish', 'y', 'ies', 'ied', 'ier', 'iest', 'al', 'ally', 'ic', 'ous', 'ive', 'ion', 'ions', 'ship', 'hood', 'ward', 'wards', 'like', 'some', 'ling'];
const PREFIXES = ['un', 're', 'in', 'im', 'il', 'ir', 'dis', 'mis', 'non', 'pre', 'over', 'under', 'out', 'sub', 'super', 'anti', 'de', 'en', 'em', 'co', 'ex', 'inter', 'trans', 'fore', 'mid', 'semi', 'tri', 'bi', 'multi', 'post', 'pro', 'counter', 'auto', 'mini', 'micro', 'mega', 'up', 'down', 'back', 'be', 'a'];
const real = (w: string) => everything.has(w);
function derivable(w: string): boolean {
  for (const suf of SUFFIXES) {
    if (w.length - suf.length < 3 || !w.endsWith(suf)) continue;
    const stem = w.slice(0, -suf.length);
    if (real(stem) || real(stem + 'e') || real(stem.replace(/i$/, 'y'))) return true;
    if (/(.)\1$/.test(stem) && real(stem.slice(0, -1))) return true;
  }
  for (const pre of PREFIXES) {
    if (w.startsWith(pre) && w.length - pre.length >= 3 && real(w.slice(pre.length))) return true;
  }
  // compounds of two real words
  for (let i = 3; i <= w.length - 3; i++) if (real(w.slice(0, i)) && real(w.slice(i))) return true;
  return false;
}
const veryCommon = new Set([...tierOf].filter(([, t]) => t <= 4).map(([w]) => w));
function nearCommon(w: string): boolean {
  // one edit away from any reasonably common word = looks like a typo, not a bluff
  if (w.length < 5) return false;
  const AZ = 'abcdefghijklmnopqrstuvwxyz';
  for (let i = 0; i < w.length; i++) {
    if (veryCommon.has(w.slice(0, i) + w.slice(i + 1))) return true;
    for (const c of AZ) {
      if (veryCommon.has(w.slice(0, i) + c + w.slice(i + 1))) return true;
      if (veryCommon.has(w.slice(0, i) + c + w.slice(i))) return true;
    }
  }
  return false;
}
const fakeCandidates = new Map<string, number>();
const fakeRng = new Rng('lexathlon-fakes-v1');
for (let n = 0; n < 1500000 && fakeCandidates.size < 20000; n++) {
  const w = sampleFake(fakeRng);
  if (w.length < 5 || w.length > 10 || fakeCandidates.has(w)) continue;
  if (real(w) || /(.)\1\1/.test(w) || !/[aeiou]/.test(w) || /[^aeiouy]{4}/.test(w)) continue;
  if (/s$/.test(w) && !/(ss|ous)$/.test(w)) continue; // plural-looking fakes feel unfair
  if (hasFakeBad(w) || derivable(w) || nearCommon(w)) continue;
  fakeCandidates.set(w, plausibility(w));
}
const fakesSorted = [...fakeCandidates].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
// keep the most plausible 4500; bucket into thirds: 3 = most convincing
// Cap each 4-letter ending so the pool isn't 40% "-ation".
const endingCount = new Map<string, number>();
const keep: Array<[string, number]> = [];
for (const f of fakesSorted) {
  const end = f[0].slice(-4);
  const n = endingCount.get(end) ?? 0;
  if (n >= 25) continue;
  endingCount.set(end, n + 1);
  keep.push(f);
  if (keep.length >= 4500) break;
}
const fakesOut: Array<[string, number]> = keep.map(([w], i) => [w, i < 1500 ? 3 : i < 3000 ? 2 : 1]);
fakesOut.sort((a, b) => (a[0] < b[0] ? -1 : 1));

// ---------------------------------------------------------------- write
const outDir = join(root, 'src', 'generated');
mkdirSync(outDir, { recursive: true });
const lexicon = {
  v: 1,
  note: 'Derived from SCOWL (c) Kevin Atkinson; filtered with LDNOOBW (CC-BY-4.0) and WordNet usage flags. See LICENSES.md.',
  tiers: tiers.map((t) => encodeFrontCoded(t)),
  variants: encodeFrontCoded(variantsOut),
  sensitive: encodeFrontCoded(sensitive),
};
writeFileSync(join(outDir, 'lexicon.json'), JSON.stringify(lexicon));
writeFileSync(
  join(outDir, 'bluff.json'),
  JSON.stringify({ v: 1, note: 'Glosses from WordNet 3.1 (c) Princeton University. See LICENSES.md.', reals: realsOut, fakes: fakesOut }),
);

const sz = (f: string) => (readFileSync(join(outDir, f)).length / 1024).toFixed(0) + ' KB';
console.log('tiers', tiers.map((t) => t.length), 'variants', variantsOut.length, 'sensitive', sensitive.length);
console.log('bluff reals by tier', realsByTier.map((a) => a.length), '-> kept', realsOut.length);
console.log('fake candidates', fakeCandidates.size, '-> kept', fakesOut.length);
console.log('sample fakes (convincing):', keep.slice(0, 25).map((x) => x[0]).join(' '));
console.log('sample fakes (mid):', keep.slice(2000, 2025).map((x) => x[0]).join(' '));
console.log('sample fakes (weaker):', keep.slice(keep.length - 25).map((x) => x[0]).join(' '));
console.log('sample reals t5:', buildRng.sample(realsByTier[4], 6).map((r) => `${r[0]}: ${r[2]}`).join(' | '));
console.log('sizes', sz('lexicon.json'), sz('bluff.json'));
