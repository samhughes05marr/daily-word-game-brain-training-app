/**
 * Rewards: XP, levels, titles, streaks (with freezes), badges, personal bests, themes.
 * Pure functions over a plain Progress object so every rule is unit-testable.
 * Design rule: motivate, never guilt-trip. Broken streaks are a "fresh start", not a loss.
 */
import { dayIndex } from './date';
import { emptySkills, updateSkills, type SkillMap } from './skills';
import { ALL_EVENTS, SKILLS, clamp, type EventId, type EventScore, type Medal, type Mode } from './types';

export interface EventRecord {
  id: EventId;
  points: number;
  medal: Medal;
  hints: number;
  accuracy: number;
  flags: string[];
}

export interface DayRecord {
  date: string;
  kind: 'daily' | 'archive';
  mode: Mode;
  difficulty: number;
  events: EventRecord[];
  total: number;
  perfect: boolean;
  completedAt: string; // ISO timestamp
  hour: number; // local hour of completion
}

export interface Progress {
  xp: number;
  streak: number;
  bestStreak: number;
  lastDaily: string | null;
  freezes: number;
  freezesUsed: number;
  badges: Record<string, string>;
  pbs: { day: number; golds: number; events: Partial<Record<EventId, number>> };
  dailiesDone: number;
  archiveDone: number;
  practiceDone: number;
  perfectDays: number;
  eventsPlayed: EventId[];
  skills: SkillMap;
  skillHistory: Array<{ date: string; skills: SkillMap }>;
  practiceLevel: Partial<Record<EventId, number>>;
  title: string | null;
}

export const MAX_FREEZES = 2;
export const FREEZE_EVERY = 7;
export const PERFECT_BONUS = 100;

export function newProgress(): Progress {
  return {
    xp: 0,
    streak: 0,
    bestStreak: 0,
    lastDaily: null,
    freezes: 0,
    freezesUsed: 0,
    badges: {},
    pbs: { day: 0, golds: 0, events: {} },
    dailiesDone: 0,
    archiveDone: 0,
    practiceDone: 0,
    perfectDays: 0,
    eventsPlayed: [],
    skills: emptySkills(),
    skillHistory: [],
    practiceLevel: {},
    title: null,
  };
}

// ------------------------------------------------------------------ levels & titles
/** XP needed to go from level L to L+1. */
export const xpToNext = (level: number) => 120 + 60 * (level - 1);

export function levelInfo(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  let rest = xp;
  while (rest >= xpToNext(level)) {
    rest -= xpToNext(level);
    level++;
  }
  return { level, into: rest, need: xpToNext(level) };
}

export interface Title {
  id: string;
  name: string;
  level?: number;
  badge?: string;
}

export const TITLES: Title[] = [
  { id: 'rookie', name: 'Letter Rookie', level: 1 },
  { id: 'jogger', name: 'Word Jogger', level: 3 },
  { id: 'sprinter', name: 'Syllable Sprinter', level: 5 },
  { id: 'athlete', name: 'Lexical Athlete', level: 8 },
  { id: 'gymnast', name: 'Grammar Gymnast', level: 12 },
  { id: 'varsity', name: 'Vocab Varsity', level: 16 },
  { id: 'rex', name: 'Thesaurus Rex', level: 20 },
  { id: 'pentathlete', name: 'Pun Pentathlete', level: 25 },
  { id: 'elite', name: 'Lexathlete Elite', level: 30 },
  { id: 'supreme', name: 'Sesquipedalian Supreme', level: 40 },
  { id: 'unbluffable', name: 'The Unbluffable', badge: 'bluff-buster' },
  { id: 'lureproof', name: 'Lure-Proof', badge: 'lure-proof' },
  { id: 'perfectionist', name: 'Perfectionist', badge: 'perfect-day' },
  { id: 'carver', name: 'Master Carver', badge: 'whittler' },
  { id: 'unflappable', name: 'Unflappable', badge: 'unflappable' },
];

export function unlockedTitles(p: Progress): Title[] {
  const { level } = levelInfo(p.xp);
  return TITLES.filter((t) => (t.level !== undefined ? level >= t.level : !!p.badges[t.badge!]));
}

export function currentTitle(p: Progress): Title {
  const unlocked = unlockedTitles(p);
  const chosen = unlocked.find((t) => t.id === p.title);
  if (chosen) return chosen;
  return unlocked.filter((t) => t.level !== undefined).pop() ?? TITLES[0];
}

// ------------------------------------------------------------------ themes
export interface ThemeDef {
  id: string;
  name: string;
  dark: boolean;
  unlock: { level?: number; badge?: string };
  blurb: string;
}

export const THEMES: ThemeDef[] = [
  { id: 'paper', name: 'Paper', dark: false, unlock: {}, blurb: 'Clean daylight. The classic.' },
  { id: 'ink', name: 'Ink', dark: true, unlock: {}, blurb: 'Soft charcoal for pre-dawn word nerds.' },
  { id: 'midnight', name: 'Midnight', dark: true, unlock: { level: 3 }, blurb: 'Deep blue, cool light. Reach level 3.' },
  { id: 'grass', name: 'Grass Court', dark: false, unlock: { level: 6 }, blurb: 'Crisp whites, green lawn. Reach level 6.' },
  { id: 'sunrise', name: 'Sunrise', dark: false, unlock: { badge: 'week-warrior' }, blurb: 'Peach and plum. Earn Week Warrior.' },
  { id: 'graphite', name: 'Graphite', dark: false, unlock: { badge: 'perfect-day' }, blurb: 'Pencil on paper. Earn Perfect Day.' },
  { id: 'neon', name: 'Neon Arcade', dark: true, unlock: { level: 10 }, blurb: 'Insert coin. Reach level 10.' },
];

export function themeUnlocked(p: Progress, t: ThemeDef): boolean {
  if (t.unlock.level && levelInfo(p.xp).level < t.unlock.level) return false;
  if (t.unlock.badge && !p.badges[t.unlock.badge]) return false;
  return true;
}

// ------------------------------------------------------------------ badges
export interface BadgeCtx {
  p: Progress;
  record?: DayRecord;
  flags: string[];
  streakEvent?: StreakEvent;
}

export interface BadgeDef {
  id: string;
  name: string;
  icon: string;
  desc: string;
  check: (c: BadgeCtx) => boolean;
}

const medals = (r?: DayRecord) => (r ? r.events.filter((e) => e.medal !== 'none').length : 0);
const golds = (r?: DayRecord) => (r ? r.events.filter((e) => e.medal === 'gold').length : 0);

export const BADGES: BadgeDef[] = [
  { id: 'first-lap', name: 'First Lap', icon: '🏁', desc: 'Finish your first daily.', check: (c) => c.p.dailiesDone >= 1 },
  { id: 'hat-trick', name: 'Hat-Trick', icon: '🎩', desc: 'A 3-day streak.', check: (c) => c.p.streak >= 3 },
  { id: 'week-warrior', name: 'Week Warrior', icon: '📅', desc: 'A 7-day streak. Unlocks the Sunrise theme.', check: (c) => c.p.streak >= 7 },
  { id: 'fortnight', name: 'Fortnightly', icon: '🌗', desc: 'A 14-day streak.', check: (c) => c.p.streak >= 14 },
  { id: 'iron-lexicon', name: 'Iron Lexicon', icon: '🏛️', desc: 'A 30-day streak.', check: (c) => c.p.streak >= 30 },
  { id: 'golden-hour', name: 'Golden Hour', icon: '🌟', desc: 'Three golds in one day.', check: (c) => golds(c.record) >= 3 },
  { id: 'perfect-day', name: 'Perfect Day', icon: '💎', desc: 'Gold in every event of a day. Unlocks Graphite.', check: (c) => !!c.record?.perfect },
  { id: 'brutal-survivor', name: 'Brutal Survivor', icon: '💀', desc: 'Four medals on a Brutal Sunday.', check: (c) => !!c.record && c.record.difficulty >= 4.9 && medals(c.record) >= 4 },
  { id: 'hintless', name: 'No Peeking', icon: '🙈', desc: 'A whole daily without a single hint.', check: (c) => !!c.record && c.record.events.every((e) => e.hints === 0) },
  { id: 'bluff-buster', name: 'Bluff Buster', icon: '🕵️', desc: 'A flawless Bluff, whatever the format.', check: (c) => c.flags.includes('bluff-perfect') },
  { id: 'lure-proof', name: 'Lure-Proof', icon: '🧲', desc: 'A flawless Flashback: every word, no false alarms.', check: (c) => c.flags.includes('flash-perfect') },
  { id: 'unflappable', name: 'Unflappable', icon: '🔀', desc: 'Sort every Switcheroo card correctly.', check: (c) => c.flags.includes('switch-perfect') },
  { id: 'untangler', name: 'Untangler', icon: '🧶', desc: 'All three tangles, no misses, no hints.', check: (c) => c.flags.includes('tangle-clean') },
  { id: 'whittler', name: 'Whittler', icon: '✂️', desc: 'Whittle all the way down to par.', check: (c) => c.flags.includes('whittle-par') },
  { id: 'overachiever', name: 'Overachiever', icon: '🎯', desc: 'Beat Whittle par with a rarer word.', check: (c) => c.flags.includes('whittle-under-par') },
  { id: 'under-par', name: 'Carroll\'s Pride', icon: '🪜', desc: 'Solve Doublets at par without hints.', check: (c) => c.flags.includes('doublets-par') },
  { id: 'bridge-builder', name: 'Bridge Builder', icon: '🌉', desc: 'Build all five bridges without hints.', check: (c) => c.flags.includes('bridge-clean') },
  { id: 'abacus', name: 'Mental Abacus', icon: '🧮', desc: 'Every Tally total exact, no replays.', check: (c) => c.flags.includes('tally-perfect') },
  { id: 'bookkeeper', name: 'Bookkeeper', icon: '🧾', desc: 'Balance every Ledger first time, no hints.', check: (c) => c.flags.includes('ledger-clean') },
  { id: 'oracle', name: 'Oracle', icon: '🔮', desc: 'Crack every Sequel without a hint.', check: (c) => c.flags.includes('sequel-perfect') },
  { id: 'stowaway-spotter', name: 'Customs Officer', icon: '🔦', desc: 'Catch all six stowaways without hints.', check: (c) => c.flags.includes('stow-clean') },
  { id: 'early-bird', name: 'Early Bird', icon: '🐦', desc: 'Finish a daily before 7am.', check: (c) => !!c.record && c.record.kind === 'daily' && c.record.hour < 7 },
  { id: 'night-owl', name: 'Night Owl', icon: '🦉', desc: 'Finish a daily after 11pm.', check: (c) => !!c.record && c.record.kind === 'daily' && c.record.hour >= 23 },
  { id: 'archivist', name: 'Archivist', icon: '🗄️', desc: 'Complete five days from the archive.', check: (c) => c.p.archiveDone >= 5 },
  { id: 'gym-rat', name: 'Gym Regular', icon: '🏋️', desc: 'Twenty-five practice rounds.', check: (c) => c.p.practiceDone >= 25 },
  { id: 'decathlete', name: 'All-Rounder', icon: '🎽', desc: 'Play every event type at least once.', check: (c) => ALL_EVENTS.every((e) => c.p.eventsPlayed.includes(e)) },
  { id: 'polymath', name: 'Polymath', icon: '🎓', desc: 'Every skill at 60 or above, after a week of play.', check: (c) => c.p.dailiesDone + c.p.archiveDone >= 7 && SKILLS.every((s) => (c.p.skills[s] ?? 0) >= 60) },
  { id: 'zen-master', name: 'Zen Master', icon: '🍵', desc: 'Finish a daily in Zen mode.', check: (c) => !!c.record && c.record.kind === 'daily' && c.record.mode === 'zen' },
  { id: 'speed-demon', name: 'Speed Demon', icon: '⏱️', desc: 'Four golds in a Timed daily.', check: (c) => !!c.record && c.record.mode === 'timed' && golds(c.record) >= 4 },
  { id: 'fresh-start', name: 'Fresh Start', icon: '🌅', desc: 'Come back after a break. Welcome back!', check: (c) => c.streakEvent === 'fresh-start' },
  { id: 'level-10', name: 'Double Digits', icon: '🔟', desc: 'Reach level 10.', check: (c) => levelInfo(c.p.xp).level >= 10 },
];

function awardBadges(c: BadgeCtx, today: string): string[] {
  const out: string[] = [];
  for (const b of BADGES) {
    if (c.p.badges[b.id]) continue;
    if (b.check(c)) {
      c.p.badges[b.id] = today;
      out.push(b.id);
    }
  }
  return out;
}

// ------------------------------------------------------------------ streaks
export type StreakEvent = 'started' | 'continued' | 'freeze-used' | 'fresh-start' | 'same-day' | 'archive';

/** The streak as it stands today (freezes protect missed days; nothing is deducted until you play). */
export function liveStreak(p: Progress, today: string): { streak: number; atRisk: boolean; freezesNeeded: number } {
  if (!p.lastDaily) return { streak: 0, atRisk: false, freezesNeeded: 0 };
  const gap = dayIndex(today) - dayIndex(p.lastDaily) - 1;
  if (gap <= 0) return { streak: p.streak, atRisk: false, freezesNeeded: 0 };
  if (gap <= p.freezes) return { streak: p.streak, atRisk: true, freezesNeeded: gap };
  return { streak: 0, atRisk: false, freezesNeeded: 0 };
}

export interface DayOutcome {
  progress: Progress;
  xp: { base: number; perfect: number; streak: number; total: number };
  streakEvent: StreakEvent;
  freezeEarned: boolean;
  freezesSpent: number;
  newBadges: string[];
  newPbs: string[];
  levelUp: { from: number; to: number } | null;
}

/** Clone-and-update when a full day (daily or archive) is completed. */
export function completeDay(prev: Progress, record: DayRecord, scores: Array<{ id: EventId; score: EventScore }>, today: string): DayOutcome {
  const p: Progress = structuredClone(prev);
  const fromLevel = levelInfo(p.xp).level;
  let streakEvent: StreakEvent = 'archive';
  let freezeEarned = false;
  let freezesSpent = 0;

  if (record.kind === 'daily') {
    p.dailiesDone++;
    if (!p.lastDaily) {
      p.streak = 1;
      streakEvent = 'started';
    } else {
      const gap = dayIndex(record.date) - dayIndex(p.lastDaily) - 1;
      if (gap < 0) streakEvent = 'same-day';
      else if (gap === 0) {
        p.streak++;
        streakEvent = 'continued';
      } else if (gap <= p.freezes) {
        p.freezes -= gap;
        p.freezesUsed += gap;
        freezesSpent = gap;
        p.streak++;
        streakEvent = 'freeze-used';
      } else {
        p.streak = 1;
        streakEvent = 'fresh-start';
      }
    }
    if (streakEvent !== 'same-day') {
      p.lastDaily = record.date;
      if (p.streak > 0 && p.streak % FREEZE_EVERY === 0 && p.freezes < MAX_FREEZES) {
        p.freezes++;
        freezeEarned = true;
      }
    }
    p.bestStreak = Math.max(p.bestStreak, p.streak);
  } else {
    p.archiveDone++;
  }

  // XP
  const base = Math.round(record.total / (record.kind === 'daily' ? 20 : 30));
  const perfect = record.perfect ? PERFECT_BONUS : 0;
  const streakXp = record.kind === 'daily' && streakEvent !== 'same-day' ? Math.min(p.streak, 10) * 5 : 0;
  const total = base + perfect + streakXp;
  p.xp += total;
  if (record.perfect) p.perfectDays++;

  // personal bests
  const newPbs: string[] = [];
  if (record.total > p.pbs.day) {
    if (p.pbs.day > 0) newPbs.push('day');
    p.pbs.day = record.total;
  }
  const g = golds(record);
  if (g > p.pbs.golds) p.pbs.golds = g;
  for (const e of record.events) {
    const best = p.pbs.events[e.id] ?? 0;
    if (e.points > best) {
      if (best > 0) newPbs.push(e.id);
      p.pbs.events[e.id] = e.points;
    }
    if (!p.eventsPlayed.includes(e.id)) p.eventsPlayed.push(e.id);
  }

  // skills
  for (const { id, score } of scores) {
    if (record.mode === 'zen') {
      const { speed: _drop, ...rest } = score.skillPerf;
      p.skills = updateSkills(p.skills, id, { ...score, skillPerf: rest }, record.difficulty);
    } else p.skills = updateSkills(p.skills, id, score, record.difficulty);
  }
  pushSkillHistory(p, today);

  const flags = scores.flatMap((s) => s.score.flags);
  const newBadges = awardBadges({ p, record, flags, streakEvent }, today);
  const toLevel = levelInfo(p.xp).level;
  return {
    progress: p,
    xp: { base, perfect, streak: streakXp, total },
    streakEvent,
    freezeEarned,
    freezesSpent,
    newBadges,
    newPbs,
    levelUp: toLevel > fromLevel ? { from: fromLevel, to: toLevel } : null,
  };
}

export function pushSkillHistory(p: Progress, date: string) {
  const last = p.skillHistory[p.skillHistory.length - 1];
  if (last && last.date === date) last.skills = { ...p.skills };
  else p.skillHistory.push({ date, skills: { ...p.skills } });
  if (p.skillHistory.length > 400) p.skillHistory.splice(0, p.skillHistory.length - 400);
}

// ------------------------------------------------------------------ practice
export const PRACTICE_START = 1.5;

export function nextPracticeLevel(level: number, points: number): number {
  let delta: number;
  if (points >= 850) delta = 0.35;
  else if (points >= 650) delta = 0.15;
  else if (points >= 400) delta = -0.05;
  else delta = -0.35;
  return Math.round(clamp(level + delta, 1, 5) * 100) / 100;
}

export interface PracticeOutcome {
  progress: Progress;
  xp: number;
  level: { from: number; to: number };
  newBadges: string[];
  levelUp: { from: number; to: number } | null;
}

export function completePractice(prev: Progress, id: EventId, score: EventScore, d: number, mode: Mode, today: string): PracticeOutcome {
  const p: Progress = structuredClone(prev);
  const fromLevel = levelInfo(p.xp).level;
  const from = p.practiceLevel[id] ?? PRACTICE_START;
  const to = nextPracticeLevel(from, score.points);
  p.practiceLevel[id] = to;
  p.practiceDone++;
  const xp = Math.round(score.points / 40);
  p.xp += xp;
  if (!p.eventsPlayed.includes(id)) p.eventsPlayed.push(id);
  const s = mode === 'zen' ? { ...score, skillPerf: { ...score.skillPerf, speed: undefined } } : score;
  if (mode === 'zen') delete s.skillPerf.speed;
  p.skills = updateSkills(p.skills, id, s, d, 0.2);
  pushSkillHistory(p, today);
  const newBadges = awardBadges({ p, flags: score.flags }, today);
  const toLevel = levelInfo(p.xp).level;
  return { progress: p, xp, level: { from, to }, newBadges, levelUp: toLevel > fromLevel ? { from: fromLevel, to: toLevel } : null };
}
