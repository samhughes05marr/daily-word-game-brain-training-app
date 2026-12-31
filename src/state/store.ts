/**
 * App state: settings, progress and day plays, persisted to localStorage (versioned).
 * A tiny observable store: no framework, components subscribe with useStore().
 */
import { useEffect, useState } from 'preact/hooks';
import type { PuzzleResult } from '../engine/daily';
import { newProgress, type DayOutcome, type DayRecord, type Progress } from '../engine/progress';
import type { SkillMap } from '../engine/skills';
import type { EventId, EventScore, Mode } from '../engine/types';
import { mergeSaves, stableJSON } from './merge';

export const STORAGE_KEY = 'lexathlon:v1';
export const SAVE_VERSION = 1;

export type ThemeChoice = 'auto' | string;

export interface Settings {
  theme: ThemeChoice;
  mode: Mode;
  sound: boolean;
  haptics: boolean;
  motion: 'system' | 'reduce' | 'full';
  palette: 'standard' | 'contrast';
  textSize: 'm' | 'l' | 'xl';
  /** show the rules card before every event, not just the first time */
  rulesEvery: boolean;
  onboarded: boolean;
}

export interface EventPlay {
  result: PuzzleResult;
  score: EventScore;
  /** when it was played (ISO); older saves lack it */
  at?: string;
}

/** One practice round, kept so feedback can compare against your own history. */
export interface PracticeEntry {
  at: string;
  id: EventId;
  points: number;
  d: number;
}

export interface DayPlay {
  date: string;
  kind: 'daily' | 'archive';
  mode: Mode;
  results: Partial<Record<EventId, EventPlay>>;
  startedAt: string;
  record?: DayRecord;
  outcome?: Omit<DayOutcome, 'progress'>;
  /** skill estimates just before and after this day was completed */
  skills?: { before: SkillMap; after: SkillMap };
}

export interface SaveState {
  v: number;
  settings: Settings;
  progress: Progress;
  days: Record<string, DayPlay>;
  seenRules: EventId[];
  /** practice history (capped) */
  log: PracticeEntry[];
  /** ms timestamps: last settings edit (newer wins across devices) and last full reset */
  settingsAt: number;
  resetAt: number;
}

export const defaultSettings = (): Settings => ({
  theme: 'auto',
  mode: 'standard',
  sound: false,
  haptics: true,
  motion: 'system',
  palette: 'standard',
  textSize: 'm',
  rulesEvery: false,
  onboarded: false,
});

export function freshState(): SaveState {
  return { v: SAVE_VERSION, settings: defaultSettings(), progress: newProgress(), days: {}, seenRules: [], log: [], settingsAt: 0, resetAt: 0 };
}

/** Accept older or partial saves: fill any missing field from the defaults. */
export function migrate(raw: unknown): SaveState {
  const base = freshState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<SaveState>;
  return {
    v: SAVE_VERSION,
    settings: { ...base.settings, ...(r.settings ?? {}) },
    progress: { ...base.progress, ...(r.progress ?? {}), pbs: { ...base.progress.pbs, ...(r.progress?.pbs ?? {}) }, skills: { ...base.progress.skills, ...(r.progress?.skills ?? {}) } },
    days: r.days && typeof r.days === 'object' ? r.days : {},
    seenRules: Array.isArray(r.seenRules) ? r.seenRules : [],
    log: Array.isArray(r.log) ? r.log : [],
    settingsAt: typeof r.settingsAt === 'number' ? r.settingsAt : 0,
    resetAt: typeof r.resetAt === 'number' ? r.resetAt : 0,
  };
}

function load(): SaveState {
  try {
    const txt = localStorage.getItem(STORAGE_KEY);
    return txt ? migrate(JSON.parse(txt)) : freshState();
  } catch {
    return freshState();
  }
}

// load() guards every storage access: sandboxed frames can throw on merely touching localStorage
let state: SaveState = load();
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let storageOk = true;

function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      storageOk = true;
    } catch {
      storageOk = false;
    }
  }, 60);
}

export function flush() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      storageOk = false;
    }
  }
}

export const storageHealthy = () => storageOk;

export function getState(): SaveState {
  return state;
}

export function setState(fn: (s: SaveState) => SaveState) {
  state = fn(state);
  persist();
  listeners.forEach((l) => l());
}

export function replaceState(next: SaveState) {
  state = migrate(next);
  flush();
  persist();
  listeners.forEach((l) => l());
}

/** Fold in a save from elsewhere (the cloud copy, another device). Never loses completed days. */
export function mergeIn(other: Partial<SaveState>) {
  const next = mergeSaves(state, migrate(other));
  if (stableJSON(next) === stableJSON(state)) return;
  state = next;
  persist();
  listeners.forEach((l) => l());
}

export function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useStore<T>(select: (s: SaveState) => T): T {
  const [value, setValue] = useState(() => select(state));
  useEffect(() => {
    const update = () => setValue(() => select(state));
    update();
    return subscribe(update);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return value;
}

export function updateSettings(patch: Partial<Settings>) {
  setState((s) => ({ ...s, settings: { ...s.settings, ...patch }, settingsAt: Date.now() }));
}

export function markRulesSeen(id: EventId) {
  setState((s) => (s.seenRules.includes(id) ? s : { ...s, seenRules: [...s.seenRules, id] }));
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
}
