import { useEffect, useRef, useState } from 'preact/hooks';
import { LEDGER_HINT_COST, comboText, type LedgerPuzzle, type LedgerResult, type LedgerRoundResult } from '../../engine/puzzles/ledger';
import { Dots, focusOnMount, useKeys, useStopwatch } from '../components/common';
import { Icon } from '../components/Icon';
import { announce } from '../fx/announce';
import { haptic } from '../fx/haptics';
import { sfx } from '../fx/sound';
import { Feedback, GameBar, HintButton, NumPad, WordTiles, shake, type GameProps } from './shared';

export function LedgerGame({ puzzle, onDone }: GameProps<LedgerPuzzle, LedgerResult>) {
  const [k, setK] = useState(0);
  const [value, setValue] = useState('');
  const [tries, setTries] = useState<number[]>([]);
  const [hints, setHints] = useState(0);
  const [done, setDone] = useState(false);
  const [results, setResults] = useState<LedgerRoundResult[]>([]);
  const [msg, setMsg] = useState<{ tone: 'good' | 'bad' | 'info'; text: string } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const watch = useStopwatch();
  const start = useRef(0);
  const r = puzzle.rounds[k];
  // letters a hint can reveal: the target's, in order of first appearance
  const revealOrder = [...new Set(r.target.split(''))];
  const revealed = revealOrder.slice(0, hints);

  useEffect(() => {
    start.current = watch.elapsed();
    announce(`Ledger ${k + 1}. ${r.clues.map((c) => `${c.word} is worth ${c.total}`).join('. ')}. What is ${r.target} worth?`);
  }, [k]);

  const finish = (t: number[], h = hints) => {
    setDone(true);
    const all = [...results];
    all[k] = { tries: t, hints: h, timeMs: Math.round(watch.elapsed() - start.current) };
    setResults(all);
  };

  const submit = (typed = value) => {
    if (done || !typed) return;
    const v = Number(typed);
    const t = [...tries, v];
    setTries(t);
    if (v === r.answer) {
      sfx.good();
      haptic.good();
      setMsg({ tone: 'good', text: t.length === 1 ? 'Balanced first time.' : 'Balanced on the second try.' });
      announce(`Correct. ${r.target} is worth ${r.answer}.`, true);
      finish(t);
    } else if (t.length < 2) {
      sfx.bad();
      haptic.bad();
      shake(board.current);
      setValue('');
      setMsg({ tone: 'bad', text: `Not ${v}. One more try (worth half).` });
      announce(`Not ${v}. One more try.`, true);
    } else {
      sfx.bad();
      haptic.bad();
      setMsg({ tone: 'info', text: `It was ${r.answer}.` });
      announce(`Not quite. ${r.target} is worth ${r.answer}.`, true);
      finish(t);
    }
  };

  const hint = () => {
    if (done || hints >= revealOrder.length - 1) return;
    const l = revealOrder[hints];
    setHints(hints + 1);
    sfx.tap();
    announce(`${l} is worth ${r.values[l]}.`);
  };

  const next = () => {
    if (k + 1 >= puzzle.rounds.length) return onDone({ rounds: results });
    setValue('');
    setTries([]);
    setHints(0);
    setDone(false);
    setMsg(null);
    setK(k + 1);
  };

  useKeys((e) => {
    if (!done && (e.key === 'h' || e.key === 'H')) hint();
    else if (done && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      next();
    }
  });

  const right = done && tries.includes(r.answer);

  return (
    <div class="game ledger">
      <GameBar>
        <Dots total={puzzle.rounds.length} current={k} states={puzzle.rounds.map((rr, i) => (results[i] ? (results[i].tries.includes(rr.answer) ? 'good' : 'bad') : undefined))} />
        <HintButton onClick={hint} cost={`−${Math.round(LEDGER_HINT_COST * 100)}%`} disabled={done || hints >= revealOrder.length - 1} label="Reveal a letter" />
      </GameBar>
      <p class="prompt">
        Each letter is worth 1 to 9. <b>What is the last word worth?</b>
      </p>
      <div class="ledger-book" ref={board}>
        {r.clues.map((c) => (
          <div class="ledger-row">
            <WordTiles word={c.word} size="s" />
            <span class="ledger-eq" aria-hidden="true">
              =
            </span>
            <span class="ledger-total">{c.total}</span>
          </div>
        ))}
        <div class="ledger-row is-target">
          <WordTiles word={r.target} size="s" marks={r.target.split('').map((ch) => (revealed.includes(ch) ? 'is-hinted' : undefined))} />
          <span class="ledger-eq" aria-hidden="true">
            =
          </span>
          <span class="ledger-total">{done ? r.answer : '?'}</span>
        </div>
      </div>
      {revealed.length > 0 && (
        <p class="ledger-values" aria-label="Revealed values">
          {revealed.map((l) => (
            <span class="chip">
              {l.toUpperCase()} = {r.values[l]}
            </span>
          ))}
        </p>
      )}
      {done && <p class="ledger-working">{comboText(r)}</p>}
      <Feedback tone={msg?.tone ?? null}>{msg?.text}</Feedback>
      {!done && <NumPad value={value} onChange={setValue} onSubmit={submit} label={`${r.target} is worth`} maxLen={3} />}
      {done && (
        <div class="after">
          <button class="btn btn-primary" onClick={next} ref={focusOnMount}>
            {k + 1 >= puzzle.rounds.length ? 'See score' : 'Next ledger'} <Icon name="next" size={18} />
          </button>
          {!right && <p class="muted small">Tip: line up words that share letters. What’s left over after you cancel them out?</p>}
        </div>
      )}
    </div>
  );
}

export function LedgerReview({ puzzle, result }: { puzzle: LedgerPuzzle; result: LedgerResult }) {
  return (
    <ol class="review-list">
      {puzzle.rounds.map((r, i) => {
        const a = result.rounds[i];
        const ok = !!a && a.tries.includes(r.answer);
        return (
          <li class={ok ? 'is-good' : 'is-bad'}>
            <span class="review-mark">{ok ? <Icon name="check" size={16} label="Balanced" /> : <Icon name="cross" size={16} label="Missed" />}</span>
            <span>
              <span class="muted">{r.clues.map((c) => `${c.word.toUpperCase()} ${c.total}`).join(' · ')}</span>
              <br />
              {comboText(r)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
