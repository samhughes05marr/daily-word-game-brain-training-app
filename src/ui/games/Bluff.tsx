import { useEffect, useRef, useState } from 'preact/hooks';
import {
  BLUFF_FORMAT_META,
  BLUFF_HINT_COST,
  answerOf,
  choicesOf,
  puzzleFormat,
  roundFormat,
  type BluffAnswer,
  type BluffPuzzle,
  type BluffResult,
  type BluffRound,
} from '../../engine/puzzles/bluff';
import { Dots, TimerBar, useKeys, focusOnMount } from '../components/common';
import { Icon } from '../components/Icon';
import { announce } from '../fx/announce';
import { haptic } from '../fx/haptics';
import { sfx } from '../fx/sound';
import { GameBar, HintButton, type GameProps } from './shared';

const QUIPS = {
  classic: { right: ['Fraud detected.', 'Busted.', 'Nice nose for nonsense.', 'Caught red-lettered.', 'Impostor unmasked.'], wrong: ['It fooled you. It fools everyone.', 'Real word, honest.', 'The fraud walks free.', 'English is weird, isn’t it?'] },
  lone: { right: ['The genuine article.', 'Real recognises real.', 'Good eye.', 'Found it among the fakes.'], wrong: ['That one was invented this morning.', 'A convincing forgery.', 'The real one hid well.'] },
  meaning: { right: ['Dictionary-grade.', 'Exactly right.', 'You know your words.', 'Nailed the definition.'], wrong: ['Plausible, but no.', 'A good guess. Now you know.', 'Tricky one.'] },
  verdict: { right: ['Yes.', 'Correct.', 'Spot on.', 'Sharp.'], wrong: ['Other way round.', 'Fooled.', 'Not this time.'] },
};
const QUIPS_SLOW = ['Too slow: time ran out.', 'Time!'];

/** The wrong choice a hint strikes out (deterministic per round). */
function strikeFor(r: BluffRound, round: number): number | null {
  if (roundFormat(r) === 'verdict') return null;
  const wrong = choicesOf(r).map((_, i) => i).filter((i) => i !== answerOf(r));
  return wrong[(round * 7 + r.words[0].length) % wrong.length];
}

function revealText(r: BluffRound): string {
  const f = roundFormat(r);
  const ans = answerOf(r);
  if (f === 'classic') return `The fake was ${r.words[ans]}.`;
  if (f === 'lone') return `The real word was ${r.words[ans]}: ${r.glosses[r.words[ans]]}.`;
  if (f === 'meaning') return `${r.words[0]} means ${r.options![ans]}.`;
  return ans === 1 ? `${r.words[0]} is fake.` : `${r.words[0]} is real: ${r.glosses[r.words[0]]}.`;
}

export function BluffGame({ puzzle, mode, onDone }: GameProps<BluffPuzzle, BluffResult>) {
  const [round, setRound] = useState(0);
  const [answers, setAnswers] = useState<BluffAnswer[]>([]);
  const [struck, setStruck] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const shownAt = useRef(performance.now());
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const r = puzzle.rounds[round];
  const f = roundFormat(r);
  const meta = BLUFF_FORMAT_META[f];
  const choices = choicesOf(r);
  const ans = answerOf(r);
  const zen = mode === 'zen';
  const answer = answers[round];

  useEffect(() => {
    shownAt.current = performance.now();
    const q = f === 'meaning' || f === 'verdict' ? `${meta.prompt} ${r.words[0]}. ${f === 'meaning' ? `Options: ${choices.join('; ')}` : ''}` : `${meta.prompt} ${r.words.join(', ')}`;
    announce(`Round ${round + 1} of ${puzzle.rounds.length}. ${q}`);
  }, [round]);

  useEffect(() => () => void (advanceTimer.current && clearTimeout(advanceTimer.current)), []);

  // reset per-round state in the same render as the round change, so the next round never
  // paints (even for a frame) with the last round's verdicts showing
  const go = (n: number) => {
    setStruck(null);
    setRevealed(false);
    setRound(n);
  };

  const next = (all = answers) => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    advanceTimer.current = null;
    if (round + 1 >= puzzle.rounds.length) onDone({ answers: all });
    else go(round + 1);
  };

  const choose = (i: number | null) => {
    if (revealed) return;
    const a: BluffAnswer = { chosen: i, rtMs: Math.round(performance.now() - shownAt.current), hinted: struck !== null };
    const all = [...answers];
    all[round] = a;
    setAnswers(all);
    setRevealed(true);
    const right = i === ans;
    if (right) {
      sfx.good();
      haptic.good();
    } else {
      sfx.bad();
      haptic.bad();
    }
    announce(`${right ? 'Correct.' : i === null ? 'Time is up.' : 'Not quite.'} ${revealText(r)}`, true);
    // correct answers move on by themselves; misses wait so you can read the definitions
    if (right && !zen) advanceTimer.current = setTimeout(() => next(all), f === 'verdict' ? 1100 : 1700);
  };

  const hint = () => {
    if (revealed || struck !== null) return;
    const pick = strikeFor(r, round);
    if (pick === null) return;
    setStruck(pick);
    sfx.tap();
    announce(`${choices[pick]} is wrong. Struck out.`);
  };

  useKeys(
    (e) => {
      const k = e.key.toLowerCase();
      if (!revealed) {
        if (f === 'verdict' && (k === 'arrowleft' || k === 'r')) choose(0);
        else if (f === 'verdict' && (k === 'arrowright' || k === 'f')) choose(1);
        else if (['1', '2', '3'].includes(k)) {
          const i = Number(k) - 1;
          if (i < choices.length && i !== struck) choose(i);
        } else if (k === 'h') hint();
      } else if (k === 'enter' || k === ' ') {
        e.preventDefault();
        next();
      }
    },
    [revealed, struck, round, answers],
  );

  const right = answer && answer.chosen === ans;
  const q = QUIPS[f];
  const quip = !answer ? '' : right ? q.right[round % q.right.length] : answer.chosen === null ? QUIPS_SLOW[round % 2] : q.wrong[round % q.wrong.length];
  const canHint = f !== 'verdict';

  return (
    <div class={`game bluff bluff-${f}`}>
      <GameBar>
        <Dots total={puzzle.rounds.length} current={round} states={puzzle.rounds.map((rr, i) => (answers[i] ? (answers[i].chosen === answerOf(rr) ? 'good' : 'bad') : undefined))} />
        {canHint && <HintButton onClick={hint} cost={`−${BLUFF_HINT_COST}%`} disabled={revealed || struck !== null} label="Strike one" />}
      </GameBar>
      {!zen && <TimerBar ms={puzzle.timeMs} running={!revealed} resetKey={round} onExpire={() => choose(null)} />}
      <p class="prompt">
        <span class="chip chip-accent">{meta.name}</span> {meta.prompt}
      </p>

      {(f === 'classic' || f === 'lone') && (
        <div class="bluff-cards" role="group" aria-label="Three words">
          {r.words.map((w, i) => {
            const isFake = f === 'classic' ? i === ans : i !== ans;
            const chosen = answer?.chosen === i;
            const cls = ['bluff-card', struck === i ? 'is-struck' : '', revealed && isFake ? 'is-fake' : '', revealed && !isFake ? 'is-real' : '', revealed && i === ans ? 'is-answer' : '', chosen ? 'is-chosen' : ''].join(' ');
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
                {struck === i && !revealed && <span class="bluff-gloss">{f === 'classic' ? 'Real.' : 'Fake.'} Struck out by your hint.</span>}
              </button>
            );
          })}
        </div>
      )}

      {f === 'meaning' && (
        <>
          <div class="bluff-head" aria-hidden="true">
            <span class="bluff-head-word">{r.words[0]}</span>
          </div>
          <div class="bluff-options" role="group" aria-label={`Definitions of ${r.words[0]}`}>
            {choices.map((o, i) => {
              const cls = ['bluff-option', struck === i ? 'is-struck' : '', revealed && i === ans ? 'is-answer' : '', revealed && answer?.chosen === i && i !== ans ? 'is-wrong' : ''].join(' ');
              return (
                <button class={cls} onClick={() => choose(i)} disabled={revealed || struck === i} aria-keyshortcuts={String(i + 1)}>
                  <span class="bluff-key" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span class="bluff-option-text">{o}</span>
                  {revealed && i === ans && <Icon name="check" size={18} label="True meaning" />}
                </button>
              );
            })}
          </div>
        </>
      )}

      {f === 'verdict' && (
        <>
          <div class={`bluff-head ${revealed ? (ans === 1 ? 'is-fake' : 'is-real') : ''}`}>
            <span class="bluff-head-word">{r.words[0]}</span>
            {revealed && <span class="bluff-head-gloss">{ans === 1 ? 'Invented. Not a word.' : r.glosses[r.words[0]]}</span>}
          </div>
          <div class="bluff-verdicts" role="group" aria-label="Real or fake">
            {choices.map((o, i) => (
              <button
                class={`btn bluff-vbtn ${i === 0 ? 'is-real-btn' : 'is-fake-btn'} ${revealed && i === ans ? 'is-answer' : ''} ${revealed && answer?.chosen === i && i !== ans ? 'is-wrong' : ''}`}
                onClick={() => choose(i)}
                disabled={revealed}
                aria-keyshortcuts={i === 0 ? 'ArrowLeft R' : 'ArrowRight F'}
              >
                <Icon name={i === 0 ? 'check' : 'cross'} size={20} /> {o}
              </button>
            ))}
          </div>
        </>
      )}

      <div class="after">
        {revealed && (
          <>
            <p class={`quip ${right ? 'quip-good' : 'quip-bad'}`}>{quip}</p>
            <button class="btn btn-primary" onClick={() => next()} ref={focusOnMount}>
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
    <>
      {puzzle.format && <p class="muted small">Today’s format: {BLUFF_FORMAT_META[puzzleFormat(puzzle)].name}</p>}
      <ol class="review-list">
        {puzzle.rounds.map((r, i) => {
          const a = result.answers[i];
          const ok = a?.chosen === answerOf(r);
          const f = roundFormat(r);
          const ans = answerOf(r);
          return (
            <li class={ok ? 'is-good' : 'is-bad'}>
              <span class="review-mark">{ok ? <Icon name="check" size={16} label="Right" /> : <Icon name="cross" size={16} label="Missed" />}</span>
              <span>
                {(f === 'classic' || f === 'lone') &&
                  r.words.map((w, j) =>
                    (f === 'classic' ? j === ans : j !== ans) ? (
                      <>
                        <s class="fake-word">{w}</s>{' '}
                      </>
                    ) : (
                      <span class="real-word">
                        <b>{w}</b> <span class="muted">{r.glosses[w]}</span>{' '}
                      </span>
                    ),
                  )}
                {f === 'meaning' && (
                  <span class="real-word">
                    <b>{r.words[0]}</b> <span class="muted">{r.options![ans]}</span>
                  </span>
                )}
                {f === 'verdict' &&
                  (ans === 1 ? (
                    <s class="fake-word">{r.words[0]}</s>
                  ) : (
                    <span class="real-word">
                      <b>{r.words[0]}</b> <span class="muted">{r.glosses[r.words[0]]}</span>
                    </span>
                  ))}
              </span>
            </li>
          );
        })}
      </ol>
    </>
  );
}
