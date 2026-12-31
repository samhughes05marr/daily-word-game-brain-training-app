import { EVENTS, SKILL_META } from '../../engine/events';
import { PRACTICE_START } from '../../engine/progress';
import { clearWeakest } from '../../engine/skills';
import { ALL_EVENTS, SKILLS, type Skill } from '../../engine/types';
import { useStore } from '../../state/store';
import { Screen } from '../components/common';
import { EventGlyph } from '../components/EventGlyph';
import { Icon } from '../components/Icon';

export function PracticeScreen({ skill: forced }: { skill?: string | null }) {
  const progress = useStore((s) => s.progress);
  const weak = (forced && (SKILLS as readonly string[]).includes(forced) ? (forced as Skill) : null) ?? clearWeakest(progress.skills);
  const recommended = weak ? SKILL_META[weak].practice : [];

  return (
    <Screen title="Practice" class="practice">
      <p class="lede">
        Unlimited rounds of any event. The difficulty adapts to you: win and it climbs, stumble and it eases off. Practice earns XP and trains skills but never
        touches your streak.
      </p>
      {weak && (
        <section class="card focus-card" aria-labelledby="focus-h">
          <p class="eyebrow">
            <Icon name="target" size={16} /> {forced ? 'Targeted training' : 'Your weakest skill'}
          </p>
          <h2 id="focus-h" class="focus-title">{SKILL_META[weak].name}</h2>
          <p class="muted">{SKILL_META[weak].blurb}</p>
          <div class="focus-events">
            {recommended.map((id) => (
              <a class="btn btn-ev" style={{ '--hue': EVENTS[id].hue }} href={`#/practice/${id}`}>
                <EventGlyph id={id} size={24} /> {EVENTS[id].name}
              </a>
            ))}
          </div>
        </section>
      )}
      <h2 class="section-title">All events</h2>
      <ul class="practice-grid">
        {ALL_EVENTS.map((id) => {
          const ev = EVENTS[id];
          const lv = progress.practiceLevel[id] ?? PRACTICE_START;
          return (
            <li>
              <a class="practice-tile" href={`#/practice/${id}`} style={{ '--hue': ev.hue }}>
                <EventGlyph id={id} size={40} />
                <span class="practice-name">{ev.name}</span>
                <span class="practice-tag">{ev.tagline}</span>
                <span class="practice-level-chip" role="img" aria-label={`Practice level ${lv.toFixed(1)} of 5`}>
                  <span class="lv-dots" aria-hidden="true">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <span class={`lv-dot ${lv >= n - 0.5 ? 'is-on' : ''}`} />
                    ))}
                  </span>
                  Lv {lv.toFixed(1)}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </Screen>
  );
}
