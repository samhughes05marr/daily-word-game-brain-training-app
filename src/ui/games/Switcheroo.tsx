import { useEffect, useRef, useState } from 'preact/hooks';
import { SLOWMO_CARDS, SWITCH_HINT_COST, type Side, type SwitchAnswer, type SwitcherooPuzzle, type SwitcherooResult } from '../../engine/puzzles/switcheroo';
import { TimerBar, useKeys, focusOnMount } from '../components/common';
import { Icon } from '../components/Icon';
import { announce } from '../fx/announce';
import { haptic } from '../fx/haptics';
import { reducedMotion } from '../fx/motion';
import { sfx } from '../fx/sound';
import { GameBar, HintButton, type GameProps } from './shared';

type Phase = 'ready' | 'countdown' | 'banner' | 'card' | 'feedback';

export function SwitcherooGame({ puzzle, mode, onDone }: GameProps<SwitcherooPuzzle, SwitcherooResult>) {
  const [phase, setPhase] = useState<Phase>('ready');
  const [i, setI] = useState(0);
  const [count, setCount] = useState(3);
  const [answers, setAnswers] = useState<SwitchAnswer[]>([]);
  const [slowFrom, setSlowFrom] = useState<number | null>(null);
  const [drag, setDrag] = useState(0);
  const shownAt = useRef(0);
  const dragStart = useRef<number | null>(null);
  const zen = mode === 'zen';
  const card = puzzle.cards[i];
  const rule = card?.rule === 'meaning' ? puzzle.meaning : puzzle.spelling;
  const slow = slowFrom !== null && i >= slowFrom && i < slowFrom + SLOWMO_CARDS;
  const cardMs = puzzle.timeMs * (slow ? 2 : 1);
  const blocks = puzzle.switchMode === 'blocks';

  // countdown
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (count === 0) return showCard(0);
    sfx.tick();
    const t = setTimeout(() => setCount(count - 1), reducedMotion() ? 350 : 600);
    return () => clearTimeout(t);
  }, [phase, count]);

  const showCard = (idx: number) => {
    const c = puzzle.cards[idx];
    setI(idx);
    setDrag(0);
    if (blocks && idx > 0 && c.isSwitch) {
      setPhase('banner');
      sfx.switch();
      announce(`Switch! Now sorting by ${c.rule}.`, true);
      setTimeout(() => {
        setPhase('card');
        shownAt.current = performance.now();
        announce(`${c.word}`);
      }, 950);
    } else {
      setPhase('card');
      shownAt.current = performance.now();
      announce(`${c.word}. ${c.rule === 'meaning' ? puzzle.meaning.question : puzzle.spelling.question}`);
    }
  };

  const choose = (side: Side | null) => {
    if (phase !== 'card') return;
    const a: SwitchAnswer = { side, rtMs: Math.round(performance.now() - shownAt.current) };
    const all = [...answers];
    all[i] = a;
    setAnswers(all);
    const ok = side === card.answer;
    if (ok) {
      sfx.good();
      haptic.tap();
    } else {
      sfx.bad();
      haptic.bad();
      announce(side === null ? 'Too slow.' : 'Wrong side.', true);
    }
    setPhase('feedback');
    setTimeout(
      () => {
        if (i + 1 >= puzzle.cards.length) onDone({ answers: all, slowMoUsed: slowFrom !== null });
        else showCard(i + 1);
      },
      ok ? 230 : 520,
    );
  };

  const slowMo = () => {
    if (slowFrom !== null || zen || phase === 'ready') return;
    setSlowFrom(phase === 'card' ? i : i + 1);
    announce(`Slow-mo: the next ${SLOWMO_CARDS} cards get double time.`);
  };

  useKeys(
    (e) => {
      const k = e.key.toLowerCase();
      if (phase === 'ready' && (k === 'enter' || k === ' ')) {
        e.preventDefault();
        setPhase('countdown');
      } else if (phase === 'card' && (k === 'arrowleft' || k === 'a')) choose('L');
      else if (phase === 'card' && (k === 'arrowright' || k === 'd')) choose('R');
      else if (k === 'h') slowMo();
    },
    [phase, i, answers, slowFrom],
  );

  // swipe to sort
  const onDown = (e: PointerEvent) => {
    if (phase !== 'card') return;
    dragStart.current = e.clientX;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => dragStart.current !== null && setDrag(e.clientX - dragStart.current);
  const onUp = () => {
    if (dragStart.current === null) return;
    dragStart.current = null;
    if (drag < -70) choose('L');
    else if (drag > 70) choose('R');
    else setDrag(0);
  };

  const legend = (
    <div class="sw-legend">
      {[puzzle.meaning, puzzle.spelling].map((r) => (
        <div class={`sw-rule sw-rule-${r.kind}`}>
          <span class={`sw-frame-icon sw-frame-${r.kind}`} aria-hidden="true" />
          <div>
            <p class="sw-rule-kind">{r.kind === 'meaning' ? 'Round frame · meaning' : 'Square frame · spelling'}</p>
            <p class="sw-rule-q">{r.question}</p>
            <p class="sw-rule-sides">
              <span>← {r.left}</span>
              <span>{r.right} →</span>
            </p>
          </div>
        </div>
      ))}
    </div>
  );

  if (phase === 'ready' || phase === 'countdown') {
    return (
      <div class="game switcheroo">
        <p class="prompt">Today's two rules. The card's frame tells you which one is live.</p>
        {legend}
        <p class="muted small center">
          {blocks ? 'Gentle mode: we announce every switch.' : 'No warnings today. Watch the frame.'} {zen ? 'Zen: no clock.' : `${(puzzle.timeMs / 1000).toFixed(1)}s per card.`}
        </p>
        <div class="after">
          {phase === 'ready' ? (
            <button class="btn btn-primary btn-big" onClick={() => setPhase('countdown')} ref={focusOnMount}>
              <Icon name="play" size={18} /> I'm ready
            </button>
          ) : (
            <p class="countdown" aria-live="assertive">
              {count || 'Go!'}
            </p>
          )}
        </div>
      </div>
    );
  }

  const last = answers[i];
  const fb = phase === 'feedback' ? (last?.side === card.answer ? 'good' : 'bad') : null;
  const leftLabel = (r: typeof rule) => r.left;
  const activeEmph = blocks; // easy days highlight the live rule on the bins; hard days make you read the frame

  return (
    <div class="game switcheroo">
      <GameBar>
        <span class="counter tabular" role="img" aria-label={`Card ${i + 1} of ${puzzle.cards.length}`}>
          {i + 1}
          <span class="muted">/{puzzle.cards.length}</span>
        </span>
        {slow && <span class="pill pill-accent">Slow-mo</span>}
        {!zen && <HintButton onClick={slowMo} cost={`−${SWITCH_HINT_COST}`} disabled={slowFrom !== null} label="Slow-mo" />}
      </GameBar>
      {!zen && <TimerBar ms={cardMs} running={phase === 'card'} resetKey={i} onExpire={() => choose(null)} />}
      <div class="sw-stage">
        {phase === 'banner' ? (
          <div class={`sw-banner sw-banner-${card.rule}`} role="status">
            <Icon name="shuffle" size={28} />
            <span>Switch!</span>
            <small>{rule.question}</small>
          </div>
        ) : (
          <div
            class={`sw-card sw-${card.rule} ${fb ? `is-${fb}` : ''}`}
            style={{ transform: drag ? `translateX(${drag}px) rotate(${drag / 18}deg)` : undefined }}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            role="img"
            aria-label={`${card.word}. ${card.rule} rule: ${rule.question}`}
          >
            <span class="sw-kind" aria-hidden="true">
              {card.rule === 'meaning' ? '● meaning' : '■ spelling'}
            </span>
            <span class="sw-word">{card.word}</span>
            {fb && (
              <span class="sw-fb" aria-hidden="true">
                <Icon name={fb === 'good' ? 'check' : 'cross'} size={30} />
              </span>
            )}
          </div>
        )}
      </div>
      <div class="sw-bins">
        {(['L', 'R'] as const).map((side) => (
          <button class={`sw-bin sw-bin-${side}`} onClick={() => choose(side)} disabled={phase !== 'card'} aria-keyshortcuts={side === 'L' ? 'ArrowLeft' : 'ArrowRight'}>
            <span class="sw-bin-arrow" aria-hidden="true">
              {side === 'L' ? '←' : '→'}
            </span>
            <span class={`sw-bin-line ${activeEmph && card.rule === 'meaning' ? 'is-live' : ''}`}>
              <span class="sw-mini sw-mini-meaning" aria-hidden="true" />
              {side === 'L' ? leftLabel(puzzle.meaning) : puzzle.meaning.right}
            </span>
            <span class={`sw-bin-line ${activeEmph && card.rule === 'spelling' ? 'is-live' : ''}`}>
              <span class="sw-mini sw-mini-spelling" aria-hidden="true" />
              {side === 'L' ? leftLabel(puzzle.spelling) : puzzle.spelling.right}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function SwitcherooReview({ puzzle, result }: { puzzle: SwitcherooPuzzle; result: SwitcherooResult }) {
  const missed = puzzle.cards.map((c, i) => ({ c, a: result.answers[i] })).filter(({ c, a }) => a?.side !== c.answer);
  if (!missed.length) return <p class="center">Every card in the right bin. Unflappable.</p>;
  return (
    <ul class="review-list">
      {missed.map(({ c, a }) => {
        const r = c.rule === 'meaning' ? puzzle.meaning : puzzle.spelling;
        return (
          <li class="is-bad">
            <span class="review-mark">
              <Icon name="cross" size={16} label="Missed" />
            </span>
            <span>
              <b>{c.word}</b> <span class="muted">({r.question})</span> → {c.answer === 'L' ? r.left : r.right}
              {a?.side === null ? ' · timed out' : ''}
              {c.isSwitch ? ' · switch card' : ''}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
