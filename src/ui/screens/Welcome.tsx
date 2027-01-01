import { useState } from 'preact/hooks';
import { EVENTS } from '../../engine/events';
import { CORE_EVENTS, NUMBER_EVENTS, WILDCARDS } from '../../engine/types';
import { updateSettings } from '../../state/store';
import { EventGlyph } from '../components/EventGlyph';
import { Icon } from '../components/Icon';
import { navigate } from '../router';

const SLIDES = [
  {
    title: 'Seven events. Ten minutes.',
    body: 'Every day: five word events, a numbers event and a wildcard. Spot fake words, untangle threads, sort at speed, remember lists, whittle words down, then crunch some numbers.',
    art: 'events',
  },
  {
    title: 'Gentle Monday. Brutal Sunday.',
    body: 'Difficulty climbs through the week. Everyone on Earth gets the same puzzles each day, generated on your device. No servers, no accounts.',
    art: 'week',
  },
  {
    title: 'Train six skills.',
    body: 'Vocabulary, memory, speed, flexibility, pattern-spotting and number sense. Lexathlon tracks each one and points you at your weakest. Streaks come with freezes, because life happens.',
    art: 'skills',
  },
];

export function WelcomeScreen() {
  const [i, setI] = useState(0);
  const s = SLIDES[i];
  const done = () => {
    updateSettings({ onboarded: true });
    navigate('/', { replace: true });
  };
  return (
    <div class="welcome">
      <main id="main" class="welcome-inner">
        <p class="wordmark wordmark-l" role="img" aria-label="Lexathlon">
          Lexathlon
        </p>
        <div class="welcome-art" aria-hidden="true">
          {s.art === 'events' && (
            <div class="welcome-glyphs">
              {[...CORE_EVENTS, NUMBER_EVENTS[0], WILDCARDS[0]].map((id, k) => (
                <span style={{ '--d': `${k * 70}ms` }}>
                  <EventGlyph id={id} size={52} />
                </span>
              ))}
            </div>
          )}
          {s.art === 'week' && (
            <div class="welcome-week">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, k) => (
                <span class="welcome-bar" style={{ '--h': `${22 + k * 12}px`, '--d': `${k * 60}ms`, '--i': k }}>
                  <span>{d}</span>
                </span>
              ))}
            </div>
          )}
          {s.art === 'skills' && (
            <svg viewBox="0 0 120 120" width="150" class="welcome-radar">
              <polygon points="60,10 103.3,35 103.3,85 60,110 16.7,85 16.7,35" class="radar-ring is-outer" />
              <polygon points="60,28 92,42 88,80 60,96 30,78 26,46" class="radar-area" />
            </svg>
          )}
        </div>
        <h1 class="welcome-title" key={i}>
          {s.title}
        </h1>
        <p class="welcome-body">{s.body}</p>
        <div class="welcome-dots" role="img" aria-label={`Step ${i + 1} of ${SLIDES.length}`}>
          {SLIDES.map((_, k) => (
            <span class={`dot ${k === i ? 'is-current' : ''}`} />
          ))}
        </div>
        <div class="row-gap">
          {i < SLIDES.length - 1 ? (
            <>
              <button class="btn btn-link" onClick={done}>
                Skip
              </button>
              <button class="btn btn-primary btn-big" onClick={() => setI(i + 1)} autoFocus>
                Next <Icon name="next" size={18} />
              </button>
            </>
          ) : (
            <button class="btn btn-primary btn-big" onClick={done} autoFocus>
              Lace up <Icon name="next" size={18} />
            </button>
          )}
        </div>
        <p class="muted small">
          Numbers rotate: {NUMBER_EVENTS.map((w) => EVENTS[w].name).join(', ')}. Wildcards rotate: {WILDCARDS.map((w) => EVENTS[w].name).join(', ')}.
        </p>
      </main>
    </div>
  );
}
