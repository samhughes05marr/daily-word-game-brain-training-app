import { useEffect, useRef, useState } from 'preact/hooks';
import { TANGLE_HINT_COST, splitsInto, tangleOwners, tangleWords, type TangleItemResult, type TanglePuzzle, type TangleResult } from '../../engine/puzzles/tangle';
import { Dots, useKeys, useStopwatch, focusOnMount } from '../components/common';
import { Icon } from '../components/Icon';
import { announce } from '../fx/announce';
import { haptic } from '../fx/haptics';
import { sfx } from '../fx/sound';
import { wordData } from '../../state/data';
import { Feedback, GameBar, HintButton, shake, type GameProps } from './shared';

const COUNT = ['', 'One', 'Two', 'Three'];

/** Leftmost positions spelling `word` inside the allowed positions (a hint fallback). */
function greedyPositions(woven: string, allowed: number[], word: string): number[] {
  const out: number[] = [];
  let j = 0;
  for (const i of allowed) if (j < word.length && woven[i] === word[j]) (out.push(i), j++);
  return j === word.length ? out : [];
}

export function TangleGame({ puzzle, mode, onDone }: GameProps<TanglePuzzle, TangleResult>) {
  const submit = puzzle.pull === 'submit';
  const [k, setK] = useState(0);
  const [results, setResults] = useState<TangleItemResult[]>([]);
  const [sel, setSel] = useState<number[]>([]);
  const [found, setFound] = useState<number[][]>([]); // triple knots: threads already pulled free
  const [hinted, setHinted] = useState(0);
  const [misses, setMisses] = useState(0);
  const [solved, setSolved] = useState<null | 'solved' | 'given-up'>(null);
  const [msg, setMsg] = useState<{ tone: 'good' | 'bad' | 'info'; text: string } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const watch = useStopwatch();
  const itemStart = useRef(0);
  const it = puzzle.items[k];
  const words = tangleWords(it);
  const owners = tangleOwners(it);
  const n = words.length;
  const showCat = it.showCategory !== false;
  const showLen = it.showLengths !== false;
  const foundSet = new Set(found.flat());
  const remaining = it.woven.split('').flatMap((_, i) => (foundSet.has(i) ? [] : [i]));
  const foundWords = found.map((f) => f.map((i) => it.woven[i]).join(''));
  const lens = words.map((w) => w.length).sort((a, b) => b - a);
  const answerText = words.map((w) => w.toUpperCase()).join(' + ');

  // the word a hint lights up: the first answer word not yet pulled free, at positions still on the board
  const hintTarget = (): number[] => {
    const idx = words.findIndex((w) => !foundWords.includes(w));
    if (idx < 0) return [];
    const own = owners.flatMap((o, i) => (o === idx ? [i] : []));
    return own.some((i) => foundSet.has(i)) ? greedyPositions(it.woven, remaining, words[idx]) : own;
  };
  const hintedIdx = () => hintTarget().slice(0, hinted);

  useEffect(() => {
    itemStart.current = watch.elapsed();
    const what = showCat ? `${COUNT[n].toLowerCase()} ${it.categoryLabel}` : `${COUNT[n].toLowerCase()} words, category hidden`;
    announce(`Tangle ${k + 1}. ${what}${showLen ? `, ${lens.join(', ')} letters` : ''}, woven together: ${it.woven.split('').join(' ')}`);
  }, [k]);

  const split = (s: number[]) => {
    const set = new Set(s);
    let thread = '';
    let rest = '';
    it.woven.split('').forEach((ch, i) => {
      if (foundSet.has(i)) return;
      if (set.has(i)) thread += ch;
      else rest += ch;
    });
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
      setMsg({ tone: 'good', text: answerText });
      announce(`Untangled: ${words.join(', ')}.`, true);
    } else {
      setMsg({ tone: 'info', text: `It was ${answerText}` });
      announce(`The answer was ${words.join(', ')}.`, true);
    }
  };

  const miss = (thread: string) => {
    const m = misses + 1;
    setMisses(m);
    sfx.bad();
    haptic.bad();
    shake(board.current);
    setMsg({ tone: 'bad', text: `“${thread.toUpperCase()}” doesn’t pull free. Try another thread.` });
    announce(`${thread} is not it. Miss ${m}.`, true);
  };

  /** 2027: checked only when you press Pull. */
  const pull = (s = sel, h = hinted) => {
    if (solved || !s.length) return;
    const { thread, rest } = split(s);
    const lex = wordData().lex;
    const partsLeft = n - found.length;
    const okThread = thread.length >= 3 && lex.accept(thread);
    if (partsLeft === 2 ? okThread && rest.length >= 3 && lex.accept(rest) : okThread && splitsInto(rest, 2, lex)) {
      if (partsLeft === 2) return finishItem('solved', h);
      setFound([...found, s]);
      setSel([]);
      setHinted(0);
      sfx.good();
      haptic.tap();
      setMsg({ tone: 'good', text: `${thread.toUpperCase()} pulled free. Two threads left.` });
      announce(`${thread} pulled free. Two threads left.`, true);
      return;
    }
    miss(thread);
  };

  /** 2026 puzzles: checked as you tap, once the selection reaches a word's length. */
  const autoCheck = (s: number[]) => {
    const [la, lb] = [it.a.length, it.b.length];
    if (s.length !== la && s.length !== lb) return;
    const { thread, rest } = split(s);
    const lex = wordData().lex;
    const good = (thread === it.a && rest === it.b) || (thread === it.b && rest === it.a) || (lex.accept(thread) && lex.accept(rest));
    if (good) return finishItem('solved');
    if (s.length === Math.max(la, lb)) miss(thread);
    else setMsg({ tone: 'info', text: `“${thread.toUpperCase()}”… not a ${la === lb ? '' : `${s.length}-letter `}word here. Keep pulling or swap a letter.` });
  };

  const toggle = (i: number) => {
    if (solved || foundSet.has(i)) return;
    if (hintedIdx().includes(i)) return; // hinted letters are locked in
    const s = sel.includes(i) ? sel.filter((x) => x !== i) : [...sel, i].sort((a, b) => a - b);
    sfx.select();
    haptic.tap();
    setSel(s);
    setMsg(null);
    if (!submit) autoCheck(s);
  };

  const hint = () => {
    const target = hintTarget();
    if (solved || hinted >= target.length) return;
    const h = hinted + 1;
    setHinted(h);
    const s = target.slice(0, h);
    setSel(s);
    sfx.tap();
    setMsg({ tone: 'info', text: 'Lit: the next letter of one thread.' });
    if (h === target.length) {
      if (submit) pull(s, h);
      else finishItem('solved', h, misses);
    } else announce(`Hint: a thread starts ${s.map((i) => it.woven[i]).join(' ')}.`);
  };

  const next = () => {
    if (k + 1 >= puzzle.items.length) onDone({ items: results });
    else {
      // reset in the same render as the index change: no frame of stale selection on the new tangle
      setSel([]);
      setFound([]);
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
      if (key === 'enter' && submit) {
        e.preventDefault();
        pull();
      } else if (key === 'backspace') {
        const locked = new Set(hintedIdx());
        const removable = sel.filter((i) => !locked.has(i));
        if (removable.length) {
          setSel(sel.filter((x) => x !== removable[removable.length - 1]));
          setMsg(null);
        }
      } else if (key === 'escape') setSel(hintedIdx());
      else if (e.key === '?') hint();
      else if (/^[a-z]$/.test(key)) {
        const last = sel.length ? sel[sel.length - 1] : -1;
        const cands = remaining.filter((i) => it.woven[i] === key && !sel.includes(i));
        const pick = cands.find((i) => i > last) ?? cands[0];
        if (pick !== undefined) toggle(pick);
      }
    },
    [sel, solved, k, hinted, misses, found],
  );

  const { thread, rest } = split(sel);
  const locked = new Set(hintedIdx());
  const timed = mode === 'timed';
  const foundOwner = (i: number) => found.findIndex((f) => f.includes(i));

  return (
    <div class="game tangle">
      <GameBar>
        <Dots total={puzzle.items.length} current={k} states={puzzle.items.map((_, i) => (results[i] ? (results[i].solved ? 'good' : 'bad') : undefined))} />
        <HintButton onClick={hint} cost={`−${Math.round(TANGLE_HINT_COST * 100)}%`} disabled={!!solved} label="Reveal" />
      </GameBar>
      <p class="prompt">
        {n === 3 && <span class="chip chip-accent">Triple knot</span>} {COUNT[n]}{' '}
        {showCat ? <b>{it.categoryLabel}</b> : <b>mystery words</b>}, woven together
        {showLen ? (
          <span class="muted"> · {n === 2 && lens[0] === lens[1] ? `both ${lens[0]} letters` : `${lens.join(' + ')} letters`}</span>
        ) : (
          <span class="muted"> · lengths hidden</span>
        )}
      </p>
      <div class={`tangle-board ${solved ? 'is-solved' : ''}`} ref={board} role="group" aria-label={`Woven letters. Select the letters of one word${submit ? ', then pull' : ''}.`}>
        {it.woven.split('').map((ch, i) => {
          const on = sel.includes(i);
          const f = foundOwner(i);
          const cls = ['ltile', on ? 'is-on' : '', locked.has(i) ? 'is-hinted' : '', f >= 0 && !solved ? `is-found is-found-${f}` : '', solved ? `is-w${owners[i]}` : ''].join(' ');
          return (
            <button class={cls} onClick={() => toggle(i)} aria-pressed={on} aria-label={`${ch}${on ? ', selected' : ''}${f >= 0 ? ', pulled free' : ''}`} disabled={!!solved || f >= 0} style={{ '--i': i }}>
              {ch}
            </button>
          );
        })}
      </div>
      {found.length > 0 && !solved && (
        <p class="tangle-found">
          Pulled free:{' '}
          {foundWords.map((w, j) => (
            <span class={`chip is-found-${j}`}>{w}</span>
          ))}
        </p>
      )}
      <div class="tangle-threads" aria-hidden="true">
        <div class="thread">
          <span class="thread-label">Pulled</span>
          <span class="thread-word">{thread || <span class="muted">tap letters</span>}</span>
          <span class="thread-count">{sel.length}</span>
        </div>
        <div class="thread thread-rest">
          <span class="thread-label">Left</span>
          <span class="thread-word">{rest}</span>
          <span class="thread-count">{rest.length}</span>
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
            {submit && (
              <button class="btn btn-primary" onClick={() => pull()} disabled={sel.length < 3} aria-keyshortcuts="Enter">
                Pull thread
              </button>
            )}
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
              <span class="mono">{it.woven}</span> → {tangleWords(it).map((w, j) => (
                <>
                  {j > 0 && ' + '}
                  <b>{w}</b>
                </>
              ))}{' '}
              <span class="muted">({it.categoryLabel})</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
