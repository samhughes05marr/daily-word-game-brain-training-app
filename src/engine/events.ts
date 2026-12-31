import type { EventId, Skill } from './types';

export interface EventMeta {
  id: EventId;
  name: string;
  tagline: string;
  /** emoji used only in share text */
  emoji: string;
  /** CSS hue token for the event's identity colour */
  /** OKLCH hue angle for the event's identity colour (lightness and chroma come from the theme) */
  hue: number;
  skills: Partial<Record<Skill, number>>;
  rules: string[];
  scoring: string[];
  hint: string;
  keys: string;
  wildcard?: boolean;
}

export const EVENTS: Record<EventId, EventMeta> = {
  bluff: {
    id: 'bluff',
    name: 'Bluff',
    tagline: 'Two real words. One impostor.',
    emoji: '🃏',
    hue: 299,
    skills: { vocab: 0.7, speed: 0.3 },
    rules: [
      'Each round shows three words. Two are real English words. One is a confident little fraud.',
      'Tap the fake before the clock runs out. Ten rounds.',
      'Rare real words look fake on purpose. Trust your gut, then learn the word.',
    ],
    scoring: ['Up to 100 per round: 70 for the right call, up to 30 for speed.', 'Zen mode: 100 per correct call, no clock.'],
    hint: 'Eliminate: strike out one real word (−30 on that round).',
    keys: 'Keys 1 · 2 · 3 pick a word · H for a hint',
  },
  tangle: {
    id: 'tangle',
    name: 'Tangle',
    tagline: 'Two words, woven together.',
    emoji: '🧶',
    hue: 35,
    skills: { pattern: 0.7, vocab: 0.3 },
    rules: [
      'Two words from the same category have been woven together. Each keeps its letters in order.',
      'Tap the letters of ONE word to lift that thread out. The leftovers must spell the other word.',
      'Three tangles, each one knottier than the last.',
    ],
    scoring: ['About 333 per tangle.', 'Wrong pulls cost 10% of that tangle, each revealed letter 25%.'],
    hint: 'Reveal: lights up the next letter of a thread (−25% of that tangle).',
    keys: 'Type letters to pull them · Backspace to drop · ? for a hint',
  },
  switcheroo: {
    id: 'switcheroo',
    name: 'Switcheroo',
    tagline: 'Sort fast. The rule keeps flipping.',
    emoji: '🔀',
    hue: 192,
    skills: { flex: 0.6, speed: 0.4 },
    rules: [
      'Words arrive one at a time. Send each one LEFT or RIGHT.',
      'The card\'s frame tells you which rule is live: a MEANING rule (round frame) or a SPELLING rule (square frame).',
      'The rules swap. Early in the week you get a warning. By the weekend you don\'t.',
    ],
    scoring: ['Up to ~50 per card: most for being right, a little extra for speed.', 'Timeouts count as misses.'],
    hint: 'Slow-mo: the next 6 cards get double time (−80).',
    keys: '← / → or A / D to sort · H for slow-mo',
  },
  flashback: {
    id: 'flashback',
    name: 'Flashback',
    tagline: 'Remember the list. Beware déjà vu.',
    emoji: '🧠',
    hue: 72,
    skills: { memory: 1 },
    rules: [
      'Words flash up one at a time. Just watch and remember.',
      'Then tap every word you actually saw, and only those.',
      'Some words will feel familiar but never appeared. Your brain is lying to you. Be stern with it.',
    ],
    scoring: ['Points for every word you remember.', 'False alarms cost points. Falling for the main lure costs double.'],
    hint: 'Narrow: removes two words that clearly weren\'t there (−120).',
    keys: 'Tab / arrows to move · Space to toggle · Enter to submit',
  },
  whittle: {
    id: 'whittle',
    name: 'Whittle',
    tagline: 'One letter at a time. Every cut, a word.',
    emoji: '✂️',
    hue: 256,
    skills: { flex: 0.4, vocab: 0.3, memory: 0.3 },
    rules: [
      'Remove one letter at a time. The letters left behind, in the same order, must spell a real word.',
      'Get as short as you can. Par is the shortest finish using common words.',
      'Some cuts lead to dead ends. Think a step or two ahead.',
    ],
    scoring: ['1000 for reaching par, less for stopping early.', 'Each undo costs 60.'],
    hint: 'Next cut: shows a cut that keeps par in reach (−150).',
    keys: '← / → to choose a letter · Enter or Space to cut · U to undo',
  },
  doublets: {
    id: 'doublets',
    name: 'Doublets',
    tagline: 'Change one letter at a time.',
    emoji: '🪜',
    hue: 158,
    skills: { flex: 0.5, vocab: 0.3, memory: 0.2 },
    rules: [
      'Turn the top word into the bottom word.',
      'Each step changes exactly ONE letter, and every step must be a real word.',
      'Lewis Carroll invented this in 1877. He would want you to hit par.',
    ],
    scoring: ['1000 at par or better.', '−120 for each extra step.'],
    hint: 'Next rung: reveals a word on the shortest route (−150).',
    keys: 'Type a word · Enter to climb · Backspace to edit',
    wildcard: true,
  },
  bridge: {
    id: 'bridge',
    name: 'Bridge',
    tagline: 'One word finishes the left and starts the right.',
    emoji: '🌉',
    hue: 353,
    skills: { vocab: 0.6, flex: 0.4 },
    rules: [
      'Find the word that completes a compound with the left word AND starts one with the right word.',
      'SUN ▢▢▢▢▢▢ POT → FLOWER (sunflower, flowerpot).',
      'Five bridges. Every one has exactly one answer. We checked the whole dictionary.',
    ],
    scoring: ['200 per bridge.', 'Revealed letters cost 50, wrong guesses 10.'],
    hint: 'Reveal a letter (−50).',
    keys: 'Type the answer · Enter to submit · Tab to skip',
    wildcard: true,
  },
  stowaways: {
    id: 'stowaways',
    name: 'Stowaways',
    tagline: 'Every word is hiding something.',
    emoji: '🔦',
    hue: 120,
    skills: { pattern: 0.7, vocab: 0.3 },
    rules: [
      'Each word on the list has a stowaway: a member of today\'s category hidden inside it, letters in a row.',
      'Tap the first and last letter of the stowaway, or just type it.',
      'Each word hides exactly one, so no double-booked cabins.',
    ],
    scoring: ['About 167 per stowaway.', 'Hints cost 30%, wrong guesses 8%.'],
    hint: 'Torch: lights up the stowaway\'s first letter (−30% of that word).',
    keys: 'Type the hidden word · Enter to submit · Tab to skip',
    wildcard: true,
  },
};

export const SKILL_META: Record<Skill, { name: string; short: string; blurb: string; practice: EventId[] }> = {
  vocab: { name: 'Vocabulary', short: 'Vocab', blurb: 'How many words you know, and how well.', practice: ['bluff', 'bridge'] },
  memory: { name: 'Working memory', short: 'Memory', blurb: 'Holding things in mind while you use them.', practice: ['flashback', 'whittle'] },
  speed: { name: 'Processing speed', short: 'Speed', blurb: 'Quick, accurate decisions.', practice: ['switcheroo', 'bluff'] },
  flex: { name: 'Mental flexibility', short: 'Flex', blurb: 'Switching rules and seeing things fresh.', practice: ['switcheroo', 'whittle', 'doublets'] },
  pattern: { name: 'Pattern recognition', short: 'Pattern', blurb: 'Spotting structure in a jumble.', practice: ['tangle', 'stowaways'] },
};
