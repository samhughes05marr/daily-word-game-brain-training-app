import { useEffect, useRef, useState } from 'preact/hooks';
import { TALLY_REPLAY_COST, fmtOp, runTally, type TallyPuzzle, type TallyResult, type TallyRoundResult } from '../../engine/puzzles/tally';
import { Dots, focusOnMount, useKeys } from '../components/common';
import { Icon } from '../components/Icon';
import { announce } from '../fx/announce';
import { haptic } from '../fx/haptics';
import { sfx } from '../fx/sound';
import { Feedback, GameBar, HintButton, NumPad, type GameProps } from './shared';

type Phase = 'ready' | 'playing' | 'answer' | 'revealed';

export function TallyGame({ puzzle, mode, onDone }: GameProps<TallyPuzzle, TallyResult>) {
  const [k, setK] = useState(0);
  const [phase, setPhase] = useState<Phase>('ready');
  const [step, setStep] = useState(-1); // -1: the starting number
  const [value, setValue] = useState('');
  const [replays, setReplays] = useState(0);
  const [results, setResults] = useState<TallyRoundResult[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const answerAt = useRef(0);
  const r = puzzle.rounds[k];
  const zen = mode === 'zen';
  const pace = mode === 'timed' ? Math.round(puzzle.paceMs * 0.85) : puzzle.paceMs;

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clear, []);

  const showStep = (s: number) => {
    setStep(s);
    sfx.tap();
    announce(s < 0 ? `Start at ${r.start}` : fmtOp(r.ops[s]).replace('−', 'minus').replace('×', 'times').replace('÷', 'divided by'));
    if (zen) return;
    timer.current = setTimeout(() => (s + 1 < r.ops.length ? showStep(s + 1) : toAnswer()), pace);
  };

  const play = () => {
    clear();
    setPhase('playing');
    showStep(-1);
  };

  const toAnswer = () => {
    clear();
    setPhase('answer');
    answerAt.current = performance.now();
    announce('What is the total?');
  };

  const replay = () => {
    if (phase !== 'answer') return;
    setReplays(replays + 1);
    play();
  };

  const submit = (typed = value) => {
    if (phase !== 'answer' || !typed) return;
    const v = Number(typed);
    const res: TallyRoundResult = { value: v, replays, timeMs: Math.round(performance.now() - answerAt.current) };
    const all = [...results];
    all[k] = res;
    setResults(all);
    setPhase('revealed');
    if (v === r.answer) {
      sfx.good();
      haptic.good();
      announce(`Correct, ${r.answer}.`, true);
    } else {
      sfx.bad();
      haptic.bad();
      announce(`Not quite. The total was ${r.answer}.`, true);
    }
  };

  const next = () => {
    if (k + 1 >= puzzle.rounds.length) return onDone({ rounds: results });
    setValue('');
    setReplays(0);
    setStep(-1);
    setPhase('ready');
    setK(k + 1);
  };

  useKeys((e) => {
    const key = e.key.toLowerCase();
    if (phase === 'ready' && (key === 'enter' || key === ' ')) {
      e.preventDefault();
      play();
    } else if (phase === 'playing' && zen && (key === 'enter' || key === ' ' || key === 'arrowright')) {
      e.preventDefault();
      step + 1 < r.ops.length ? showStep(step + 1) : toAnswer();
    } else if (phase === 'answer' && key === 'r') replay();
    else if (phase === 'revealed' && (key === 'enter' || key === ' ')) {
      e.preventDefault();
      next();
    }
  });

  const trail = runTally(r);
  const res = results[k];
  const right = res && res.value === r.answer;
  const current = step < 0 ? String(r.start) : fmtOp(r.ops[step]);

  return (
    <div class="game tally">
      <GameBar>
        <Dots total={puzzle.rounds.length} current={k} states={puzzle.rounds.map((rr, i) => (results[i] ? (results[i].value === rr.answer ? 'good' : 'bad') : undefined))} />
        <HintButton onClick={replay} cost={`−${Math.round(TALLY_REPLAY_COST * 100)}%`} disabled={phase !== 'answer'} label="Replay" />
      </GameBar>
      <p class="prompt">
        Round {k + 1}: <b>{r.ops.length} steps</b>
        <span class="muted"> · {zen ? 'step through at your own pace' : `${(pace / 1000).toFixed(1)}s each`}</span>
      </p>

      <div class={`tally-stage is-${phase}`} aria-hidden={phase === 'playing' ? undefined : 'true'}>
        {phase === 'ready' && (
          <button class="btn btn-primary btn-lg" onClick={play} ref={focusOnMount}>
            <Icon name="play" size={18} /> {k === 0 ? 'Start the count' : 'Go'}
          </button>
        )}
        {phase === 'playing' && (
          <div class="tally-flash" key={`${k}-${step}-${replays}`}>
            <span class="tally-flash-label">{step < 0 ? 'Start at' : `Step ${step + 1} of ${r.ops.length}`}</span>
            <span class={`tally-flash-value ${step < 0 ? 'is-start' : ''}`}>{current}</span>
            <span class="tally-progress" aria-hidden="true">
              {[-1, ...r.ops.map((_, i) => i)].map((i) => (
                <i class={i <= step ? 'is-done' : ''} />
              ))}
            </span>
          </div>
        )}
        {(phase === 'answer' || phase === 'revealed') && (
          <div class="tally-flash">
            <span class="tally-flash-label">{phase === 'answer' ? 'What’s the total?' : right ? 'Exactly right' : `The total was ${r.answer}`}</span>
            {phase === 'revealed' && (
              <ol class="tally-trail" aria-label="Every step">
                <li>{r.start}</li>
                {r.ops.map((o, i) => (
                  <li>
                    <span class="muted">{fmtOp(o)}</span> <b>{trail[i + 1]}</b>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>

      {phase === 'playing' && zen && (
        <div class="after">
          <button class="btn btn-primary" onClick={() => (step + 1 < r.ops.length ? showStep(step + 1) : toAnswer())} ref={focusOnMount}>
            {step + 1 < r.ops.length ? 'Next step' : 'I have my total'} <Icon name="next" size={18} />
          </button>
        </div>
      )}

      {(phase === 'answer' || phase === 'revealed') && (
        <NumPad value={value} onChange={setValue} onSubmit={submit} disabled={phase !== 'answer'} label="Your total" tone={phase === 'revealed' ? (right ? 'good' : 'bad') : null} />
      )}
      {phase === 'revealed' && (
        <>
          <Feedback tone={right ? 'good' : 'bad'}>{right ? `${r.answer}. Sharp.` : `You said ${res?.value}. It was ${r.answer}.`}</Feedback>
          <div class="after">
            <button class="btn btn-primary" onClick={next} ref={focusOnMount}>
              {k + 1 >= puzzle.rounds.length ? 'See score' : 'Next round'} <Icon name="next" size={18} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function TallyReview({ puzzle, result }: { puzzle: TallyPuzzle; result: TallyResult }) {
  return (
    <ol class="review-list">
      {puzzle.rounds.map((r, i) => {
        const a = result.rounds[i];
        const ok = a?.value === r.answer;
        return (
          <li class={ok ? 'is-good' : 'is-bad'}>
            <span class="review-mark">{ok ? <Icon name="check" size={16} label="Right" /> : <Icon name="cross" size={16} label="Missed" />}</span>
            <span>
              <span class="mono">
                {r.start} {r.ops.map(fmtOp).join(' ')}
              </span>{' '}
              = <b>{r.answer}</b>
              {!ok && a?.value != null && <span class="muted"> (you said {a.value})</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
