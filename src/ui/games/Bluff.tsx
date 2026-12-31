import { useEffect, useRef, useState } from 'preact/hooks';
import { BLUFF_HINT_COST, type BluffAnswer, type BluffPuzzle, type BluffResult } from '../../engine/puzzles/bluff';
import { Dots, TimerBar, useKeys, focusOnMount } from '../components/common';
import { Icon } from '../components/Icon';
import { announce } from '../fx/announce';
import { haptic } from '../fx/haptics';
import { sfx } from '../fx/sound';
import { GameBar, HintButton, type GameProps } from './shared';

const QUIPS_RIGHT = ['Fraud detected.', 'Busted.', 'Nice nose for nonsense.', 'Caught red-lettered.', 'Impostor unmasked.'];
const QUIPS_WRONG = ['It fooled you. It fools everyone.', 'Real word, honest.', 'The fraud walks free.', 'English is weird, isn\'t it?'];
const QUIPS_SLOW = ['Too slow: the fraud slipped away.', 'Time! The impostor escaped.'];

export function BluffGame({ puzzle, mode, onDone }: GameProps<BluffPuzzle, BluffResult>) {
  const [round, setRound] = useState(0);
  const [answers, setAnswers] = useState<BluffAnswer[]>([]);
  const [struck, setStruck] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const shownAt = useRef(performance.now());
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const r = puzzle.rounds[round];
  const zen = mode === 'zen';
  const answer = answers[round];

  useEffect(() => {
    shownAt.current = performance.now();
    announce(`Round ${round + 1} of ${puzzle.rounds.length}. Which is fake: ${r.words.join(', ')}?`);
  }, [round]);

  useEffect(() => () => void (advanceTimer.current && clearTimeout(advanceTimer.current)), []);

  const next = () => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    advanceTimer.current = null;
    if (round + 1 >= puzzle.rounds.length) onDone({ answers });
    else go(round + 1);
  };

  // reset per-round state in the same render as the round change, so the next round never
  // paints (even for a frame) with the last round's verdicts showing
  const go = (n: number) => {
    setStruck(null);
    setRevealed(false);
    setRound(n);
  };

  const choose = (i: number | null) => {
    if (revealed) return;
    const a: BluffAnswer = { chosen: i, rtMs: Math.round(performance.now() - shownAt.current), hinted: struck !== null };
    const all = [...answers];
    all[round] = a;
    setAnswers(all);
    setRevealed(true);
    const right = i === r.fakeIndex;
    const fake = r.words[r.fakeIndex];
    if (right) {
      sfx.good();
      haptic.good();
    } else {
      sfx.bad();
      haptic.bad();
    }
    announce(right ? `Correct. ${fake} is the fake.` : `${i === null ? 'Time is up' : 'Not quite'}. The fake was ${fake}.`, true);
    // correct answers move on by themselves; misses wait so you can read the definitions
    if (right && !zen) {
      advanceTimer.current = setTimeout(() => {
        if (round + 1 >= puzzle.rounds.length) onDone({ answers: all });
        else go(round + 1);
      }, 1700);
    }
  };

  const hint = () => {
    if (revealed || struck !== null) return;
    const reals = [0, 1, 2].filter((i) => i !== r.fakeIndex);
    const pick = reals[(round * 7 + r.words[0].length) % 2];
    setStruck(pick);
    sfx.tap();
    announce(`${r.words[pick]} is real. Struck out.`);
  };

  useKeys(
    (e) => {
      if (!revealed && ['1', '2', '3'].includes(e.key)) {
        const i = Number(e.key) - 1;
        if (i !== struck) choose(i);
      } else if (!revealed && (e.key === 'h' || e.key === 'H')) hint();
      else if (revealed && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        next();
      }
    },
    [revealed, struck, round, answers],
  );

  const right = answer && answer.chosen === r.fakeIndex;
  const quip = !answer ? '' : right ? QUIPS_RIGHT[round % QUIPS_RIGHT.length] : answer.chosen === null ? QUIPS_SLOW[round % QUIPS_SLOW.length] : QUIPS_WRONG[round % QUIPS_WRONG.length];

  return (
    <div class="game bluff">
      <GameBar>
        <Dots
          total={puzzle.rounds.length}
          current={round}
          states={puzzle.rounds.map((rr, i) => (answers[i] ? (answers[i].chosen === rr.fakeIndex ? 'good' : 'bad') : undefined))}
        />
        <HintButton onClick={hint} cost={`−${BLUFF_HINT_COST}`} disabled={revealed || struck !== null} label="Strike one" />
      </GameBar>
      {!zen && <TimerBar ms={puzzle.timeMs} running={!revealed} resetKey={round} onExpire={() => choose(null)} />}
      <p class="prompt">Which one is the fraud?</p>
      <div class="bluff-cards" role="group" aria-label="Three words">
        {r.words.map((w, i) => {
          const isFake = i === r.fakeIndex;
          const chosen = answer?.chosen === i;
          const cls = [
            'bluff-card',
            struck === i ? 'is-struck' : '',
            revealed && isFake ? 'is-fake' : '',
            revealed && !isFake ? 'is-real' : '',
            chosen ? 'is-chosen' : '',
          ].join(' ');
          return (
            <button class={cls} onClick={() => choose(i)} disabled={revealed || struck === i} aria-keyshortcuts={String(i + 1)}>
              <span class="bluff-key" aria-hidden="true">
                {i + 1}
              </span>
              <span class="bluff-word">{w}</span>
              {revealed && (
                <span class="bluff-verdict">
                  {isFake ? (
                    <>
                      <Icon name="cross" size={16} /> Fake
                    </>
                  ) : (
                    <>
                      <Icon name="check" size={16} /> Real
                    </>
                  )}
                </span>
              )}
              {revealed && !isFake && <span class="bluff-gloss">{r.glosses[w]}</span>}
              {struck === i && !revealed && <span class="bluff-gloss">Real. Struck out by your hint.</span>}
            </button>
          );
        })}
      </div>
      <div class="after">
        {revealed && (
          <>
            <p class={`quip ${right ? 'quip-good' : 'quip-bad'}`}>{quip}</p>
            <button class="btn btn-primary" onClick={next} ref={focusOnMount}>
              {round + 1 >= puzzle.rounds.length ? 'See score' : right && !zen ? 'Next' : 'Got it, next'}
              <Icon name="next" size={18} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function BluffReview({ puzzle, result }: { puzzle: BluffPuzzle; result: BluffResult }) {
  return (
    <ol class="review-list">
      {puzzle.rounds.map((r, i) => {
        const a = result.answers[i];
        const ok = a?.chosen === r.fakeIndex;
        return (
          <li class={ok ? 'is-good' : 'is-bad'}>
            <span class="review-mark">{ok ? <Icon name="check" size={16} label="Caught" /> : <Icon name="cross" size={16} label="Missed" />}</span>
            <span>
              <s class="fake-word">{r.words[r.fakeIndex]}</s>{' '}
              {r.words
                .filter((_, j) => j !== r.fakeIndex)
                .map((w) => (
                  <span class="real-word">
                    <b>{w}</b> <span class="muted">{r.glosses[w]}</span>
                  </span>
                ))}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
