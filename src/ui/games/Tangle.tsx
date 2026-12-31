import { useEffect, useRef, useState } from 'preact/hooks';
import { TANGLE_HINT_COST, type TangleItemResult, type TanglePuzzle, type TangleResult } from '../../engine/puzzles/tangle';
import { Dots, useKeys, useStopwatch, focusOnMount } from '../components/common';
import { Icon } from '../components/Icon';
import { announce } from '../fx/announce';
import { haptic } from '../fx/haptics';
import { sfx } from '../fx/sound';
import { wordData } from '../../state/data';
import { Feedback, GameBar, HintButton, shake, type GameProps } from './shared';

export function TangleGame({ puzzle, mode, onDone }: GameProps<TanglePuzzle, TangleResult>) {
  const [k, setK] = useState(0);
  const [results, setResults] = useState<TangleItemResult[]>([]);
  const [sel, setSel] = useState<number[]>([]);
  const [hinted, setHinted] = useState(0);
  const [misses, setMisses] = useState(0);
  const [solved, setSolved] = useState<null | 'solved' | 'given-up'>(null);
  const [msg, setMsg] = useState<{ tone: 'good' | 'bad' | 'info'; text: string } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const watch = useStopwatch();
  const itemStart = useRef(0);
  const it = puzzle.items[k];
  const la = it.a.length;
  const lb = it.b.length;
  const aIdx = it.mask.flatMap((m, i) => (m ? [i] : []));

  useEffect(() => {
    itemStart.current = watch.elapsed();
    announce(`Tangle ${k + 1}. Two ${it.categoryLabel}, ${la} and ${lb} letters, woven together: ${it.woven.split('').join(' ')}`);
  }, [k]);

  const split = (s: number[]) => {
    const set = new Set(s);
    let thread = '';
    let rest = '';
    it.woven.split('').forEach((ch, i) => (set.has(i) ? (thread += ch) : (rest += ch)));
    return { thread, rest };
  };

  const finishItem = (how: 'solved' | 'given-up', h = hinted, m = misses) => {
    setSolved(how);
    const res: TangleItemResult = { solved: how === 'solved', misses: m, hints: h, timeMs: Math.round(watch.elapsed() - itemStart.current) };
    const all = [...results];
    all[k] = res;
    setResults(all);
    if (how === 'solved') {
      sfx.good();
      haptic.good();
      setMsg({ tone: 'good', text: `${it.a.toUpperCase()} + ${it.b.toUpperCase()}` });
      announce(`Untangled: ${it.a} and ${it.b}.`, true);
    } else {
      setMsg({ tone: 'info', text: `It was ${it.a.toUpperCase()} + ${it.b.toUpperCase()}` });
      announce(`The answer was ${it.a} and ${it.b}.`, true);
    }
  };

  const check = (s: number[]) => {
    if (s.length !== la && s.length !== lb) return;
    const { thread, rest } = split(s);
    const lex = wordData().lex;
    const good = (thread === it.a && rest === it.b) || (thread === it.b && rest === it.a) || (lex.accept(thread) && lex.accept(rest));
    if (good) return finishItem('solved');
    // at the longer length (or when both are equal) a wrong pull is a miss
    if (s.length === Math.max(la, lb)) {
      const m = misses + 1;
      setMisses(m);
      sfx.bad();
      haptic.bad();
      shake(board.current);
      setMsg({ tone: 'bad', text: `“${thread.toUpperCase()}” doesn’t pull free. Try another thread.` });
      announce(`${thread} is not it. Miss ${m}.`, true);
    } else setMsg({ tone: 'info', text: `“${thread.toUpperCase()}”… not a ${la === lb ? '' : `${s.length}-letter `}word here. Keep pulling or swap a letter.` });
  };

  const toggle = (i: number) => {
    if (solved) return;
    if (hintedIdx().includes(i)) return; // hinted letters are locked in
    const s = sel.includes(i) ? sel.filter((x) => x !== i) : [...sel, i].sort((a, b) => a - b);
    sfx.select();
    haptic.tap();
    setSel(s);
    setMsg(null);
    check(s);
  };

  const hintedIdx = () => aIdx.slice(0, hinted);
  const hintedSet = () => new Set(hintedIdx());

  const hint = () => {
    if (solved || hinted >= la) return;
    const h = hinted + 1;
    setHinted(h);
    const s = aIdx.slice(0, h);
    setSel(s);
    sfx.tap();
    setMsg({ tone: 'info', text: `Lit: the next letter of one thread.` });
    if (h === la) finishItem('solved', h, misses);
    else announce(`Hint: the thread starts ${it.a.slice(0, h).split('').join(' ')}.`);
  };

  const next = () => {
    if (k + 1 >= puzzle.items.length) onDone({ items: results });
    else {
      // reset in the same render as the index change: no frame of stale selection on the new tangle
      setSel([]);
      setHinted(0);
      setMisses(0);
      setSolved(null);
      setMsg(null);
      setK(k + 1);
    }
  };

  useKeys(
    (e) => {
      if (solved) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          next();
        }
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'backspace') {
        const locked = hintedSet();
        const removable = sel.filter((i) => !locked.has(i));
        if (removable.length) {
          const s = sel.filter((x) => x !== removable[removable.length - 1]);
          setSel(s);
          setMsg(null);
        }
      } else if (key === 'escape') setSel(hintedIdx());
      else if (e.key === '?') hint();
      else if (/^[a-z]$/.test(key)) {
        const last = sel.length ? sel[sel.length - 1] : -1;
        const cands = it.woven.split('').flatMap((ch, i) => (ch === key && !sel.includes(i) ? [i] : []));
        const pick = cands.find((i) => i > last) ?? cands[0];
        if (pick !== undefined) toggle(pick);
      }
    },
    [sel, solved, k, hinted, misses],
  );

  const { thread, rest } = split(sel);
  const locked = hintedSet();
  const timed = mode === 'timed';

  return (
    <div class="game tangle">
      <GameBar>
        <Dots total={puzzle.items.length} current={k} states={puzzle.items.map((_, i) => (results[i] ? (results[i].solved ? 'good' : 'bad') : undefined))} />
        <HintButton onClick={hint} cost={`−${Math.round(TANGLE_HINT_COST * 100)}%`} disabled={!!solved} label="Reveal" />
      </GameBar>
      <p class="prompt">
        Two <b>{it.categoryLabel}</b>, woven together
        <span class="muted"> · {la === lb ? `both ${la} letters` : `${Math.max(la, lb)} + ${Math.min(la, lb)} letters`}</span>
      </p>
      <div class={`tangle-board ${solved ? 'is-solved' : ''}`} ref={board} role="group" aria-label="Woven letters. Select the letters of one word.">
        {it.woven.split('').map((ch, i) => {
          const on = sel.includes(i);
          const showA = solved && it.mask[i];
          return (
            <button
              class={`ltile ${on ? 'is-on' : ''} ${locked.has(i) ? 'is-hinted' : ''} ${solved ? (showA ? 'is-a' : 'is-b') : ''}`}
              onClick={() => toggle(i)}
              aria-pressed={on}
              aria-label={`${ch}${on ? ', selected' : ''}`}
              disabled={!!solved}
              style={{ '--i': i }}
            >
              {ch}
            </button>
          );
        })}
      </div>
      <div class="tangle-threads" aria-hidden="true">
        <div class="thread">
          <span class="thread-label">Pulled</span>
          <span class="thread-word">{thread || <span class="muted">tap letters</span>}</span>
          <span class="thread-count">{sel.length}</span>
        </div>
        <div class="thread thread-rest">
          <span class="thread-label">Left</span>
          <span class="thread-word">{rest}</span>
          <span class="thread-count">{it.woven.length - sel.length}</span>
        </div>
      </div>
      <Feedback tone={msg?.tone ?? null}>{msg?.text}</Feedback>
      <div class="after">
        {solved ? (
          <button class="btn btn-primary" onClick={next} ref={focusOnMount}>
            {k + 1 >= puzzle.items.length ? 'See score' : 'Next tangle'} <Icon name="next" size={18} />
          </button>
        ) : (
          <div class="row-gap">
            <button class="btn btn-ghost" onClick={() => setSel(hintedIdx())} disabled={sel.length === locked.size}>
              Clear
            </button>
            <button class="btn btn-ghost" onClick={() => finishItem('given-up')}>
              Give up
            </button>
          </div>
        )}
        {timed && !solved && <p class="muted small">Timed: quick untangles score a bonus.</p>}
      </div>
    </div>
  );
}

export function TangleReview({ puzzle, result }: { puzzle: TanglePuzzle; result: TangleResult }) {
  return (
    <ol class="review-list">
      {puzzle.items.map((it, i) => {
        const r = result.items[i];
        return (
          <li class={r?.solved ? 'is-good' : 'is-bad'}>
            <span class="review-mark">{r?.solved ? <Icon name="check" size={16} label="Solved" /> : <Icon name="cross" size={16} label="Not solved" />}</span>
            <span>
              <span class="mono">{it.woven}</span> → <b>{it.a}</b> + <b>{it.b}</b> <span class="muted">({it.categoryLabel})</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
