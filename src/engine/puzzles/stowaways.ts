/**
 * STOWAWAYS — every word on the list hides a member of today's category.
 * sCOWl hides a COW... no wait, it also hides an OWL, so the solver would reject it.
 * Trains pattern recognition: seeing past the word you read to the word inside.
 */
import { CATEGORIES, type Category } from '../../data/categories';
import { generateVerified, type GenContext } from '../context';
import type { Lexicon } from '../lexicon';
import { Rng } from '../rng';
import { WEEKDAY_DIFFICULTY } from '../difficulty';
import { weekdayOfIndex } from '../deck';
import { wildcardDay } from '../schedule';
import { at, clamp, medalFor, verdict, type EventScore, type Mode, type Verdict } from '../types';

export const STOW_ITEMS = 6;
export const STOW_HINT_COST = 0.3; // fraction of the item
export const STOW_WRONG_COST = 0.08;

export interface StowItem {
  host: string;
  hidden: string;
  index: number;
}

export interface StowawaysPuzzle {
  kind: 'stowaways';
  categoryId: string;
  label: string;
  singular: string;
  items: StowItem[];
  difficulty: number;
}

export interface StowItemResult {
  found: boolean;
  wrong: number;
  hinted: boolean;
}

export interface StowawaysResult {
  items: StowItemResult[];
  timeMs: number;
}

const GIVEAWAY_SUFFIXES = new Set(
  's es ed d ing er ers y ie ies ish ly like let lets ling lings kin ess esses hood ship ful fuls ry ery ty ier iest'.split(' '),
);

export function broadMembers(cat: Category): string[] {
  return [...new Set([...cat.members, ...(cat.extra ?? [])])].filter((m) => m.length >= 3);
}

/** All category members (broad list) found inside a host word. */
export function membersInside(host: string, broad: string[]): string[] {
  return broad.filter((m) => host.includes(m));
}

/** Is the hidden word too obvious inside this host? (CATS, BULLDOG, SHEEPISH ...) */
export function isGiveaway(host: string, hidden: string, lex: Lexicon, broad: string[]): boolean {
  if (host === hidden || broad.includes(host)) return true;
  if (host.startsWith(hidden)) {
    const rest = host.slice(hidden.length);
    if (GIVEAWAY_SUFFIXES.has(rest)) return true;
    if (rest.length >= 3 && lex.accept(rest)) return true; // compound: HORSESHOE
    if (/^(.)\1?(y|ie|ies|ish|ed|er|ing)$/.test(rest) && rest[0] === hidden[hidden.length - 1]) return true; // FOGGY
  }
  if (host.endsWith(hidden)) {
    const front = host.slice(0, host.length - hidden.length);
    if (front.length >= 3 && lex.accept(front)) return true; // compound: SEAHORSE
    if (['un', 're', 'sub', 'super', 'mini', 'mid'].includes(front)) return true;
  }
  return false;
}

/** Prefer plain host words: no plurals, superlatives or comparatives of other words. */
export function niceHost(host: string, lex: Lexicon): boolean {
  if (host.endsWith('s') && !host.endsWith('ss') && lex.accept(host.slice(0, -1))) return false;
  if (host.endsWith('es') && lex.accept(host.slice(0, -2))) return false;
  if (host.endsWith('ies') && lex.accept(host.slice(0, -3) + 'y')) return false;
  for (const suf of ['est', 'er']) {
    if (!host.endsWith(suf)) continue;
    const stem = host.slice(0, -suf.length);
    if (lex.accept(stem) || lex.accept(stem + 'e') || lex.accept(stem.replace(/i$/, 'y')) || (/(.)\1$/.test(stem) && lex.accept(stem.slice(0, -1)))) return false;
  }
  return true;
}

function rawCandidates(lex: Lexicon, cat: Category): StowItem[] {
  const arr: StowItem[] = [];
  const broad = broadMembers(cat);
  const answers = new Set(cat.members.filter((x) => x.length >= 3 && lex.fair(x, 3)));
  for (let L = 4; L <= 12; L++) {
    for (const host of lex.byLength(L, 2)) {
      if (!niceHost(host, lex)) continue;
      const inside = membersInside(host, broad);
      if (inside.length !== 1 || !answers.has(inside[0])) continue;
      const hidden = inside[0];
      const index = host.indexOf(hidden);
      if (host.indexOf(hidden, index + 1) !== -1) continue; // appears twice
      if (isGiveaway(host, hidden, lex, broad)) continue;
      arr.push({ host, hidden, index });
    }
  }
  return arr;
}

const candCache = new WeakMap<Lexicon, Map<string, StowItem[]>>();
/**
 * Every fair (host, hidden) pair for a category: plain host words (SCOWL tier <= 2, 4-12 letters)
 * that hide exactly one member of the broad list, once, without giving it away. A host that would
 * work for two categories (BOWLING: animals and birds) belongs only to the smaller one, so the
 * same host never turns up twice in a fortnight under different flags. Cached per lexicon.
 */
export function stowCandidates(lex: Lexicon, cat: Category): StowItem[] {
  let m = candCache.get(lex);
  if (!m) {
    m = new Map();
    const raw = new Map(stowCategories().map((c) => [c.id, rawCandidates(lex, c)] as const));
    const owner = new Map<string, string>();
    for (const [id, items] of [...raw].sort((a, b) => a[1].length - b[1].length)) {
      for (const it of items) if (!owner.has(it.host)) owner.set(it.host, id);
    }
    for (const [id, items] of raw) m.set(id, items.filter((it) => owner.get(it.host) === id));
    candCache.set(lex, m);
  }
  return m.get(cat.id) ?? rawCandidates(lex, cat);
}

/**
 * A category's deal order: hosts grouped by hidden word, each group shuffled, then dealt
 * round-robin, so any short run of the deck hides many different words (not five REDs).
 */
const deckCache = new WeakMap<StowItem[], StowItem[]>();
function interleavedDeck(all: StowItem[], seed: string): StowItem[] {
  let deck = deckCache.get(all);
  if (deck) return deck;
  const rng = new Rng(seed);
  const groups = new Map<string, StowItem[]>();
  for (const it of all) {
    if (!groups.has(it.hidden)) groups.set(it.hidden, []);
    groups.get(it.hidden)!.push(it);
  }
  const queues = rng.shuffle([...groups.values()].map((g) => rng.shuffle(g)));
  deck = [];
  for (let round = 0; deck.length < all.length; round++) {
    for (const q of queues) if (round < q.length) deck.push(q[round]);
  }
  deckCache.set(all, deck);
  return deck;
}

export function stowCategories(): Category[] {
  return CATEGORIES.filter((c) => c.stowaway);
}

/**
 * Category rotation, one slot per stowaways day. Weighted by how many hosts each category has
 * (animals hides in 1,000+ words, birds in about 100), and never the same category twice running.
 */
export const STOW_CYCLE = ['animals', 'body', 'food', 'animals', 'shades', 'body', 'animals', 'kitchen', 'food', 'animals', 'body', 'vehicles', 'birds'];

/** The ordinal (stowaways-day count) of a category's j-th appearance, and the inverse. */
function slotsOf(catId: string): number[] {
  return STOW_CYCLE.flatMap((c, i) => (c === catId ? [i] : []));
}
export function stowOrdinal(catId: string, j: number): number {
  const slots = slotsOf(catId);
  return Math.floor(j / slots.length) * STOW_CYCLE.length + slots[j % slots.length];
}
export function stowAppearance(ord: number): { catId: string; j: number } {
  const catId = STOW_CYCLE[ord % STOW_CYCLE.length];
  const slots = slotsOf(catId);
  return { catId, j: Math.floor(ord / STOW_CYCLE.length) * slots.length + slots.indexOf(ord % STOW_CYCLE.length) };
}

interface StowLimits {
  minHidden: number;
  maxHidden: number;
  minHost: number;
  maxHost: number;
  notAtStart: boolean;
}

export function stowLimits(d: number): StowLimits {
  return {
    minHidden: Math.round(at(d, 3, 4)),
    maxHidden: Math.round(at(d, 4, 6)),
    minHost: Math.round(at(d, 5, 7)),
    maxHost: Math.round(at(d, 7, 11)),
    notAtStart: d >= 3,
  };
}

/**
 * Pick six hosts with different stowaways, relaxing the limits one step at a time
 * (short stowaways allowed, then host length +-1, then a stowaway at the very start).
 * `order` is the preference order: least recently used first.
 */
function pickItems(order: StowItem[], lim: StowLimits): StowItem[] | null {
  for (let level = 0; level < 4; level++) {
    const hMin = level >= 1 ? 3 : lim.minHidden;
    const lo = level >= 2 ? lim.minHost - 1 : lim.minHost;
    const hi = level >= 2 ? lim.maxHost + 1 : lim.maxHost;
    const items: StowItem[] = [];
    const usedHidden = new Set<string>();
    for (const c of order) {
      if (items.length >= STOW_ITEMS) break;
      if (c.host.length < lo || c.host.length > hi) continue;
      if (c.hidden.length < hMin || c.hidden.length > lim.maxHidden) continue;
      if (usedHidden.has(c.hidden)) continue;
      if (lim.notAtStart && c.index === 0 && level < 3) continue;
      usedHidden.add(c.hidden);
      items.push(c);
    }
    if (items.length >= STOW_ITEMS) return items;
  }
  return null;
}

/**
 * The daily deal for one category, replayed from its first appearance: each appearance takes the
 * least recently used hosts that fit its difficulty, so a host only returns once every other host
 * that fits has had a turn. Memoised per lexicon and category; cheap (a few ms per year of history).
 */
interface DealState {
  lastUsed: Map<string, number>;
  deals: StowItem[][];
}
const dealCache = new WeakMap<Lexicon, Map<string, DealState>>();

function dailyDeal(lex: Lexicon, cat: Category, ord: number, today: number, dayOf: (k: number) => number): StowItem[] | null {
  let m = dealCache.get(lex);
  if (!m) dealCache.set(lex, (m = new Map()));
  let st = m.get(cat.id);
  if (!st) m.set(cat.id, (st = { lastUsed: new Map(), deals: [] }));
  const all = stowCandidates(lex, cat);
  const base = interleavedDeck(all, `stow-${cat.id}`);
  const deal = (j: number, d: number, lastUsed: Map<string, number>): StowItem[] | null => {
    const rot = (j * 37) % base.length;
    const rotated = [...base.slice(rot), ...base.slice(0, rot)];
    const rank = new Map(rotated.map((it, i) => [it.host, i]));
    const order = rotated.sort(
      (a, b) => (lastUsed.get(a.host) ?? -1) - (lastUsed.get(b.host) ?? -1) || rank.get(a.host)! - rank.get(b.host)!,
    );
    return pickItems(order, stowLimits(d));
  };
  const appearance = stowAppearance(ord).j;
  const scheduled = (j: number) => difficultyAt(dayOf(stowOrdinal(cat.id, j)));
  // replay this category's earlier appearances in order
  while (st.deals.length < appearance) {
    const j = st.deals.length;
    const items = deal(j, scheduled(j), st.lastUsed) ?? [];
    for (const it of items) st.lastUsed.set(it.host, j);
    st.deals.push(items);
  }
  const onSchedule = scheduled(appearance) === today;
  if (appearance < st.deals.length) {
    if (onSchedule) return st.deals[appearance];
    // off-schedule request for a past appearance (tests): rebuild the state as it was then
    const lastUsed = new Map<string, number>();
    st.deals.slice(0, appearance).forEach((items, j) => items.forEach((it) => lastUsed.set(it.host, j)));
    return deal(appearance, today, lastUsed);
  }
  const items = deal(appearance, today, st.lastUsed);
  if (onSchedule && items) {
    for (const it of items) st.lastUsed.set(it.host, appearance);
    st.deals.push(items);
  }
  return items;
}

function difficultyAt(index: number): number {
  return WEEKDAY_DIFFICULTY[weekdayOfIndex(index)];
}

export function generateStowaways(rng: Rng, d: number, ctx: GenContext): StowawaysPuzzle {
  const cats = stowCategories();
  const ord = ctx.ordinal ?? ctx.dayIndex;
  const todays = cats.find((c) => c.id === stowAppearance(ord).catId)!;
  const catDeck = ctx.practice ? rng.shuffle(cats) : [todays, ...cats.filter((c) => c !== todays)];
  const lim = stowLimits(d);
  return generateVerified(
    'stowaways',
    8,
    (attempt) => {
      const cat = catDeck[attempt % catDeck.length];
      const all = stowCandidates(ctx.lex, cat);
      let items: StowItem[] | null;
      if (!ctx.practice && attempt === 0) {
        items = dailyDeal(ctx.lex, cat, ord, d, (k) => wildcardDay('stowaways', k));
      } else {
        items = pickItems(rng.shuffle(all), lim);
      }
      if (!items || items.length < STOW_ITEMS) return null;
      const sorted = [...items].sort((a, b) => a.host.length - b.host.length || (a.host < b.host ? -1 : 1));
      return {
        kind: 'stowaways' as const,
        categoryId: cat.id,
        label: cat.label,
        singular: cat.singular,
        items: sorted.map((x) => ({ ...x })),
        difficulty: d,
      };
    },
    (p) => verifyStowaways(p, ctx.lex),
  );
}

/** Solver: exactly one member of the BROAD category list hides in each host. */
export function verifyStowaways(p: StowawaysPuzzle, lex: Lexicon): Verdict {
  const issues: string[] = [];
  const cat = CATEGORIES.find((c) => c.id === p.categoryId);
  if (!cat) return verdict(['unknown category']);
  const broad = broadMembers(cat);
  if (p.items.length !== STOW_ITEMS) issues.push('wrong item count');
  const hiddenSeen = new Set<string>();
  for (const it of p.items) {
    if (!lex.fair(it.host, 3)) issues.push(`host ${it.host} not fair`);
    const inside = membersInside(it.host, broad);
    if (inside.length !== 1 || inside[0] !== it.hidden) issues.push(`${it.host} hides [${inside.join(',')}]`);
    if (it.host.slice(it.index, it.index + it.hidden.length) !== it.hidden) issues.push(`${it.host} index wrong`);
    if (isGiveaway(it.host, it.hidden, lex, broad)) issues.push(`${it.host} gives ${it.hidden} away`);
    if (hiddenSeen.has(it.hidden)) issues.push(`repeat ${it.hidden}`);
    hiddenSeen.add(it.hidden);
  }
  return verdict(issues);
}

export function scoreStowaways(p: StowawaysPuzzle, res: StowawaysResult, mode: Mode): EventScore {
  const per = 1000 / p.items.length;
  let points = 0;
  let found = 0;
  let hints = 0;
  p.items.forEach((_, i) => {
    const r = res.items[i];
    if (!r) return;
    if (r.hinted) hints++;
    if (!r.found) return;
    found++;
    points += per * Math.max(0.2, 1 - (r.hinted ? STOW_HINT_COST : 0) - Math.min(3, r.wrong) * STOW_WRONG_COST);
  });
  if (mode === 'timed') {
    const target = p.items.length * 12000;
    const speed = clamp(1 - (res.timeMs - target) / (target * 2), 0, 1);
    points = points * 0.8 + 0.2 * speed * points;
  }
  points = Math.round(clamp(points, 0, 1000));
  const lines = [`${found}/${p.items.length} stowaways caught`];
  if (hints) lines.push(`${hints} hint${hints > 1 ? 's' : ''}`);
  return {
    points,
    medal: medalFor(points),
    accuracy: found / p.items.length,
    hints,
    skillPerf: { pattern: points / 1000, vocab: found / p.items.length },
    lines,
    flags: found === p.items.length && hints === 0 ? ['stow-clean'] : [],
  };
}
