import { weekday } from './date';

/** Difficulty by weekday (0 = Sunday). Gentle Monday, brutal weekend. */
export const WEEKDAY_DIFFICULTY = [5.0, 1.0, 1.7, 2.4, 3.0, 3.6, 4.3];

export interface DifficultyLabel {
  name: string;
  emoji: string;
  blurb: string;
}

const LABELS: Array<[number, DifficultyLabel]> = [
  [1.3, { name: 'Gentle', emoji: '🌱', blurb: 'A warm-up lap. Coffee optional.' }],
  [2.0, { name: 'Steady', emoji: '🚶', blurb: 'Finding your stride.' }],
  [2.7, { name: 'Brisk', emoji: '🏃', blurb: 'Midweek tempo. Keep up.' }],
  [3.3, { name: 'Tricky', emoji: '🧗', blurb: 'The ground gets uneven.' }],
  [3.9, { name: 'Spicy', emoji: '🌶️', blurb: 'Bring water. And a thesaurus.' }],
  [4.6, { name: 'Fierce', emoji: '🔥', blurb: 'Saturday does not do warm-ups.' }],
  [9.9, { name: 'Brutal', emoji: '💀', blurb: 'Sunday. Legends only. (You are a legend.)' }],
];

export function difficultyFor(iso: string): number {
  return WEEKDAY_DIFFICULTY[weekday(iso)];
}

export function labelFor(d: number): DifficultyLabel {
  for (const [max, label] of LABELS) if (d <= max) return label;
  return LABELS[LABELS.length - 1][1];
}
