import { useEffect, useMemo, useState } from 'preact/hooks';
import { score, type Puzzle, type PuzzleResult } from '../../engine/daily';
import { prettyDate, todayISO } from '../../engine/date';
import { EVENTS, SKILL_META } from '../../engine/events';
import type { PracticeOutcome } from '../../engine/progress';
import { PRACTICE_START } from '../../engine/progress';
import { SKILLS, type EventId, type EventScore, type Mode } from '../../engine/types';
import { ensureDay, saveEventResult, savePractice } from '../../state/actions';
import { getDay, practicePuzzle, wordData } from '../../state/data';
import { getState, markRulesSeen, useStore } from '../../state/store';
import { eventInsight, eventPlays, type EventInsight } from '../../engine/insights';
import { EventInsightCard } from '../components/Insight';
import { CountUp, MedalDisc, Screen, Sheet, medalLabel, focusOnMount, useKeys } from '../components/common';
import { EventGlyph } from '../components/EventGlyph';
import { Icon } from '../components/Icon';
import { announce } from '../fx/announce';
import { confetti } from '../fx/confetti';
import { haptic } from '../fx/haptics';
import { sfx } from '../fx/sound';
import { GAMES } from '../games';
import { navigate } from '../router';
import { BadgeToast } from './Summary';

type Step = 'rules' | 'game' | 'result';

const MODE_LABEL: Record<Mode, string> = { standard: 'Standard', timed: 'Timed', zen: 'Zen' };

export function RulesCard({ id, onStart, practiceLevel }: { id: EventId; onStart?: () => void; practiceLevel?: number }) {
  const ev = EVENTS[id];
  // Enter starts (focus sits on the screen heading, so keyboard players needn't hunt for the button)
  useKeys(
    (e) => {
      if (!onStart || e.key !== 'Enter') return;
      if ((e.target as HTMLElement | null)?.closest?.('button, a, summary, [role="radio"]')) return;
      e.preventDefault();
      onStart();
    },
    [onStart],
  );
  return (
    <section class="rules card" style={{ '--hue': ev.hue }} aria-labelledby={`rules-${id}`}>
      <div class="rules-head">
        <EventGlyph id={id} size={56} />
        <div>
          <h2 id={`rules-${id}`} class="rules-name">
            {ev.name}
            {ev.wildcard && <span class="pill pill-ev">Wildcard</span>}
          </h2>
          <p class="rules-tag">{ev.tagline}</p>
        </div>
      </div>
      <ol class="rules-list">
        {ev.rules.map((r) => (
          <li>{r}</li>
        ))}
      </ol>
      <div class="rules-grid">
        <div>
          <h3>Scoring</h3>
          {ev.scoring.map((s) => (
            <p>{s}</p>
          ))}
          <p class="muted small">Gold 850 · Silver 650 · Bronze 400</p>
        </div>
        <div>
          <h3>Hint</h3>
          <p>{ev.hint}</p>
          <h3>Keys</h3>
          <p class="muted small">{ev.keys}</p>
        </div>
      </div>
      <p class="rules-skills">
        Trains{' '}
        {Object.entries(ev.skills)
          .sort((a, b) => b[1]! - a[1]!)
          .map(([s]) => SKILL_META[s as keyof typeof SKILL_META].name.toLowerCase())
          .join(' + ')}
        {practiceLevel !== undefined && <> · practice level {practiceLevel.toFixed(1)}</>}
      </p>
      {onStart && (
        <button class="btn btn-primary btn-big btn-ev" onClick={onStart} aria-keyshortcuts="Enter">
          <Icon name="play" size={18} /> Let's go
        </button>
      )}
    </section>
  );
}

function ScoreCard({ id, sc, children }: { id: EventId; sc: EventScore; children?: preact.ComponentChildren }) {
  const ev = EVENTS[id];
  const headline =
    sc.medal === 'gold' ? (sc.points >= 990 ? 'Flawless.' : 'Gold. Chef’s kiss.') : sc.medal === 'silver' ? 'Silver. Solid work.' : sc.medal === 'bronze' ? 'Bronze. On the podium!' : sc.points > 200 ? 'Warm-up lap.' : 'Tough one. It happens.';
  return (
    <section class="scorecard card" style={{ '--hue': ev.hue }} aria-live="polite">
      <MedalDisc medal={sc.medal} size={64} animate />
      <p class="scorecard-points">
        <CountUp to={sc.points} />
        <span class="scorecard-of"> / 1,000</span>
      </p>
      <p class="scorecard-head">{headline}</p>
      <p class="sr-only">
        {medalLabel(sc.medal)}, {sc.points} points.
      </p>
      <ul class="scorecard-lines">
        {sc.lines.map((l) => (
          <li>{l}</li>
        ))}
      </ul>
      {children}
    </section>
  );
}

function celebrate(sc: EventScore) {
  if (sc.medal === 'gold') {
    sfx.medal();
    haptic.medal();
    confetti({ count: 90, origin: { x: 0.5, y: 0.25 } });
  } else if (sc.medal !== 'none') {
    sfx.good();
    haptic.good();
  }
}

// ------------------------------------------------------------------ daily / archive event
export function PlayDayEvent({ date, id }: { date: string; id: EventId }) {
  const day = useMemo(() => getDay(date), [date]);
  const ev = day.events.find((e) => e.id === id);
  const saved = useStore((s) => s.days[date]);
  const settings = useStore((s) => s.settings);
  const seen = useStore((s) => s.seenRules.includes(id));
  const prior = saved?.results[id];
  const mode: Mode = saved?.mode ?? settings.mode;
  const [step, setStep] = useState<Step>(prior ? 'result' : seen && !settings.rulesEvery ? 'game' : 'rules');
  const [replay, setReplay] = useState<{ result: PuzzleResult; score: EventScore } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const isToday = date === todayISO();
  const home = isToday ? '/' : `/day/${date}`;

  useEffect(() => {
    if (step === 'game' && !prior) ensureDay(date, mode);
  }, [step]);

  if (!ev) {
    return (
      <Screen title="Not today" back={home}>
        <p class="center">That event isn't on this day's card.</p>
      </Screen>
    );
  }

  const puzzle = ev.puzzle as Puzzle;
  if (import.meta.env.DEV) (window as unknown as { __puzzle: unknown }).__puzzle = puzzle;
  const { Game, Review } = GAMES[id];

  const onDone = (result: PuzzleResult) => {
    const sc = score(puzzle, result, mode, wordData().lex);
    if (prior) {
      setReplay({ result, score: sc });
    } else {
      const finished = saveEventResult(day, id, result, sc);
      if (finished) {
        celebrate(sc);
        navigate(`/summary/${date}`, { replace: true });
        return;
      }
    }
    setStep('result');
    celebrate(sc);
    announce(`${EVENTS[id].name} done. ${sc.points} points, ${medalLabel(sc.medal)}.`, true);
  };

  const order = day.events.map((e) => e.id);
  const nextId = order.find((e) => !getState().days[date]?.results[e] && e !== id) ?? order.find((e) => !getState().days[date]?.results[e]);
  const shown = replay ?? prior ?? null;
  // replays compare against everything, the first play against everything before this day
  const insight = shown ? eventInsight(eventPlays(getState(), id, replay ? undefined : date), shown.score.points, day.difficulty, id) : null;

  return (
    <Screen
      title={
        <span class="title-ev">
          <EventGlyph id={id} size={28} /> {EVENTS[id].name}
        </span>
      }
      back={home}
      backLabel={isToday ? 'Back to today' : 'Back to this day'}
      hue={EVENTS[id].hue}
      actions={
        <span class="pill pill-quiet" title={`${MODE_LABEL[mode]} mode`}>
          {mode === 'timed' ? <Icon name="clock" size={16} /> : mode === 'zen' ? <Icon name="zen" size={16} /> : null}
          {MODE_LABEL[mode]}
        </span>
      }
      class="play"
    >
      {!isToday && <p class="archive-note">Archive · {prettyDate(date)}</p>}
      {step === 'rules' && (
        <RulesCard
          id={id}
          onStart={() => {
            markRulesSeen(id);
            setStep('game');
          }}
        />
      )}
      {step === 'game' && (
        <>
          <Game key={`${date}-${id}-${replay ? 'r' : 'p'}`} puzzle={puzzle} mode={mode} onDone={onDone} />
          <div class="leave">
            <button class="btn btn-link" onClick={() => setLeaving(true)}>
              Leave event
            </button>
            <button class="btn btn-link" onClick={() => setStep('rules')}>
              Rules
            </button>
          </div>
        </>
      )}
      {step === 'result' && shown && (
        <>
          <ScoreCard id={id} sc={shown.score}>
            {replay && <p class="pill pill-quiet">Replay: your first score stands</p>}
          </ScoreCard>
          {insight && <EventInsightCard insight={insight} />}
          <section class="card review">
            <h2 class="section-title">The answers</h2>
            <Review puzzle={puzzle} result={shown.result} />
          </section>
          <div class="after sticky-cta">
            {saved?.record ? (
              <button class="btn btn-primary btn-big" onClick={() => navigate(`/summary/${date}`)}>
                See the day <Icon name="next" size={18} />
              </button>
            ) : nextId ? (
              <button class="btn btn-primary btn-big" onClick={() => navigate(`/play/${date}/${nextId}`)} ref={focusOnMount}>
                Next: {EVENTS[nextId].name} <Icon name="next" size={18} />
              </button>
            ) : null}
          </div>
          <div class="after">
            <div class="row-gap">
              <button class="btn btn-ghost" onClick={() => navigate(home)}>
                {isToday ? 'Today’s card' : 'Day card'}
              </button>
              {prior && (
                <button
                  class="btn btn-ghost"
                  onClick={() => {
                    setReplay(null);
                    setStep('game');
                  }}
                >
                  Replay for fun
                </button>
              )}
            </div>
          </div>
        </>
      )}
      <Sheet open={leaving} title="Leave this event?" onClose={() => setLeaving(false)}>
        <p>Nothing is saved until you finish an event. You can come back and start it fresh any time today.</p>
        <div class="row-gap">
          <button class="btn btn-ghost" onClick={() => setLeaving(false)}>
            Keep playing
          </button>
          <button class="btn btn-primary" onClick={() => navigate(home)}>
            Leave
          </button>
        </div>
      </Sheet>
    </Screen>
  );
}

// ------------------------------------------------------------------ practice
export function PlayPractice({ id }: { id: EventId }) {
  const settings = useStore((s) => s.settings);
  const level = useStore((s) => s.progress.practiceLevel[id] ?? PRACTICE_START);
  const seen = useStore((s) => s.seenRules.includes(id));
  const [round, setRound] = useState(0);
  const [step, setStep] = useState<Step>(seen && !settings.rulesEvery ? 'game' : 'rules');
  const [played, setPlayed] = useState<{ puzzle: Puzzle; result: PuzzleResult; score: EventScore; outcome: PracticeOutcome; insight: EventInsight } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const mode = settings.mode;
  // a fresh seed for every round (practice is unlimited); difficulty follows your practice level
  const puzzle = useMemo(() => practicePuzzle(id, level, `${id}|${Date.now()}|${round}|${Math.random()}`), [id, round]);
  const { Game, Review } = GAMES[id];
  if (import.meta.env.DEV) (window as unknown as { __puzzle: unknown }).__puzzle = puzzle;

  const onDone = (result: PuzzleResult) => {
    const sc = score(puzzle, result, mode, wordData().lex);
    const insight = eventInsight(eventPlays(getState(), id), sc.points, puzzle.difficulty, id);
    const outcome = savePractice(id, sc, puzzle.difficulty, mode);
    setPlayed({ puzzle, result, score: sc, outcome, insight });
    setStep('result');
    celebrate(sc);
  };

  const again = () => {
    setPlayed(null);
    setRound(round + 1);
    setStep('game');
  };

  return (
    <Screen
      title={
        <span class="title-ev">
          <EventGlyph id={id} size={28} /> {EVENTS[id].name}
        </span>
      }
      back="/practice"
      backLabel="Back to practice"
      hue={EVENTS[id].hue}
      actions={<span class="pill pill-quiet">Lv {level.toFixed(1)}</span>}
      class="play"
    >
      <p class="archive-note">Practice · adaptive · unlimited</p>
      {step === 'rules' && (
        <RulesCard
          id={id}
          practiceLevel={level}
          onStart={() => {
            markRulesSeen(id);
            setStep('game');
          }}
        />
      )}
      {step === 'game' && (
        <>
          <Game key={`practice-${round}`} puzzle={puzzle} mode={mode} onDone={onDone} />
          <div class="leave">
            <button class="btn btn-link" onClick={() => setLeaving(true)}>
              Leave practice
            </button>
            <button class="btn btn-link" onClick={() => setStep('rules')}>
              Rules
            </button>
          </div>
        </>
      )}
      {step === 'result' && played && (
        <>
          <ScoreCard id={id} sc={played.score}>
            <p class="practice-level">
              Practice level {played.outcome.level.from.toFixed(2)} <Icon name="next" size={14} /> <b>{played.outcome.level.to.toFixed(2)}</b>
              <span class="muted">
                {' '}
                ·{' '}
                {played.outcome.level.to > played.outcome.level.from
                  ? 'turning it up'
                  : played.outcome.level.to < played.outcome.level.from
                    ? 'easing off a touch'
                    : 'holding steady'}{' '}
                · +{played.outcome.xp} XP
              </span>
            </p>
            {played.outcome.levelUp && <p class="pill pill-accent">Level up! You're now level {played.outcome.levelUp.to}</p>}
          </ScoreCard>
          <EventInsightCard insight={played.insight} />
          <BadgeToast ids={played.outcome.newBadges} />
          <section class="card review">
            <h2 class="section-title">The answers</h2>
            <Review puzzle={played.puzzle} result={played.result} />
          </section>
          <div class="after sticky-cta">
            <button class="btn btn-primary btn-big" onClick={again} ref={focusOnMount}>
              Again <Icon name="shuffle" size={18} />
            </button>
          </div>
          <div class="after">
            <button class="btn btn-ghost" onClick={() => navigate('/practice')}>
              Pick another event
            </button>
          </div>
        </>
      )}
      <Sheet open={leaving} title="Leave practice?" onClose={() => setLeaving(false)}>
        <p>This round won't count. No harm done.</p>
        <div class="row-gap">
          <button class="btn btn-ghost" onClick={() => setLeaving(false)}>
            Keep going
          </button>
          <button class="btn btn-primary" onClick={() => navigate('/practice')}>
            Leave
          </button>
        </div>
      </Sheet>
    </Screen>
  );
}

export const skillList = SKILLS;
