import { useEffect, useRef, useState } from 'preact/hooks';
import { SEQUEL_HINT_COST, type SequelPuzzle, type SequelResult, type SequelRoundResult } from '../../engine/puzzles/sequel';
import { Dots, focusOnMount, useKeys, useStopwatch } from '../components/common';
import { Icon } from '../components/Icon';
import { announce } from '../fx/announce';
import { haptic } from '../fx/haptics';
import { sfx } from '../fx/sound';
import { Feedback, GameBar, HintButton, NumPad, type GameProps } from './shared';

const gap = (d: number) => (d >= 0 ? `+${d}` : `−${-d}`);

export function SequelGame({ puzzle, onDone }: GameProps<SequelPuzzle, SequelResult>) {
  const [k, setK] = useState(0);
  const [value, setValue] = useState('');
  const [hinted, setHinted] = useState(false);
  const [done, setDone] = useState(false);
  const [results, setResults] = useState<SequelRoundResult[]>([]);
  const watch = useStopwatch();
  const start = useRef(0);
  const r = puzzle.rounds[k];
  const diffs = r.terms.slice(1).map((x, i) => x - r.terms[i]);

  useEffect(() => {
    start.current = watch.elapsed();
    announce(`Sequence ${k + 1}: ${r.terms.join(', ')}. What comes next?`);
  }, [k]);

  const submit = (typed = value) => {
    if (done || !typed) return;
    const v = Number(typed);
    const all = [...results];
    all[k] = { value: v, hinted, timeMs: Math.round(watch.elapsed() - start.current) };
    setResults(all);
    setDone(true);
    if (v === r.answer) {
      sfx.good();
      haptic.good();
      announce(`Correct: ${r.answer}. ${r.rule}`, true);
    } else {
      sfx.bad();
      haptic.bad();
      announce(`Not quite. It was ${r.answer}. ${r.rule}`, true);
    }
  };

  const hint = () => {
    if (done || hinted) return;
    setHinted(true);
    sfx.tap();
    announce(`The gaps are ${diffs.map(gap).join(', ')}.`);
  };

  const next = () => {
    if (k + 1 >= puzzle.rounds.length) return onDone({ rounds: results });
    setValue('');
    setHinted(false);
    setDone(false);
    setK(k + 1);
  };

  useKeys((e) => {
    if (!done && (e.key === 'h' || e.key === 'H')) hint();
    else if (done && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      next();
    }
  });

  const right = done && results[k]?.value === r.answer;

  return (
    <div class="game sequel">
      <GameBar>
        <Dots total={puzzle.rounds.length} current={k} states={puzzle.rounds.map((rr, i) => (results[i] ? (results[i].value === rr.answer ? 'good' : 'bad') : undefined))} />
        <HintButton onClick={hint} cost={`−${Math.round(SEQUEL_HINT_COST * 100)}%`} disabled={done || hinted} label="Show steps" />
      </GameBar>
      <p class="prompt">
        <b>What comes next?</b>
      </p>
      <div class="sequel-row" aria-hidden="true">
        {r.terms.map((t, i) => (
          <span class="sequel-term" style={{ '--i': i }}>
            {t}
          </span>
        ))}
        <span class={`sequel-term is-next ${done ? (right ? 'is-good' : 'is-bad') : ''}`}>{done ? r.answer : '?'}</span>
      </div>
      {(hinted || done) && (
        <div class="sequel-gaps" aria-label={`Gaps: ${diffs.join(', ')}`}>
          {diffs.map((d) => (
            <span>{gap(d)}</span>
          ))}
          {done && <span class="is-next">{gap(r.answer - r.terms[r.terms.length - 1])}</span>}
        </div>
      )}
      {done && <Feedback tone={right ? 'good' : 'info'}>{right ? r.rule : `It was ${r.answer}. ${r.rule}`}</Feedback>}
      {!done && <NumPad value={value} onChange={setValue} onSubmit={submit} label="Next number" maxLen={5} />}
      {done && (
        <div class="after">
          <button class="btn btn-primary" onClick={next} ref={focusOnMount}>
            {k + 1 >= puzzle.rounds.length ? 'See score' : 'Next sequence'} <Icon name="next" size={18} />
          </button>
        </div>
      )}
    </div>
  );
}

export function SequelReview({ puzzle, result }: { puzzle: SequelPuzzle; result: SequelResult }) {
  return (
    <ol class="review-list">
      {puzzle.rounds.map((r, i) => {
        const a = result.rounds[i];
        const ok = a?.value === r.answer;
        return (
          <li class={ok ? 'is-good' : 'is-bad'}>
            <span class="review-mark">{ok ? <Icon name="check" size={16} label="Right" /> : <Icon name="cross" size={16} label="Missed" />}</span>
            <span>
              <span class="mono">{r.terms.join(', ')}</span> → <b>{r.answer}</b> <span class="muted">{r.rule}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
