import { useRef, useState } from 'preact/hooks';
import { DOUBLETS_EXTRA_STEP_COST, DOUBLETS_HINT_COST, doubletsHint, oneLetterApart, type DoubletsPuzzle, type DoubletsResult } from '../../engine/puzzles/doublets';
import { useStopwatch } from '../components/common';
import { Icon } from '../components/Icon';
import { announce } from '../fx/announce';
import { haptic } from '../fx/haptics';
import { sfx } from '../fx/sound';
import { wordData } from '../../state/data';
import { Feedback, GameBar, HintButton, TileInput, WordTiles, shake, type GameProps } from './shared';

function diffMarks(prev: string, w: string): Array<string | undefined> {
  return w.split('').map((ch, i) => (prev[i] !== ch ? 'is-changed' : undefined));
}

export function DoubletsGame({ puzzle, onDone }: GameProps<DoubletsPuzzle, DoubletsResult>) {
  const lex = wordData().lex;
  const [chain, setChain] = useState<string[]>([puzzle.start]);
  const [hinted, setHinted] = useState<number[]>([]);
  const [value, setValue] = useState('');
  const [msg, setMsg] = useState<{ tone: 'good' | 'bad' | 'info'; text: string } | null>(null);
  const [done, setDone] = useState(false);
  const input = useRef<HTMLInputElement | null>(null);
  const row = useRef<HTMLDivElement>(null);
  const watch = useStopwatch();
  const L = puzzle.start.length;
  const current = chain[chain.length - 1];
  const steps = chain.length - 1;

  const finish = (reached: boolean, c = chain) => {
    setDone(true);
    onDone({ chain: c, reached, hints: hinted.length, timeMs: Math.round(watch.elapsed()) });
  };

  const push = (w: string, viaHint = false) => {
    const c = [...chain, w];
    setChain(c);
    if (viaHint) setHinted([...hinted, c.length - 1]);
    setValue('');
    if (w === puzzle.target) {
      sfx.medal();
      haptic.good();
      announce(`${w}! Reached in ${c.length - 1} steps.`, true);
      setMsg({ tone: 'good', text: c.length - 1 <= puzzle.par ? 'At par. Lewis Carroll tips his hat.' : `Made it, ${c.length - 1 - puzzle.par} over par.` });
      setTimeout(() => finish(true, c), 900);
    } else {
      sfx.good();
      haptic.tap();
      announce(`${w}. Step ${c.length - 1}.`);
      setMsg(null);
    }
  };

  const submit = () => {
    const w = value;
    if (w.length !== L) return setMsg({ tone: 'info', text: `${L} letters, please.` });
    let err = '';
    if (w === current) err = 'That’s the word you’re on.';
    else if (!oneLetterApart(current, w)) err = `Change exactly one letter of ${current.toUpperCase()}.`;
    else if (!lex.accept(w)) err = `“${w.toUpperCase()}” isn’t in our dictionary.`;
    else if (chain.includes(w)) err = 'Been there. No loops.';
    if (err) {
      sfx.bad();
      haptic.bad();
      shake(row.current);
      setMsg({ tone: 'bad', text: err });
      announce(err, true);
      return;
    }
    push(w);
  };

  const hint = () => {
    const nxt = doubletsHint(current, puzzle.target, lex);
    if (!nxt) return setMsg({ tone: 'info', text: 'No route from here. Step back a rung.' });
    push(nxt, true);
  };

  const stepBack = () => {
    if (chain.length <= 1) return;
    setChain(chain.slice(0, -1));
    setHinted(hinted.filter((i) => i < chain.length - 1));
    setMsg(null);
    input.current?.focus();
  };

  const over = Math.max(0, steps + 1 - puzzle.par);

  return (
    <div class="game doublets">
      <GameBar>
        <span class="counter tabular" role="img" aria-label={`${steps} steps, par ${puzzle.par}`}>
          {steps}
          <span class="muted">/{puzzle.par} steps</span>
        </span>
        <HintButton onClick={hint} cost={`−${DOUBLETS_HINT_COST}`} disabled={done} label="Next rung" />
      </GameBar>
      <div class="ladder" role="group" aria-label="Word ladder">
        <div class="rung rung-end">
          <WordTiles word={puzzle.start} size="m" />
        </div>
        {chain.slice(1).map((w, i) => (
          <div class={`rung ${hinted.includes(i + 1) ? 'is-hinted' : ''}`}>
            <WordTiles word={w} size="m" marks={diffMarks(chain[i], w)} />
            {hinted.includes(i + 1) && <span class="rung-tag">hint</span>}
          </div>
        ))}
        {!done && current !== puzzle.target && (
          <div class="rung rung-input" ref={row}>
            <TileInput
              length={L}
              value={value}
              onInput={setValue}
              onSubmit={submit}
              label={`Next word: change one letter of ${current}`}
              inputRef={input}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Backspace' && value === '') stepBack();
              }}
            />
          </div>
        )}
        {current !== puzzle.target && (
          <div class="rung rung-end rung-target">
            <WordTiles word={puzzle.target} size="m" />
          </div>
        )}
      </div>
      <Feedback tone={msg?.tone ?? null}>{msg?.text}</Feedback>
      {!done && (
        <div class="after">
          {steps + 1 > puzzle.par && current !== puzzle.target && <p class="muted small center">Next step is {over} over par (−{DOUBLETS_EXTRA_STEP_COST} each).</p>}
          <div class="row-gap">
            <button class="btn btn-ghost" onClick={stepBack} disabled={chain.length <= 1}>
              <Icon name="undo" size={18} /> Step back
            </button>
            <button class="btn btn-primary" onClick={submit} disabled={value.length !== L}>
              Climb <Icon name="next" size={18} />
            </button>
          </div>
          <button class="btn btn-link" onClick={() => finish(false)}>
            I'm stuck: end here
          </button>
        </div>
      )}
    </div>
  );
}

export function DoubletsReview({ puzzle, result }: { puzzle: DoubletsPuzzle; result: DoubletsResult }) {
  return (
    <div class="whittle-review">
      <p>
        <span class="muted">You:</span> {result.chain.map((w) => w.toUpperCase()).join(' → ')}
        {!result.reached && ' …'}
      </p>
      <p>
        <span class="muted">Par route:</span> {puzzle.path.map((w) => w.toUpperCase()).join(' → ')}
      </p>
    </div>
  );
}
