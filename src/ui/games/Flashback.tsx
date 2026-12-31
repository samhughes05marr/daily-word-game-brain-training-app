import { useEffect, useRef, useState } from 'preact/hooks';
import { FLASH_HINT_COST, type FlashbackPuzzle, type FlashbackResult } from '../../engine/puzzles/flashback';
import { useKeys, focusOnMount } from '../components/common';
import { Icon } from '../components/Icon';
import { announce } from '../fx/announce';
import { haptic } from '../fx/haptics';
import { sfx } from '../fx/sound';
import { GameBar, HintButton, type GameProps } from './shared';

type Phase = 'ready' | 'study' | 'recall';

export function FlashbackGame({ puzzle, mode, onDone }: GameProps<FlashbackPuzzle, FlashbackResult>) {
  const [phase, setPhase] = useState<Phase>('ready');
  const [shown, setShown] = useState(-1);
  const [visible, setVisible] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [narrowed, setNarrowed] = useState<string[]>([]);
  const [focus, setFocus] = useState(0);
  const cells = useRef<Array<HTMLButtonElement | null>>([]);
  const cols = puzzle.grid.length > 12 ? 4 : 3;
  // zen mode lingers a little longer on each word
  const exposure = mode === 'zen' ? Math.round(puzzle.exposureMs * 1.35) : puzzle.exposureMs;

  useEffect(() => {
    if (phase !== 'study') return;
    if (shown >= puzzle.study.length) {
      setPhase('recall');
      announce(`Now pick every word you saw. ${puzzle.grid.length} options.`, true);
      return;
    }
    if (shown < 0) {
      const t = setTimeout(() => setShown(0), 500);
      return () => clearTimeout(t);
    }
    setVisible(true);
    sfx.tick();
    announce(puzzle.study[shown]);
    const hide = setTimeout(() => setVisible(false), exposure);
    const nextT = setTimeout(() => setShown(shown + 1), exposure + 260);
    return () => {
      clearTimeout(hide);
      clearTimeout(nextT);
    };
  }, [phase, shown]);

  useEffect(() => {
    if (phase === 'recall') cells.current[0]?.focus();
  }, [phase]);

  const toggle = (w: string) => {
    if (narrowed.includes(w)) return;
    sfx.select();
    haptic.tap();
    setSelected((s) => (s.includes(w) ? s.filter((x) => x !== w) : [...s, w]));
  };

  const hint = () => {
    if (narrowed.length) return;
    const foils = puzzle.grid.filter((c) => c.type === 'foil' && !selected.includes(c.word)).slice(0, 2);
    const pool = foils.length >= 2 ? foils : puzzle.grid.filter((c) => c.type === 'foil').slice(0, 2);
    setNarrowed(pool.map((c) => c.word));
    setSelected((s) => s.filter((w) => !pool.some((c) => c.word === w)));
    announce(`Ruled out: ${pool.map((c) => c.word).join(' and ')}.`);
  };

  const submit = () => onDone({ selected, hintUsed: narrowed.length > 0 });

  useKeys(
    (e) => {
      if (phase === 'ready' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        setPhase('study');
        return;
      }
      if (phase !== 'recall') return;
      const n = puzzle.grid.length;
      let f = focus;
      if (e.key === 'ArrowRight') f = Math.min(n - 1, focus + 1);
      else if (e.key === 'ArrowLeft') f = Math.max(0, focus - 1);
      else if (e.key === 'ArrowDown') f = Math.min(n - 1, focus + cols);
      else if (e.key === 'ArrowUp') f = Math.max(0, focus - cols);
      else if (e.key === 'h' || e.key === 'H') return hint();
      else return;
      e.preventDefault();
      setFocus(f);
      cells.current[f]?.focus();
    },
    [phase, focus, selected, narrowed],
  );

  if (phase === 'ready') {
    return (
      <div class="game flashback">
        <div class="fb-intro">
          <p class="fb-big">{puzzle.study.length} words</p>
          <p class="muted">
            One at a time, {(exposure / 1000).toFixed(1)} seconds each. Don't write them down. We'll know. (We won't, but your brain will.)
          </p>
        </div>
        <div class="after">
          <button class="btn btn-primary btn-big" onClick={() => setPhase('study')} ref={focusOnMount}>
            <Icon name="play" size={18} /> Show me
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'study') {
    const w = shown >= 0 && shown < puzzle.study.length ? puzzle.study[shown] : '';
    return (
      <div class="game flashback">
        <GameBar>
          <span class="counter tabular">
            {Math.max(0, Math.min(shown + 1, puzzle.study.length))}
            <span class="muted">/{puzzle.study.length}</span>
          </span>
          <span class="muted small">Just watch</span>
        </GameBar>
        <div class="fb-stage" aria-live="off">
          <span class={`fb-word ${visible ? 'is-visible' : ''}`} key={shown}>
            {w}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div class="game flashback">
      <GameBar>
        <span class="counter tabular" aria-live="polite">
          {selected.length} <span class="muted">picked</span>
        </span>
        <HintButton onClick={hint} cost={`−${FLASH_HINT_COST}`} disabled={narrowed.length > 0} label="Narrow" />
      </GameBar>
      <p class="prompt">Tap every word you saw. Only those.</p>
      <div class="fb-grid" style={{ '--cols': cols }} role="group" aria-label="Which words did you see?">
        {puzzle.grid.map((c, idx) => {
          const on = selected.includes(c.word);
          const out = narrowed.includes(c.word);
          return (
            <button
              ref={(el) => {
                cells.current[idx] = el;
              }}
              class={`fb-cell ${on ? 'is-on' : ''} ${out ? 'is-out' : ''} ${c.word.length > (cols > 3 ? 6 : 9) ? 'is-long' : ''}`}
              aria-pressed={on}
              disabled={out}
              tabIndex={idx === focus ? 0 : -1}
              onFocus={() => setFocus(idx)}
              onClick={() => toggle(c.word)}
            >
              {on && <Icon name="check" size={14} />}
              <span>{c.word}</span>
            </button>
          );
        })}
      </div>
      <div class="after">
        <button class="btn btn-primary" onClick={submit}>
          Lock it in <Icon name="next" size={18} />
        </button>
      </div>
    </div>
  );
}

export function FlashbackReview({ puzzle, result }: { puzzle: FlashbackPuzzle; result: FlashbackResult }) {
  const sel = new Set(result.selected);
  return (
    <div class="fb-review">
      <div class="fb-review-grid">
        {puzzle.grid.map((c) => {
          const picked = sel.has(c.word);
          const studied = c.type === 'studied';
          const cls = studied ? (picked ? 'is-hit' : 'is-miss') : picked ? 'is-fa' : 'is-cr';
          const label = studied ? (picked ? 'remembered' : 'forgotten') : picked ? (c.type === 'lure' ? 'fell for the lure' : 'false alarm') : 'correctly skipped';
          return (
            <span class={`fb-chip ${cls} ${c.type === 'lure' ? 'is-lure' : ''}`} title={label}>
              {cls === 'is-hit' && <Icon name="check" size={14} />}
              {cls === 'is-fa' && <Icon name="cross" size={14} />}
              {c.word}
              <span class="sr-only">: {label}</span>
              {c.type === 'lure' && <span class="lure-tag">lure</span>}
            </span>
          );
        })}
      </div>
      <p class="muted small">
        The lure (<b>{puzzle.lures.join(', ')}</b>) was never shown. Your brain filled it in from the theme. Memory is reconstruction, not playback.
      </p>
    </div>
  );
}
