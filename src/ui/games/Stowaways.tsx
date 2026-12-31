import { useEffect, useRef, useState } from 'preact/hooks';
import { STOW_HINT_COST, type StowItemResult, type StowawaysPuzzle, type StowawaysResult } from '../../engine/puzzles/stowaways';
import { Dots, useStopwatch, focusOnMount } from '../components/common';
import { Icon } from '../components/Icon';
import { announce } from '../fx/announce';
import { haptic } from '../fx/haptics';
import { sfx } from '../fx/sound';
import { Feedback, GameBar, HintButton, shake, type GameProps } from './shared';

const article = (s: string) => (/^[aeiou]/.test(s) ? 'an' : 'a');

export function StowawaysGame({ puzzle, onDone }: GameProps<StowawaysPuzzle, StowawaysResult>) {
  const [k, setK] = useState(0);
  const [results, setResults] = useState<StowItemResult[]>([]);
  const [start, setStart] = useState<number | null>(null);
  const [hinted, setHinted] = useState(false);
  const [wrong, setWrong] = useState(0);
  const [typed, setTyped] = useState('');
  const [state, setState] = useState<null | 'found' | 'shown'>(null);
  const [msg, setMsg] = useState<{ tone: 'good' | 'bad' | 'info'; text: string } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const watch = useStopwatch();
  const it = puzzle.items[k];

  useEffect(() => {
    announce(`Word ${k + 1}: ${it.host}. Which ${puzzle.singular} is hiding in it?`);
  }, [k]);

  const record = (found: boolean) => {
    const all = [...results];
    all[k] = { found, wrong, hinted };
    setResults(all);
  };

  const next = () => {
    if (k + 1 >= puzzle.items.length) onDone({ items: results, timeMs: Math.round(watch.elapsed()) });
    else {
      // reset in the same render as the index change, so the next word never flashes its answer
      setStart(null);
      setHinted(false);
      setWrong(0);
      setTyped('');
      setState(null);
      setMsg(null);
      setK(k + 1);
    }
  };

  const guess = (g: string) => {
    if (state) return;
    if (g === it.hidden) {
      record(true);
      setState('found');
      sfx.good();
      haptic.good();
      setMsg({ tone: 'good', text: `Caught ${article(g)} ${g.toUpperCase()}!` });
      announce(`Found it: ${g}.`, true);
      return;
    }
    if (g.length < 3) {
      setMsg({ tone: 'info', text: 'Stowaways are at least three letters long.' });
      return;
    }
    if (!it.host.includes(g)) {
      setMsg({ tone: 'info', text: `“${g.toUpperCase()}” isn't hiding in ${it.host.toUpperCase()}. No charge.` });
      return;
    }
    setWrong(wrong + 1);
    sfx.bad();
    haptic.bad();
    shake(board.current);
    setMsg({ tone: 'bad', text: `“${g.toUpperCase()}” is in there, but it isn't ${article(puzzle.singular)} ${puzzle.singular}.` });
    announce(`${g} is not ${article(puzzle.singular)} ${puzzle.singular}.`, true);
  };

  const tap = (i: number) => {
    if (state) return;
    sfx.select();
    haptic.tap();
    if (start === null) {
      setStart(i);
      setMsg({ tone: 'info', text: 'Now tap its last letter.' });
      return;
    }
    const a = Math.min(start, i);
    const b = Math.max(start, i);
    setStart(null);
    setMsg(null);
    guess(it.host.slice(a, b + 1));
  };

  const hint = () => {
    if (state || hinted) return;
    setHinted(true);
    announce(`The ${puzzle.singular} starts at letter ${it.index + 1}, ${it.host[it.index]}.`);
  };

  const giveUp = () => {
    record(false);
    setState('shown');
    setMsg({ tone: 'info', text: `It was ${article(it.hidden)} ${it.hidden.toUpperCase()}.` });
    announce(`It was ${it.hidden}.`, true);
  };

  const inSpan = (i: number) => state !== null && i >= it.index && i < it.index + it.hidden.length;

  return (
    <div class="game stowaways">
      <GameBar>
        <Dots total={puzzle.items.length} current={k} states={puzzle.items.map((_, i) => (results[i] ? (results[i].found ? 'good' : 'bad') : undefined))} />
        <HintButton onClick={hint} cost={`−${Math.round(STOW_HINT_COST * 100)}%`} disabled={!!state || hinted} label="Torch" />
      </GameBar>
      <p class="prompt">
        Find the <b>{puzzle.singular}</b> hiding in…
      </p>
      <div class={`stow-board ${state ? `is-${state}` : ''}`} ref={board} role="group" aria-label={`${it.host}. Tap the first and last letter of the hidden ${puzzle.singular}.`}>
        {it.host.split('').map((ch, i) => (
          <button
            class={`ltile ltile-l ${start === i ? 'is-on' : ''} ${inSpan(i) ? 'is-found' : ''} ${hinted && i === it.index && !state ? 'is-torch' : ''}`}
            onClick={() => tap(i)}
            disabled={!!state}
            aria-label={`${ch}, letter ${i + 1}`}
            style={{ '--i': i }}
          >
            {ch}
          </button>
        ))}
      </div>
      {!state && (
        <form
          class="stow-type"
          onSubmit={(e) => {
            e.preventDefault();
            if (typed.trim()) guess(typed.trim().toLowerCase());
            setTyped('');
          }}
        >
          <label class="sr-only" for="stow-input">
            Or type the hidden {puzzle.singular}
          </label>
          <input
            id="stow-input"
            class="text-input"
            value={typed}
            placeholder={`…or type ${article(puzzle.singular)} ${puzzle.singular}`}
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
            enterKeyHint="go"
            onInput={(e) => setTyped((e.currentTarget as HTMLInputElement).value.replace(/[^a-zA-Z]/g, ''))}
          />
          <button class="btn btn-primary" type="submit" disabled={!typed.trim()}>
            Check
          </button>
        </form>
      )}
      <Feedback tone={msg?.tone ?? null}>{msg?.text}</Feedback>
      <div class="after">
        {state ? (
          <button class="btn btn-primary" onClick={next} ref={focusOnMount}>
            {k + 1 >= puzzle.items.length ? 'See score' : 'Next word'} <Icon name="next" size={18} />
          </button>
        ) : (
          <button class="btn btn-ghost" onClick={giveUp}>
            Show me
          </button>
        )}
      </div>
    </div>
  );
}

export function StowawaysReview({ puzzle, result }: { puzzle: StowawaysPuzzle; result: StowawaysResult }) {
  return (
    <ol class="review-list">
      {puzzle.items.map((it, i) => {
        const ok = result.items[i]?.found;
        return (
          <li class={ok ? 'is-good' : 'is-bad'}>
            <span class="review-mark">{ok ? <Icon name="check" size={16} label="Found" /> : <Icon name="cross" size={16} label="Missed" />}</span>
            <span class="mono">
              {it.host.slice(0, it.index)}
              <b class="hl">{it.hidden}</b>
              {it.host.slice(it.index + it.hidden.length)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
