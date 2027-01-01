import type { EventId, Skill } from './types';

export interface EventMeta {
  /** 'words' or 'numbers': the card groups them */
  family?: 'numbers';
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
      'Real words against confident fakes. The format changes from day to day:',
      'Spot the fake (one of three is invented) · One is real (two of three are invented) · True meaning (pick a rare word\'s real definition) · Real or fake (one word at a time).',
      'Rare real words look fake on purpose. Trust your gut, then learn the word.',
    ],
    scoring: ['Each round is an equal share of 1000: 70% for the right call, up to 30% for speed.', 'Zen mode: full marks for every correct call, no clock.'],
    hint: 'Eliminate: strike out one wrong answer (−30% of that round). Not on Real or fake.',
    keys: 'Keys 1 · 2 · 3 pick · H for a hint',
  },
  tangle: {
    id: 'tangle',
    name: 'Tangle',
    tagline: 'Words woven together. Pull a thread.',
    emoji: '🧶',
    hue: 35,
    skills: { pattern: 0.7, vocab: 0.3 },
    rules: [
      'Words from the same category have been woven together. Each keeps its letters in order.',
      'Tap the letters of ONE word, then Pull. The leftovers must spell the other word. A wrong pull is a miss.',
      'Lengths are only shown early in the week. From Wednesday the last tangle hides its category, and from Friday it is a triple knot of three words.',
    ],
    scoring: ['About 333 per tangle.', 'Wrong pulls cost 10% of that tangle, each revealed letter 25%.'],
    hint: 'Reveal: lights up the next letter of a thread (−25% of that tangle).',
    keys: 'Type letters to select · Enter to pull · Backspace to drop · ? for a hint',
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
      'Both rules change every day, from hot-or-cold to ancient-or-modern. They swap mid-round: early in the week you get a warning, by the weekend you don\'t.',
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
    hue: 162,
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
    hue: 2,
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
    hue: 105,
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
  tally: {
    id: 'tally',
    name: 'Tally',
    tagline: 'Keep a running total in your head.',
    emoji: '🧮',
    hue: 224,
    family: 'numbers',
    skills: { numbers: 0.6, memory: 0.4 },
    rules: [
      'A starting number appears, then steps flash past one at a time: + 7, × 2, − 5, ÷ 3...',
      'Keep the running total in your head. Each step vanishes when the next arrives.',
      'Type the final total. Four rounds, each a little longer. Whole numbers all the way.',
    ],
    scoring: ['250 per exact total.', 'Each replay costs 40% of that round.'],
    hint: 'Replay: watch the steps again (−40% of that round).',
    keys: 'Type digits · Enter to submit · R to replay',
  },
  ledger: {
    id: 'ledger',
    name: 'Ledger',
    tagline: 'Every letter has a price.',
    emoji: '🧾',
    hue: 135,
    family: 'numbers',
    skills: { numbers: 0.5, pattern: 0.5 },
    rules: [
      'Each letter has a secret value from 1 to 9. A word is worth the sum of its letters.',
      'From the words you can see, work out what the new word is worth. You never need every letter\'s value: look for words that share letters.',
      'RAT = 12 and TAN = 15? Then ANT is 15 too (same letters as TAN). Later in the week you\'ll need sums and differences.',
    ],
    scoring: ['About 333 per ledger, half on a second try.', 'Each revealed letter value costs 25%.'],
    hint: 'Reveal one letter\'s value (−25% of that ledger).',
    keys: 'Type digits · Enter to submit · H for a hint',
  },
  sequel: {
    id: 'sequel',
    name: 'Sequel',
    tagline: 'What comes next?',
    emoji: '🔢',
    hue: 330,
    family: 'numbers',
    skills: { pattern: 0.6, numbers: 0.4 },
    rules: [
      'Six numbers follow a hidden rule. Type the seventh.',
      'Rules range from steady steps to steps that grow, double or take turns.',
      'Every sequence has exactly one sensible answer: we check it against every rule family we know.',
    ],
    scoring: ['200 per sequence.', 'The step hint costs 35% of that sequence.'],
    hint: 'Steps: shows the gaps between the numbers (−35%).',
    keys: 'Type digits · Enter to submit · H for a hint',
  },
};

export const SKILL_META: Record<Skill, { name: string; short: string; blurb: string; practice: EventId[] }> = {
  vocab: { name: 'Vocabulary', short: 'Vocab', blurb: 'How many words you know, and how well.', practice: ['bluff', 'bridge'] },
  memory: { name: 'Working memory', short: 'Memory', blurb: 'Holding things in mind while you use them.', practice: ['flashback', 'tally', 'whittle'] },
  speed: { name: 'Processing speed', short: 'Speed', blurb: 'Quick, accurate decisions.', practice: ['switcheroo', 'bluff'] },
  flex: { name: 'Mental flexibility', short: 'Flex', blurb: 'Switching rules and seeing things fresh.', practice: ['switcheroo', 'whittle', 'doublets'] },
  pattern: { name: 'Pattern recognition', short: 'Pattern', blurb: 'Spotting structure in a jumble.', practice: ['tangle', 'sequel', 'stowaways'] },
  numbers: { name: 'Number sense', short: 'Numbers', blurb: 'Mental arithmetic and reasoning with numbers.', practice: ['tally', 'ledger', 'sequel'] },
};
