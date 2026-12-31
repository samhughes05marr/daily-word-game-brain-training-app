import { useEffect, useRef, useState } from 'preact/hooks';
import { WHITTLE_HINT_COST, WHITTLE_MIN, WHITTLE_UNDO_COST, whittleHint, type WhittlePuzzle, type WhittleResult } from '../../engine/puzzles/whittle';
import { useKeys, useStopwatch } from '../components/common';
import { Icon } from '../components/Icon';
import { announce } from '../fx/announce';
import { haptic } from '../fx/haptics';
import { sfx } from '../fx/sound';
import { wordData } from '../../state/data';
import { Feedback, GameBar, HintButton, shake, type GameProps } from './shared';

const cut = (w: string, i: number) => w.slice(0, i) + w.slice(i + 1);

export function WhittleGame({ puzzle, onDone }: GameProps<WhittlePuzzle, WhittleResult>) {
  const lex = wordData().lex;
  const [chain, setChain] = useState<string[]>([puzzle.start]);
  const [cursor, setCursor] = useState(0);
  const [undos, setUndos] = useState(0);
  const [hints, setHints] = useState(0);
  const [slips, setSlips] = useState(0);
  const [hintAt, setHintAt] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ tone: 'good' | 'bad' | 'info'; text: string } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const watch = useStopwatch();
  const word = chain[chain.length - 1];
  const parCuts = puzzle.start.length - puzzle.par;
  const cuts = chain.length - 1;
  const canCut = (w: string) => w.length > WHITTLE_MIN && w.split('').some((_, i) => lex.accept(cut(w, i)));
  const stuck = !canCut(word);

  useEffect(() => {
    setCursor((c) => Math.min(c, word.length - 1));
    setHintAt(null);
    if (stuck) {
      announce(word.length <= WHITTLE_MIN ? `Down to ${word}. Can't go lower.` : `${word}: no more cuts make a word. Bank it or undo.`, true);
    }
  }, [word]);

  const finish = () => onDone({ chain, undos, hints, slips, timeMs: Math.round(watch.elapsed()) });

  const tryCut = (i: number) => {
    if (word.length <= WHITTLE_MIN) return;
    const next = cut(word, i);
    if (lex.accept(next)) {
      setChain([...chain, next]);
      sfx.good();
      haptic.good();
      const left = next.length - puzzle.par;
      setMsg({ tone: 'good', text: left > 0 ? `${next.toUpperCase()}. ${left} more to par.` : left === 0 ? `${next.toUpperCase()}. That's par!` : `${next.toUpperCase()}. Under par, you show-off.` });
      announce(`${next}. ${next.length} letters.`, true);
    } else {
      setSlips(slips + 1);
      sfx.bad();
      haptic.bad();
      shake(board.current);
      setMsg({ tone: 'bad', text: `“${next.toUpperCase()}” isn't a word. No charge.` });
      announce(`${next} is not a word.`, true);
    }
  };

  const undo = () => {
    if (chain.length <= 1) return;
    setChain(chain.slice(0, -1));
    setUndos(undos + 1);
    setMsg({ tone: 'info', text: `Glued back together (−${WHITTLE_UNDO_COST}).` });
    announce(`Undone. Back to ${chain[chain.length - 2]}.`);
  };

  const hint = () => {
    const next = whittleHint(word, lex);
    if (!next) {
      setMsg({ tone: 'info', text: 'No cut from here keeps going. Try an undo.' });
      return;
    }
    const idx = word.split('').findIndex((_, i) => cut(word, i) === next);
    setHints(hints + 1);
    setHintAt(idx);
    setCursor(idx);
    setMsg({ tone: 'info', text: `Try cutting the glowing letter.` });
    announce(`Hint: cut letter ${idx + 1}, ${word[idx]}.`);
  };

  useKeys(
    (e) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowright') setCursor(Math.min(word.length - 1, cursor + 1));
      else if (k === 'arrowleft') setCursor(Math.max(0, cursor - 1));
      else if ((k === 'enter' || k === ' ') && !stuck) {
        e.preventDefault();
        tryCut(cursor);
      } else if (k === 'enter' && stuck) finish();
      else if (k === 'u' || k === 'backspace') undo();
      else if (k === 'h') hint();
    },
    [word, cursor, chain, undos, hints, slips, stuck],
  );

  return (
    <div class="game whittle">
      <GameBar>
        <span class="counter tabular" role="img" aria-label={`${cuts} cuts of par ${parCuts}`}>
          {cuts}
          <span class="muted">/{parCuts} cuts</span>
        </span>
        <HintButton onClick={hint} cost={`−${WHITTLE_HINT_COST}`} disabled={stuck} label="Next cut" />
      </GameBar>
      <p class="prompt">
        Cut one letter. What's left must still be a word. <span class="muted">Par: {puzzle.par} letters.</span>
      </p>
      <div class="whittle-board" ref={board} role="group" aria-label={`${word}, ${word.length} letters. Choose a letter to cut.`}>
        {word.split('').map((ch, i) => (
          <button
            class={`ltile ltile-xl ${i === cursor ? 'is-cursor' : ''} ${hintAt === i ? 'is-hint' : ''}`}
            onClick={() => {
              setCursor(i);
              tryCut(i);
            }}
            onFocus={() => setCursor(i)}
            disabled={stuck}
            aria-label={`Cut ${ch}, letter ${i + 1}`}
            key={`${chain.length}-${i}`}
            style={{ '--i': i }}
          >
            {ch}
            <span class="scissors" aria-hidden="true">
              ✂
            </span>
          </button>
        ))}
      </div>
      <Feedback tone={msg?.tone ?? null}>{msg?.text}</Feedback>
      <ol class="whittle-chain" aria-label="Your cuts so far">
        {chain
          .slice(0, -1)
          .map((w, i) => {
            const nxt = chain[i + 1];
            let removed = w.length - 1;
            for (let j = 0; j < w.length; j++) if (cut(w, j) === nxt) removed = j;
            return (
              <li>
                {w.split('').map((ch, j) => (j === removed ? <s>{ch}</s> : <span>{ch}</span>))}
              </li>
            );
          })
          .reverse()}
      </ol>
      <div class="after">
        {stuck && <p class="center">{word.length <= WHITTLE_MIN ? 'Two letters: the floor. Magnificent.' : 'Dead end: no cut leaves a word.'}</p>}
        <div class="row-gap">
          <button class="btn btn-ghost" onClick={undo} disabled={chain.length <= 1} aria-keyshortcuts="u">
            <Icon name="undo" size={18} /> Undo <span class="cost">−{WHITTLE_UNDO_COST}</span>
          </button>
          <button class={`btn ${stuck ? 'btn-primary' : 'btn-ghost'}`} onClick={finish}>
            {stuck ? 'Bank it' : 'Stop here'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function WhittleReview({ puzzle, result }: { puzzle: WhittlePuzzle; result: WhittleResult }) {
  return (
    <div class="whittle-review">
      <p>
        <span class="muted">You:</span> {result.chain.map((w) => w.toUpperCase()).join(' → ')}
      </p>
      <p>
        <span class="muted">A par route:</span> {puzzle.path.map((w) => w.toUpperCase()).join(' → ')}
      </p>
      {puzzle.routes > 1 && <p class="muted small">{puzzle.routes} different routes reach par through common words.</p>}
    </div>
  );
}
