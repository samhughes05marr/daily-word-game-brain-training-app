import { useEffect, useRef, useState } from 'preact/hooks';
import { BRIDGE_HINT_COST, BRIDGE_WRONG_COST, type BridgeLinkResult, type BridgePuzzle, type BridgeResult } from '../../engine/puzzles/bridge';
import { Dots, useStopwatch, focusOnMount } from '../components/common';
import { Icon } from '../components/Icon';
import { announce } from '../fx/announce';
import { haptic } from '../fx/haptics';
import { sfx } from '../fx/sound';
import { Feedback, GameBar, HintButton, TileInput, shake, type GameProps } from './shared';

export function BridgeGame({ puzzle, onDone }: GameProps<BridgePuzzle, BridgeResult>) {
  const [k, setK] = useState(0);
  const [results, setResults] = useState<BridgeLinkResult[]>([]);
  const [reveal, setReveal] = useState(puzzle.links[0].reveal);
  const [hints, setHints] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [value, setValue] = useState(puzzle.links[0].answer.slice(0, puzzle.links[0].reveal));
  const [state, setState] = useState<null | 'solved' | 'shown'>(null);
  const [msg, setMsg] = useState<{ tone: 'good' | 'bad' | 'info'; text: string } | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const watch = useStopwatch();
  const link = puzzle.links[k];

  useEffect(() => {
    input.current?.focus();
    announce(`Bridge ${k + 1}: ${link.left}, blank of ${link.answer.length} letters, ${link.right}.`);
  }, [k]);

  const record = (solved: boolean) => {
    const all = [...results];
    all[k] = { solved, wrong, hints };
    setResults(all);
    return all;
  };

  const next = (all = results) => {
    if (k + 1 >= puzzle.links.length) onDone({ links: all, timeMs: Math.round(watch.elapsed()) });
    else {
      // reset in the same render as the index change: no frame of stale state on the new link
      const l = puzzle.links[k + 1];
      setReveal(l.reveal);
      setValue(l.answer.slice(0, l.reveal));
      setHints(0);
      setWrong(0);
      setState(null);
      setMsg(null);
      setK(k + 1);
    }
  };

  const submit = () => {
    if (state) return next();
    if (value.length !== link.answer.length) return setMsg({ tone: 'info', text: `${link.answer.length} letters.` });
    if (value === link.answer) {
      record(true);
      setState('solved');
      sfx.good();
      haptic.good();
      setMsg({ tone: 'good', text: `${link.left}${link.answer} · ${link.answer}${link.right}` });
      announce(`Yes: ${link.left}${link.answer} and ${link.answer}${link.right}.`, true);
    } else {
      setWrong(wrong + 1);
      sfx.bad();
      haptic.bad();
      shake(card.current);
      setMsg({ tone: 'bad', text: `Not “${value.toUpperCase()}”. ${wrong + 1 >= 3 ? 'A hint might help.' : 'Try again.'}` });
      announce(`${value} is not it.`, true);
      setValue(link.answer.slice(0, reveal));
    }
  };

  const hint = () => {
    if (state || reveal >= link.answer.length - 1) return;
    const r = reveal + 1;
    setReveal(r);
    setHints(hints + 1);
    setValue(link.answer.slice(0, r));
    input.current?.focus();
    announce(`Starts with ${link.answer.slice(0, r).split('').join(' ')}.`);
  };

  const giveUp = () => {
    record(false);
    setState('shown');
    setMsg({ tone: 'info', text: `It was ${link.answer.toUpperCase()}: ${link.left}${link.answer} · ${link.answer}${link.right}` });
    announce(`The answer was ${link.answer}.`, true);
  };

  return (
    <div class="game bridge">
      <GameBar>
        <Dots total={puzzle.links.length} current={k} states={puzzle.links.map((_, i) => (results[i] ? (results[i].solved ? 'good' : 'bad') : undefined))} />
        <HintButton onClick={hint} cost={`−${BRIDGE_HINT_COST}`} disabled={!!state || reveal >= link.answer.length - 1} label="Letter" />
      </GameBar>
      <p class="prompt">One word finishes the left and starts the right.</p>
      <div class={`bridge-card ${state ? `is-${state}` : ''}`} ref={card}>
        <span class="bridge-end bridge-left">{link.left}</span>
        <span class="bridge-span" aria-hidden="true" />
        {state ? (
          <span class={`bridge-answer ${state === 'solved' ? 'is-good' : ''}`}>{link.answer}</span>
        ) : (
          <TileInput
            length={link.answer.length}
            value={value}
            locked={reveal}
            onInput={setValue}
            onSubmit={submit}
            label={`Word linking ${link.left} and ${link.right}, ${link.answer.length} letters`}
            inputRef={input}
            autoFocus
          />
        )}
        <span class="bridge-span" aria-hidden="true" />
        <span class="bridge-end bridge-right">{link.right}</span>
      </div>
      <Feedback tone={msg?.tone ?? null}>{msg?.text}</Feedback>
      <div class="after">
        {state ? (
          <button class="btn btn-primary" onClick={() => next()} ref={focusOnMount}>
            {k + 1 >= puzzle.links.length ? 'See score' : 'Next bridge'} <Icon name="next" size={18} />
          </button>
        ) : (
          <>
            <div class="row-gap">
              <button class="btn btn-ghost" onClick={giveUp}>
                Show me
              </button>
              <button class="btn btn-primary" onClick={submit} disabled={value.length !== link.answer.length}>
                Build it <Icon name="next" size={18} />
              </button>
            </div>
            <p class="muted small center">Wrong guesses cost {BRIDGE_WRONG_COST}. Guessing is allowed. Encouraged, even.</p>
          </>
        )}
      </div>
    </div>
  );
}

export function BridgeReview({ puzzle, result }: { puzzle: BridgePuzzle; result: BridgeResult }) {
  return (
    <ol class="review-list">
      {puzzle.links.map((l, i) => {
        const ok = result.links[i]?.solved;
        return (
          <li class={ok ? 'is-good' : 'is-bad'}>
            <span class="review-mark">{ok ? <Icon name="check" size={16} label="Built" /> : <Icon name="cross" size={16} label="Not built" />}</span>
            <span>
              {l.left}
              <b>{l.answer}</b>
              {l.right} <span class="muted">({l.left + l.answer} · {l.answer + l.right})</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
