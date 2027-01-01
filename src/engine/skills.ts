import { EVENTS } from './events';
import { SKILLS, clamp, type EventId, type EventScore, type Skill } from './types';

export type SkillMap = Record<Skill, number | null>;

export const emptySkills = (): SkillMap => ({ vocab: null, memory: null, speed: null, flex: null, pattern: null, numbers: null });

/** Fill skills a save predates (e.g. numbers) with null, so "unknown" is never undefined. */
export const withAllSkills = (m: Partial<SkillMap> | undefined): SkillMap => ({ ...emptySkills(), ...(m ?? {}) });

/**
 * Convert an event's per-skill performance (0..1) into skill samples (0..100), scaled by
 * difficulty: a perfect Monday is worth 60, a perfect Sunday 100.
 */
export function skillSamples(id: EventId, score: EventScore, d: number): Partial<Record<Skill, number>> {
  const out: Partial<Record<Skill, number>> = {};
  const weights = EVENTS[id].skills;
  for (const s of SKILLS) {
    const perf = score.skillPerf[s];
    if (perf === undefined || !(s in weights)) continue;
    out[s] = clamp(perf * (60 + 10 * (clamp(d, 1, 5) - 1)), 0, 100);
  }
  return out;
}

/**
 * Exponential moving average, weighted by how strongly the event exercises the skill.
 * Ceiling rule: a near-perfect run on an easy day can't drag down a higher estimate.
 */
export function updateSkills(prev: SkillMap, id: EventId, score: EventScore, d: number, alpha = 0.3): SkillMap {
  const next = { ...prev };
  const samples = skillSamples(id, score, d);
  const weights = EVENTS[id].skills;
  for (const s of SKILLS) {
    const sample = samples[s];
    if (sample === undefined) continue;
    const cur = next[s];
    const perf = score.skillPerf[s] ?? 0;
    if (cur === null) {
      next[s] = Math.round(sample * 10) / 10;
      continue;
    }
    if (perf >= 0.9 && sample < cur) continue;
    const a = alpha * (weights[s] ?? 0.5);
    next[s] = Math.round((cur + a * (sample - cur)) * 10) / 10;
  }
  return next;
}

export function weakestSkill(skills: SkillMap): Skill | null {
  const known = SKILLS.filter((s) => skills[s] !== null);
  if (known.length < 3) return null;
  return known.reduce((a, b) => ((skills[a] ?? 0) <= (skills[b] ?? 0) ? a : b));
}

/**
 * The weakest skill only when it is clearly behind (at least `margin` points below the strongest);
 * a level profile has no weakest skill worth nagging about.
 */
export function clearWeakest(skills: SkillMap, margin = 4): Skill | null {
  const weak = weakestSkill(skills);
  const strong = strongestSkill(skills);
  if (!weak || !strong) return null;
  return (skills[strong] ?? 0) - (skills[weak] ?? 0) >= margin ? weak : null;
}

export function strongestSkill(skills: SkillMap): Skill | null {
  const known = SKILLS.filter((s) => skills[s] !== null);
  if (known.length < 3) return null;
  return known.reduce((a, b) => ((skills[a] ?? 0) >= (skills[b] ?? 0) ? a : b));
}
