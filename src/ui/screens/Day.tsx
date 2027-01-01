import { useMemo } from 'preact/hooks';
import { prettyDate, puzzleNumber, todayISO, WEEKDAY_NAMES, weekday } from '../../engine/date';
import { labelFor, WEEKDAY_DIFFICULTY } from '../../engine/difficulty';
import { EVENTS, SKILL_META } from '../../engine/events';
import { currentTitle, levelInfo, liveStreak, MAX_FREEZES } from '../../engine/progress';
import { clearWeakest } from '../../engine/skills';
import { cardInsights, countWord, rowDelta } from '../../engine/insights';
import { BLUFF_FORMAT_META } from '../../engine/puzzles/bluff';
import type { DayEvent } from '../../engine/daily';
import type { Mode } from '../../engine/types';
import { getDay } from '../../state/data';
import { updateSettings, useStore } from '../../state/store';
import { MedalDisc, Meter, Screen } from '../components/common';
import { EventGlyph } from '../components/EventGlyph';
import { Icon } from '../components/Icon';
import { navigate } from '../router';

const MODES: Array<{ id: Mode; name: string; icon: string; blurb: string }> = [
  { id: 'standard', name: 'Standard', icon: 'play', blurb: 'Clocks only where the event needs one.' },
  { id: 'timed', name: 'Timed', icon: 'clock', blurb: 'Speed bonuses everywhere. For the twitchy.' },
  { id: 'zen', name: 'Zen', icon: 'zen', blurb: 'No clocks at all. Speed is not tracked.' },
];

/** Today's twist on an event, so the card itself shows that no two days are the same. */
function eventLine(e: DayEvent): string {
  const p = e.puzzle;
  if (p.kind === 'bluff' && p.format) return `${BLUFF_FORMAT_META[p.format].name}: ${BLUFF_FORMAT_META[p.format].blurb.split('.')[0].toLowerCase()}.`;
  if (p.kind === 'switcheroo' && p.setId) return `${p.meaning.question} ${p.spelling.question}`;
  if (p.kind === 'tangle' && p.items.some((it) => it.c)) return 'Three tangles, the last a triple knot.';
  return EVENTS[e.id].tagline;
}

function WeekStrip({ date }: { date: string }) {
  const wd = weekday(date);
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <div class="weekstrip" role="img" aria-label={`Difficulty rises through the week. Today is ${labelFor(WEEKDAY_DIFFICULTY[wd]).name}.`}>
      {order.map((d) => (
        <span class={`weekstrip-bar ${d === wd ? 'is-today' : ''}`} style={{ '--h': `${18 + WEEKDAY_DIFFICULTY[d] * 7}px` }} title={`${WEEKDAY_NAMES[d]}: ${labelFor(WEEKDAY_DIFFICULTY[d]).name}`}>
          <span class="weekstrip-day" aria-hidden="true">
            {WEEKDAY_NAMES[d][0]}
          </span>
        </span>
      ))}
    </div>
  );
}

export function DayScreen({ date }: { date: string }) {
  const today = todayISO();
  const isToday = date === today;
  const day = useMemo(() => getDay(date), [date]);
  const play = useStore((s) => s.days[date]);
  const progress = useStore((s) => s.progress);
  const settings = useStore((s) => s.settings);
  const label = labelFor(day.difficulty);
  const doneCount = day.events.filter((e) => play?.results[e.id]).length;
  const total = day.events.length;
  const k = countWord(total);
  const nextEv = day.events.find((e) => !play?.results[e.id]);
  const streak = liveStreak(progress, today);
  const lvl = levelInfo(progress.xp);
  const weak = clearWeakest(progress.skills);
  const mode = play?.mode ?? settings.mode;
  const started = !!play;
  const hist = useStore((s) => s);
  const notes = useMemo(() => (play?.record ? [] : cardInsights(hist, date, day.events.map((e) => e.id))), [hist.days, date]);

  const cta = play?.record
    ? { text: 'See the day', go: `/summary/${date}` }
    : nextEv
      ? { text: doneCount ? `Continue · ${doneCount}/${total} done` : isToday ? `Start today’s ${k}` : 'Play this day', go: `/play/${date}/${nextEv.id}` }
      : null;

  return (
    <Screen
      title={isToday ? <span class="wordmark">Lexathlon</span> : `#${puzzleNumber(date)}`}
      back={isToday ? undefined : '/archive'}
      backLabel="Back to the archive"
      actions={
        <button class="icon-btn" onClick={() => navigate('/settings')} aria-label="Settings">
          <Icon name="settings" />
        </button>
      }
      class="day"
    >
      <section class="hero" data-wd={weekday(date)} aria-labelledby="hero-h">
        <div class="hero-top">
          <div>
            <p class="hero-meta">
              No. {puzzleNumber(date)} · {isToday ? new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : prettyDate(date)}
            </p>
            <h2 id="hero-h" class="hero-label">
              {label.name}
            </h2>
            <p class="hero-blurb">{label.blurb}</p>
          </div>
          <WeekStrip date={date} />
        </div>
        {isToday && (
          <div class="hero-stats">
            <div class="stat" title={streak.atRisk ? 'Your streak freeze is covering a missed day' : undefined}>
              <span class="stat-num tabular">{streak.streak}</span>
              <span class="stat-label">
                <Icon name="flame" size={14} /> day streak
              </span>
            </div>
            <div class="stat" role="img" aria-label={`${progress.freezes} of ${MAX_FREEZES} streak freezes`}>
              <span class="stat-num tabular">
                {progress.freezes}
                <span class="stat-of">/{MAX_FREEZES}</span>
              </span>
              <span class="stat-label">
                <Icon name="freeze" size={14} /> freezes
              </span>
            </div>
            <div class="stat stat-level">
              <span class="stat-num tabular">
                <span class="stat-of">Lv</span> {lvl.level}
              </span>
              <span class="stat-label">{currentTitle(progress).name}</span>
              <Meter value={lvl.into} max={lvl.need} label={`Level ${lvl.level}: ${lvl.into} of ${lvl.need} XP`} />
            </div>
          </div>
        )}
        {isToday && streak.atRisk && (
          <p class="hero-note">
            <Icon name="freeze" size={16} /> A freeze is covering {streak.freezesNeeded === 1 ? 'yesterday' : `${streak.freezesNeeded} missed days`}. Play today and your streak carries on.
          </p>
        )}
      </section>

      {notes.length > 0 && (
        <section class="form-note" aria-label="From your history">
          <Icon name="trend" size={18} />
          <div>
            {notes.map((n) => (
              <p>{n}</p>
            ))}
          </div>
        </section>
      )}

      <h2 class="section-label">{isToday ? `Today’s ${k}` : `The ${k} events`}</h2>
      <ol class="event-list" aria-label={isToday ? `Today’s ${k} events` : `This day’s ${k} events`}>
        {day.events.map((e, i) => {
          const ev = EVENTS[e.id];
          const res = play?.results[e.id];
          const isNext = nextEv?.id === e.id;
          const delta = res ? rowDelta(hist, e.id, date, res.score.points) : null;
          return (
            <li>
              <a class={`event-row ${res ? 'is-done' : ''} ${isNext ? 'is-next' : ''}`} href={`#/play/${date}/${e.id}`} style={{ '--hue': ev.hue }}>
                <span class="event-num" aria-hidden="true">
                  {i + 1}
                </span>
                <EventGlyph id={e.id} />
                <span class="event-body">
                  <span class="event-name">
                    {ev.name}
                    {ev.wildcard && <span class="pill pill-ev">Wildcard</span>}
                    {ev.family === 'numbers' && <span class="pill pill-ev">Numbers</span>}
                  </span>
                  <span class="event-tag">{eventLine(e)}</span>
                </span>
                <span class="event-status">
                  {res ? (
                    <>
                      <span class="event-score">
                        <span class="tabular">{res.score.points}</span>
                        {delta && <span class={`event-delta is-${delta.dir}`}>{delta.text}</span>}
                      </span>
                      <MedalDisc medal={res.score.medal} size={24} />
                    </>
                  ) : isNext ? (
                    <span class="pill pill-accent">Up next</span>
                  ) : (
                    <Icon name="next" size={18} />
                  )}
                </span>
              </a>
            </li>
          );
        })}
      </ol>

      {cta && (
        <div class="after sticky-cta">
          <button class="btn btn-primary btn-big" onClick={() => navigate(cta.go)}>
            {cta.text} <Icon name="next" size={18} />
          </button>
        </div>
      )}

      {!started && (
        <section class="card mode-card" aria-labelledby="mode-h">
          <h2 id="mode-h" class="section-title">
            Mode for {isToday ? 'today' : 'this day'}
          </h2>
          <div class="segmented" role="radiogroup" aria-labelledby="mode-h">
            {MODES.map((m) => (
              <button role="radio" aria-checked={mode === m.id} class={`seg ${mode === m.id ? 'is-on' : ''}`} onClick={() => updateSettings({ mode: m.id })}>
                <Icon name={m.icon} size={16} /> {m.name}
              </button>
            ))}
          </div>
          <p class="muted small">{MODES.find((m) => m.id === mode)!.blurb} Locks in when you start.</p>
        </section>
      )}
      {started && !play?.record && (
        <p class="muted small center">
          Playing in {MODES.find((m) => m.id === mode)!.name} mode. {isToday ? 'Today’s' : 'This'} card is the same for everyone on the planet.
        </p>
      )}

      {isToday && weak && (
        <a class="card nudge" href={`#/practice?skill=${weak}`}>
          <Icon name="target" size={22} />
          <span>
            <b>Weakest skill: {SKILL_META[weak].name}.</b>
            <span class="muted"> Targeted practice: {SKILL_META[weak].practice.map((p) => EVENTS[p].name).join(', ')}.</span>
          </span>
          <Icon name="next" size={18} />
        </a>
      )}
    </Screen>
  );
}
